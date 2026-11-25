// Canvas renderer and animator for the Mahjong board.
import { TILE_W, TILE_H, DEPTH, RADIUS, SPRITE_PAD, SHADOW_PAD, tileSprite, shadowSprite } from "./tiles.mjs";
import { FACES } from "./engine.mjs";

const GAP = 1.2, LAYER = DEPTH;
const STEP_X = (TILE_W + GAP) / 2, STEP_Y = (TILE_H + GAP) / 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOutCubic = (t) => 1 - (1 - t) ** 3;
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOutBack = (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export const tileOrigin = (p) => ({ x: p.hx * STEP_X - p.z * LAYER, y: p.hy * STEP_Y - p.z * LAYER });

function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

export class Board {
  constructor(canvas) {
    this.canvas = canvas;
    this.ratio = canvas.height / canvas.width;
    this.ctx = canvas.getContext("2d");
    this.game = null;
    this.sprites = new Map();
    this.spriteScale = 0;
    this.anim = [];
    this.ghosts = [];
    this.particles = [];
    this.confetti = [];
    this.hintPair = null;
    this.hintUntil = 0;
    this.hover = -1;
    this.highlightFree = true;
    this.active = true;
    this.free = new Set();
    this.dirty = true;
    this.fontsReady = false;
    this.create = (w, h) => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      return c;
    };
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
    const loop = (t) => {
      this.frame(t);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  setGame(game) {
    this.game = game;
    this.order = [...game.positions].sort((a, b) => a.z - b.z || a.hx + a.hy - (b.hx + b.hy) || a.hx - b.hx);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of game.positions) {
      const { x, y } = tileOrigin(p);
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + TILE_W + DEPTH);
      maxY = Math.max(maxY, y + TILE_H + DEPTH);
    }
    this.bounds = { minX, minY, w: maxX - minX, h: maxY - minY };
    this.anim = game.positions.map(() => ({ lift: 0, dim: 0, appear: null, shake: 0, flip: null }));
    this.ghosts = [];
    this.particles = [];
    this.confetti = [];
    this.hintPair = null;
    this.hover = -1;
    this.layoutView();
    this.refresh();
  }

  // Recompute which tiles are free after any change to the game.
  refresh() {
    this.free = new Set(this.game ? this.game.freeTiles() : []);
    for (const i of this.hintPair ?? []) if (!this.game.present[i]) this.hintPair = null;
    this.dirty = true;
  }

  resize() {
    const box = this.canvas.getBoundingClientRect();
    if (!box.width) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = Math.round(box.width * dpr);
    const h = Math.round(w * this.ratio);
    if (w !== this.canvas.width) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.dpr = dpr;
    this.background = null;
    this.layoutView();
    this.dirty = true;
  }

  layoutView() {
    if (!this.bounds) return;
    const W = this.canvas.width, H = this.canvas.height, pad = Math.min(W, H) * 0.05;
    this.scale = Math.min((W - pad * 2) / this.bounds.w, (H - pad * 2) / this.bounds.h);
    this.offsetX = (W - this.bounds.w * this.scale) / 2 - this.bounds.minX * this.scale;
    this.offsetY = (H - this.bounds.h * this.scale) / 2 - this.bounds.minY * this.scale;
    const spriteScale = Math.ceil(this.scale * 4) / 4;
    if (spriteScale !== this.spriteScale) {
      this.spriteScale = spriteScale;
      this.sprites.clear();
    }
  }

  rebuildSprites() {
    this.sprites.clear();
    this.fontsReady = true;
    this.dirty = true;
  }

  sprite(face) {
    let s = this.sprites.get(face);
    if (!s) {
      s = tileSprite(face, this.spriteScale, this.create);
      this.sprites.set(face, s);
    }
    return s;
  }
  shadow() {
    let s = this.sprites.get("shadow");
    if (!s) {
      s = shadowSprite(this.spriteScale, this.create);
      this.sprites.set("shadow", s);
    }
    return s;
  }
  warmSprites() {
    for (const f of FACES) this.sprite(f);
  }

  // Canvas pixel <-> board units.
  toBoard(clientX, clientY) {
    const box = this.canvas.getBoundingClientRect();
    const px = ((clientX - box.left) / box.width) * this.canvas.width;
    const py = ((clientY - box.top) / box.height) * this.canvas.height;
    return { x: (px - this.offsetX) / this.scale, y: (py - this.offsetY) / this.scale };
  }
  tileCenterClient(i) {
    const box = this.canvas.getBoundingClientRect(), { x, y } = tileOrigin(this.game.positions[i]);
    const px = (x + TILE_W / 2) * this.scale + this.offsetX, py = (y + TILE_H / 2) * this.scale + this.offsetY;
    return { x: box.left + (px / this.canvas.width) * box.width, y: box.top + (py / this.canvas.height) * box.height };
  }

  tileAt(clientX, clientY) {
    if (!this.game) return -1;
    const { x, y } = this.toBoard(clientX, clientY);
    for (let k = this.order.length - 1; k >= 0; k--) {
      const p = this.order[k];
      if (!this.game.present[p.index]) continue;
      const o = tileOrigin(p);
      if (x >= o.x && x < o.x + TILE_W + DEPTH * 0.6 && y >= o.y && y < o.y + TILE_H + DEPTH * 0.6) return p.index;
    }
    return -1;
  }

  // ---- Animations ---------------------------------------------------------
  deal(now = performance.now()) {
    const fast = reduceMotion();
    this.order.forEach((p, k) => {
      const a = this.anim[p.index];
      a.appear = fast ? null : { start: now + p.z * 170 + k * 6, dur: 520 };
      a.lift = 0;
      a.dim = 0;
    });
    this.dirty = true;
  }

  appear(indices, now = performance.now()) {
    if (reduceMotion()) return;
    indices.forEach((i, k) => (this.anim[i].appear = { start: now + k * 60, dur: 380, small: true }));
  }

  shake(i, now = performance.now()) {
    if (i >= 0) this.anim[i].shake = now;
  }

  flip(oldValues, now = performance.now()) {
    if (reduceMotion()) return;
    this.order.forEach((p, k) => {
      if (this.game.present[p.index]) this.anim[p.index].flip = { start: now + k * 4, dur: 520, from: oldValues[p.index] };
    });
  }

  showHint(pair, now = performance.now()) {
    this.hintPair = pair;
    this.hintUntil = now + 3200;
  }
  clearHint() {
    this.hintPair = null;
  }

  // Matched tiles rise, fly together and burst. Board state has already changed.
  match(a, b, now = performance.now()) {
    const pa = tileOrigin(this.game.positions[a]), pb = tileOrigin(this.game.positions[b]);
    const mid = { x: (pa.x + pb.x) / 2, y: Math.min(pa.y, pb.y) - 26 };
    const dur = reduceMotion() ? 1 : 560;
    for (const [i, p, side] of [[a, pa, -1], [b, pb, 1]]) {
      this.ghosts.push({
        face: this.game.values[i], from: p, lift: this.anim[i].lift,
        to: { x: mid.x + side * (TILE_W / 2 + 1), y: mid.y }, start: now, dur, side,
      });
    }
    setTimeout(() => this.burst(mid.x + TILE_W / 2, mid.y + TILE_H / 2), dur * 0.72);
  }

  burst(x, y) {
    if (reduceMotion()) return;
    const colors = ["#ffe08a", "#fff6d8", "#7fe0b0", "#ffd35c", "#ffffff"];
    for (let k = 0; k < 34; k++) {
      const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 190;
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50, life: 0, ttl: 0.5 + Math.random() * 0.5,
        size: 1.5 + Math.random() * 3, color: colors[k % colors.length], star: k % 3 === 0,
      });
    }
    this.flash = { x, y, start: performance.now() };
  }

  celebrate() {
    if (reduceMotion()) return;
    const W = this.canvas.width, colors = ["#e84a5f", "#f7c548", "#43b581", "#3d8fe0", "#ffffff", "#c46ae0"];
    for (let k = 0; k < 220; k++) {
      this.confetti.push({
        x: Math.random() * W, y: -Math.random() * this.canvas.height * 0.8 - 20,
        vx: (Math.random() - 0.5) * 80 * this.dpr, vy: (120 + Math.random() * 160) * this.dpr,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, w: (5 + Math.random() * 6) * this.dpr,
        h: (8 + Math.random() * 8) * this.dpr, color: colors[k % colors.length], sway: Math.random() * 6,
      });
    }
  }

  get busy() {
    return this.ghosts.length > 0;
  }

  // ---- Drawing ------------------------------------------------------------
  drawBackground() {
    const W = this.canvas.width, H = this.canvas.height;
    if (!this.background) {
      const bg = this.create(W, H), c = bg.getContext("2d");
      const g = c.createRadialGradient(W * 0.5, H * 0.42, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.75);
      g.addColorStop(0, "#22664f");
      g.addColorStop(0.55, "#164536");
      g.addColorStop(1, "#0a221b");
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      // Felt grain.
      const n = Math.round((W * H) / 900);
      for (let k = 0; k < n; k++) {
        c.fillStyle = k % 2 ? "rgba(255,255,255,0.025)" : "rgba(0,0,0,0.05)";
        c.fillRect(Math.random() * W, Math.random() * H, 1.5 * this.dpr, 1.5 * this.dpr);
      }
      this.background = bg;
    }
    this.ctx.drawImage(this.background, 0, 0);
  }

  frame(now) {
    if (!this.active) {
      this.last = now;
      return;
    }
    const c = this.ctx, game = this.game;
    const animating = this.ghosts.length || this.particles.length || this.confetti.length || this.flash ||
      (this.hintPair && now < this.hintUntil) || (game && game.selected >= 0) || this.tilesMoving();
    if (!animating && !this.dirty) return;
    this.dirty = false;
    const dt = Math.min(0.05, (now - (this.last ?? now)) / 1000);
    this.last = now;

    c.setTransform(1, 0, 0, 1, 0, 0);
    this.drawBackground();
    if (!game || !this.fontsReady) return;
    c.setTransform(this.scale, 0, 0, this.scale, this.offsetX, this.offsetY);

    const shadow = this.shadow(), s = this.spriteScale;
    for (const p of this.order) {
      const i = p.index, a = this.anim[i];
      if (!game.present[i]) continue;
      // Ease lift and dimming toward their targets.
      const k = 1 - Math.exp(-dt * 16);
      a.lift += (this.liftTarget(a, i) - a.lift) * k;
      a.dim += (this.dimTarget(i) - a.dim) * (1 - Math.exp(-dt * 8));
      let { x, y } = tileOrigin(p), alpha = 1, sx = 1, sy = 1, face = game.values[i];
      if (a.appear) {
        const t = (now - a.appear.start) / a.appear.dur;
        if (t < 0) continue;
        if (t >= 1) a.appear = null;
        else {
          const e = easeOutBack(clamp(t));
          y -= (1 - e) * (a.appear.small ? 30 : 70);
          alpha = clamp(t * 3);
          sx = sy = 1 + (1 - e) * 0.12;
        }
      }
      if (a.shake) {
        const t = (now - a.shake) / 360;
        if (t >= 1) a.shake = 0;
        else x += Math.sin(t * Math.PI * 7) * (1 - t) * 5;
      }
      if (a.flip) {
        const t = (now - a.flip.start) / a.flip.dur;
        if (t >= 1) a.flip = null;
        else if (t > 0) {
          sx = Math.max(0.02, Math.abs(Math.cos(t * Math.PI)));
          if (t < 0.5) face = a.flip.from;
          y -= Math.sin(t * Math.PI) * 10;
        }
      }
      x -= a.lift * 0.55;
      y -= a.lift;
      this.drawTile(c, face, x, y, { alpha, sx, sy, lift: a.lift, shadow, s });
      this.overlay(c, i, x, y, a, now, alpha, sx, sy);
    }

    // Flying pairs.
    for (const g of this.ghosts) {
      const t = clamp((now - g.start) / g.dur);
      const rise = easeOutCubic(clamp(t / 0.3)), fly = easeInOutCubic(clamp((t - 0.2) / 0.55));
      const x = g.from.x + (g.to.x - g.from.x) * fly - (g.lift + rise * 10) * 0.55;
      const y = g.from.y + (g.to.y - g.from.y) * fly - g.lift - rise * 12;
      const fade = clamp((t - 0.72) / 0.28);
      this.drawTile(c, g.face, x, y, {
        alpha: 1 - fade, sx: 1 - fade * 0.35, sy: 1 - fade * 0.35, lift: 14, shadow, s,
        tilt: g.side * -0.1 * Math.sin(fly * Math.PI), glow: fly,
      });
      g.done = t >= 1;
    }
    this.ghosts = this.ghosts.filter((g) => !g.done);

    if (this.flash) {
      const t = (now - this.flash.start) / 420;
      if (t >= 1) this.flash = null;
      else {
        const r = 20 + easeOutCubic(t) * 70;
        const g = c.createRadialGradient(this.flash.x, this.flash.y, 0, this.flash.x, this.flash.y, r);
        g.addColorStop(0, `rgba(255, 246, 210, ${0.75 * (1 - t)})`);
        g.addColorStop(1, "rgba(255, 246, 210, 0)");
        c.globalCompositeOperation = "lighter";
        c.fillStyle = g;
        c.fillRect(this.flash.x - r, this.flash.y - r, r * 2, r * 2);
        c.globalCompositeOperation = "source-over";
      }
    }

    // Sparkles.
    c.globalCompositeOperation = "lighter";
    for (const q of this.particles) {
      q.life += dt;
      q.vy += 260 * dt;
      q.vx *= 1 - dt * 1.5;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      const fade = 1 - q.life / q.ttl;
      if (fade <= 0) continue;
      c.globalAlpha = fade;
      c.fillStyle = q.color;
      if (q.star) {
        c.save();
        c.translate(q.x, q.y);
        c.rotate(q.life * 6);
        c.fillRect(-q.size * 1.6, -0.5, q.size * 3.2, 1);
        c.fillRect(-0.5, -q.size * 1.6, 1, q.size * 3.2);
        c.restore();
      } else {
        c.beginPath();
        c.arc(q.x, q.y, q.size * fade, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
    this.particles = this.particles.filter((q) => q.life < q.ttl);

    // Confetti, in canvas pixels.
    if (this.confetti.length) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      const H = this.canvas.height;
      for (const q of this.confetti) {
        q.x += (q.vx + Math.sin(now / 300 + q.sway) * 30 * this.dpr) * dt;
        q.y += q.vy * dt;
        q.rot += q.vr * dt;
        c.save();
        c.translate(q.x, q.y);
        c.rotate(q.rot);
        c.scale(1, Math.cos(q.rot * 1.7));
        c.fillStyle = q.color;
        c.fillRect(-q.w / 2, -q.h / 2, q.w, q.h);
        c.restore();
      }
      this.confetti = this.confetti.filter((q) => q.y < H + 40);
    }
  }

  tilesMoving() {
    for (let i = 0; i < this.anim.length; i++) {
      const a = this.anim[i];
      if (a.appear || a.flip || a.shake) return true;
      if (Math.abs(a.lift - this.liftTarget(a, i)) > 0.05 || Math.abs(a.dim - this.dimTarget(i)) > 0.01) return true;
    }
    return false;
  }

  liftTarget(a, i) {
    if (!this.game || i < 0) return 0;
    if (this.game.selected === i) return 7;
    if (this.hover === i && this.free.has(i)) return 3;
    return 0;
  }
  dimTarget(i) {
    return this.highlightFree && this.game && !this.free.has(i) ? 1 : 0;
  }

  drawTile(c, face, x, y, { alpha = 1, sx = 1, sy = 1, lift = 0, shadow, s, tilt = 0, glow = 0 }) {
    const cx = x + TILE_W / 2, cy = y + TILE_H / 2;
    c.save();
    c.globalAlpha = alpha;
    c.translate(cx, cy);
    if (tilt) c.rotate(tilt);
    c.scale(sx, sy);
    // The shadow stays on the table as the tile lifts.
    c.globalAlpha = alpha * (0.85 - Math.min(lift, 14) * 0.025);
    c.drawImage(shadow, -TILE_W / 2 - SHADOW_PAD + lift * 0.55, -TILE_H / 2 - SHADOW_PAD + lift, shadow.width / s, shadow.height / s);
    c.globalAlpha = alpha;
    if (glow) {
      c.shadowColor = `rgba(255, 220, 120, ${0.8 * glow})`;
      c.shadowBlur = 18 * glow * this.scale;
    }
    const sprite = this.sprite(face);
    c.drawImage(sprite, -TILE_W / 2 - SPRITE_PAD, -TILE_H / 2 - SPRITE_PAD, sprite.width / s, sprite.height / s);
    c.restore();
  }

  overlay(c, i, x, y, a, now, alpha, sx, sy) {
    const selected = this.game.selected === i;
    const hinted = this.hintPair?.includes(i) && now < this.hintUntil;
    const hovered = this.hover === i && this.free.has(i);
    if (!a.dim && !selected && !hinted && !hovered) return;
    c.save();
    c.globalAlpha = alpha;
    c.translate(x + TILE_W / 2, y + TILE_H / 2);
    c.scale(sx, sy);
    const fx = -TILE_W / 2, fy = -TILE_H / 2;
    if (a.dim > 0.01) {
      c.fillStyle = `rgba(16, 32, 28, ${0.22 * a.dim})`;
      rr(c, fx, fy, TILE_W + DEPTH, TILE_H + DEPTH, RADIUS);
      c.fill();
    }
    if (hovered && !selected) {
      c.fillStyle = "rgba(255, 255, 255, 0.14)";
      rr(c, fx, fy, TILE_W, TILE_H, RADIUS);
      c.fill();
    }
    if (selected || hinted) {
      const pulse = 0.5 + 0.5 * Math.sin(now / (hinted ? 160 : 260));
      const color = selected ? "255, 200, 70" : "90, 220, 255";
      c.shadowColor = `rgba(${color}, ${0.6 + pulse * 0.4})`;
      c.shadowBlur = (10 + pulse * 10) * this.scale;
      c.strokeStyle = `rgba(${color}, ${0.85 + pulse * 0.15})`;
      c.lineWidth = 2.6;
      rr(c, fx - 0.5, fy - 0.5, TILE_W + 1, TILE_H + 1, RADIUS + 0.5);
      c.stroke();
      c.shadowBlur = 0;
      c.fillStyle = `rgba(${color}, ${selected ? 0.12 : 0.1 + pulse * 0.1})`;
      rr(c, fx, fy, TILE_W, TILE_H, RADIUS);
      c.fill();
    }
    c.restore();
  }
}
