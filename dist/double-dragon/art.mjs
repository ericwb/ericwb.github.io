import { view } from "../immersive-view.mjs?v=1";
import { drawWalkingBody } from "./gait.mjs?v=immersive";
import { W, H, YMIN, YMAX, MISSIONS, clamp } from "./model.mjs";
import { MOTION } from "./motion.mjs?v=immersive";
import { ATLAS } from "./atlas.mjs?v=immersive";
let assets = {},
  loading = null;
export function setAssets(value) {
  assets = value;
}
export function loadAssets() {
  if (loading) return loading;
  loading = Promise.all(
    ["fighters", "companions", "stages", "motion"].map(
      (name) =>
        new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve([name, img]);
          img.onerror = () => reject(new Error("Could not load " + name));
          img.src = new URL(
            "./assets/" + name + ".webp?v=immersive",
            import.meta.url,
          ).href;
        }),
    ),
  )
    .then((entries) => {
      assets = Object.fromEntries(entries);
      return assets;
    })
    .catch((error) => {
      loading = null;
      throw error;
    });
  return loading;
}
const TAU = Math.PI * 2;
function oval(c, x, y, rx, ry, fill) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, TAU);
  c.fill();
}
function line(c, x, y, xx, yy, color, w = 1) {
  c.strokeStyle = color;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(xx, yy);
  c.stroke();
}
function text(c, s, x, y, size = 14, color = "#f1dfae", align = "left") {
  c.textAlign = align;
  c.fillStyle = color;
  c.font = `700 ${size}px "Outfit",sans-serif`;
  c.fillText(s, x, y);
}
function poly(c, p, color, stroke) {
  c.beginPath();
  for (let i = 0; i < p.length; i++) i ? c.lineTo(...p[i]) : c.moveTo(...p[i]);
  c.closePath();
  c.fillStyle = color;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.stroke();
  }
}
function rect(c, x, y, w, h, r, fill) {
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}
function background(c, g) {
  c.fillStyle = "#222c35";
  c.fillRect(0, 0, W, H);
  if (assets.stages) {
    const source = ATLAS.stages,
      sh = source.height / 4;
    // Pavement and nearby buildings share world coordinates with the actors.
    // Mirrored adjacent panels meet without exposing an empty edge.
    // In immersive full screen the view is wider than the world: panels cover
    // it edge to edge (the one before the level start mirrors the first).
    const panelWidth = 2160,
      vx0 = view.x1 > view.x0 ? Math.min(0, view.x0) : 0,
      vx1 = view.x1 > view.x0 ? Math.max(W, view.x1) : W,
      first = Math.floor((g.camera + vx0) / panelWidth);
    for (let panel = first; panel * panelWidth - g.camera < vx1; panel++) {
      const x = panel * panelWidth - g.camera;
      c.save();
      c.translate(x + (panel % 2 ? panelWidth : 0), 80);
      c.scale(panel % 2 ? -1 : 1, 1);
      c.drawImage(
        assets.stages,
        0,
        g.mission * sh,
        source.width,
        sh,
        0,
        0,
        panelWidth,
        720,
      );
      c.restore();
    }
  }
  if (g.mission === 1) {
    const pulse = 0.04 + Math.sin(g.time * 1.5) * 0.015;
    c.fillStyle = `rgba(221,142,63,${pulse})`;
    c.fillRect(0, 100, W, 650);
  }
  if (g.mission === 2) {
    c.fillStyle = "#cedbaa09";
    for (let i = 0; i < 8; i++) {
      const x = i * 180 - g.camera * 0.1 + Math.sin(g.time * 0.4 + i) * 20;
      poly(
        c,
        [
          [x, 90],
          [x + 45, 90],
          [x + 230, 740],
          [x + 120, 740],
        ],
        "#f1deb307",
      );
    }
  }
  for (const pit of g.hazards) {
    const x = pit.x - g.camera,
      y = pit.y,
      w = pit.w / 2,
      d = pit.d / 2;
    poly(
      c,
      [
        [x - w, y - d],
        [x + w, y - d],
        [x + w + 10, y + d],
        [x - w - 10, y + d],
      ],
      "#101b22",
      "#8b8b75",
    );
    poly(
      c,
      [
        [x - w + 5, y - d + 5],
        [x + w - 5, y - d + 5],
        [x + w - 15, y + d - 8],
        [x - w + 15, y + d - 8],
      ],
      g.mission === 2 ? "#183e49" : "#050c15",
    );
    line(
      c,
      x - w - 6,
      y - d - 3,
      x + w + 6,
      y - d - 3,
      g.mission === 1 ? "#d9ae55" : "#9d9e82",
      5,
    );
    for (let k = 0; k < 6; k++)
      line(
        c,
        x - w + k * 28,
        y - d - 5,
        x - w + k * 28 + 10,
        y - d + 3,
        "#4a4b3d",
        3,
      );
  }
  if (["rescue", "won"].includes(g.state) && g.mission === 3) {
    const x = MISSIONS[3].length - 180 - g.camera,
      t = clamp(g.stateTime / 1.5, 0, 1);
    rect(c, x - 70 * t, 335, 140 * t, 222, 4, "#0b1016");
    const glow = c.createRadialGradient(x, 490, 10, x, 490, 150);
    glow.addColorStop(0, "#f2c57720");
    glow.addColorStop(1, "#f2c57700");
    c.fillStyle = glow;
    c.fillRect(x - 160, 330, 320, 320);
  }
}
export function pose(a) {
  if (a.fallPit) return 7;
  if (a.health <= 0 || a.dead || a.down > 0) return 9;
  if (a.stun > 0 || a.grabbedBy !== null) return 8;
  const m = a.action;
  if (m) {
    const t = m.age / m.duration;
    if (m.kind === "gun") return t < 0.5 ? 5 : 6;
    if (m.kind === "elbow") return 3;
    if (m.kind === "knee") return 5;
    if (m.kind === "throw") return t < 0.35 ? 3 : 4;
    if (m.kind === "kick" || m.kind === "jumpkick") return t < 0.27 ? 5 : 6;
    return t < 0.32 ? 3 : 4;
  }
  if (a.grab !== null || a.carry !== null) return 3;
  if (a.h > 5) return 7;
  if (a.moving) return [1, 2][Math.floor(a.walk * 7) % 2];
  return 0;
}
function sheet(a) {
  if (a.kind === "jimmy") return { name: "companions", row: 0, height: 174 };
  if (a.kind === "willy") return { name: "companions", row: 1, height: 188 };
  if (a.kind === "marian") return { name: "companions", row: 2, height: 166 };
  return {
    name: "fighters",
    row:
      a.kind === "linda"
        ? 2
        : a.kind === "brute"
          ? 3
          : ["billy", "jeff"].includes(a.kind)
            ? 0
            : 1,
    height: a.kind === "brute" ? 220 : a.kind === "linda" ? 170 : 174,
  };
}
export function visualFrame(a) {
  const hero = ["billy", "jimmy"].includes(a.kind),
    carry = hero && a.carry != null;
  if (
    hero &&
    !a.fallPit &&
    a.health > 0 &&
    !a.down &&
    !a.stun &&
    (a.h < 5 || carry) &&
    (!a.action || carry)
  ) {
    if (!carry) {
      const s = sheet(a),
        data = ATLAS[s.name];
      return {
        ...s,
        base: data.frames[s.row][0].h,
        frame: data.frames[s.row][0],
        rig: true,
      };
    }
    if (carry) {
      const row = (a.kind === "jimmy" ? 1 : 0) + (carry ? 2 : 0),
        frame = 0;
      return {
        name: "motion",
        row,
        height: 174,
        base: 174,
        rig: a.h < 5,
        frame: MOTION.frames[row][frame],
      };
    }
  }
  const s = sheet(a),
    data = ATLAS[s.name];
  return {
    ...s,
    base: data.frames[s.row][0].h,
    frame: data.frames[s.row][pose(a)],
  };
}
export function drawFighter(c, a, g) {
  if (a.eliminated || (a.fallPit && a.falling <= 0)) return;
  const s = visualFrame(a),
    image = assets[s.name];
  if (!image) return;
  const frame = pose(a),
    f = s.frame,
    base = s.base,
    depth = 0.94 + ((a.y - YMIN) / (YMAX - YMIN)) * 0.1,
    scale = (s.height / base) * depth,
    x = a.x - g.camera,
    y = a.y - a.h;
  c.save();
  if (a.dead) c.globalAlpha = clamp((2.4 - a.deathAge) / 0.7, 0, 1);
  else if (a.invuln > 0 && a.health > 0 && Math.sin(g.time * 28) < 0)
    c.globalAlpha = 0.55;
  if (a.fallPit) {
    c.beginPath();
    const pit = a.fallPit,
      px = pit.x - g.camera,
      far = pit.y - pit.d / 2,
      near = pit.y + pit.d / 2;
    c.rect(0, 0, W, far);
    c.moveTo(px - pit.w / 2, far);
    c.lineTo(px + pit.w / 2, far);
    c.lineTo(px + pit.w / 2 + 10, near);
    c.lineTo(px - pit.w / 2 - 10, near);
    c.closePath();
    c.clip();
    const t = 1 - a.falling;
    c.translate(x, y + t * t * 330);
    c.scale(1 - t * 0.22, 1 - t * 0.22);
    c.translate(-x, -y);
  }
  c.translate(x, y);
  c.scale(a.dir, 1);
  if (a.thrownBy !== undefined && a.h > 10)
    c.rotate(Math.sin(a.age * 8) * 0.65);
  if (!s.rig && frame === 0)
    c.scale(1, 1 + Math.sin(g.time * 2 + a.id) * 0.008);
  if (a.weapon && a.health > 0 && !a.fallPit) {
    const hx = (f.hx - f.ax) * scale,
      hy = (f.hy - f.ay) * scale;
    const active = a.action && ["bat", "whip"].includes(a.action.kind);
    c.save();
    c.translate(hx, hy);
    if (a.weapon.kind === "bat") {
      c.rotate(active ? (frame === 3 ? -2.1 : 0.12) : -1.05);
      const wood = c.createLinearGradient(0, -7, 0, 7);
      wood.addColorStop(0, "#d8b47a");
      wood.addColorStop(0.4, "#b2854d");
      wood.addColorStop(1, "#694526");
      c.fillStyle = wood;
      c.beginPath();
      c.moveTo(8, -2);
      c.bezierCurveTo(30, -2, 41, -7, 66, -7);
      c.bezierCurveTo(79, -7, 79, 7, 66, 7);
      c.bezierCurveTo(41, 7, 30, 2, 8, 2);
      c.closePath();
      c.fill();
      line(c, -7, 0, 12, 0, "#493b31", 4);
      oval(c, -8, 0, 3, 4, "#624830");
      for (let wrap = -5; wrap < 12; wrap += 3)
        line(c, wrap, -2, wrap + 1, 2, "#b4a58b", 1);
    } else if (a.weapon.kind === "whip") {
      const angle = active ? (frame === 3 ? -2.1 : 0) : -0.8;
      const endX = Math.cos(angle) * 18,
        endY = Math.sin(angle) * 18;
      c.strokeStyle = "#b8a278";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(endX, endY);
      if (active && frame === 4) c.bezierCurveTo(48, -22, 82, 23, 118, 1);
      else
        c.bezierCurveTo(
          endX + 28,
          endY + 25,
          endX + 23,
          endY + 111,
          endX - 5,
          endY + 87,
        );
      c.stroke();
      line(
        c,
        -Math.cos(angle) * 6,
        -Math.sin(angle) * 6,
        endX,
        endY,
        "#5b3e2c",
        6,
      );
      line(
        c,
        Math.cos(angle) * 8,
        Math.sin(angle) * 8,
        endX,
        endY,
        "#a57b50",
        3,
      );
    } else if (a.weapon.kind === "knife") {
      poly(
        c,
        [
          [7, -2],
          [37, -5],
          [29, 4],
          [7, 3],
        ],
        "#dce7df",
        "#526977",
      );
      line(c, -8, 0, 8, 0, "#684c35", 5);
    }
    c.restore();
  }
  if (s.rig) {
    drawWalkingBody(
      c,
      image,
      f,
      scale,
      depth,
      (a.walk * 175) / depth,
      a.gaitBlend ?? (a.moving ? 1 : 0),
      a.carry != null,
    );
  } else {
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
  }
  if (a.carry != null && a.health > 0 && !a.fallPit) {
    const item = g.items.find((i) => i.id === a.carry);
    if (item) {
      const hx = (f.hx - f.ax) * scale,
        hy = (f.hy - f.ay) * scale;
      c.save();
      c.translate(hx - 8, hy + 30);
      drawItem(c, { ...item, x: 0, y: 0, h: 0 }, { camera: 0 });
      c.restore();
      // Forearms/palms overlap the lower rim, visibly supporting the weight.
      const pw = 46,
        ph = 22,
        px = f.hx - 34,
        py = f.hy - 11;
      c.drawImage(
        image,
        f.x + px,
        f.y + py,
        pw,
        ph,
        (px - f.ax) * scale,
        (py - f.ay) * scale,
        pw * scale,
        ph * scale,
      );
    }
  }
  c.restore();
  if (!a.dead && a.stun > 0 && a.health > 0) {
    c.strokeStyle = "#f8d797";
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(x, a.y - s.height - 12 - a.h, 19, 5, g.time * 5, 0, TAU);
    c.stroke();
  }
  if (g.enemies.includes(a) && a.health > 0 && a.invuln > 0) {
    rect(c, x - 30, a.y - s.height - 22 - a.h, 60, 5, 2, "#171e25");
    rect(
      c,
      x - 30,
      a.y - s.height - 22 - a.h,
      (60 * a.health) / a.maxHealth,
      5,
      2,
      "#e5bd78",
    );
  }
}
export function drawItem(c, item, g) {
  const x = item.x - g.camera,
    y = item.y - item.h;
  if (item.kind === "food") {
    oval(c, x, y, 24, 10, "#f2e1b2");
    poly(
      c,
      [
        [x - 17, y - 4],
        [x + 12, y - 5],
        [x + 19, y + 2],
        [x - 14, y + 5],
      ],
      "#cd8f4d",
    );
    line(c, x - 13, y - 3, x + 10, y - 4, "#e7c98c", 3);
    return;
  }
  if (item.kind === "bat") {
    c.save();
    c.translate(x, y - 8);
    c.rotate(-0.22);
    line(c, -33, 0, 31, 0, "#654735", 11);
    line(c, -32, -2, 30, -2, "#bd8a55", 6);
    line(c, -38, 0, -23, 0, "#d2c29c", 5);
    c.restore();
    return;
  }
  if (item.kind === "knife") {
    poly(
      c,
      [
        [x - 7, y - 7],
        [x + 33, y - 5],
        [x + 13, y + 2],
        [x - 7, y + 1],
      ],
      "#c6d9d9",
      "#506675",
    );
    line(c, x - 23, y - 3, x - 8, y - 3, "#574039", 7);
    return;
  }
  if (item.kind === "whip") {
    c.strokeStyle = "#b19b75";
    c.lineWidth = 3;
    c.beginPath();
    c.ellipse(x, y - 8, 24, 11, 0, 0, TAU);
    c.stroke();
    line(c, x - 22, y - 5, x - 36, y - 21, "#5c4131", 5);
    return;
  }
  if (item.kind === "rock") {
    poly(
      c,
      [
        [x - 32, y - 3],
        [x - 36, y - 35],
        [x - 12, y - 57],
        [x + 24, y - 48],
        [x + 38, y - 18],
        [x + 24, y + 3],
      ],
      "#7f8b80",
      "#b3b7a0",
    );
    poly(
      c,
      [
        [x - 12, y - 57],
        [x + 24, y - 48],
        [x + 6, y - 21],
        [x - 25, y - 25],
      ],
      "#a0aa96",
    );
    return;
  }
  if (item.kind === "crate") {
    poly(
      c,
      [
        [x - 33, y - 6],
        [x - 33, y - 64],
        [x + 24, y - 72],
        [x + 37, y - 58],
        [x + 37, y],
        [x - 20, y + 6],
      ],
      "#765337",
      "#c09b61",
    );
    poly(
      c,
      [
        [x - 33, y - 64],
        [x + 24, y - 72],
        [x + 37, y - 58],
        [x - 20, y - 50],
      ],
      "#b28b56",
    );
    line(c, -26 + x, y - 51, 29 + x, y - 9, "#d2ae73", 7);
    line(c, -23 + x, y - 6, 25 + x, y - 49, "#c4a16a", 7);
    for (let i = 0; i < 4; i++)
      line(c, x - 24 + i * 15, y - 52, x - 24 + i * 15, y - 5, "#3f362e55");
    return;
  }
  const fill = c.createLinearGradient(x - 30, y, x + 30, y);
  fill.addColorStop(0, "#263b40");
  fill.addColorStop(0.3, "#69807a");
  fill.addColorStop(0.65, "#435b58");
  fill.addColorStop(1, "#223336");
  rect(c, x - 30, y - 67, 60, 66, 6, fill);
  oval(c, x, y - 65, 30, 9, "#829187");
  oval(c, x, y - 65, 23, 5, "#3d5451");
  for (const yy of [-52, -16]) {
    rect(c, x - 31, y + yy, 62, 6, 2, "#9b9e83");
    line(c, x - 25, y + yy + 3, x + 24, y + yy + 3, "#c9c2a470");
  }
  line(c, x - 21, y - 40, x - 21, y - 26, "#92a18c66", 2);
}
function projectile(c, s, g) {
  if (s.delay > 0) return;
  const x = s.x - g.camera,
    y = s.y - s.h;
  oval(c, x, s.y + 4, 12, 4, "#0a11152d");
  if (s.kind === "bullet") {
    line(c, x - s.vx * 0.024, y, x, y, "#ffdb8b55", 7);
    line(c, x - s.vx * 0.024, y, x, y, "#fff3b8", 2);
  } else {
    c.save();
    c.translate(x, y);
    c.rotate(g.time * 12);
    poly(
      c,
      [
        [-18, -2],
        [22, -3],
        [12, 4],
        [-18, 3],
      ],
      "#e1e7dc",
      "#41565b",
    );
    rect(c, -28, -3, 11, 6, 1, "#5c4036");
    c.restore();
  }
}
function hud(c, g, best) {
  c.fillStyle = "#101a27f2";
  c.fillRect(0, 0, W, 88);
  line(c, 0, 88, W, 88, "#e0b97850");
  for (let i = 0; i < 2; i++) {
    const p = g.players[i],
      x = i ? W - 290 : 28,
      color = i ? "#e49a8b" : "#9fcce1";
    if (!p) {
      text(c, "2P CO-OP AVAILABLE", W - 28, 34, 13, "#8a9fa7", "right");
      text(
        c,
        "Choose two players before starting",
        W - 28,
        58,
        11,
        "#7d9197",
        "right",
      );
      continue;
    }
    text(c, i ? "JIMMY" : "BILLY", x, 26, 13, color);
    text(
      c,
      String(p.score).padStart(6, "0"),
      x + 222,
      27,
      15,
      "#f4e3b8",
      "right",
    );
    for (let k = 0; k < 12; k++)
      rect(
        c,
        x + k * 18,
        38,
        15,
        13,
        2,
        k < Math.ceil((p.health / 100) * 12)
          ? p.health < 25
            ? "#dc8b75"
            : "#e3ca7c"
          : "#34414b",
      );
    text(c, `LIVES ${Math.max(0, p.lives)}`, x, 72, 10, color);
    text(
      c,
      p.eliminated
        ? "OUT"
        : p.weapon
          ? p.weapon.kind.toUpperCase() + " " + p.weapon.uses
          : p.carry !== null
            ? "CARRYING"
            : "BARE HANDS",
      x + 222,
      72,
      10,
      "#b3bdb4",
      "right",
    );
  }
  text(c, "DOUBLE DRAGON", W / 2, 27, 18, "#edc778", "center");
  text(
    c,
    `TIME ${Math.ceil(g.missionTime)}`,
    W / 2,
    53,
    14,
    g.missionTime < 30 ? "#ed8e7b" : "#dce3c7",
    "center",
  );
  text(c, `BEST ${best.toLocaleString()}`, W / 2, 73, 10, "#9fb4b6", "center");
  c.fillStyle = "#101a27ee";
  c.fillRect(0, H - 54, W, 54);
  line(c, 0, H - 54, W, H - 54, "#e0b97830");
  text(
    c,
    `MISSION ${g.mission + 1} / 4 · ${MISSIONS[g.mission].name.toUpperCase()}`,
    27,
    H - 22,
    13,
    "#c7d5c8",
  );
  text(
    c,
    `${g.score.toLocaleString()} PTS`,
    W - 28,
    H - 22,
    16,
    "#e8cb87",
    "right",
  );
  const focus =
    g.enemies.find((e) => e.id === g.focusEnemy && !e.dead) ||
    g.enemies.find((e) => e.boss && !e.dead);
  if (focus) {
    const label =
      focus.kind === "brute"
        ? "ABOBO"
        : focus.kind === "jeff"
          ? "JEFF"
          : focus.kind === "willy"
            ? "WILLY"
            : focus.kind === "linda"
              ? "LINDA"
              : "WILLIAMS";
    rect(c, 434, 106, 332, 37, 6, "#111e29d9");
    text(c, label, 445, 121, 10, "#e9c291");
    rect(c, 445, 128, 310, 6, 2, "#4b4241");
    rect(c, 445, 128, (310 * focus.health) / focus.maxHealth, 6, 2, "#dc9a77");
  }
  if (g.noticeTime > 0) {
    const width = Math.min(800, g.notice.length * 8 + 44),
      y = focus ? 157 : 112;
    rect(c, (W - width) / 2, y, width, 35, 5, "#17232ddd");
    text(c, g.notice, W / 2, y + 23, 13, "#f3dba4", "center");
  }
  if (g.state === "playing" && !g.activeWave && !g.duel && g.noticeTime <= 0) {
    text(c, "GO →", W - 65, 350, 28, "#eacb83", "right");
  }
  if (g.state === "playing" && g.players.every((p) => p.health <= 0))
    text(c, "GET READY", W / 2, 350, 27, "#f1d895", "center");
}
export function render(c, g, best = 0) {
  c.save();
  c.clearRect(0, 0, W, H);
  c.save();
  if (g.shake > 0)
    c.translate(
      Math.sin(g.time * 90) * g.shake * 5,
      Math.cos(g.time * 73) * g.shake * 3,
    );
  background(c, g);
  const actors = [...g.players, ...g.enemies];
  for (const a of actors) {
    if (a.eliminated || a.fallPit || (a.dead && a.deathAge > 2.4)) continue;
    oval(
      c,
      a.x - g.camera,
      a.y + 5,
      a.kind === "brute" ? 44 : 32,
      a.kind === "brute" ? 13 : 9,
      `rgba(10,19,25,${clamp(0.34 - a.h * 0.0012, 0.12, 0.34)})`,
    );
  }
  for (const it of g.items)
    if (!it.dead && it.carriedBy == null)
      oval(
        c,
        it.x - g.camera,
        it.y + 5,
        ["bat", "whip", "knife"].includes(it.kind) ? 25 : 34,
        7,
        "#111c264d",
      );
  const drawables = [
    ...actors.map((a) => ({ y: a.y, type: "actor", value: a })),
    ...g.items
      .filter((i) => !i.dead && i.carriedBy == null)
      .map((i) => ({
        y: i.y + (i.carriedBy != null ? 4 : -2),
        type: "item",
        value: i,
      })),
  ];
  drawables.sort((a, b) => a.y - b.y);
  for (const e of drawables)
    e.type === "actor" ? drawFighter(c, e.value, g) : drawItem(c, e.value, g);
  for (const s of g.projectiles) projectile(c, s, g);
  for (const p of g.particles) {
    c.globalAlpha = clamp(p.life * 2, 0, 1);
    c.save();
    c.translate(p.x - g.camera, p.y - p.h);
    c.rotate(p.life * 13);
    c.fillStyle = p.color;
    c.fillRect(-p.r / 2, -p.r / 2, p.r, p.r * 0.55);
    c.restore();
  }
  c.globalAlpha = 1;
  for (const t of g.texts) {
    c.globalAlpha = Math.min(1, t.life * 2);
    text(c, t.text, t.x - g.camera, t.y - t.h, 19, t.color, "center");
  }
  c.globalAlpha = 1;
  if (g.state === "rescue" || g.rescued) {
    const t = clamp((g.stateTime - 1) / 3, 0, 1);
    drawFighter(
      c,
      {
        id: 99,
        kind: "marian",
        grabbedBy: null,
        invuln: 0,
        x: MISSIONS[3].length - 150 - t * 230,
        y: 630,
        h: 0,
        dir: -1,
        health: 100,
        moving: t < 1,
        walk: g.time,
        action: t >= 1 ? { kind: "wave", age: 0, duration: 1 } : null,
        carry: null,
        grab: null,
      },
      g,
    );
  }
  if (g.state === "stageclear") {
    c.fillStyle = "#16222a44";
    c.fillRect(0, 0, W, H);
    text(c, "MISSION CLEAR", W / 2, 340, 46, "#f0d391", "center");
  }
  c.restore();
  hud(c, g, best);
  c.restore();
}
