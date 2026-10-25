import { W, H, GROUND } from "./model.mjs";
const palettes = [
  ["#112b48", "#b880a5", "#504f92", "#52d9c5"],
  ["#301c49", "#e5a88b", "#685083", "#cfda7c"],
  ["#102f3c", "#9ec5a5", "#326b78", "#fdaf87"],
];
function ellipse(c, x, y, rx, ry, color) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
}
function line(c, points, color, width = 2) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
}
export function ark(c, x, y, t, scale = 1) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  ellipse(c, 0, 31, 118, 20, "#59e5f714");
  const metal = c.createLinearGradient(0, -53, 0, 39);
  metal.addColorStop(0, "#edf3e2");
  metal.addColorStop(0.4, "#8daeba");
  metal.addColorStop(0.6, "#3e637f");
  metal.addColorStop(1, "#172c45");
  c.fillStyle = metal;
  c.beginPath();
  c.moveTo(-110, 9);
  c.lineTo(-77, -13);
  c.lineTo(-58, -14);
  c.lineTo(-47, -37);
  c.lineTo(48, -37);
  c.lineTo(61, -13);
  c.lineTo(79, -13);
  c.lineTo(110, 9);
  c.lineTo(75, 33);
  c.lineTo(-73, 33);
  c.closePath();
  c.fill();
  c.strokeStyle = "#b0e3e5";
  c.lineWidth = 2;
  c.stroke();
  ellipse(c, 0, -31, 41, 20, "#203c59");
  ellipse(c, 0, -34, 34, 11, "#80e3e1");
  line(
    c,
    [
      [-87, 13],
      [87, 13],
    ],
    "#162c40",
    5,
  );
  for (let i = -3; i <= 3; i++)
    ellipse(c, i * 22, 2, 4, 3, i % 2 ? "#ffd48b" : "#7df9e5");
  for (const x of [-62, 62]) {
    ellipse(c, x, 32, 15, 5, "#092638");
    ellipse(c, x, 36, 10, 5 + Math.sin(t * 18) * 2, "#72e8f6");
  }
  c.fillStyle = "#0c2139";
  c.fillRect(-24, 20, 48, 14);
  line(
    c,
    [
      [-18, 30],
      [18, 30],
    ],
    "#f4d8a0",
    2,
  );
  c.restore();
}
export function shuttle(c, x, y, t) {
  c.save();
  c.translate(x, y);
  ellipse(c, 0, 17, 24, 4, "#78efff44");
  c.fillStyle = "#d4e2dc";
  c.beginPath();
  c.moveTo(-31, 8);
  c.lineTo(-16, -9);
  c.lineTo(14, -9);
  c.lineTo(31, 8);
  c.lineTo(18, 15);
  c.lineTo(-18, 15);
  c.closePath();
  c.fill();
  ellipse(c, 0, -7, 15, 9, "#58cfdf");
  line(
    c,
    [
      [-26, 9],
      [26, 9],
    ],
    "#547b91",
    3,
  );
  ellipse(c, -16, 15, 4, 3 + Math.sin(t * 20), "#ffca81");
  ellipse(c, 16, 15, 4, 3 + Math.cos(t * 20), "#ffca81");
  c.restore();
}
function creature(c, b, g) {
  const col = b.id ? "#f5b987" : "#9aefbf";
  c.save();
  c.translate(b.x, b.y);
  let lift = b.state === "lifting",
    walk = Math.sin(g.time * 9 + b.id * 2);
  c.translate(0, lift ? 0 : Math.abs(walk) * -3);
  line(
    c,
    [
      [-9, 4],
      [-12 - walk * 4, 15],
    ],
    col,
    4,
  );
  line(
    c,
    [
      [9, 4],
      [12 + walk * 4, 15],
    ],
    col,
    4,
  );
  ellipse(c, 0, 0, 16, 13, col);
  ellipse(c, -8, -13, 6, 8, col);
  ellipse(c, 8, -13, 6, 8, col);
  ellipse(c, -7, -15, 2.5, 3, "#102d44");
  ellipse(c, 9, -15, 2.5, 3, "#102d44");
  line(
    c,
    [
      [-5, 2],
      [0, 5],
      [6, 2],
    ],
    "#29616c",
    2,
  );
  line(
    c,
    [
      [-14, -2],
      [-22, -8 - walk * 5],
    ],
    col,
    4,
  );
  line(
    c,
    [
      [14, -2],
      [22, -8 + walk * 5],
    ],
    col,
    4,
  );
  c.restore();
}
export function render(c, g, { hud = true } = {}) {
  const t = g.time,
    p = palettes[(g.level - 1) % 3],
    rescue =
      g.phase === "rescue" || (g.phase === "over" && g.endPhase === "rescue");
  c.save();
  let bg = c.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#040b1d");
  bg.addColorStop(1, rescue ? p[0] : "#18233f");
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);
  for (let i = 0; i < 145; i++) {
    let x = (i * 193.17) % W,
      y = (i * 73.39) % H,
      alpha = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(t * 0.8 + i));
    c.fillStyle = `rgba(203,227,255,${alpha})`;
    c.fillRect(x, y, i % 9 === 0 ? 2.5 : 1.2, i % 9 === 0 ? 2.5 : 1.2);
    if (g.phase === "warp")
      line(
        c,
        [
          [x, y],
          [
            x + (x - 600) * Math.min(1, g.phaseTime) * 0.3,
            y + (y - 360) * Math.min(1, g.phaseTime) * 0.3,
          ],
        ],
        "#9de9ff66",
        2,
      );
  }
  let planetGlow = c.createRadialGradient(980, 150, 10, 980, 150, 190);
  planetGlow.addColorStop(0, p[1] + "44");
  planetGlow.addColorStop(1, p[1] + "00");
  c.fillStyle = planetGlow;
  c.fillRect(780, 0, 420, 360);
  ellipse(c, 990, 155, 62, 62, p[1]);
  ellipse(c, 970, 142, 58, 60, "#15223a");
  if (rescue) {
    for (let layer = 0; layer < 3; layer++) {
      c.fillStyle = [p[2] + "66", p[2], p[0]][layer];
      c.beginPath();
      c.moveTo(0, H);
      for (let x = 0; x <= W; x += 20)
        c.lineTo(
          x,
          560 +
            layer * 42 -
            Math.sin(x * 0.008 + layer * 3) * 48 -
            Math.sin(x * 0.023 + layer) * 20,
        );
      c.lineTo(W, H);
      c.fill();
    }
    c.fillStyle = "#182939";
    c.fillRect(0, GROUND, W, H - GROUND);
    line(
      c,
      [
        [0, GROUND],
        [W, GROUND],
      ],
      p[3],
      3,
    );
    for (let i = 0; i < 25; i++) {
      let x = i * 51 + 12;
      line(
        c,
        [
          [x, GROUND + 24 + (i % 4) * 18],
          [x + 23, GROUND + 24 + (i % 4) * 18],
        ],
        "#80b6ba22",
        2,
      );
    }
    for (let side = 0; side < 2; side++) {
      const x = side ? 1135 : 65,
        y = side ? 780 - (g.turretY || 390) : g.turretY || 390;
      line(
        c,
        [
          [x, 230],
          [x, GROUND],
        ],
        "#6c8e9b44",
        5,
      );
      c.fillStyle = "#45647b";
      c.fillRect(x - 20, y - 19, 40, 38);
      ellipse(c, x + (side ? -19 : 19), y, 8, 8, "#ffb19c");
      line(
        c,
        [
          [x - 14, y - 24],
          [x + 14, y - 24],
        ],
        "#ffbd9f",
        3,
      );
    }
    for (const m of g.meteors) {
      line(
        c,
        [
          [m.x - m.vx * 0.16, m.y],
          [m.x, m.y],
        ],
        "#ffac7166",
        12,
      );
      ellipse(c, m.x, m.y, 18, 15, "#bd9d87");
    }
    ark(c, 600, 140, t, 0.9);
    line(
      c,
      [
        [570, 186],
        [630, 186],
      ],
      "#8af6df",
      3,
    );
    if (!g.shuttle.docked) {
      const s = g.shuttle;
      if (s.beam) {
        let end = Math.min(GROUND, s.y + 280),
          grad = c.createLinearGradient(0, s.y, 0, end);
        grad.addColorStop(0, "#9affdf70");
        grad.addColorStop(1, "#9affdf08");
        c.fillStyle = grad;
        c.beginPath();
        c.moveTo(s.x - 12, s.y + 15);
        c.lineTo(s.x + 12, s.y + 15);
        c.lineTo(s.x + 36, end);
        c.lineTo(s.x - 36, end);
        c.closePath();
        c.fill();
        for (let i = 0; i < 5; i++) {
          let y = s.y + 20 + ((((i * 50 - t * 85) % 240) + 240) % 240);
          line(
            c,
            [
              [s.x - 26, y],
              [s.x + 26, y],
            ],
            "#a1ffe64a",
            1,
          );
        }
      }
      shuttle(c, s.x, s.y, t);
      for (let i = 0; i < s.cargo.length; i++)
        ellipse(c, s.x - 6 + i * 12, s.y + 5, 3, 3, "#a8ffba");
    }
    for (const b of g.creatures)
      if (!["cargo", "saved"].includes(b.state)) creature(c, b, g);
    for (const l of g.lasers) {
      c.shadowBlur = 12;
      c.shadowColor = "#ff987f";
      line(
        c,
        [
          [l.x, l.y],
          [l.x - Math.sign(l.vx) * 29, l.y],
        ],
        "#ffc6a6",
        4,
      );
      c.shadowBlur = 0;
    }
  } else {
    ark(c, 600, 360, t, 1.2);
    if (g.phase === "defense") {
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        line(
          c,
          [
            [600 + dx * 180, 360 + dy * 120],
            [600 + dx * 195, 360 + dy * 135],
          ],
          "#9ccfdc33",
          2,
        );
      }
      for (const m of g.meteors) {
        let x = m.drawX ?? m.x,
          y = m.drawY ?? m.y;
        c.save();
        c.translate(x, y);
        line(
          c,
          [
            [-m.vx * 0.23, -m.vy * 0.23],
            [0, 0],
          ],
          m.special ? "#df9aff55" : "#ffb56c55",
          15,
        );
        c.rotate(m.age * 1.2);
        c.fillStyle = m.special ? "#bca5cb" : "#b3a18e";
        c.beginPath();
        for (let i = 0; i < 9; i++) {
          let a = (i / 9) * Math.PI * 2,
            r = 17 + (i % 3) * 3;
          c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        c.closePath();
        c.fill();
        ellipse(c, -4, -4, 6, 5, "#584c65");
        ellipse(c, 9, 5, 3, 3, "#6f6675");
        c.restore();
      }
      for (const s of g.shots) {
        c.shadowBlur = 18;
        c.shadowColor = "#91f5ff";
        line(
          c,
          [
            [s.x, s.y],
            [s.x - s.vx * 0.035, s.y - s.vy * 0.035],
          ],
          "#b6ffff",
          5,
        );
        c.shadowBlur = 0;
      }
    }
  }
  for (const p of g.particles) {
    c.globalAlpha = Math.min(1, p.life * 2);
    ellipse(c, p.x, p.y, 3, 3, p.color);
  }
  c.globalAlpha = 1;
  if (g.flash) {
    c.fillStyle = `rgba(255,138,93,${g.flash * 0.4})`;
    c.fillRect(0, 0, W, H);
  }
  if (hud) {
    c.fillStyle = "#080f26cc";
    c.fillRect(0, 0, W, 83);
    c.font = "600 14px sans-serif";
    c.fillStyle = "#9baec4";
    c.fillText("ENERGY", 32, 28);
    c.fillStyle = "#243750";
    c.fillRect(32, 40, 200, 10);
    c.fillStyle = g.fuel < 11 ? "#ff987f" : "#89edd6";
    c.fillRect(32, 40, (g.fuel / 40) * 200, 10);
    c.fillStyle = "#edf4ed";
    c.font = "600 25px sans-serif";
    c.fillText(String(g.score).padStart(6, "0"), W - 160, 45);
    c.font = "14px sans-serif";
    c.textAlign = "center";
    c.fillStyle = "#bbd1df";
    c.fillText(
      `SECTOR ${String(g.level).padStart(2, "0")}  /  ${g.rescued} RESCUED`,
      600,
      28,
    );
    c.fillStyle = g.warning ? "#ffb99c" : "#8de7d6";
    c.font = "600 18px sans-serif";
    c.fillText(
      g.phase === "defense"
        ? "METEOR DEFENSE"
        : g.phase === "warp"
          ? "SPECIES SECURED • NEXT PLANET"
          : g.phase === "over"
            ? "THE ARK HAS GONE SILENT"
            : g.warning
              ? "METEOR WARNING — RETURN TO ARK"
              : "SURFACE RESCUE",
      600,
      57,
    );
    c.textAlign = "left";
    if (rescue) {
      c.fillStyle = "#0a1427dd";
      c.fillRect(280, 705, 640, 38);
      c.textAlign = "center";
      c.font = "16px sans-serif";
      c.fillStyle = "#d5e9e7";
      c.fillText(
        g.shuttle.docked
          ? "↓ Launch shuttle · Hold Space to beam creatures aboard"
          : g.warning
            ? "↑ Return to the docking bay at the top center"
            : `Hold Space within beam range · Cargo ${g.shuttle.cargo.length}/2 · ↑ Dock at Ark`,
        600,
        730,
      );
      c.textAlign = "left";
    }
  }
  c.restore();
}
