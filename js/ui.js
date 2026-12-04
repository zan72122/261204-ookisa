// がめんの ボタン るい（たな・わく・かんてん・ほし・かず）
import { ITEMS } from './items.js';
import { drawIcon } from './sprites.js';
import { drawFace } from './draw.js';
import { drawStarShape } from './fx.js';
import { roundRect } from './show.js';
import { clamp, lerp, ease, TAU, fmtNum } from './util.js';
import { isMuted } from './audio.js';

const FONT = '"Hiragino Maru Gothic ProN","Arial Rounded MT Bold","Varela Round","Nunito",system-ui,sans-serif';
const OUT = '#5a3d2b';

export class UI {
  constructor(g) {
    this.g = g;
    this.shelf = 1; this.shelfT = 1;
    this.t = 0;
    this.cb = 0;                 // かずの はずみ
    this.press = new Map();      // おした ボタンの はずみ
    this.hand = { on: false, x: 0, y: 0, press: 0, a: 0 };
    this.star = { yawn: 0, spin: 0, wake: 0 };
    this.slotPop = [0, 0];
    this.items = ITEMS.slice();
    this.layout();
  }

  layout() {
    const { vw, vh } = this.g;
    const n = this.items.length + 1;
    this.cols = vw > 900 ? 10 : 8;
    this.rows = Math.ceil(n / this.cols);
    this.cell = Math.min(108, (vw - 24) / this.cols, (vh * 0.5) / this.rows);
    this.shelfH = this.rows * this.cell + 26;
    this.shelfX = (vw - this.cols * this.cell) / 2;
    this.aspR = clamp(vh * 0.052, 34, 46);
    this.starR = clamp(vh * 0.066, 44, 58);
    this.starC = { x: vw - this.starR - 26, y: this.starR + 24 };
  }

  get shelfY() { return this.g.vh - this.shelfH * this.shelf; }
  cellRect(i) {
    const c0 = i % this.cols, r = Math.floor(i / this.cols);
    return { x: this.shelfX + c0 * this.cell, y: this.shelfY + 16 + r * this.cell, w: this.cell, h: this.cell };
  }
  itemCenter(id) {
    const i = this.items.findIndex((it) => it.id === id);
    const r = this.cellRect(i);
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  }
  slotPos(i) {
    const { vw, vh } = this.g;
    const r = clamp(vh * 0.11, 64, 96);
    return { x: vw / 2 + (i ? 1 : -1) * r * 1.35, y: clamp((vh - this.shelfH) * 0.5, r + 20, vh), r };
  }
  aspPos(i) {
    const { vh } = this.g;
    const r = this.aspR, gap = r * 2 + 12;
    const y0 = clamp(vh * 0.42, r * 4 + 70, vh) - gap * 1.5;
    return { x: r + 14, y: y0 + i * gap, r };
  }
  tabRect() {
    const { vw } = this.g;
    return { x: vw / 2 - 86, y: this.shelfY - 58, w: 172, h: 64 };
  }

  bumpCount(k) { this.cb = Math.max(this.cb, k || 1); }
  pressed(key) { this.press.set(key, 1); }

  // どこを さわった?
  hit(x, y) {
    const g = this.g;
    // ほし
    if (g.show && Math.hypot(x - this.starC.x, y - this.starC.y) < this.starR * 1.35) return { type: 'star' };
    // おと
    if (Math.hypot(x - 34, y - 34) < 30) return { type: 'sound' };
    // たな
    if (this.shelf > 0.6) {
      for (let i = 0; i <= this.items.length; i++) {
        const r = this.cellRect(i);
        if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) {
          return i < this.items.length ? { type: 'item', item: this.items[i], i } : { type: 'random', i };
        }
      }
      if (y > this.shelfY) return { type: 'none' };
    }
    const tb = this.tabRect();
    if ((g.show || this.shelf < 0.5) && x > tb.x - 10 && x < tb.x + tb.w + 10 && y > tb.y - 14 && y < tb.y + tb.h + 30) return { type: 'tab' };
    // かんてん
    if (g.show) {
      for (let i = 0; i < 4; i++) {
        const p = this.aspPos(i);
        if (Math.hypot(x - p.x, y - p.y) < p.r * 1.25) return { type: 'aspect', mode: 'hwav'[i] };
      }
    }
    return null;
  }

  update(dt) {
    this.t += dt;
    this.shelf = lerp(this.shelf, this.shelfT, 1 - Math.exp(-dt * 11));
    if (Math.abs(this.shelf - this.shelfT) < 0.002) this.shelf = this.shelfT;
    this.cb = Math.max(0, this.cb - dt * 5);
    for (const [k, v] of this.press) { const nv = v - dt * 4; if (nv <= 0) this.press.delete(k); else this.press.set(k, nv); }
    for (let i = 0; i < 2; i++) this.slotPop[i] = Math.max(0, this.slotPop[i] - dt * 3.5);
    const h = this.hand;
    h.a = lerp(h.a, h.on ? 1 : 0, 1 - Math.exp(-dt * 10));
    h.press = Math.max(0, h.press - dt * 3);
    this.star.spin = Math.max(0, this.star.spin - dt * 1.4);
  }

  pb(key) { // おした ときの はずみ
    const v = this.press.get(key);
    return v ? 1 + Math.sin(v * Math.PI) * 0.16 - v * 0.06 : 1;
  }

  draw(c) {
    const g = this.g, { vw, vh } = g;
    const show = g.show;
    // かんてん ボタン
    if (show) for (let i = 0; i < 4; i++) this.drawAspect(c, i, 'hwav'[i] === show.mode);
    // かず
    if (show && show.count > 0) this.drawCount(c, show);
    // ほし
    if (show) this.drawStar(c, show);
    // おと ボタン
    this.drawSound(c);
    // たなが ひらいている ときの うすい まく と わく
    if (this.shelf > 0.02) {
      if (show) { c.fillStyle = `rgba(255,255,255,${0.42 * this.shelf})`; c.fillRect(0, 0, vw, vh); }
      this.drawSlots(c);
    }
    this.drawTab(c);
    if (this.shelf > 0.01) this.drawShelf(c);
    this.drawHand(c);
  }

  drawShelf(c) {
    const g = this.g, { vw, vh } = g;
    const y = this.shelfY;
    c.save();
    c.fillStyle = '#fff6e0';
    c.strokeStyle = '#e2c48d'; c.lineWidth = 4;
    roundRect(c, 6, y, vw - 12, this.shelfH + 40, 26);
    c.fill(); c.stroke();
    const picks = g.picks;
    for (let i = 0; i <= this.items.length; i++) {
      const r = this.cellRect(i);
      const it = this.items[i];
      const key = 'i' + i;
      const sel = it && picks.includes(it);
      let s = this.pb(key) * (sel ? 1.06 + Math.sin(this.t * 8) * 0.03 : 1);
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2, w = (r.w - 10) * s;
      c.fillStyle = sel ? '#ffe27a' : '#ffffff';
      c.strokeStyle = sel ? '#ffb300' : '#ecd9b0';
      c.lineWidth = sel ? 4 : 2;
      roundRect(c, cx - w / 2, cy - w / 2, w, w, 18);
      c.fill(); c.stroke();
      if (it) drawIcon(c, it, cx, cy, w * (it.aw > it.ah * 2.2 ? 0.9 : 0.78), sel ? 'happy' : 'normal', sel ? Math.sin(this.t * 8) * 0.08 : 0, '', true);
      else this.drawGift(c, cx, cy, w * 0.3);
    }
    c.restore();
  }

  drawGift(c, x, y, s) {
    // おたのしみ（ランダム）
    c.save();
    c.translate(x, y); c.rotate(Math.sin(this.t * 3) * 0.08);
    c.lineWidth = 3; c.strokeStyle = OUT; c.lineJoin = 'round';
    c.fillStyle = '#ff8fb1'; roundRect(c, -s, -s * 0.5, s * 2, s * 1.5, 6); c.fill(); c.stroke();
    c.fillStyle = '#ffd166'; c.fillRect(-s * 0.2, -s * 0.5, s * 0.4, s * 1.5); c.strokeRect(-s * 0.2, -s * 0.5, s * 0.4, s * 1.5);
    c.fillStyle = '#ff6f9c'; roundRect(c, -s * 1.15, -s * 0.9, s * 2.3, s * 0.5, 5); c.fill(); c.stroke();
    c.fillStyle = '#ffd166';
    c.beginPath(); c.ellipse(-s * 0.35, -s * 1.15, s * 0.38, s * 0.24, -0.5, 0, TAU); c.fill(); c.stroke();
    c.beginPath(); c.ellipse(s * 0.35, -s * 1.15, s * 0.38, s * 0.24, 0.5, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#fff'; drawStarShape(c, s * 0.9, -s * 1.5, s * 0.3, this.t * 2, 4, 0.35); c.fill();
    c.restore();
  }

  drawSlots(c) {
    const g = this.g, picks = g.picks;
    const a = clamp(this.shelf * 1.3, 0, 1);
    if (g.show && picks.length === 0 && !g.pickFlash) return;
    c.save();
    c.globalAlpha = a;
    for (let i = 0; i < 2; i++) {
      const p = this.slotPos(i);
      const it = picks[i];
      const next = picks.length === i;
      const pulse = next ? 1 + Math.sin(this.t * 5) * 0.04 : 1;
      const pop = 1 + Math.sin(this.slotPop[i] * Math.PI) * 0.25;
      const r = p.r * pulse * pop;
      c.fillStyle = it ? '#ffffff' : 'rgba(255,255,255,0.7)';
      c.strokeStyle = it ? '#ffb300' : (next ? '#ff8fb1' : '#d9c7a0');
      c.lineWidth = it ? 6 : 5;
      if (!it) { c.setLineDash([14, 12]); c.lineDashOffset = -this.t * 20 * (next ? 1 : 0); }
      c.beginPath(); c.arc(p.x, p.y, r, 0, TAU); c.fill(); c.stroke();
      c.setLineDash([]);
      if (it) drawIcon(c, it, p.x, p.y, r * 1.35, 'happy', Math.sin(this.t * 4 + i) * 0.06, '', true);
    }
    c.restore();
  }

  drawTab(c) {
    const g = this.g;
    if (!g.show && this.shelf > 0.5) return;
    const r = this.tabRect();
    const s = this.pb('tab') * (this.shelf < 0.5 && g.show && g.show.state === 'settled' ? 1 + Math.sin(this.t * 5) * 0.05 : 1);
    c.save();
    c.translate(r.x + r.w / 2, r.y + r.h / 2); c.scale(s, s);
    c.fillStyle = '#fff6e0'; c.strokeStyle = '#e2c48d'; c.lineWidth = 4;
    roundRect(c, -r.w / 2, -r.h / 2, r.w, r.h + 30, 24); c.fill(); c.stroke();
    const up = this.shelf < 0.5;
    // ちいさな アイコン 3つ
    const ids = ['apple', 'cat', 'car'];
    ids.forEach((id, i) => {
      const it = this.items.find((q) => q.id === id) || this.items[i];
      if (it) drawIcon(c, it, (i - 1) * 46, 4, 34, 'normal', 0);
    });
    // やじるし
    c.strokeStyle = '#ff8fb1'; c.lineWidth = 6; c.lineCap = 'round'; c.lineJoin = 'round';
    const ay = -r.h / 2 - 12 + Math.sin(this.t * 5) * 3;
    c.beginPath();
    if (up) { c.moveTo(-14, ay + 8); c.lineTo(0, ay - 6); c.lineTo(14, ay + 8); }
    else { c.moveTo(-14, ay - 6); c.lineTo(0, ay + 8); c.lineTo(14, ay - 6); }
    c.stroke();
    c.restore();
  }

  drawAspect(c, i, active) {
    const p = this.aspPos(i);
    const s = this.pb('a' + i) * (active ? 1.12 : 1);
    const r = p.r * s;
    c.save();
    c.translate(p.x, p.y);
    c.fillStyle = active ? '#ffe27a' : 'rgba(255,255,255,0.88)';
    c.strokeStyle = active ? '#ffb300' : '#d9c7a0';
    c.lineWidth = active ? 5 : 3;
    c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); c.stroke();
    const u = r * 0.26, t = this.t;
    const cols = ['#ff8fb1', '#5aa9e6', '#7bc950', '#ffd166'];
    c.lineWidth = 2.2; c.strokeStyle = OUT; c.lineJoin = 'round';
    const box = (x, y, w, h, col) => { c.fillStyle = col; roundRect(c, x, y, w, h, Math.min(w, h) * 0.22); c.fill(); c.stroke(); };
    const k = active ? (Math.floor(t * 2.2) % 4) : 3; // えらばれていると うごく
    if (i === 0) {          // たかさ
      for (let j = 0; j < 3; j++) if (j <= k) box(-u * 0.9, u * 0.8 - j * u * 1.05, u * 1.8, u * 0.95, cols[j]);
      arrow(c, u * 1.75, u * 1.6, u * 1.75, -u * 1.9, u * 0.5);
    } else if (i === 1) {   // よこ
      for (let j = 0; j < 3; j++) if (j <= k) box(-u * 1.75 + j * u * 1.18, -u * 0.9, u * 1.08, u * 1.5, cols[j]);
      arrow(c, -u * 1.9, u * 1.5, u * 1.9, u * 1.5, u * 0.5);
    } else if (i === 2) {   // ひろさ
      c.save(); c.transform(1, 0, -0.5, 0.62, u * 0.5, 0);
      let q = 0;
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { if (!active || q <= (Math.floor(t * 5) % 12)) box(-u * 1.8 + b * u * 1.2, -u * 1.7 + a * u * 1.2, u * 1.12, u * 1.12, cols[(a + b) % 4]); q++; }
      c.restore();
    } else {                // かさ
      const cube = (x, y, col) => {
        const w = u * 1.0, d = w * 0.5;
        c.fillStyle = col; c.beginPath(); c.rect(x, y, w, w); c.fill(); c.stroke();
        c.fillStyle = '#ffffff'; c.globalAlpha = 0.55; c.beginPath(); c.moveTo(x, y); c.lineTo(x + d, y - d); c.lineTo(x + w + d, y - d); c.lineTo(x + w, y); c.closePath(); c.fill(); c.globalAlpha = 1; c.stroke();
        c.fillStyle = col; c.beginPath(); c.moveTo(x + w, y); c.lineTo(x + w + d, y - d); c.lineTo(x + w + d, y + w - d); c.lineTo(x + w, y + w); c.closePath(); c.fill(); c.stroke();
        c.fillStyle = 'rgba(0,0,0,0.14)'; c.fill();
      };
      let q = 0;
      const lim = active ? (Math.floor(t * 4) % 10) : 99;
      for (let zz = 1; zz >= 0; zz--) for (let yy = 0; yy < 2; yy++) for (let xx = 0; xx < 2; xx++) {
        if (q++ > lim) continue;
        cube(-u * 1.35 + xx * u + zz * u * 0.5, u * 0.5 - yy * u - zz * u * 0.5, cols[(xx + yy + zz) % 4]);
      }
    }
    c.restore();
  }

  drawCount(c, show) {
    const { vw } = this.g;
    const txt = fmtNum(show.count);
    const s = 1 + Math.sin(Math.min(1, this.cb) * Math.PI) * 0.12 * Math.max(1, this.cb);
    c.save();
    let fs = 54;
    c.font = `900 ${fs}px ${FONT}`;
    let tw = c.measureText(txt).width;
    const maxW = vw - 520;
    if (tw > maxW) { fs *= maxW / tw; c.font = `900 ${fs}px ${FONT}`; tw = c.measureText(txt).width; }
    const ih = 56, w = tw + ih + 46, h = 76;
    c.translate(vw / 2, 14 + h / 2); c.scale(s, s);
    c.fillStyle = 'rgba(255,255,255,0.93)'; c.strokeStyle = '#ffb300'; c.lineWidth = 4;
    roundRect(c, -w / 2, -h / 2, w, h, 30); c.fill(); c.stroke();
    drawIcon(c, show.unit, -w / 2 + 18 + ih / 2, 0, ih, 'happy', 0, show.vk);
    c.fillStyle = '#ff5d8f'; c.textAlign = 'left'; c.textBaseline = 'middle';
    c.lineWidth = 6; c.strokeStyle = '#ffffff'; c.lineJoin = 'round';
    c.strokeText(txt, -w / 2 + ih + 30, 3); c.fillText(txt, -w / 2 + ih + 30, 3);
    c.restore();
  }

  drawStar(c, show) {
    const st = show.state, t = this.t;
    const asleep = st === 'real' || st === 'settled';
    const { x, y } = this.starC, R = this.starR;
    let left = 1;
    if (st === 'hold') left = clamp(1 - show.holdT / (show.holdDur * (show.realN ? 1.5 : 1)), 0, 1);
    const sleepy = st === 'hold' && left < 0.45;
    c.save();
    const bob = asleep ? Math.sin(t * 1.6) * 3 : Math.sin(t * 3.2) * 5;
    c.translate(x, y + bob);
    const s = this.pb('star');
    c.scale(s, s);
    // わ（のこり じかん）
    if (st === 'hold') {
      c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 8; c.lineCap = 'round';
      c.beginPath(); c.arc(0, 0, R * 1.18, 0, TAU); c.stroke();
      c.strokeStyle = '#ffd84a';
      c.beginPath(); c.arc(0, 0, R * 1.18, -Math.PI / 2, -Math.PI / 2 + TAU * left); c.stroke();
    }
    if (asleep && st === 'settled') {
      const pk = (t * 0.9) % 1;
      c.strokeStyle = `rgba(255,255,255,${(1 - pk) * 0.9})`; c.lineWidth = 5;
      c.beginPath(); c.arc(0, 0, R * (1.05 + pk * 0.5), 0, TAU); c.stroke();
    }
    c.rotate(asleep ? 0.22 + Math.sin(t * 1.6) * 0.04 : Math.sin(t * 2.2) * 0.08 + this.star.spin * TAU);
    // ひかり
    if (!asleep) {
      const gl = c.createRadialGradient(0, 0, R * 0.4, 0, 0, R * 1.5);
      gl.addColorStop(0, 'rgba(255,246,170,0.75)'); gl.addColorStop(1, 'rgba(255,246,170,0)');
      c.fillStyle = gl; c.beginPath(); c.arc(0, 0, R * 1.5, 0, TAU); c.fill();
    }
    c.lineJoin = 'round';
    c.fillStyle = asleep ? '#e9d48a' : '#ffd84a'; c.strokeStyle = asleep ? '#a8893c' : '#d48f00'; c.lineWidth = R * 0.22;
    drawStarShape(c, 0, 0, R * 0.92, -Math.PI / 2, 5, 0.56);
    c.stroke(); c.fill();
    const expr = asleep ? 'sleep' : sleepy ? (Math.sin(t * 6) > 0.3 ? 'blink' : 'worry') : (st === 'hold' ? 'happy' : 'normal');
    drawFace(c, { x: 0, y: R * 0.02, s: R * 0.5 }, expr);
    if (asleep) {
      // ナイトキャップ
      c.fillStyle = '#8fb8ff'; c.strokeStyle = '#4f72c9'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(-R * 0.42, -R * 0.52); c.quadraticCurveTo(R * 0.1, -R * 1.5, R * 0.75, -R * 0.95); c.quadraticCurveTo(R * 0.3, -R * 0.85, R * 0.3, -R * 0.5); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(R * 0.78, -R * 0.93, R * 0.16, 0, TAU); c.fill(); c.stroke();
      // ねむり あわ
      c.restore(); c.save(); c.translate(x, y + bob);
      for (let q = 0; q < 3; q++) {
        const kk = (t * 0.45 + q / 3) % 1;
        c.globalAlpha = (1 - kk) * 0.9;
        c.fillStyle = 'rgba(210,238,255,0.7)'; c.strokeStyle = '#ffffff'; c.lineWidth = 2.5;
        c.beginPath(); c.arc(-R * (0.9 + kk * 0.7), -R * (0.3 + kk * 1.1), R * (0.1 + kk * 0.2), 0, TAU); c.fill(); c.stroke();
      }
    }
    c.restore();
  }

  drawSound(c) {
    c.save();
    c.translate(34, 34);
    c.globalAlpha = 0.75;
    c.fillStyle = 'rgba(255,255,255,0.8)'; c.strokeStyle = '#d9c7a0'; c.lineWidth = 2;
    c.beginPath(); c.arc(0, 0, 22, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = OUT; c.strokeStyle = OUT; c.lineWidth = 2.5; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(-10, -4); c.lineTo(-5, -4); c.lineTo(2, -10); c.lineTo(2, 10); c.lineTo(-5, 4); c.lineTo(-10, 4); c.closePath(); c.fill();
    if (isMuted()) { c.strokeStyle = '#f25f5c'; c.beginPath(); c.moveTo(6, -6); c.lineTo(14, 6); c.moveTo(14, -6); c.lineTo(6, 6); c.stroke(); }
    else { c.beginPath(); c.arc(3, 0, 6, -0.9, 0.9); c.stroke(); c.beginPath(); c.arc(3, 0, 11, -0.9, 0.9); c.stroke(); }
    c.restore();
  }

  drawHand(c) {
    const h = this.hand;
    if (h.a < 0.02) return;
    c.save();
    c.globalAlpha = h.a;
    const s = 1 - Math.sin(h.press * Math.PI) * 0.18;
    c.translate(h.x, h.y); c.scale(s, s); c.rotate(-0.35);
    if (h.press > 0.05) {
      c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 5;
      c.beginPath(); c.arc(0, 0, 18 + (1 - h.press) * 26, 0, TAU); c.stroke();
    }
    c.fillStyle = '#ffffff'; c.strokeStyle = OUT; c.lineWidth = 4; c.lineJoin = 'round';
    c.beginPath();
    // ゆびさす て
    c.moveTo(-9, 2); c.lineTo(-9, 38); c.quadraticCurveTo(-9, 50, 0, 50);
    c.lineTo(34, 50); c.quadraticCurveTo(48, 50, 48, 62); c.lineTo(48, 86); c.quadraticCurveTo(48, 100, 34, 100);
    c.lineTo(2, 100); c.quadraticCurveTo(-22, 100, -26, 78); c.lineTo(-30, 58); c.quadraticCurveTo(-31, 48, -22, 50);
    c.lineTo(-22, 2); c.quadraticCurveTo(-22, -8, -15.5, -8); c.quadraticCurveTo(-9, -8, -9, 2);
    c.closePath(); c.fill(); c.stroke();
    c.restore();
  }
}

function arrow(c, x0, y0, x1, y1, hs) {
  const a = Math.atan2(y1 - y0, x1 - x0);
  c.save();
  c.strokeStyle = '#ff5d8f'; c.lineWidth = 4; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1);
  for (const [px, py, d] of [[x1, y1, 1], [x0, y0, -1]]) {
    c.moveTo(px - Math.cos(a - 0.6) * hs * d, py - Math.sin(a - 0.6) * hs * d);
    c.lineTo(px, py);
    c.lineTo(px - Math.cos(a + 0.6) * hs * d, py - Math.sin(a + 0.6) * hs * d);
  }
  c.stroke();
  c.restore();
}

export { FONT };
