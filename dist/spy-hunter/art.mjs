import { W, H, PY, road, branch, clamp } from "./model.mjs";
const TAU = Math.PI * 2,
  hash = (n) => {
    const v = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return v - Math.floor(v);
  };
function poly(c, pts, fill, stroke) {
  c.beginPath();
  for (let i = 0; i < pts.length; i++)
    i ? c.lineTo(...pts[i]) : c.moveTo(...pts[i]);
  c.closePath();
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.stroke();
  }
}
function oval(c, x, y, rx, ry, color) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.fillStyle = color;
  c.fill();
}
function line(c, x, y, xx, yy, color, width = 1) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(xx, yy);
  c.stroke();
}
function text(c, value, x, y, size = 12, color = "#e4ecdf", align = "left") {
  c.fillStyle = color;
  c.font = `600 ${size}px "DM Sans",sans-serif`;
  c.textAlign = align;
  c.fillText(value, x, y);
}
function round(c, x, y, w, h, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}
const themes = [
  { ground: "#455849", light: "#5a6c4e", dark: "#2a4038", leaf: "#6b8053" },
  { ground: "#968466", light: "#b6a07a", dark: "#796c58", leaf: "#839263" },
  { ground: "#bac5c1", light: "#dce2db", dark: "#8a9d98", leaf: "#5f7771" },
];
function scenery(c, g) {
  const water = g.route === "water",
    theme = themes[Math.floor(g.distance / 9000) % 3];
  c.fillStyle = water ? "#526854" : theme.ground;
  c.fillRect(0, 0, W, H);
  const start = Math.floor((g.distance + PY - H) / 95) - 1,
    end = Math.ceil((g.distance + PY) / 95) + 1;
  for (let row = start; row <= end; row++)
    for (let col = 0; col < 14; col++) {
      const id = row * 29 + col,
        x = col * 94 + hash(id) * 65 - 15,
        z = row * 95 + hash(id + 600) * 65,
        y = PY - (z - g.distance),
        r = road(z, water);
      if (
        Math.abs(x - r.x) < r.width * 0.5 + 38 ||
        (branch(g, z) && Math.abs(x - branch(g, z).x) < 115)
      )
        continue;
      if (hash(id + 87) < 0.34) {
        const rad = 12 + hash(id + 900) * 22;
        oval(c, x + 8, y + 7, rad, rad * 0.77, "#122b2533");
        if (Math.floor(g.distance / 9000) % 3 === 1) {
          poly(
            c,
            [
              [x - 13, y + 5],
              [x - 10, y - 8],
              [x + 5, y - 15],
              [x + 15, y - 2],
              [x + 11, y + 12],
            ],
            "#bfad8b",
            "#d6c3a380",
          );
          poly(
            c,
            [
              [x - 10, y - 8],
              [x + 5, y - 15],
              [x + 7, y + 1],
              [x, y + 5],
            ],
            "#d0bea0",
          );
        } else {
          for (let k = 0; k < 5; k++) {
            const a = k * 1.256 + hash(id) * 3;
            oval(
              c,
              x + Math.cos(a) * rad * 0.45,
              y + Math.sin(a) * rad * 0.45,
              rad * 0.6,
              rad * 0.54,
              k % 2 ? theme.dark : theme.leaf,
            );
          }
          oval(c, x - 5, y - 5, rad * 0.4, rad * 0.35, theme.light);
        }
      } else {
        for (let k = 0; k < 4; k++) {
          const xx = x + hash(id + k) * 50,
            yy = y + hash(id + k + 30) * 40;
          line(c, xx, yy, xx + 4, yy - 3, theme.light, 1.5);
        }
      }
    }
}
function traceRoad(c, g, side = 0) {
  c.beginPath();
  for (let y = -30; y <= H + 30; y += 12) {
    const r = road(g.distance + PY - y, g.route === "water"),
      x = r.x + (side * r.width) / 2;
    y === -30 ? c.moveTo(x, y) : c.lineTo(x, y);
  }
  c.stroke();
}
function landscape(c, g) {
  scenery(c, g);
  const water = g.route === "water",
    pts = [];
  for (let y = -30; y <= H + 30; y += 12) {
    const r = road(g.distance + PY - y, water);
    pts.push([r.x - r.width / 2, y]);
  }
  for (let y = H + 30; y >= -30; y -= 12) {
    const r = road(g.distance + PY - y, water);
    pts.push([r.x + r.width / 2, y]);
  }
  if (water) {
    const fill = c.createLinearGradient(250, 0, 1000, H);
    fill.addColorStop(0, "#2a646c");
    fill.addColorStop(0.5, "#397e83");
    fill.addColorStop(1, "#164750");
    poly(c, pts, fill);
    for (const side of [-1, 1]) {
      c.strokeStyle = "#b2c7ac";
      c.lineWidth = 9;
      traceRoad(c, g, side);
      c.strokeStyle = "#d5e3c65c";
      c.lineWidth = 2;
      traceRoad(c, g, side);
    }
    for (
      let n = Math.floor((g.distance + PY - H) / 38);
      n <= Math.ceil((g.distance + PY) / 38);
      n++
    ) {
      const z = n * 38,
        y = PY - (z - g.distance),
        r = road(g.distance + PY - y, true);
      for (let j = 0; j < 6; j++) {
        const x =
          r.x - r.width * 0.43 + j * r.width * 0.17 + Math.sin(n + j) * 12;
        line(
          c,
          x,
          y,
          x + 22 + hash(n + j) * 30,
          y + Math.sin(n) * 3,
          "#b3e1d221",
          1.2,
        );
      }
    }
  } else {
    c.strokeStyle = "#b2aa91";
    c.lineWidth = 17;
    traceRoad(c, g, -1);
    traceRoad(c, g, 1);
    poly(c, pts, "#343b40");
    // Fine, world-anchored asphalt aggregate and long worn wheel paths.
    for (
      let n = Math.floor((g.distance + PY - H) / 25);
      n <= Math.ceil((g.distance + PY) / 25);
      n++
    ) {
      const z = n * 25,
        y = PY - (z - g.distance),
        r = road(z);
      for (let j = 0; j < 22; j++) {
        const id = n * 31 + j,
          x = r.x - r.width * 0.48 + hash(id) * r.width * 0.96;
        const a = hash(id + 18);
        c.fillStyle = a > 0.5 ? "#bcc6be12" : "#090f161b";
        c.fillRect(x, y + hash(id + 4) * 23, 1 + a * 2, 1 + hash(id + 8) * 2);
      }
    }
    for (const lane of [-1.5, -0.5, 0.5, 1.5]) {
      c.beginPath();
      for (let y = -10; y <= H + 10; y += 16) {
        const r = road(g.distance + PY - y);
        y === -10
          ? c.moveTo(r.x + (lane * r.width) / 4, y)
          : c.lineTo(r.x + (lane * r.width) / 4, y);
      }
      c.strokeStyle = "#101b2115";
      c.lineWidth = 29;
      c.stroke();
    }
    for (const side of [-1, 1]) {
      c.strokeStyle = "#d9ddc9";
      c.lineWidth = 3;
      traceRoad(c, g, side);
      c.strokeStyle = "#20322a";
      c.lineWidth = 4;
    }
    for (
      let n = Math.floor((g.distance + PY - H) / 85);
      n <= Math.ceil((g.distance + PY) / 85);
      n++
    ) {
      const z = n * 85,
        y = PY - (z - g.distance);
      for (const offset of [-0.25, 0.25]) {
        const r = road(z),
          rr = road(z + 37);
        line(
          c,
          r.x + r.width * offset,
          y,
          rr.x + rr.width * offset,
          y - 37,
          "#d7d9c8b0",
          3,
        );
      }
      for (const side of [-1, 1]) {
        const r = road(z);
        round(
          c,
          r.x + side * (r.width / 2 + 12) - 3,
          y - 6,
          6,
          16,
          2,
          n % 3 ? "#e2e1c9" : "#dd9377",
        );
      }
    }
    for (const shift of [-3, 3]) {
      c.beginPath();
      for (let y = -20; y <= H + 20; y += 12) {
        const r = road(g.distance + PY - y);
        y === -20 ? c.moveTo(r.x + shift, y) : c.lineTo(r.x + shift, y);
      }
      c.strokeStyle = "#e0c889";
      c.lineWidth = 2;
      c.stroke();
    }
    if (g.gateZ - g.distance < 1400 && g.gateZ - g.distance > -450) {
      const path = [];
      for (let z = g.gateZ - 700; z <= g.gateZ + 80; z += 12) {
        const b = branch(g, z);
        if (b) path.push([b.x - b.width / 2, PY - (z - g.distance)]);
      }
      for (let z = g.gateZ + 80; z >= g.gateZ - 700; z -= 12) {
        const b = branch(g, z);
        if (b) path.push([b.x + b.width / 2, PY - (z - g.distance)]);
      }
      poly(c, path, "#414a4b", "#d9ddc8");
      const b = branch(g, g.gateZ),
        y = PY - (g.gateZ - g.distance);
      if (b && y > -220 && y < H + 200) {
        round(c, b.x - 91, y - 95, 182, 155, 7, "#142c38");
        round(c, b.x - 85, y - 88, 170, 142, 5, "#9eafa4");
        for (let i = 0; i < 8; i++)
          line(
            c,
            b.x - 78 + i * 22,
            y - 80,
            b.x - 78 + i * 22,
            y + 40,
            "#677f77",
            2,
          );
        round(c, b.x - 46, y + 13, 92, 48, 2, "#132b32");
        text(c, "BOATHOUSE", b.x, y - 25, 14, "#173b3d", "center");
        text(c, "WATER ROUTE", b.x, y - 5, 9, "#345452", "center");
      }
      const signZ = g.gateZ - 420,
        sg = branch(g, signZ),
        sy = PY - (signZ - g.distance);
      if (sg) {
        round(c, sg.x + 50, sy - 18, 98, 36, 4, "#284f48");
        text(c, "BOATS →", sg.x + 99, sy + 4, 11, "#e6e7c3", "center");
      }
    }
  }
  for (const s of g.skids) {
    const y = PY - (s.z - g.distance);
    line(c, s.x, y, s.x - Math.sin(s.a) * 16, y + 14, "#10181b65", 4);
  }
}
function glass(c, pts) {
  const g = c.createLinearGradient(-18, -35, 18, 25);
  g.addColorStop(0, "#a9d5d6");
  g.addColorStop(0.35, "#506e80");
  g.addColorStop(1, "#172f44");
  poly(c, pts, g, "#c1d7d055");
}
export function car(
  c,
  x,
  y,
  {
    kind = "interceptor",
    a = 0,
    health = 100,
    time = 0,
    blades = false,
    charge = 0,
    oncoming = false,
  } = {},
) {
  c.save();
  c.translate(x, y);
  c.rotate(a + (oncoming ? Math.PI : 0));
  const player = kind === "interceptor",
    bike = kind === "bike",
    bully = kind === "bully",
    limo = kind === "enforcer";
  if (bike) {
    oval(c, 4, 5, 13, 33, "#10212650");
    round(c, -4, -29, 8, 19, 3, "#121c23");
    round(c, -4, 12, 8, 19, 3, "#121c23");
    line(c, -12, -14, 12, -14, "#a5b7ae", 3);
    oval(c, 0, 2, 10, 16, "#b99565");
    oval(c, 0, -13, 8, 8, "#d8d2b4");
    round(c, -5, 14, 10, 13, 3, "#354e59");
    c.restore();
    return;
  }
  const len = limo ? 108 : kind === "wagon" ? 91 : 82,
    half = len / 2,
    w = bully ? 24 : 21;
  oval(c, 6, 7, w + 6, half + 3, "#0b171d65");
  for (const side of [-1, 1])
    for (const yy of [-half * 0.6, half * 0.65])
      round(c, side * (w - 1) - 4, yy - 10, 8, 20, 2, "#0d1720");
  const color = player
    ? ["#f0eee0", "#c4ccc8", "#7e999d"]
    : bully
      ? ["#456383", "#27425e", "#152c47"]
      : limo
        ? ["#6d79a1", "#3b4a75", "#243459"]
        : kind === "switchblade"
          ? ["#789bc9", "#3f69a2", "#244a78"]
          : kind === "wagon"
            ? ["#98ad83", "#6c8b6d", "#3d6359"]
            : ["#dfb87d", "#ad885f", "#7e6657"];
  const body = c.createLinearGradient(-w, 0, w, 0);
  body.addColorStop(0, color[2]);
  body.addColorStop(0.16, color[0]);
  body.addColorStop(0.46, color[1]);
  body.addColorStop(0.7, color[0]);
  body.addColorStop(1, color[2]);
  poly(
    c,
    [
      [-w * 0.72, -half],
      [-w * 0.94, -half * 0.8],
      [-w, -half * 0.3],
      [-w * 0.93, half * 0.72],
      [-w * 0.77, half],
      [w * 0.77, half],
      [w * 0.93, half * 0.72],
      [w, -half * 0.3],
      [w * 0.94, -half * 0.8],
      [w * 0.72, -half],
    ],
    body,
    player ? "#ffffffb0" : color[0],
  );
  line(
    c,
    -w * 0.67,
    -half + 6,
    w * 0.67,
    -half + 6,
    player ? "#f3f1dc" : "#c7d9d1",
    3,
  );
  const roofStart = limo ? -14 : -10,
    roofEnd = limo ? 27 : 17;
  glass(c, [
    [-w * 0.72, roofStart],
    [-w * 0.59, roofStart - 14],
    [w * 0.59, roofStart - 14],
    [w * 0.72, roofStart],
  ]);
  poly(
    c,
    [
      [-w * 0.72, roofStart],
      [-w * 0.62, roofEnd],
      [w * 0.62, roofEnd],
      [w * 0.72, roofStart],
    ],
    body,
  );
  glass(c, [
    [-w * 0.61, roofEnd + 1],
    [w * 0.61, roofEnd + 1],
    [w * 0.72, roofEnd + 11],
    [-w * 0.72, roofEnd + 11],
  ]);
  line(c, -w * 0.78, roofStart + 3, -w * 0.73, roofEnd + 7, "#d4e0d264", 1.2);
  line(c, w * 0.78, roofStart + 3, w * 0.73, roofEnd + 7, "#d4e0d264", 1.2);
  round(c, -w - 5, -12, 7, 5, 2, color[0]);
  round(c, w - 2, -12, 7, 5, 2, color[0]);
  if (player) {
    line(c, -7, -half + 9, -7, -25, "#747f8266", 1);
    line(c, 7, -half + 9, 7, -25, "#747f8266", 1);
    round(c, -15, -half - 3, 4, 9, 1, "#263a46");
    round(c, 11, -half - 3, 4, 9, 1, "#263a46");
    round(c, -16, half - 7, 10, 3, 1, "#ba6354");
    round(c, 6, half - 7, 10, 3, 1, "#ba6354");
  } else {
    round(c, -15, half - 6, 8, 3, 1, "#ca7562");
    round(c, 7, half - 6, 8, 3, 1, "#ca7562");
  }
  if (bully) {
    for (let i = -1; i <= 1; i++)
      line(c, i * 10, -half + 9, i * 10, half - 8, "#20344c", 3);
    round(c, -26, -half + 4, 52, 7, 2, "#a3a99e");
    round(c, -26, half - 9, 52, 7, 2, "#536b78");
  }
  if (blades) {
    for (const side of [-1, 1]) {
      line(c, side * w, 18, side * (w + 17), 18, "#d5e0db", 3);
      c.save();
      c.translate(side * (w + 16), 18);
      c.rotate(time * 28);
      poly(
        c,
        [
          [0, -8],
          [3, -3],
          [8, -1],
          [3, 2],
          [0, 8],
          [-3, 3],
          [-8, 0],
          [-3, -2],
        ],
        "#a2b8be",
        "#f0e5c2",
      );
      c.restore();
    }
  }
  if (charge > 0) {
    round(
      c,
      -w - 5,
      -2,
      6,
      17,
      1,
      Math.sin(time * 25) > 0 ? "#ffd69d" : "#b7785d",
    );
    round(c, w - 1, -2, 6, 17, 1, "#e6a66e");
  }
  if (health < 65) {
    c.strokeStyle = "#33454a";
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(-13, -26);
    c.lineTo(-3, -19);
    c.lineTo(-9, -7);
    c.moveTo(5, 22);
    c.lineTo(10, 29);
    c.lineTo(5, 34);
    c.stroke();
  }
  if (health < 35) {
    round(c, -12, -34, 22, 12, 4, "#263132a0");
    for (let i = 0; i < 5; i++) {
      const age = (time * 1.2 + i * 0.21) % 1;
      oval(
        c,
        (hash(i) * 2 - 1) * 12,
        7 + age * 45,
        4 + age * 9,
        5 + age * 11,
        `rgba(91,103,103,${(1 - age) * 0.35})`,
      );
    }
  }
  c.restore();
}
function boat(c, x, y, g, enemy = false, kind = "torpedo", a = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  const t = g.time;
  for (let side of [-1, 1]) {
    c.strokeStyle = "#b8e7dd50";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(side * 14, 25);
    c.quadraticCurveTo(side * 27, 55, side * 35, 75 + Math.sin(t * 8) * 5);
    c.stroke();
  }
  oval(c, 5, 6, 24, 44, "#123a4855");
  let hull = c.createLinearGradient(-24, 0, 24, 0);
  hull.addColorStop(0, enemy ? "#264c72" : "#8da9a8");
  hull.addColorStop(0.5, enemy ? "#85adce" : "#f2f1dc");
  hull.addColorStop(1, enemy ? "#31587a" : "#a6bfbc");
  poly(
    c,
    [
      [0, -52],
      [-12, -34],
      [-24, 18],
      [-20, 42],
      [20, 42],
      [24, 18],
      [12, -34],
    ],
    hull,
    enemy ? "#adc8d5" : "#f4f6dc",
  );
  glass(c, [
    [-16, 0],
    [-12, -17],
    [12, -17],
    [16, 0],
  ]);
  round(c, -14, 4, 28, 21, 3, enemy ? "#355779" : "#e0ddd0");
  round(c, -12, 32, 24, 6, 1, "#364f54");
  if (kind === "barrel" && enemy) {
    oval(c, 0, 12, 9, 12, "#d2a36e");
    line(c, -8, 12, 8, 12, "#5a5348", 2);
  } else {
    round(c, -14, -40, 4, 14, 1, "#304a59");
    round(c, 10, -40, 4, 14, 1, "#304a59");
  }
  if (!enemy) {
    for (let i = 0; i < 6; i++)
      oval(
        c,
        Math.sin(i * 1.9 + t) * 8,
        44 + ((i * 12 + t * 70) % 53),
        3,
        5,
        "#e0f3db65",
      );
  }
  c.restore();
}
function truck(c, v, g) {
  const x = v.x,
    y = PY - (v.z - g.distance);
  c.save();
  c.translate(x, y);
  oval(c, 8, 7, 44, 88, "#10262d55");
  for (const xx of [-35, 30])
    for (const yy of [-61, 22, 54]) round(c, xx, yy, 8, 23, 2, "#121f27");
  let body = c.createLinearGradient(-33, 0, 33, 0);
  body.addColorStop(0, "#967957");
  body.addColorStop(0.2, "#e2b777");
  body.addColorStop(0.7, "#c6965d");
  body.addColorStop(1, "#886645");
  round(c, -33, -83, 66, 43, 5, "#ba8854");
  glass(c, [
    [-26, -73],
    [26, -73],
    [26, -60],
    [-26, -60],
  ]);
  round(c, -35, -38, 70, 115, 4, body);
  for (let xx = -25; xx <= 25; xx += 10)
    line(c, xx, -28, xx, 62, "#ffe4b52a", 1);
  round(c, -23, 2, 46, 37, 4, "#3d5050");
  text(c, "W", 0, 29, 22, "#f3ddaa", "center");
  round(c, -28, 70, 56, 9, 1, "#38494c");
  if (v.status === "approach") {
    poly(
      c,
      [
        [-25, 79],
        [-25, 111],
        [25, 111],
        [25, 79],
      ],
      "#9daaa3",
      "#d7ddcc",
    );
    for (let yy = 85; yy < 109; yy += 8) line(c, -22, yy, 22, yy, "#536465", 2);
    text(c, "REARM", 0, -3, 8, "#785e45", "center");
  }
  c.restore();
}
function helicopter(c, h, g) {
  const x = h.x,
    y = PY - (h.z - g.distance),
    rot = g.time * 48;
  c.save();
  c.translate(x + 28, y + 35);
  c.globalAlpha = 0.22;
  c.fillStyle = "#05161a";
  c.beginPath();
  c.ellipse(0, 0, 30, 38, 0, 0, TAU);
  c.fill();
  line(c, 0, 0, 0, 75, "#05161a", 10);
  c.restore();
  c.save();
  c.translate(x, y);
  c.rotate(Math.sin(g.time * 1.1) * 0.12);
  line(c, 0, 10, 0, 78, "#69735f", 8);
  poly(
    c,
    [
      [-5, 58],
      [-27, 75],
      [27, 75],
      [5, 58],
    ],
    "#95a587",
    "#d1d5ac",
  );
  oval(c, 0, 0, 21, 37, "#354b4d");
  let fill = c.createLinearGradient(-20, -20, 20, 20);
  fill.addColorStop(0, "#d4d5a9");
  fill.addColorStop(0.5, "#92a17d");
  fill.addColorStop(1, "#667958");
  oval(c, 0, -2, 20, 34, fill);
  glass(c, [
    [-16, -12],
    [-10, -28],
    [10, -28],
    [16, -12],
    [12, 2],
    [-12, 2],
  ]);
  line(c, -25, -3, -25, 31, "#ced7bc", 3);
  line(c, 25, -3, 25, 31, "#ced7bc", 3);
  if (h.charge > 0)
    oval(c, 0, 29, 7, 5, Math.sin(g.time * 24) > 0 ? "#ffd58d" : "#af7856");
  c.save();
  c.rotate(rot);
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2);
    poly(
      c,
      [
        [0, -3],
        [70, -6],
        [73, -1],
        [5, 3],
      ],
      "#dae5d386",
    );
  }
  oval(c, 0, 0, 73, 73, "#d8e4cf08");
  c.restore();
  oval(c, 0, 0, 7, 7, "#d7d8bc");
  c.restore();
}
function hazards(c, g) {
  for (const h of g.hazards) {
    const y = PY - (h.z - g.distance);
    if (h.kind === "oil") {
      c.save();
      c.translate(h.x, y);
      c.rotate(hash(h.id) * 2);
      const pts = [];
      for (let i = 0; i < 16; i++) {
        const a = (i * TAU) / 16,
          r = 23 + hash(i + h.id) * 13;
        pts.push([Math.cos(a) * r, Math.sin(a) * r * 1.3]);
      }
      poly(c, pts, "#101f28dc", "#6e87946b");
      line(c, -11, -13, 9, -19, "#a7b5a766", 1);
      c.restore();
    } else if (h.kind === "smoke") {
      for (let i = 0; i < 13; i++) {
        const age = h.age * 0.35 + i * 0.21,
          x = h.x + Math.sin(i * 7) * 25 + Math.sin(age) * 15,
          yy = y + (i - 6) * 13;
        const r = 12 + h.age * 5 + hash(i) * 15;
        oval(
          c,
          x,
          yy,
          r,
          r * 0.7,
          `rgba(184,195,190,${clamp(h.life / 5, 0, 1) * 0.21})`,
        );
      }
    } else if (h.kind === "flame") {
      for (let i = 0; i < 18; i++) {
        const u = i / 18,
          xx = h.x + Math.sin(i * 2.3 + g.time * 19) * (13 + u * 20),
          yy = y + u * 90;
        oval(
          c,
          xx,
          yy,
          8 + u * 13,
          11 + u * 15,
          i % 3 ? "#f5a448b0" : "#fff1a9d0",
        );
      }
    } else if (h.kind === "crater") {
      oval(c, h.x, y, 39, 31, "#131f26");
      c.strokeStyle = "#a9987c";
      c.lineWidth = 3;
      c.beginPath();
      c.ellipse(h.x, y, 42, 33, 0, 0, TAU);
      c.stroke();
      for (let i = 0; i < 7; i++) {
        const a = (i * TAU) / 7;
        line(
          c,
          h.x + Math.cos(a) * 40,
          y + Math.sin(a) * 32,
          h.x + Math.cos(a) * 54,
          y + Math.sin(a) * 44,
          "#171e24",
          2,
        );
      }
    } else if (h.kind === "barrel") {
      round(c, h.x - 15, y - 20, 30, 40, 8, "#c4905e");
      line(c, h.x - 14, y - 11, h.x + 14, y - 11, "#5b6361", 4);
      line(c, h.x - 14, y + 11, h.x + 14, y + 11, "#5b6361", 4);
    }
  }
}
function hud(c, g, best) {
  c.fillStyle = "#0a1921ee";
  c.fillRect(0, 0, W, 88);
  line(c, 0, 88, W, 88, "#b1c2b12a");
  text(c, "SPY / HUNTER", 28, 29, 13, "#d5e5cd");
  text(
    c,
    g.route === "water" ? "WATERWAY · SPEEDBOAT" : "HIGHWAY · INTERCEPTOR",
    28,
    56,
    10,
    "#91aba9",
  );
  text(c, "SCORE", 360, 26, 9, "#91aba9");
  text(
    c,
    String(g.score).padStart(6, "0"),
    360,
    60,
    27,
    g.scoreLock > 0 ? "#dfac7b" : "#f1eedc",
  );
  text(c, "YOUR BEST", 565, 26, 9, "#91aba9");
  text(c, best.toLocaleString(), 565, 58, 23, "#c6dfb3");
  for (const [label, value, x] of [
    [g.route === "water" ? "Z · FLAME" : "Z · OIL", g.player.oil, 790],
    ["X · SMOKE", g.player.smoke, 922],
    ["C · MISSILE", g.player.missiles, 1062],
  ]) {
    text(c, label, x, 26, 9, "#91aba9");
    text(c, String(value).padStart(2, "0"), x, 57, 24, "#d4e2cf");
  }
  c.fillStyle = "#0a1921ef";
  c.fillRect(0, H - 70, W, 70);
  line(c, 0, H - 70, W, H - 70, "#b1c2b12a");
  text(
    c,
    `${Math.round(g.player.speed * 0.4)} KM/H`,
    28,
    H - 37,
    22,
    "#e9ecd8",
  );
  text(
    c,
    `${(g.distance / 1000).toFixed(1)} KM · SECTOR ${g.level}`,
    28,
    H - 17,
    10,
    "#91aba9",
  );
  text(c, "ARMOR", 287, H - 44, 9, "#91aba9");
  round(c, 287, H - 32, 175, 7, 3, "#324746");
  round(
    c,
    287,
    H - 32,
    (175 * Math.max(0, g.player.health)) / 100,
    7,
    3,
    g.player.health < 35 ? "#e7a07b" : "#bdd89f",
  );
  const grace = g.grace > 0;
  text(
    c,
    grace ? `FREE CARS  ${Math.ceil(g.grace)}s` : `RESERVE CARS  ${g.lives}`,
    535,
    H - 32,
    14,
    "#e3d2a4",
  );
  text(
    c,
    g.scoreLock > 0
      ? `SCORING PAUSED ${Math.ceil(g.scoreLock)}s`
      : "AVOID CIVILIANS · BLUE VEHICLES ARE HOSTILE",
    535,
    H - 14,
    9,
    g.scoreLock > 0 ? "#e1a37a" : "#91aba9",
  );
  text(
    c,
    g.route === "water"
      ? "DOCK AT THE END OF THE WATERWAY"
      : g.van
        ? "WEAPONS TRUCK ON ROUTE"
        : g.callIn > 0
          ? `TRUCK READY IN ${Math.ceil(g.callIn)}s`
          : "V · CALL WEAPONS TRUCK",
    W - 28,
    H - 32,
    12,
    "#c2dbab",
    "right",
  );
  if (g.noticeTime > 0) {
    const w = Math.min(790, g.notice.length * 8.5 + 42);
    round(c, (W - w) / 2, 106, w, 36, 6, "#122832df");
    text(c, g.notice, W / 2, 129, 12, "#e5d5ae", "center");
  }
}
export function render(c, g, best = 0, { showHud = true } = {}) {
  c.save();
  c.clearRect(0, 0, W, H);
  c.save();
  if (g.shake > 0)
    c.translate(
      Math.sin(g.time * 79) * g.shake * 4,
      Math.cos(g.time * 91) * g.shake * 4,
    );
  landscape(c, g);
  hazards(c, g);
  for (const v of [...g.vehicles].sort((a, b) => b.z - a.z)) {
    if (v.dead) continue;
    const y = PY - (v.z - g.distance);
    if (y < -170 || y > H + 170) continue;
    if (g.route === "water") boat(c, v.x, y, g, true, v.kind, v.a);
    else car(c, v.x, y, { ...v, time: g.time, health: v.hp < 2 ? 35 : 100 });
  }
  if (g.van) truck(c, g.van, g);
  for (const s of g.shots) {
    const y = PY - (s.z - g.distance);
    if (s.kind === "missile") {
      line(c, s.x, y + 20, s.x, y + 45, "#edb96b88", 5);
      round(c, s.x - 3, y - 13, 6, 23, 2, "#e4edcd");
      poly(
        c,
        [
          [s.x, y - 18],
          [s.x - 4, y - 9],
          [s.x + 4, y - 9],
        ],
        "#d4b38e",
      );
    } else {
      const dx = s.vx * 0.018,
        dy = s.vz * 0.018;
      line(c, s.x, y, s.x - dx, y + dy, s.enemy ? "#ffa77b44" : "#f5e2a044", 7);
      line(c, s.x, y, s.x - dx, y + dy, s.enemy ? "#ffba8c" : "#fff4c9", 2);
    }
  }
  const p = g.player;
  if (g.state !== "crashing" && g.state !== "over") {
    c.save();
    if (p.invulnerable > 0 && Math.sin(g.time * 20) < 0) c.globalAlpha = 0.5;
    const y =
      g.state === "servicing"
        ? PY + clamp((g.serviceTime - 1.7) / 0.9, 0, 1) * 75
        : PY;
    if (g.state !== "servicing" || g.serviceTime > 1.7) {
      if (g.route === "water") boat(c, p.x, y, g, false, "interceptor", p.a);
      else car(c, p.x, y, { a: p.a, time: g.time, health: p.health });
    }
    if (g.fireIn > 0.09 && g.state === "playing") {
      for (const dx of [-12, 12])
        poly(
          c,
          [
            [p.x + dx - 4, PY - 47],
            [p.x + dx, PY - 64],
            [p.x + dx + 4, PY - 47],
          ],
          "#fff0af",
        );
    }
    c.restore();
  }
  for (const b of g.bombs) {
    const y = PY - (b.z - g.distance),
      u = clamp(b.age / b.fall, 0, 1);
    oval(c, b.x + 12 * (1 - u), y + 8, 9 + u * 8, 7 + u * 5, "#17242b55");
    c.save();
    c.translate(b.x, y - 70 * (1 - u));
    c.rotate(b.age * 6);
    round(c, -5, -10, 10, 20, 3, "#3a4a49");
    poly(
      c,
      [
        [-5, -7],
        [-10, -13],
        [10, -13],
        [5, -7],
      ],
      "#a3b5a5",
    );
    c.restore();
  }
  if (g.helicopter && !g.helicopter.dead) helicopter(c, g.helicopter, g);
  for (const p of g.particles) {
    c.globalAlpha = clamp(p.life * 1.8, 0, 1);
    c.save();
    c.translate(p.x, PY - (p.z - g.distance));
    c.rotate(p.life * 5);
    c.fillStyle = p.color;
    c.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
    c.restore();
  }
  c.globalAlpha = 1;
  if (g.state === "transforming") {
    const t = g.transform.age / 1.25;
    c.fillStyle = `rgba(157,208,201,${Math.sin(clamp(t, 0, 1) * Math.PI) * 0.5})`;
    c.fillRect(0, 0, W, H);
  }
  c.restore();
  if (showHud) hud(c, g, best);
  c.restore();
}
