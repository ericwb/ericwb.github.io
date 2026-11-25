// Runs a four-player game on the table canvas: computer turns, your prompts,
// sounds, saving, and the end-of-hand and end-of-match panels.
import * as T from "./table-engine.mjs";
import { TableBoard } from "./table-board.mjs";
import { tileSprite, faceLabel } from "./tiles.mjs";
import { sfx } from "./sound.mjs";

const $ = (id) => document.getElementById(id);
const SAVE = "mahjong-table-save";
const CPU_DELAY = 720, CLAIM_DELAY = 520;
const LABEL = { pung: "Pung!", chow: "Chow!", kong: "Kong!", win: "Mahjong!" };

export class TableMode {
  constructor({ canvas, store, onScores }) {
    this.board = new TableBoard(canvas);
    this.store = store;
    this.onScores = onScores;
    this.state = null;
    this.timer = 0;
    this.seen = 0;
    this.speed = 1; // delay multiplier; automated checks turn it down

    canvas.addEventListener("pointerdown", (e) => this.pointer(e));
    canvas.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse" || !this.state) return;
      const id = this.myTurn() ? this.board.handTileAt(e.clientX, e.clientY) : -1;
      this.board.hover = id;
      canvas.style.cursor = id >= 0 ? "pointer" : "default";
    });
    canvas.addEventListener("pointerleave", () => (this.board.hover = -1));
    $("hand-next").addEventListener("click", () => this.nextHand());
    $("match-again").addEventListener("click", () => this.start({ rounds: this.state.rounds }));
  }

  get saved() {
    const s = this.store.get(SAVE);
    return s && !s.over && s.players ? s : null;
  }

  activate(on) {
    this.board.active = on;
    if (on) this.board.resize();
    else this.stop();
  }

  start({ rounds = 1 } = {}) {
    this.stop();
    this.state = T.newMatch({ rounds });
    this.seen = 0;
    this.board.setState(this.state);
    this.board.callouts = [];
    sfx.deal();
    this.hidePanels();
    this.after(true);
  }

  resume(saved = this.saved) {
    this.stop();
    this.state = saved;
    this.seen = saved.log.length;
    this.board.setState(saved, { instant: true });
    this.hidePanels();
    this.after(true);
  }

  stop() {
    clearTimeout(this.timer);
    this.timer = 0;
    this.prompt(null);
  }

  hidePanels() {
    $("hand-over").hidden = true;
    $("match-over").hidden = true;
  }

  save() {
    const s = this.state;
    if (!s) return;
    if (s.over) return this.store.set(SAVE, null);
    s.log = s.log.slice(-20);
    this.seen = s.log.length;
    this.store.set(SAVE, s);
  }

  myTurn() {
    const s = this.state;
    return s && s.phase === "discard" && s.turn === 0;
  }

  // Sounds and callouts for everything that happened since last time.
  announce() {
    const s = this.state;
    for (const e of s.log.slice(this.seen)) {
      if (e.type === "discard") sfx.select();
      if (e.type === "draw" && e.player === 0) sfx.deselect();
      if (e.type === "bonus") sfx.hint();
      if (["pung", "chow", "kong"].includes(e.type)) {
        this.board.callout(e.player, LABEL[e.type]);
        sfx.match();
      }
      if (e.type === "win") {
        this.board.callout(e.player, e.from === null ? "Self-drawn!" : LABEL.win);
        sfx.win();
        if (e.player === 0) this.store.set("mahjong-table-wins", (this.store.get("mahjong-table-wins", 0) || 0) + 1);
      }
    }
    this.seen = s.log.length;
  }

  after(first = false) {
    const s = this.state;
    this.announce();
    this.board.selected = -1;
    this.board.suggest = -1;
    this.save();
    this.onScores?.(s);
    this.prompt(null);
    clearTimeout(this.timer);
    if (s.phase === "discard") {
      if (s.turn === 0) return this.yourTurn();
      this.timer = setTimeout(() => this.cpuTurn(), (first ? 1200 : CPU_DELAY) * this.speed);
    } else if (s.phase === "claim") this.claims();
    else if (s.phase === "handover") this.timer = setTimeout(() => this.showHand(), 1400 * this.speed);
    else if (s.phase === "matchover") this.showMatch();
  }

  cpuTurn() {
    const s = this.state, p = s.turn, move = T.aiSelf(s, p);
    if (move?.type === "win") T.declareSelfWin(s, p);
    else if (move?.type === "kong") T.declareKong(s, p, move.face);
    else T.discard(s, p, T.aiDiscard(s, p));
    this.after();
  }

  yourTurn() {
    const opts = T.selfOptions(this.state, 0), buttons = [];
    if (opts.win) buttons.push({ label: "Mahjong!", gold: true, act: () => this.selfWin() });
    for (const k of opts.kongs) buttons.push({ label: `Kong ${faceLabel(k.face)}`, act: () => this.kong(k.face) });
    this.prompt(buttons.length ? buttons : null, "Your turn: pick a tile to discard.");
  }

  pointer(e) {
    if (!this.myTurn() || e.button > 0) return;
    const id = this.board.handTileAt(e.clientX, e.clientY);
    if (id < 0) return;
    e.preventDefault();
    if (this.board.selected === id) this.discard(id);
    else {
      this.board.selected = id;
      sfx.deselect();
      this.prompt(this.currentButtons, "Tap the tile again to discard it.");
    }
  }

  discard(id) {
    T.discard(this.state, 0, id);
    this.after();
  }
  selfWin() {
    T.declareSelfWin(this.state, 0);
    this.after();
  }
  kong(face) {
    T.declareKong(this.state, 0, face);
    this.after();
  }
  suggestDiscard() {
    if (!this.myTurn()) return;
    this.board.suggest = T.aiDiscard(this.state, 0);
    sfx.hint();
  }

  claims() {
    const s = this.state, decisions = {};
    for (let p = 1; p < 4; p++) {
      const o = T.claimOptions(s, p);
      if (o.win || o.pung || o.kong || o.chows.length) decisions[p] = T.aiClaim(s, p, o);
    }
    const mine = T.claimOptions(s, 0);
    const resolve = (mineDecision) => {
      if (mineDecision) decisions[0] = mineDecision;
      T.resolveClaims(s, decisions);
      this.after();
    };
    if (!(mine.win || mine.pung || mine.kong || mine.chows.length)) {
      this.timer = setTimeout(() => resolve(null), CLAIM_DELAY * this.speed);
      return;
    }
    const tile = faceLabel(s.lastDiscard.tile.face), who = s.players[s.lastDiscard.from].name, buttons = [];
    if (mine.win) buttons.push({ label: "Mahjong!", gold: true, act: () => resolve({ type: "win" }) });
    if (mine.kong) buttons.push({ label: "Kong", act: () => resolve({ type: "kong" }) });
    if (mine.pung) buttons.push({ label: "Pung", act: () => resolve({ type: "pung" }) });
    for (const faces of mine.chows) {
      const run = [...faces, s.lastDiscard.tile.face].map(T.typeOf).sort((a, b) => a - b).map((t) => (t % 9) + 1).join("-");
      buttons.push({ label: `Chow ${run}`, act: () => resolve({ type: "chow", faces }) });
    }
    buttons.push({ label: "Pass", ghost: true, act: () => resolve({ type: "pass" }) });
    this.prompt(buttons, `${who} discarded the ${tile}.`);
    sfx.hint();
  }

  prompt(buttons, text = "") {
    this.currentButtons = buttons;
    const bar = $("table-actions");
    bar.replaceChildren();
    $("table-message").textContent = text;
    if (!buttons) {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    for (const b of buttons) {
      const el = document.createElement("button");
      el.type = "button";
      el.textContent = b.label;
      el.className = b.gold ? "gold" : b.ghost ? "ghost" : "claim";
      el.addEventListener("click", () => {
        this.prompt(null);
        b.act();
      });
      bar.append(el);
    }
  }

  // ---- Panels ------------------------------------------------------------------------
  showHand() {
    const s = this.state, r = s.result;
    $("hand-title").textContent = r.draw ? "The wall ran out." : r.winner === 0 ? "Mahjong! You win the hand." : `${s.players[r.winner].name} wins the hand.`;
    $("hand-kicker").textContent = r.draw ? "DRAWN HAND" : r.selfDrawn ? "SELF-DRAWN WIN" : `WON ON ${s.players[r.from].name.toUpperCase()}'S DISCARD`;
    const list = $("hand-faan");
    list.replaceChildren();
    if (!r.draw) {
      for (const item of r.items) {
        const li = document.createElement("li");
        li.innerHTML = `<span></span><b></b>`;
        li.firstChild.textContent = item.name;
        li.lastChild.textContent = `${item.faan} faan`;
        list.append(li);
      }
      const total = document.createElement("li");
      total.className = "total";
      total.innerHTML = `<span>Total</span><b>${r.faan} faan · ${r.base} points</b>`;
      list.append(total);
    }
    list.hidden = r.draw;
    this.drawWinningHand(r.draw ? null : s.players[r.winner]);
    const rows = $("hand-scores");
    rows.replaceChildren();
    s.players.forEach((pl, p) => {
      const row = document.createElement("div"), pay = r.draw ? 0 : r.payments[p];
      row.className = pay > 0 ? "up" : pay < 0 ? "down" : "";
      row.innerHTML = `<span></span><b></b><strong></strong>`;
      row.children[0].textContent = pl.name;
      row.children[1].textContent = pay ? `${pay > 0 ? "+" : ""}${pay}` : "—";
      row.children[2].textContent = pl.score;
      rows.append(row);
    });
    $("hand-note").textContent = r.draw || r.winner === s.dealer ? `${s.players[s.dealer].name} stays dealer.` : "The deal passes to the right.";
    $("hand-over").hidden = false;
    $("hand-next").focus({ preventScroll: true });
  }

  drawWinningHand(pl) {
    const c = $("hand-tiles");
    c.hidden = !pl;
    if (!pl) return;
    const tiles = [...pl.melds.flatMap((m) => [...m.tiles, null]), ...pl.hand];
    const dpr = Math.min(2, devicePixelRatio || 1), tw = 34, th = 46, gap = 2, sep = 10;
    const width = tiles.reduce((w, t) => w + (t ? tw + gap : sep), 0);
    c.width = Math.ceil(width * dpr);
    c.height = Math.ceil((th + 8) * dpr);
    c.style.width = `${width}px`;
    const g = c.getContext("2d");
    g.scale(dpr, dpr);
    let x = 0;
    const create = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
    for (const t of tiles) {
      if (!t) {
        x += sep;
        continue;
      }
      const s = tw / 60, sprite = tileSprite(t.face, s * dpr, create);
      g.drawImage(sprite, x - 2 * s, -2 * s, sprite.width / dpr, sprite.height / dpr);
      x += tw + gap;
    }
  }

  nextHand() {
    $("hand-over").hidden = true;
    T.nextHand(this.state);
    this.board.setState(this.state);
    if (this.state.phase !== "matchover") sfx.deal();
    this.after(true);
  }

  showMatch() {
    const s = this.state, order = s.players.map((pl, p) => ({ ...pl, p })).sort((a, b) => b.score - a.score);
    const rank = order.findIndex((o) => o.p === 0) + 1;
    $("match-title").textContent = rank === 1 ? "You win the match!" : `You finished ${["", "first", "second", "third", "fourth"][rank]}.`;
    const rows = $("match-scores");
    rows.replaceChildren();
    order.forEach((pl, k) => {
      const row = document.createElement("div");
      row.className = pl.p === 0 ? "me" : "";
      row.innerHTML = `<span></span><b></b><strong></strong>`;
      row.children[0].textContent = `${k + 1}.`;
      row.children[1].textContent = pl.name;
      row.children[2].textContent = pl.score;
      rows.append(row);
    });
    if (rank === 1) this.store.set("mahjong-table-matches", (this.store.get("mahjong-table-matches", 0) || 0) + 1);
    this.save();
    $("match-over").hidden = false;
    $("match-again").focus({ preventScroll: true });
  }
}
