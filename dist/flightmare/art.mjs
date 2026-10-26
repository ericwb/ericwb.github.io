import {
  W,
  H,
  MAP_W,
  MAP_D,
  WAVES,
  settings,
  firingSolution,
  distance,
} from "./model.mjs";
const C = {
  cream: "#f2e2bd",
  ink: "#14242c",
  teal: "#80e0cc",
  red: "#ed987b",
  muted: "#9fafb6",
};
function ellipse(c, x, y, rx, ry, color) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
}
function path(c, pts, fill, stroke, width = 1) {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  if (fill) {
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}
function text(c, str, x, y, size = 14, color = C.cream, align = "left") {
  c.font = `${size >= 20 ? "600" : "500"} ${size}px sans-serif`;
  c.fillStyle = color;
  c.textAlign = align;
  c.fillText(str, x, y);
  c.textAlign = "left";
}
export function plane(
  c,
  x,
  y,
  {
    top = false,
    heading = 1,
    scale = 1,
    enemy = false,
    time = 0,
    bank = 0,
    pitch = 0,
    fire = false,
  } = {},
) {
  c.save();
  c.translate(x, y);
  c.scale(heading * scale, scale);
  if (!top) c.rotate(-pitch * 0.22);
  const body = enemy ? "#bc6658" : "#7aa99c",
    light = enemy ? "#eeb096" : "#d9ddba",
    dark = enemy ? "#603e40" : "#335961";
  if (top) {
    c.rotate(bank * 0.25);
    ellipse(c, -3, 0, 35, 7, dark);
    path(
      c,
      [
        [-24, -4],
        [2, -7],
        [15, -37],
        [23, -37],
        [15, -5],
        [34, -3],
        [34, 3],
        [15, 5],
        [23, 37],
        [15, 37],
        [2, 7],
        [-24, 4],
      ],
      body,
      "#122c35",
      1.2,
    );
    path(
      c,
      [
        [-18, -3],
        [-29, -15],
        [-35, -15],
        [-31, 0],
        [-35, 15],
        [-29, 15],
        [-18, 3],
      ],
      light,
    );
    path(
      c,
      [
        [4, -32],
        [11, -32],
        [7, 32],
        [0, 32],
      ],
      light,
    );
    ellipse(c, 1, 0, 8, 4, "#172b38");
    ellipse(c, 3, -1, 3, 2, "#a6dbe5");
    path(
      c,
      [
        [35, -15],
        [35, 15],
      ],
      null,
      "#e8ebcb88",
      2,
    );
    ellipse(c, 36, 0, 2, 16, "#f9ebc133");
    ellipse(c, 13, -24, 5, 5, "#e7d6af");
    ellipse(c, 13, -24, 2.5, 2.5, enemy ? "#834b46" : "#326a79");
  } else {
    path(
      c,
      [
        [-36, -7],
        [-10, -9],
        [18, -7],
        [34, -2],
        [34, 4],
        [5, 6],
        [-30, 1],
      ],
      body,
      "#203a43",
      1.2,
    );
    path(
      c,
      [
        [-34, -7],
        [-36, -22],
        [-27, -22],
        [-18, -7],
      ],
      light,
    );
    path(
      c,
      [
        [-11, -18],
        [22, -18],
        [26, -14],
        [-15, -14],
      ],
      light,
    );
    path(
      c,
      [
        [-10, 4],
        [26, 4],
        [22, 8],
        [-13, 8],
      ],
      light,
    );
    path(
      c,
      [
        [1, -14],
        [7, 4],
        [18, -14],
        [20, 4],
      ],
      null,
      dark,
      1.4,
    );
    ellipse(c, -5, -9, 7, 3, "#182e38");
    ellipse(c, -5, -13, 3, 4, "#e5bd8c");
    path(
      c,
      [
        [4, 7],
        [9, 17],
        [20, 7],
      ],
      null,
      "#273b41",
      2,
    );
    ellipse(c, 10, 17, 5, 5, "#15272f");
    ellipse(c, 10, 17, 2, 2, "#9badb2");
    path(
      c,
      [
        [36, -16],
        [36, 16],
      ],
      null,
      "#e0ddbd88",
      2,
    );
    ellipse(c, 36, 0, 2, 18, "#fff3c333");
    ellipse(c, 25, 0, 4, 4, "#eee1b7");
    ellipse(c, 25, 0, 2, 2, enemy ? "#a55351" : "#397381");
  }
  if (fire) {
    for (let i = 0; i < 6; i++) {
      let dx = -37 - ((time * 130 + i * 17) % 100);
      ellipse(c, dx, Math.sin(time * 5 + i) * 10, 7 + i, 4 + i, "#24313bcc");
    }
    ellipse(c, -30, 0, 8 + Math.sin(time * 37) * 3, 5, "#ffc174");
  }
  c.restore();
}
function bike(c, x, y, top, t, scale = 1) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  if (top) {
    ellipse(c, 0, 0, 22, 7, "#202c31");
    c.fillStyle = "#b86e54";
    c.fillRect(-9, -6, 21, 12);
    ellipse(c, 0, 0, 6, 7, "#f0c39a");
    path(
      c,
      [
        [9, -11],
        [9, 11],
      ],
      null,
      "#e5cdb0",
      3,
    );
  } else {
    for (let dx of [-15, 15]) {
      ellipse(c, dx, 7, 8, 8, "#18292f");
      ellipse(c, dx, 7, 4, 4, "#af9d80");
      path(
        c,
        [
          [dx - 4, 7],
          [dx + 4, 7],
        ],
        null,
        "#4c5553",
        1,
      );
    }
    path(
      c,
      [
        [-16, 6],
        [-6, -5],
        [13, 6],
        [-16, 6],
        [5, 6],
        [10, -9],
      ],
      null,
      "#da8b68",
      3,
    );
    ellipse(c, -3, -15, 5, 5, "#d4bd98");
    path(
      c,
      [
        [-3, -10],
        [-7, -3],
        [8, -1],
      ],
      null,
      "#7b5952",
      5,
    );
  }
  c.restore();
}
function truck(c, x, y, top, scale = 1) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  if (top) {
    c.fillStyle = "#25343a";
    c.fillRect(-30, -18, 58, 36);
    c.fillStyle = "#a56c54";
    c.fillRect(-28, -16, 37, 32);
    c.fillStyle = "#c18e63";
    c.fillRect(11, -15, 17, 30);
    c.fillStyle = "#5c8183";
    c.fillRect(19, -12, 5, 24);
    for (let dy of [-18, 18])
      for (let dx of [-18, 20]) {
        c.fillStyle = "#172830";
        c.fillRect(dx - 5, dy - 3, 10, 6);
      }
  } else {
    c.fillStyle = "#98644e";
    c.fillRect(-30, -28, 38, 27);
    c.fillStyle = "#bf9369";
    c.fillRect(9, -23, 22, 22);
    c.fillStyle = "#547b80";
    c.fillRect(20, -20, 8, 10);
    path(
      c,
      [
        [-29, -25],
        [6, -25],
      ],
      null,
      "#dab285",
      2,
    );
    for (let dx of [-20, 20]) {
      ellipse(c, dx, 4, 9, 9, "#18282e");
      ellipse(c, dx, 4, 4, 4, "#c4b28f");
    }
    c.fillStyle = "#e6bb75";
    c.fillRect(29, -8, 4, 4);
  }
  c.restore();
}
export function blimp(c, x, y, top = false, t = 0, scale = 1) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  let grad = c.createLinearGradient(0, -40, 0, 40);
  grad.addColorStop(0, "#f5e0ac");
  grad.addColorStop(0.5, "#c5b58e");
  grad.addColorStop(1, "#7a8981");
  ellipse(c, 0, 0, 112, top ? 36 : 42, grad);
  c.save();
  c.beginPath();
  c.ellipse(0, 0, 112, top ? 36 : 42, 0, 0, Math.PI * 2);
  c.clip();
  for (let i = -3; i <= 3; i++) ellipse(c, i * 28, 0, 8, 48, "#2f53531c");
  path(
    c,
    [
      [-110, 0],
      [108, 0],
    ],
    null,
    "#eff4ce55",
    2,
  );
  c.restore();
  path(
    c,
    [
      [-88, -14],
      [-115, -45],
      [-93, -45],
      [-62, -20],
    ],
    "#7b9b8b",
  );
  path(
    c,
    [
      [-88, 14],
      [-115, 45],
      [-93, 45],
      [-62, 20],
    ],
    "#7b9b8b",
  );
  if (!top) {
    path(
      c,
      [
        [-20, 35],
        [-12, 51],
        [27, 51],
        [35, 34],
      ],
      "#334c50",
    );
    for (let i = 0; i < 4; i++) ellipse(c, -8 + i * 10, 43, 3, 3, "#a7e6dc");
    path(
      c,
      [
        [-7, 51],
        [-7, 59],
        [19, 59],
        [19, 51],
      ],
      null,
      "#94d7bc",
      2,
    );
  }
  text(c, "OMEGAN", -4, 5, 11, "#465e59", "center");
  c.restore();
}
function factory(
  c,
  x,
  y,
  { airfield = false, alive = true, top = false, scale = 1 } = {},
) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  if (airfield) {
    c.fillStyle = alive ? "#486165" : "#3a3b3b";
    c.fillRect(-65, -10, 130, 20);
    for (let i = -50; i < 60; i += 23) {
      c.fillStyle = "#e4d5af";
      c.fillRect(i, -1, 12, 2);
    }
    c.fillStyle = alive ? "#84a69a" : "#51463e";
    c.fillRect(-20, 15, 33, top ? 25 : 20);
    path(
      c,
      [
        [-25, 15],
        [-5, 3],
        [18, 15],
      ],
      alive ? "#a4bd9e" : "#716056",
    );
  } else {
    c.fillStyle = alive ? "#6b9690" : "#524d46";
    c.fillRect(-27, top ? -18 : -30, 55, top ? 36 : 30);
    path(
      c,
      [
        [-30, -30],
        [-15, -42],
        [-2, -30],
        [11, -42],
        [30, -30],
      ],
      alive ? "#a4b39a" : "#675548",
    );
    if (!top) {
      c.fillStyle = alive ? "#8dafa4" : "#53473e";
      c.fillRect(19, -57, 9, 45);
      for (let i = -18; i < 20; i += 12) {
        c.fillStyle = alive ? "#ffe4a8" : "#252e32";
        c.fillRect(i, -22, 6, 8);
      }
    }
  }
  if (!alive) {
    path(
      c,
      [
        [-30, -25],
        [23, 2],
        [-20, 10],
        [21, -18],
      ],
      null,
      "#bc76594d",
      4,
    );
  }
  c.restore();
}
export const mapPoint = (x, z) => ({
  x: 60 + (x / MAP_W) * 1080,
  y: 144 + (z / MAP_D) * 536,
});
export function camera(g) {
  const p = g.player;
  return g.camera || { x: p.x + p.heading * 120 - 500, z: p.z - 320 };
}
export function project(g, x, z, h, top = false) {
  let cam = camera(g);
  return {
    x: 60 + (x - cam.x) * 1.08,
    y: top ? 438 + (z - cam.z) * 0.4 : 350 - h * 0.54,
  };
}
function terrain(c, t, top = false, g) {
  if (top) {
    c.fillStyle = "#525d50";
    c.fillRect(0, 422, W, 280);
    for (let i = 0; i < 45; i++) {
      let wx = (i * 197) % 2600,
        wz = (i * 283) % 1800,
        pt = project(g, wx, wz, 0, true);
      ellipse(c, pt.x, pt.y, 30 + (i % 4) * 13, 7 + (i % 3) * 5, "#d5bb8330");
    }
    for (const f of g.factories) {
      let a = project(g, 0, f.z, 0, true),
        b = project(g, 2400, f.z, 0, true);
      path(
        c,
        [
          [a.x, a.y],
          [b.x, b.y],
        ],
        null,
        "#2b3d3e99",
        12,
      );
      path(
        c,
        [
          [a.x, a.y],
          [b.x, b.y],
        ],
        null,
        "#cdb88c55",
        1,
      );
    }
  } else {
    let bg = c.createLinearGradient(0, 85, 0, 350);
    bg.addColorStop(0, "#344c60");
    bg.addColorStop(1, "#d1a17a");
    c.fillStyle = bg;
    c.fillRect(0, 85, W, 280);
    ellipse(c, 1030, 160, 34, 34, "#f2c68f");
    for (let k = 0; k < 3; k++) {
      let pts = [[0, 350]];
      for (let x = 0; x <= W; x += 20)
        pts.push([
          x,
          280 +
            k * 16 -
            Math.sin((x + camera(g).x * 0.12) * 0.009 + k * 4) * 18 -
            Math.sin(x * 0.027) * 7,
        ]);
      pts.push([W, 350]);
      path(c, pts, ["#5d6e6b", "#62685b", "#77705a"][k]);
    }
    c.fillStyle = "#8e805f";
    c.fillRect(0, 350, W, 20);
    path(
      c,
      [
        [0, 350],
        [W, 350],
      ],
      null,
      "#e6c78d",
      2,
    );
    for (let i = 0; i < 40; i++) {
      let x = (((i * 41 - camera(g).x * 1.08) % 1250) + 1250) % 1250;
      path(
        c,
        [
          [x, 358],
          [x + 13, 358],
        ],
        null,
        "#bfb18a55",
        2,
      );
    }
  }
}
function miniMap(c, g, x, y, w = 200, h = 120) {
  c.fillStyle = "#101e28";
  c.fillRect(x, y, w, h);
  for (const f of g.factories) {
    c.fillStyle = f.alive ? "#92d7bb" : "#8c685a";
    c.fillRect(x + (f.x / MAP_W) * w - 2, y + (f.z / MAP_D) * h - 2, 5, 5);
  }
  for (const e of g.enemies)
    if (e.alive) {
      ellipse(
        c,
        x + (e.x / MAP_W) * w,
        y + (e.z / MAP_D) * h,
        2,
        2,
        e.kind === "plane" ? "#cbb495" : "#f0a084",
      );
    }
  ellipse(
    c,
    x + (g.blimp.x / MAP_W) * w,
    y + (g.blimp.z / MAP_D) * h,
    4,
    3,
    "#f7d9a1",
  );
  ellipse(
    c,
    x + (g.player.x / MAP_W) * w,
    y + (g.player.z / MAP_D) * h,
    3,
    3,
    "#91fae2",
  );
  c.strokeStyle = "#6e878755";
  c.strokeRect(x, y, w, h);
}
function map(c, g) {
  c.fillStyle = "#34493f";
  c.fillRect(40, 122, 1120, 580);
  let grad = c.createLinearGradient(0, 122, 0, 702);
  grad.addColorStop(0, "#58726366");
  grad.addColorStop(1, "#c2a77533");
  c.fillStyle = grad;
  c.fillRect(40, 122, 1120, 580);
  for (let i = 0; i < 90; i++) {
    let p = mapPoint((i * 283.1) % 2400, (i * 197.6) % 1600);
    ellipse(c, p.x, p.y, 18 + (i % 4) * 11, 4 + (i % 3) * 3, "#d6c18c15");
  }
  for (let x = 0; x <= 2400; x += 400) {
    let p = mapPoint(x, 0);
    path(
      c,
      [
        [p.x, 144],
        [p.x, 680],
      ],
      null,
      "#d6f2cd0d",
      1,
    );
  }
  for (let z = 0; z <= 1600; z += 400) {
    let p = mapPoint(0, z);
    path(
      c,
      [
        [60, p.y],
        [1140, p.y],
      ],
      null,
      "#d6f2cd0d",
      1,
    );
  }
  for (const f of g.factories) {
    let p = mapPoint(f.x, f.z),
      left = mapPoint(0, f.z);
    path(
      c,
      [
        [left.x, left.y],
        [p.x, p.y],
      ],
      null,
      "#c3aa7755",
      6,
    );
    path(
      c,
      [
        [left.x, left.y],
        [p.x, p.y],
      ],
      null,
      "#283f3d77",
      2,
    );
    factory(c, p.x, p.y, {
      airfield: f.kind === "airfield",
      alive: f.alive,
      top: true,
      scale: 0.65,
    });
    text(
      c,
      f.kind === "airfield" ? "AIRFIELD" : f.alive ? "FACTORY" : "LOST",
      p.x,
      p.y + 32,
      10,
      f.alive ? "#c7e3c4" : "#c9957b",
      "center",
    );
  }
  const bp = mapPoint(g.blimp.x, g.blimp.z);
  blimp(c, bp.x, bp.y, true, g.time, 0.46);
  text(c, "RESUPPLY", bp.x, bp.y + 30, 10, "#eadbb4", "center");
  for (const e of g.enemies) {
    if (!e.alive || e.x < 0) continue;
    let p = mapPoint(e.x, e.z);
    if (e.kind === "bike") bike(c, p.x, p.y, true, g.time, 0.7);
    else if (e.kind === "truck") truck(c, p.x, p.y, true, 0.6);
    else if (e.kind === "plane")
      plane(c, p.x, p.y, {
        top: true,
        scale: 0.4,
        enemy: true,
        heading: e.heading,
        time: g.time,
      });
    else {
      path(
        c,
        [
          [p.x - 7, p.y + 5],
          [p.x + 9, p.y],
          [p.x - 7, p.y - 5],
        ],
        "#f7ba83",
      );
    }
    if (e.id === g.selected) {
      c.setLineDash([5, 4]);
      c.strokeStyle = "#ffc98c";
      c.lineWidth = 2;
      c.strokeRect(p.x - 22, p.y - 20, 44, 40);
      c.setLineDash([]);
    }
  }
  let p = mapPoint(g.player.x, g.player.z);
  const target =
    g.auto === "blimp"
      ? g.blimp
      : g.enemies.find((e) => e.id === g.auto && e.alive);
  if (target) {
    const q = mapPoint(target.x, target.z);
    c.setLineDash([6, 7]);
    path(
      c,
      [
        [p.x, p.y],
        [q.x, q.y],
      ],
      null,
      "#a2e5cf88",
      2,
    );
    c.setLineDash([]);
  }
  ellipse(c, p.x, p.y + 4, 22, 12, "#082c2633");
  plane(c, p.x, p.y, {
    top: true,
    heading: g.player.heading,
    scale: 0.64,
    time: g.time,
  });
  text(c, "YOU", p.x, p.y - 30, 11, "#c7ffec", "center");
  text(c, "TACTICAL MAP", 60, 110, 14, "#a2b8b8");
  text(
    c,
    "Click a convoy or the blimp to set an intercept course.",
    1140,
    110,
    13,
    "#b4c5bc",
    "right",
  );
  text(c, "WESTERN BADLANDS", 74, 680, 10, "#c1c9a3");
  let near = [g.blimp, ...g.enemies.filter((e) => e.alive)].sort(
    (a, b) => distance(a, g.player) - distance(b, g.player),
  )[0];
  text(
    c,
    near && distance(near, g.player) < 340
      ? "SPACE · ENGAGE NEARBY CONTACT"
      : "STEER WITH ARROWS / WASD · SPACE TO ENGAGE",
    600,
    741,
    16,
    "#c3e9d5",
    "center",
  );
  text(
    c,
    "Convoys keep advancing while you fight. Losing the airfield ends the campaign.",
    600,
    775,
    14,
    "#9dafb6",
    "center",
  );
}
function combat(c, g) {
  const target =
    g.enemies.find((e) => e.id === g.selected && e.alive) ||
    g.enemies.find((e) => e.alive && (e.kind === "bike" || e.kind === "truck"));
  const sol = firingSolution(g, target);
  for (const top of [false, true]) {
    c.save();
    c.beginPath();
    c.rect(0, top ? 422 : 85, W, top ? 280 : 285);
    c.clip();
    terrain(c, g.time, top, g);
    let bp = project(g, g.blimp.x, g.blimp.z, g.blimp.h, top);
    blimp(c, bp.x, bp.y, top, g.time, 0.9);
    let dock = project(g, g.blimp.x, g.blimp.z, g.blimp.h - 63, top);
    c.setLineDash([5, 4]);
    path(
      c,
      [
        [dock.x - 35, dock.y - 12],
        [dock.x - 35, dock.y + 12],
        [dock.x + 35, dock.y + 12],
        [dock.x + 35, dock.y - 12],
      ],
      null,
      "#b7ffe488",
      2,
    );
    c.setLineDash([]);
    for (const f of g.factories) {
      let p = project(g, f.x, f.z, 0, top);
      factory(c, p.x, p.y, {
        airfield: f.kind === "airfield",
        alive: f.alive,
        top,
        scale: 1,
      });
    }
    for (const e of g.enemies) {
      if (!e.alive) continue;
      let p = project(
        g,
        e.x,
        e.z,
        e.h + (e.kind === "truck" ? 11 : e.kind === "bike" ? 12 : 0),
        top,
      );
      if (p.x < -150 || p.x > 1350) continue;
      if (e.kind === "bike") bike(c, p.x, p.y, top, g.time, 0.9);
      else if (e.kind === "truck") truck(c, p.x, p.y, top);
      else if (e.kind === "plane")
        plane(c, p.x, p.y, {
          top,
          enemy: true,
          heading: e.heading,
          time: g.time,
        });
      else {
        c.save();
        c.translate(p.x, p.y);
        c.rotate(
          Math.atan2(
            top ? (e.vz || 0) * 0.4 : -(e.vh || 0) * 0.54,
            (e.vx || 195) * 1.08,
          ),
        );
        path(
          c,
          [
            [-12, -4],
            [13, 0],
            [-12, 4],
          ],
          "#f3ba86",
        );
        ellipse(c, -17, 0, 7 + Math.sin(g.time * 34) * 2, 3, "#ffd2a0");
        c.restore();
      }
      if (e === target) {
        let color =
          sol?.ahead && (top ? sol.depth : sol.altitude)
            ? "#a5f2d0"
            : "#ffd092";
        path(
          c,
          [
            [p.x - 32, p.y - 24],
            [p.x - 38, p.y - 24],
            [p.x - 38, p.y + 24],
            [p.x - 32, p.y + 24],
          ],
          null,
          color,
          2,
        );
        path(
          c,
          [
            [p.x + 32, p.y - 24],
            [p.x + 38, p.y - 24],
            [p.x + 38, p.y + 24],
            [p.x + 32, p.y + 24],
          ],
          null,
          color,
          2,
        );
        if (top)
          text(c, e.kind.toUpperCase(), p.x, p.y - 30, 10, color, "center");
      }
    }
    for (const b of g.bullets) {
      let a = project(g, b.x, b.z, b.h, top),
        prev = project(
          g,
          b.x - b.vx * 0.03,
          b.z - b.vz * 0.03,
          b.h - b.vh * 0.03,
          top,
        );
      path(
        c,
        [
          [prev.x, prev.y],
          [a.x, a.y],
        ],
        null,
        b.enemy ? "#ffc69c" : "#b3ffed",
        3,
      );
    }
    for (const a of g.particles) {
      let p = project(g, a.x, a.z, Math.max(0, a.h), top);
      c.globalAlpha = Math.min(1, a.life * 2);
      ellipse(c, p.x, p.y, 3, 3, a.color);
    }
    c.globalAlpha = 1;
    const p = g.player,
      pp = project(g, p.x, p.z, p.h, top);
    if (g.phase === "combat" && g.player.ammo > 0) {
      let end = project(
        g,
        p.x + p.heading * 310,
        p.z + (p.vz * 3.2 * 310) / 690,
        p.h + (p.vh * 3.2 * 310) / 690,
        top,
      );
      c.setLineDash([3, 9]);
      path(
        c,
        [
          [pp.x, pp.y],
          [end.x, end.y],
        ],
        null,
        "#d5ffe933",
        1,
      );
      c.setLineDash([]);
    }
    if (p.invincible <= 0 || Math.floor(g.time * 12) % 2)
      plane(c, pp.x, pp.y, {
        top,
        heading: p.heading,
        time: g.time,
        bank: p.bank,
        pitch: p.vh / 110,
        fire: g.phase === "crashing",
      });
    if (top) {
      path(
        c,
        [
          [pp.x - 12, pp.y + 47],
          [pp.x + 12, pp.y + 47],
        ],
        null,
        "#bcf8dd",
        2,
      );
    }
    c.restore();
    text(
      c,
      top ? "TOP VIEW / DEPTH" : "SIDE VIEW / ALTITUDE",
      24,
      top ? 446 : 110,
      11,
      "#eff1d1",
    );
  }
  c.fillStyle = "#112831";
  c.fillRect(0, 370, W, 52);
  let message = sol?.ahead
    ? sol.depth && sol.altitude
      ? "FIRING SOLUTION · BOTH VIEWS ALIGNED"
      : `${sol.altitude ? "ALTITUDE ALIGNED" : "ADJUST ALTITUDE / DIVE"}  ·  ${sol.depth ? "DEPTH ALIGNED" : "ADJUST DEPTH WITH W / S"}`
    : "TURN TOWARD YOUR TARGET · ALIGN BOTH VIEWS";
  if (g.selected === "blimp")
    message = "DOCK BELOW THE BLIMP · MATCH POSITION IN BOTH VIEWS · HOLD R";
  if (g.phase === "docked")
    message = `RESUPPLYING · ${Math.min(100, Math.round((g.dockProgress / 2.5) * 100))}%`;
  if (g.phase === "crashing") message = g.deadReason;
  text(
    c,
    message,
    600,
    402,
    16,
    sol?.altitude && sol?.depth ? C.teal : C.cream,
    "center",
  );
  c.fillStyle = "#0d1e29";
  c.fillRect(0, 702, W, 138);
  miniMap(c, g, 24, 718, 200, 102);
  text(c, "A / D  LEFT / RIGHT", 250, 735, 12, "#b7cbc4");
  text(c, "W / S  NORTH / SOUTH", 250, 762, 12, "#b7cbc4");
  text(c, "↑ / ↓  CLIMB / DIVE", 250, 789, 12, "#b7cbc4");
  text(c, "SPACE  FIRE", 530, 735, 12, C.cream);
  text(c, "SHIFT  SLOW · R  DOCK", 530, 762, 12, "#b7cbc4");
  text(c, "TAB  TACTICAL MAP", 530, 789, 12, "#b7cbc4");
  let hp = Math.round(g.player.h);
  text(c, `ALT ${hp} m`, 1010, 737, 19, "#d9e6cf", "right");
  text(c, `DEPTH ${Math.round(g.player.z)}`, 1010, 765, 13, "#9bb9b8", "right");
  text(c, `RESERVES ${g.planes}`, 1010, 793, 13, "#9bb9b8", "right");
}
export function render(c, g, { hud = true } = {}) {
  c.save();
  c.fillStyle = "#0d1d29";
  c.fillRect(0, 0, W, H);
  if (g.shake > 0)
    c.translate(
      Math.sin(g.time * 95) * g.shake * 4,
      Math.cos(g.time * 81) * g.shake * 3,
    );
  if (
    ["combat", "docked", "crashing"].includes(g.phase) ||
    (g.phase === "over" && g.endPhase === "crashing")
  )
    combat(c, g);
  else map(c, g);
  if (hud) {
    c.fillStyle = "#0d1d29";
    c.fillRect(0, 0, W, 84);
    text(c, "FLIGHTMARE", 26, 35, 22, C.cream);
    text(c, "DEFEND THE OMEGANS", 27, 58, 10, "#91acb2");
    text(
      c,
      `${WAVES[g.wave - 1].toUpperCase()} / ${String(g.wave).padStart(2, "0")} OF 24`,
      410,
      35,
      18,
      C.teal,
      "center",
    );
    let remaining = g.enemies.filter(
      (e) => e.alive && (e.kind === "bike" || e.kind === "truck"),
    ).length;
    text(
      c,
      `${remaining} CONVOYS · ${g.factories.filter((f) => f.alive && f.kind === "factory").length} FACTORIES`,
      410,
      58,
      11,
      "#b2c1b9",
      "center",
    );
    text(
      c,
      `AMMO ${String(g.player.ammo).padStart(2, "0")}`,
      720,
      34,
      19,
      g.player.ammo < 4 ? C.red : C.cream,
      "center",
    );
    const max = settings(g).ammo;
    for (let i = 0; i < max; i++) {
      c.fillStyle = i < g.player.ammo ? "#b7d4b9" : "#31464b";
      c.fillRect(665 + (i * 110) / max, 47, Math.max(2, 90 / max), 9);
    }
    text(c, `${g.planes} AIRCRAFT`, 945, 35, 17, C.cream, "center");
    text(c, String(g.score).padStart(6, "0"), 1174, 35, 19, C.cream, "right");
    text(c, "MISSION POINTS", 1174, 58, 10, "#a0b4b6", "right");
  }
  if (g.phase === "wave") {
    c.fillStyle = "#071522bb";
    c.fillRect(0, 84, W, H - 84);
    text(
      c,
      `${WAVES[g.wave - 1].toUpperCase()} WAVE CLEARED`,
      600,
      355,
      38,
      C.cream,
      "center",
    );
    text(
      c,
      `${g.reinforcements} reserve aircraft produced · Defenses reinforced`,
      600,
      408,
      18,
      C.teal,
      "center",
    );
    text(
      c,
      g.wave === 24
        ? "The last attack is over. The Omegans endure."
        : "Rearming. The next attack is approaching.",
      600,
      453,
      15,
      "#becdc7",
      "center",
    );
  }
  if (g.noticeTime > 0 && g.phase === "map") {
    c.fillStyle = "#102b32ee";
    c.fillRect(180, 790, 840, 36);
    text(c, g.notice, 600, 813, 14, "#d3edda", "center");
  }
  c.restore();
}
