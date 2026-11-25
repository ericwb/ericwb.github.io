// Canvas view of the four-player table. Every tile has a target place worked out
// from the game state each frame and glides there, so draws, discards, claims and
// reveals animate without special cases.
import { TILE_W, TILE_H, DEPTH, RADIUS, SPRITE_PAD, tileSprite, backSprite } from "./tiles.mjs";
import { WIND_NAMES, seatWind } from "./table-engine.mjs";

export const VIEW_W = 1600, VIEW_H = 960;
const HAND = 1.25, MELD = 0.74, POND = 0.85, OPP = 1.05, SIDE_MELD = 0.85, BONUS = 0.48;
const CENTER = { x: 650, y: 390, w: 300, h: 150 };
const WIND_CHARS = "東南西北";
const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

export class TableBoard {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.ratio = canvas.height / canvas.width;
    this.state = null;
    this.tiles = new Map(); // id -> { x, y, s, up, flip }
    this.sprites = new Map();
    this.spriteScale = 0;
    this.selected = -1;
    this.hover = -1;
    this.suggest = -1;
    this.callouts = [];
    this.active = false;
    this.create = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
    const loop = (t) => {
      if (this.active) this.frame(t);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  setState(state, { instant = false } = {}) {
    this.state = state;
    if (instant) this.tiles.clear();
    this.selected = -1;
    this.suggest = -1;
    this.layout();
    if (instant) for (const [id, t] of this.targets) this.tiles.set(id, { ...t, flip: 0 });
  }

  resize() {
    const box = this.canvas.getBoundingClientRect();
    if (!box.width) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = Math.round(box.width * dpr);
    if (w !== this.canvas.width) {
      this.canvas.width = w;
      this.canvas.height = Math.round(w * this.ratio);
    }
    this.scale = Math.min(this.canvas.width / VIEW_W, this.canvas.height / VIEW_H);
    this.offsetX = (this.canvas.width - VIEW_W * this.scale) / 2;
    this.offsetY = (this.canvas.height - VIEW_H * this.scale) / 2;
    const s = Math.ceil(this.scale * 4) / 4;
    if (s !== this.spriteScale) {
      this.spriteScale = s;
      this.sprites.clear();
    }
    this.background = null;
  }
  rebuildSprites() {
    this.sprites.clear();
  }

  sprite(face) {
    const key = face ?? "back";
    let s = this.sprites.get(key);
    if (!s) {
      s = face ? tileSprite(face, this.spriteScale, this.create) : backSprite(this.spriteScale, this.create);
      this.sprites.set(key, s);
    }
    return s;
  }

  // ---- Where every tile belongs ----------------------------------------------------
  layout() {
    const st = this.state, targets = new Map();
    if (!st) return (this.targets = targets);
    const put = (tile, x, y, s, up, extra = {}) => targets.set(tile.id, { x, y, s, up, face: tile.face, ...extra });
    const pitch = (s) => TILE_W * s + 2;

    // You, at the bottom.
    const me = st.players[0], hand = me.hand, drawn = st.turn === 0 && st.phase === "discard" ? st.lastDraw : null;
    const handTiles = drawn ? [...hand.filter((t) => t.id !== drawn.id), hand.find((t) => t.id === drawn.id)].filter(Boolean) : hand;
    const meldW = me.melds.reduce((w, m) => w + m.tiles.length * pitch(MELD) + 12, 0);
    const handW = handTiles.length * pitch(HAND) + (drawn ? 16 : 0);
    let x = 800 - (handW + (meldW ? meldW + 18 : 0)) / 2;
    const handY = 832;
    handTiles.forEach((t, k) => {
      const gap = drawn && k === handTiles.length - 1 ? 16 : 0;
      const lift = t.id === this.selected ? 16 : t.id === this.hover ? 6 : 0;
      put(t, x + gap, handY - lift, HAND, true, { mine: true, hit: { x: x + gap, y: handY - 16, w: TILE_W * HAND, h: TILE_H * HAND + 16 } });
      x += pitch(HAND);
    });
    x += (drawn ? 16 : 0) + 18;
    for (const m of me.melds) {
      m.tiles.forEach((t, k) => put(t, x + k * pitch(MELD), handY + TILE_H * (HAND - MELD), MELD, !m.concealed || k === 1 || k === 2));
      x += m.tiles.length * pitch(MELD) + 12;
    }
    me.bonus.forEach((t, k) => put(t, 40 + k * pitch(BONUS), 840, BONUS, true));

    // Opponents: right (1), top (2), left (3).
    const opp = (p, base) => {
      const pl = st.players[p], up = pl.revealed;
      pl.hand.forEach((t, k) => base.hand(t, k, up));
      pl.melds.forEach((m, mi) => m.tiles.forEach((t, k) => base.meld(t, mi, k, m.tiles.length, !m.concealed || k === 1 || k === 2 || up)));
      pl.bonus.forEach((t, k) => base.bonus(t, k));
    };
    // Across the table: exposed sets, then the hidden hand, centred as one row.
    const op = pitch(OPP), top = st.players[2];
    const setGap = 0.35, meldStart = [];
    let units = 0;
    for (const m of top.melds) {
      meldStart.push(units);
      units += m.tiles.length + setGap;
    }
    const topLeft = 800 - ((units + top.hand.length) * op + (units ? 10 : 0)) / 2;
    const topHand = topLeft + units * op + (units ? 10 : 0);
    opp(2, {
      hand: (t, k, up) => put(t, topHand + k * op, 20, OPP, up),
      meld: (t, mi, k, n, up) => put(t, topLeft + (meldStart[mi] + k) * op, 20, OPP, up),
      bonus: (t, k) => put(t, 1576 - (k + 1) * pitch(BONUS), 64, BONUS, true),
    });
    // Left and right: the hand stands in a column (overlapping while hidden), sets one per row beside it.
    const colW = TILE_W * OPP, sp = pitch(SIDE_MELD);
    const side = (x0, dir) => ({
      hand: (t, k, up) => put(t, x0, 200 + k * (up ? 38 : 32), OPP, up),
      meld: (t, mi, k, n, up) => {
        const y = 200 + mi * (TILE_H * SIDE_MELD + 7);
        const x = dir > 0 ? x0 + colW + 10 + k * sp : x0 - 10 - (n - k) * sp + 2;
        put(t, x, y, SIDE_MELD, up);
      },
      bonus: (t, k) => put(t, dir > 0 ? 160 + k * pitch(BONUS) : 1440 - (k + 1) * pitch(BONUS), 118, BONUS, true),
    });
    opp(1, side(1600 - 24 - colW, -1));
    opp(3, side(24, 1));

    // Discard ponds in front of each player: eight to a row above and below the
    // centre, four to a row in the columns beside it.
    const pp = pitch(POND), row = TILE_H * POND + 4;
    const ponds = [
      (k) => [800 - 4 * pp + (k % 8) * pp, 566 + Math.floor(k / 8) * row],
      (k) => [1024 + (k % 4) * pp, 300 + Math.floor(k / 4) * row],
      (k) => [800 - 4 * pp + (k % 8) * pp, 288 - Math.floor(k / 8) * row],
      (k) => [576 - 4 * pp + (k % 4) * pp, 300 + Math.floor(k / 4) * row],
    ];
    st.players.forEach((pl, p) => pl.discards.forEach((t, k) => put(t, ...ponds[p](k), POND, true, { pond: true })));
    this.targets = targets;
    return targets;
  }

  // ---- Input -----------------------------------------------------------------------
  toView(clientX, clientY) {
    const box = this.canvas.getBoundingClientRect();
    const px = ((clientX - box.left) / box.width) * this.canvas.width, py = ((clientY - box.top) / box.height) * this.canvas.height;
    return { x: (px - this.offsetX) / this.scale, y: (py - this.offsetY) / this.scale };
  }
  handTileAt(clientX, clientY) {
    this.layout();
    const { x, y } = this.toView(clientX, clientY);
    let found = -1;
    for (const [id, t] of this.targets ?? []) {
      if (!t.mine) continue;
      const h = t.hit;
      if (x >= h.x && x < h.x + h.w + 2 && y >= h.y && y < h.y + h.h + DEPTH) found = id;
    }
    return found;
  }
  tileCenterClient(id) {
    const t = this.layout().get(id), box = this.canvas.getBoundingClientRect();
    const vx = t.x + (TILE_W * t.s) / 2, vy = t.y + (TILE_H * t.s) / 2;
    return {
      x: box.left + ((vx * this.scale + this.offsetX) / this.canvas.width) * box.width,
      y: box.top + ((vy * this.scale + this.offsetY) / this.canvas.height) * box.height,
    };
  }

  callout(player, text) {
    const at = [[800, 760], [1260, 640], [800, 170], [340, 640]][player];
    this.callouts.push({ x: at[0], y: at[1], text, start: performance.now() });
  }

  // ---- Drawing ---------------------------------------------------------------------
  drawBackground() {
    const W = this.canvas.width, H = this.canvas.height;
    if (!this.background) {
      const bg = this.create(W, H), c = bg.getContext("2d");
      const g = c.createRadialGradient(W / 2, H * 0.48, 0, W / 2, H / 2, Math.max(W, H) * 0.7);
      g.addColorStop(0, "#22664f");
      g.addColorStop(0.6, "#164536");
      g.addColorStop(1, "#0a221b");
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      for (let k = 0; k < (W * H) / 900; k++) {
        c.fillStyle = k % 2 ? "rgba(255,255,255,0.025)" : "rgba(0,0,0,0.05)";
        c.fillRect(Math.random() * W, Math.random() * H, 1.5, 1.5);
      }
      this.background = bg;
    }
    this.ctx.drawImage(this.background, 0, 0);
  }

  frame(now) {
    const c = this.ctx, st = this.state;
    const dt = Math.min(0.05, (now - (this.last ?? now)) / 1000);
    this.last = now;
    c.setTransform(1, 0, 0, 1, 0, 0);
    this.drawBackground();
    if (!st) return;
    c.setTransform(this.scale, 0, 0, this.scale, this.offsetX, this.offsetY);
    this.layout();
    this.drawCenter(c, now);
    this.drawPlates(c, now);

    const k = reduceMotion() ? 1 : 1 - Math.exp(-dt * 13);
    const moving = [];
    for (const [id, t] of this.targets) {
      let d = this.tiles.get(id);
      if (!d) {
        // New tiles come from the wall in the middle of the table.
        d = { x: 800 - (TILE_W * t.s) / 2, y: 460 - (TILE_H * t.s) / 2, s: t.s * 0.8, up: t.up, flip: 0, alpha: 0 };
        this.tiles.set(id, d);
      }
      if (d.up !== t.up) {
        d.flip = reduceMotion() ? 0 : 1;
        d.up = t.up;
      }
      d.flip = Math.max(0, d.flip - dt * 4);
      d.x += (t.x - d.x) * k;
      d.y += (t.y - d.y) * k;
      d.s += (t.s - d.s) * k;
      d.alpha = Math.min(1, (d.alpha ?? 1) + dt * 5);
      const far = Math.abs(t.x - d.x) + Math.abs(t.y - d.y) > 3;
      if (far) moving.push([id, d, t]);
      else this.drawTile(c, id, d, t, now);
    }
    for (const id of [...this.tiles.keys()]) if (!this.targets.has(id)) this.tiles.delete(id);
    for (const [id, d, t] of moving) this.drawTile(c, id, d, t, now, true);
    this.drawCallouts(c, now);
  }

  drawTile(c, id, d, t, now, lifted = false) {
    const st = this.state, s = d.s, w = TILE_W * s, h = TILE_H * s;
    const flipScale = d.flip > 0 ? Math.abs(Math.cos(d.flip * Math.PI)) : 1;
    const showFace = d.flip > 0.5 ? !d.up : d.up;
    c.save();
    c.globalAlpha = d.alpha ?? 1;
    c.translate(d.x + w / 2, d.y + h / 2);
    c.scale(flipScale, 1);
    // Shadow.
    c.fillStyle = `rgba(0, 12, 8, ${lifted ? 0.35 : 0.42})`;
    rr(c, -w / 2 + (DEPTH + (lifted ? 6 : 2)) * s, -h / 2 + (DEPTH + (lifted ? 8 : 3)) * s, w, h, RADIUS * s);
    c.fill();
    const sprite = this.sprite(showFace ? t.face : null), k = this.spriteScale;
    c.drawImage(sprite, -w / 2 - SPRITE_PAD * s, -h / 2 - SPRITE_PAD * s, (sprite.width / k) * s, (sprite.height / k) * s);
    // Highlights: the discard on offer, a suggested discard, the winning tile.
    const offer = st.phase === "claim" && st.lastDiscard?.tile.id === id;
    const win = st.result?.winTile === id && st.result?.winner !== undefined;
    const suggest = this.suggest === id;
    if (offer || win || suggest || id === this.selected) {
      const pulse = 0.5 + 0.5 * Math.sin(now / 180);
      const color = win ? "255, 210, 90" : suggest ? "120, 230, 255" : offer ? "255, 140, 90" : "255, 210, 90";
      c.shadowColor = `rgba(${color}, ${0.7 + pulse * 0.3})`;
      c.shadowBlur = 14 * this.scale;
      c.strokeStyle = `rgba(${color}, 0.95)`;
      c.lineWidth = 2.5 / Math.max(0.6, s);
      rr(c, -w / 2 - 1, -h / 2 - 1, w + 2, h + 2, RADIUS * s + 1);
      c.stroke();
    }
    c.restore();
  }

  drawCenter(c, now) {
    const st = this.state, { x, y, w, h } = CENTER;
    c.save();
    c.fillStyle = "rgba(6, 26, 20, 0.55)";
    c.strokeStyle = "rgba(233, 210, 140, 0.35)";
    c.lineWidth = 1.5;
    rr(c, x, y, w, h, 18);
    c.fill();
    c.stroke();
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "#f0cf7a";
    c.font = `900 48px "Noto Serif TC", serif`;
    c.fillText(WIND_CHARS[st.prevailing], x + w / 2, y + 52);
    c.fillStyle = "#e7efe9";
    c.font = `700 15px "DM Sans", sans-serif`;
    c.fillText(`${WIND_NAMES[st.prevailing]} round · Hand ${st.handNumber}`, x + w / 2, y + 92);
    c.fillStyle = "#a7c2b5";
    c.font = `600 13px "DM Sans", sans-serif`;
    c.fillText(`${st.wall.length} tiles left in the wall`, x + w / 2, y + 113);
    // The wall shrinking, as a bar.
    c.fillStyle = "rgba(255,255,255,0.08)";
    rr(c, x + 50, y + 128, w - 100, 5, 2.5);
    c.fill();
    c.fillStyle = "#3fb683";
    rr(c, x + 50, y + 128, ((w - 100) * st.wall.length) / 144, 5, 2.5);
    c.fill();
    // Seat winds around the edge; the player to act glows.
    const spots = [[x + w / 2, y + h - 2], [x + w - 2, y + h / 2], [x + w / 2, y + 2], [x + 2, y + h / 2]];
    st.players.forEach((pl, p) => {
      const [sx, sy] = spots[p], active = st.turn === p && st.phase === "discard";
      c.fillStyle = active ? "#f0cf7a" : "#0e2e25";
      c.strokeStyle = "#f0cf7a99";
      c.beginPath();
      c.arc(sx, sy, 17, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = active ? "#1b2a22" : "#f0cf7a";
      c.font = `900 18px "Noto Serif TC", serif`;
      c.fillText(WIND_CHARS[seatWind(st, p)], sx, sy + 1);
    });
    c.restore();
  }

  drawPlates(c, now) {
    const st = this.state;
    const spots = [[40, 896, "left"], [1576, 120, "right"], [1576, 20, "right"], [24, 120, "left"]];
    st.players.forEach((pl, p) => {
      const [x, y, align] = spots[p], active = (st.turn === p && st.phase === "discard") || st.result?.winner === p;
      c.save();
      c.textAlign = align;
      c.textBaseline = "top";
      c.font = `800 17px "DM Sans", sans-serif`;
      c.fillStyle = active ? "#f0cf7a" : "#eef3ea";
      const dealer = st.dealer === p ? " · Dealer" : "";
      c.fillText(pl.name, x, y);
      c.font = `600 13px "DM Sans", sans-serif`;
      c.fillStyle = "#a7c2b5";
      c.fillText(`${WIND_NAMES[seatWind(st, p)]} seat${dealer} · ${pl.score > 0 ? "+" : ""}${pl.score}`, x, y + 21);
      c.restore();
    });
  }

  drawCallouts(c, now) {
    this.callouts = this.callouts.filter((k) => now - k.start < 1300);
    for (const k of this.callouts) {
      const t = (now - k.start) / 1300, pop = t < 0.15 ? 0.6 + (t / 0.15) * 0.5 : t < 0.25 ? 1.1 - ((t - 0.15) / 0.1) * 0.1 : 1;
      c.save();
      c.globalAlpha = t > 0.75 ? 1 - (t - 0.75) / 0.25 : 1;
      c.translate(k.x, k.y - t * 20);
      c.scale(pop, pop);
      c.font = `800 34px "Outfit", "DM Sans", sans-serif`;
      const w = c.measureText(k.text).width + 40;
      c.fillStyle = "rgba(240, 207, 122, 0.96)";
      c.shadowColor = "rgba(0,0,0,0.45)";
      c.shadowBlur = 16;
      rr(c, -w / 2, -28, w, 56, 28);
      c.fill();
      c.shadowBlur = 0;
      c.fillStyle = "#1b2a22";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(k.text, 0, 1);
      c.restore();
    }
  }
}
