// がめんの ボタン るい（たな・わく・かんてん・ほし・かず）
import { ITEMS } from './items.js';
import { drawIcon } from './sprites.js';
import { drawStarShape } from './fx.js';
import { spr, put } from './fx_sprites.js';
import { roundRect } from './show.js';
import { clamp, lerp, ease, TAU, fmtNum } from './util.js';
import { isMuted } from './audio.js';

const FONT = '"Hiragino Maru Gothic ProN","Arial Rounded MT Bold","Varela Round","Nunito",system-ui,sans-serif';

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
      if (show) { c.fillStyle = `rgba(250,248,244,${0.5 * this.shelf})`; c.fillRect(0, 0, vw, vh); }
      this.drawSlots(c);
    }
    this.drawTab(c);
    if (this.shelf > 0.01) this.drawShelf(c);
    this.drawHand(c);
  }

  drawShelf(c) {
    const g = this.g, { vw } = g;
    const y = this.shelfY;
    c.save();
    glass(c, (q) => roundRect(q, 6, y, vw - 12, this.shelfH + 60, 28), 6, y, vw - 12, this.shelfH + 60, { a: 0.9, shadow: 26, up: 1 });
    const picks = g.picks;
    for (let i = 0; i <= this.items.length; i++) {
      const r = this.cellRect(i);
      const it = this.items[i];
      const key = 'i' + i;
      const sel = it && picks.includes(it);
      let s = this.pb(key) * (sel ? 1.06 + Math.sin(this.t * 8) * 0.03 : 1);
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2, w = (r.w - 10) * s;
      glass(c, (q) => roundRect(q, cx - w / 2, cy - w / 2, w, w, 18), cx - w / 2, cy - w / 2, w, w, { a: 1, shadow: sel ? 16 : 7, glow: sel ? 'rgba(255,170,40,0.9)' : null, warm: sel ? 1 : 0, tile: 1 });
      if (it) drawIcon(c, it, cx, cy, w * (it.aw > it.ah * 2.2 ? 0.9 : 0.78), sel ? 'happy' : 'normal', sel ? Math.sin(this.t * 8) * 0.08 : 0, '', true);
      else this.drawGift(c, cx, cy, w * 0.3);
    }
    c.restore();
  }

  drawGift(c, x, y, s) {
    // おたのしみ（ランダム）：つやの ある プレゼントの はこ
    c.save();
    c.translate(x, y + s * 0.15); c.rotate(Math.sin(this.t * 3) * 0.08);
    c.save(); c.shadowColor = 'rgba(60,20,30,0.35)'; c.shadowBlur = s * 0.5; c.shadowOffsetY = s * 0.2;
    let g = c.createLinearGradient(-s, 0, s, 0);
    g.addColorStop(0, '#ff9dbb'); g.addColorStop(0.55, '#ff6f9c'); g.addColorStop(1, '#d94a7a');
    c.fillStyle = g; roundRect(c, -s, -s * 0.5, s * 2, s * 1.5, s * 0.16); c.fill();
    c.restore();
    g = c.createLinearGradient(0, -s * 0.95, 0, -s * 0.4);
    g.addColorStop(0, '#ffc0d4'); g.addColorStop(1, '#f2608e');
    c.fillStyle = g; roundRect(c, -s * 1.12, -s * 0.92, s * 2.24, s * 0.52, s * 0.14); c.fill();
    g = c.createLinearGradient(-s * 0.22, 0, s * 0.22, 0);
    g.addColorStop(0, '#fff0b0'); g.addColorStop(0.5, '#ffd24a'); g.addColorStop(1, '#e0a020');
    c.fillStyle = g; c.fillRect(-s * 0.2, -s * 0.92, s * 0.4, s * 1.92);
    for (const sx of [-1, 1]) {
      const b = c.createRadialGradient(sx * s * 0.3, -s * 1.25, 0, sx * s * 0.35, -s * 1.15, s * 0.42);
      b.addColorStop(0, '#fff3c0'); b.addColorStop(0.6, '#ffcf45'); b.addColorStop(1, '#d99a18');
      c.fillStyle = b; c.beginPath(); c.ellipse(sx * s * 0.36, -s * 1.15, s * 0.38, s * 0.24, sx * 0.5, 0, TAU); c.fill();
    }
    c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.6 + 0.4 * Math.sin(this.t * 4);
    put(c, spr('glint'), s * 0.9, -s * 1.45, s * 1.5);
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
      glass(c, (q) => { q.beginPath(); q.arc(p.x, p.y, r, 0, TAU); }, p.x - r, p.y - r, r * 2, r * 2, { a: it ? 0.96 : 0.5, shadow: it ? 18 : 10, glow: it ? 'rgba(255,170,40,0.75)' : next ? `rgba(255,120,160,${0.55 + 0.35 * Math.sin(this.t * 5)})` : null, dish: it ? 0 : 1 });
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
    glass(c, (q) => roundRect(q, -r.w / 2, -r.h / 2, r.w, r.h + 30, 24), -r.w / 2, -r.h / 2, r.w, r.h + 30, { a: 0.9, shadow: 14, up: 1 });
    const up = this.shelf < 0.5;
    // ちいさな しゃしん 3つ
    const ids = ['apple', 'cat', 'car'];
    ids.forEach((id, i) => {
      const it = this.items.find((q) => q.id === id) || this.items[i];
      if (it) drawIcon(c, it, (i - 1) * 46, 4, 34, 'normal', 0);
    });
    // やじるし
    const ay = -r.h / 2 - 12 + Math.sin(this.t * 5) * 3;
    softLine(c, up ? [[-14, ay + 8], [0, ay - 6], [14, ay + 8]] : [[-14, ay - 6], [0, ay + 8], [14, ay - 6]], 6.5, '#ff9ab8', '#f0527f');
    c.restore();
  }

  drawAspect(c, i, active) {
    const p = this.aspPos(i);
    const s = this.pb('a' + i) * (active ? 1.12 : 1);
    const r = p.r * s;
    c.save();
    c.translate(p.x, p.y);
    glass(c, (q) => { q.beginPath(); q.arc(0, 0, r, 0, TAU); }, -r, -r, r * 2, r * 2, { a: active ? 0.97 : 0.78, shadow: active ? 16 : 9, warm: active ? 1 : 0, glow: active ? 'rgba(255,175,45,0.85)' : null });
    const u = r * 0.25, t = this.t;
    const cols = ['#f0668c', '#3f96dc', '#5fb83f', '#f5b92e'];
    const k = active ? (Math.floor(t * 2.2) % 4) : 3; // えらばれていると うごく
    if (i === 0) {          // たかさ
      for (let j = 0; j < 3; j++) if (j <= k) cube(c, -u * 1.15, u * 1.75 - j * u * 1.12, u * 1.25, cols[j]);
      softLine(c, [[u * 1.75, u * 1.7], [u * 1.75, -u * 1.9]], 3.6, '#ff9ab8', '#f0527f', u * 0.5);
    } else if (i === 1) {   // よこ
      for (let j = 0; j < 3; j++) if (j <= k) cube(c, -u * 2.05 + j * u * 1.22, u * 0.55, u * 1.08, cols[j]);
      softLine(c, [[-u * 1.9, u * 1.55], [u * 1.9, u * 1.55]], 3.6, '#ff9ab8', '#f0527f', u * 0.5);
    } else if (i === 2) {   // ひろさ：ゆかに しきつめた タイル
      let q = 0;
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
        if (active && q++ > (Math.floor(t * 5) % 12)) continue;
        const x = -u * 1.55 + b * u * 1.2 - (a - 1) * u * 0.6, y = -u * 0.95 + a * u * 0.74;
        tile(c, x, y, u * 1.12, u * 0.66, u * 0.55, cols[(a + b) % 4]);
      }
    } else {                // かさ
      let q = 0;
      const lim = active ? (Math.floor(t * 4) % 10) : 99;
      for (let zz = 1; zz >= 0; zz--) for (let yy = 0; yy < 2; yy++) for (let xx = 0; xx < 2; xx++) {
        if (q++ > lim) continue;
        cube(c, -u * 1.5 + xx * u * 1.02 + zz * u * 0.5, u * 1.45 - yy * u * 1.02 - zz * u * 0.5, u * 1.0, cols[(xx + yy + zz) % 4]);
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
    glass(c, (q) => roundRect(q, -w / 2, -h / 2, w, h, 30), -w / 2, -h / 2, w, h, { a: 0.9, shadow: 16 });
    drawIcon(c, show.unit, -w / 2 + 18 + ih / 2, 0, ih, 'happy', 0, show.vk);
    // すうじ：つやの ある じゅしの もじ
    c.textAlign = 'left'; c.textBaseline = 'middle';
    const tx = -w / 2 + ih + 30;
    c.save(); c.shadowColor = 'rgba(120,20,50,0.35)'; c.shadowBlur = 5; c.shadowOffsetY = 2.5;
    const g = c.createLinearGradient(0, -fs * 0.42, 0, fs * 0.42);
    g.addColorStop(0, '#ff8fae'); g.addColorStop(0.5, '#f4507e'); g.addColorStop(1, '#c92f60');
    c.fillStyle = g; c.fillText(txt, tx, 3);
    c.restore();
    c.save(); c.beginPath(); c.rect(tx - 4, -fs * 0.5, tw + 8, fs * 0.42); c.clip();
    c.fillStyle = 'rgba(255,255,255,0.28)'; c.fillText(txt, tx, 3);
    c.restore();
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
    // わ（のこり じかん）：ひかる せん
    if (st === 'hold') {
      c.lineCap = 'round';
      c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 7;
      c.beginPath(); c.arc(0, 0, R * 1.2, 0, TAU); c.stroke();
      c.save(); c.shadowColor = 'rgba(255,200,60,0.95)'; c.shadowBlur = 12;
      c.strokeStyle = '#ffe9a0'; c.lineWidth = 6;
      c.beginPath(); c.arc(0, 0, R * 1.2, -Math.PI / 2, -Math.PI / 2 + TAU * left); c.stroke();
      c.restore();
    }
    if (asleep && st === 'settled') {
      const pk = (t * 0.9) % 1;
      c.globalAlpha = (1 - pk) * 0.8;
      const d = R * (2.2 + pk * 1.2);
      c.drawImage(spr('ring'), -d / 2, -d / 2, d, d);
      c.globalAlpha = 1;
    }
    c.rotate(asleep ? 0.22 + Math.sin(t * 1.6) * 0.04 : Math.sin(t * 2.2) * 0.08 + this.star.spin * TAU);
    // まわりの ひかり
    if (!asleep) {
      const pulse = 0.75 + 0.25 * Math.sin(t * (sleepy ? 9 : 3));
      const gl = c.createRadialGradient(0, 0, R * 0.3, 0, 0, R * 1.7);
      gl.addColorStop(0, `rgba(255,236,150,${0.85 * pulse})`); gl.addColorStop(0.5, `rgba(255,214,90,${0.3 * pulse})`); gl.addColorStop(1, 'rgba(255,214,90,0)');
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = gl; c.beginPath(); c.arc(0, 0, R * 1.7, 0, TAU); c.fill();
      c.globalCompositeOperation = 'source-over';
    }
    // ほし：みがいた きんの かたまり
    const path = (rr) => drawStarShape(c, 0, 0, rr, -Math.PI / 2, 5, 0.56);
    c.lineJoin = 'round';
    c.save(); c.shadowColor = asleep ? 'rgba(30,30,60,0.4)' : 'rgba(120,60,0,0.45)'; c.shadowBlur = R * 0.3; c.shadowOffsetY = R * 0.1;
    const edge = c.createLinearGradient(0, -R, 0, R);
    if (asleep) { edge.addColorStop(0, '#d9cfa8'); edge.addColorStop(1, '#8a7a55'); } else { edge.addColorStop(0, '#ffe58a'); edge.addColorStop(1, '#d98a08'); }
    c.strokeStyle = edge; c.lineWidth = R * 0.24; c.fillStyle = edge;
    path(R * 0.9); c.stroke(); c.fill();
    c.restore();
    const body = c.createRadialGradient(-R * 0.25, -R * 0.35, R * 0.05, 0, 0, R * 1.05);
    if (asleep) { body.addColorStop(0, '#f4ecd0'); body.addColorStop(0.5, '#d8c690'); body.addColorStop(1, '#9c8656'); }
    else { body.addColorStop(0, '#fffbe0'); body.addColorStop(0.35, '#ffe066'); body.addColorStop(0.8, '#ffb91f'); body.addColorStop(1, '#ef9a0a'); }
    c.fillStyle = body; path(R * 0.9); c.fill();
    // めんの ハイライト
    c.save(); path(R * 0.9); c.clip();
    const hl = c.createLinearGradient(-R * 0.6, -R * 0.9, R * 0.3, R * 0.2);
    hl.addColorStop(0, `rgba(255,255,255,${asleep ? 0.35 : 0.75})`); hl.addColorStop(0.45, 'rgba(255,255,255,0.06)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = hl; c.beginPath(); c.ellipse(-R * 0.25, -R * 0.42, R * 0.75, R * 0.42, -0.5, 0, TAU); c.fill();
    c.restore();
    if (!asleep) {
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.5 + 0.5 * Math.sin(t * 5);
      put(c, spr('glint'), -R * 0.3, -R * 0.45, R * 0.9);
      c.globalAlpha = 0.5 + 0.5 * Math.sin(t * 3.7 + 2);
      put(c, spr('glint'), R * 0.5, R * 0.2, R * 0.5);
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    } else {
      // ねむり：シャボンだま
      c.restore(); c.save(); c.translate(x, y + bob);
      for (let q = 0; q < 3; q++) {
        const kk = (t * 0.45 + q / 3) % 1;
        c.globalAlpha = (1 - kk) * 0.95;
        put(c, spr('bubble'), -R * (0.9 + kk * 0.7), -R * (0.3 + kk * 1.1), R * (0.3 + kk * 0.5));
      }
    }
    c.restore();
  }

  drawSound(c) {
    c.save();
    c.translate(34, 34);
    glass(c, (q) => { q.beginPath(); q.arc(0, 0, 22, 0, TAU); }, -22, -22, 44, 44, { a: 0.72, shadow: 7 });
    c.fillStyle = 'rgba(70,60,55,0.85)'; c.strokeStyle = 'rgba(70,60,55,0.85)'; c.lineWidth = 2.5; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(-10, -4); c.lineTo(-5, -4); c.lineTo(2, -10); c.lineTo(2, 10); c.lineTo(-5, 4); c.lineTo(-10, 4); c.closePath(); c.fill();
    if (isMuted()) { c.strokeStyle = '#e8566a'; c.beginPath(); c.moveTo(6, -6); c.lineTo(14, 6); c.moveTo(14, -6); c.lineTo(6, 6); c.stroke(); }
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
      const d = (18 + (1 - h.press) * 26) * 2.6;
      c.globalAlpha = h.a * h.press;
      c.drawImage(spr('ring'), -d / 2, -d / 2, d, d);
      c.globalAlpha = h.a;
    }
    // ゆびさす て（しろい てぶくろ）
    const path = () => {
      c.beginPath();
      c.moveTo(-9, 2); c.lineTo(-9, 38); c.quadraticCurveTo(-9, 50, 0, 50);
      c.lineTo(34, 50); c.quadraticCurveTo(48, 50, 48, 62); c.lineTo(48, 86); c.quadraticCurveTo(48, 100, 34, 100);
      c.lineTo(2, 100); c.quadraticCurveTo(-22, 100, -26, 78); c.lineTo(-30, 58); c.quadraticCurveTo(-31, 48, -22, 50);
      c.lineTo(-22, 2); c.quadraticCurveTo(-22, -8, -15.5, -8); c.quadraticCurveTo(-9, -8, -9, 2);
      c.closePath();
    };
    c.save(); c.shadowColor = 'rgba(0,0,0,0.4)'; c.shadowBlur = 14; c.shadowOffsetX = 5; c.shadowOffsetY = 8;
    const g = c.createLinearGradient(-30, 0, 48, 60);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, '#f1ede6'); g.addColorStop(1, '#cfc8bc');
    c.fillStyle = g; path(); c.fill();
    c.restore();
    c.save(); path(); c.clip();
    const sh = c.createLinearGradient(0, 40, 0, 104);
    sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(90,70,60,0.22)');
    c.fillStyle = sh; c.fillRect(-40, -10, 100, 120);
    c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 3; c.beginPath(); c.moveTo(-19, 0); c.lineTo(-19, 46); c.stroke();
    c.strokeStyle = 'rgba(120,100,90,0.18)'; c.lineWidth = 2;
    for (const yy of [62, 74, 86]) { c.beginPath(); c.moveTo(20, yy); c.lineTo(46, yy); c.stroke(); }
    c.restore();
    c.restore();
  }
}

// ---- ぶひん：ガラスの いた・つやの ある つみき（りんかくせん なし）----
// path: かたちを つくる かんすう。 o: { a こさ, shadow かげ, glow まわりの ひかり, warm えらばれた いろ, up うえに かげ, tile, dish }
function glass(c, path, x, y, w, h, o) {
  o = o || {};
  const a = o.a == null ? 0.88 : o.a;
  c.save();
  if (o.glow) { c.save(); c.shadowColor = o.glow; c.shadowBlur = 22; c.fillStyle = o.glow; path(c); c.fill(); c.restore(); }
  c.shadowColor = 'rgba(30,20,10,0.3)'; c.shadowBlur = o.shadow || 10; c.shadowOffsetY = o.up ? -2 : (o.shadow || 10) * 0.35;
  const g = c.createLinearGradient(0, y, 0, y + h);
  if (o.warm) { g.addColorStop(0, `rgba(255,248,214,${a})`); g.addColorStop(1, `rgba(255,214,120,${a})`); }
  else if (o.dish) { g.addColorStop(0, `rgba(225,222,216,${a})`); g.addColorStop(1, `rgba(255,255,255,${a})`); }
  else { g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, `rgba(240,235,226,${a})`); }
  c.fillStyle = g; path(c); c.fill();
  c.restore();
  // ふちの ひかり（うえ）と かげ（した）
  c.save(); path(c); c.clip();
  const e = c.createLinearGradient(0, y, 0, y + h);
  e.addColorStop(0, 'rgba(255,255,255,0.95)'); e.addColorStop(Math.min(0.5, 5 / h), 'rgba(255,255,255,0)'); e.addColorStop(Math.max(0.5, 1 - 6 / h), 'rgba(120,100,80,0)'); e.addColorStop(1, `rgba(120,100,80,${o.tile ? 0.14 : 0.2})`);
  c.fillStyle = e; c.fillRect(x - 2, y - 2, w + 4, h + 4);
  c.restore();
}
function tone(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
// ななめから みた つみき（x,y: まえの めんの ひだりした。w: いっぺん）
function cube(c, x, y, w, col) {
  const d = w * 0.42;
  c.save();
  c.shadowColor = 'rgba(30,20,10,0.3)'; c.shadowBlur = w * 0.25; c.shadowOffsetY = w * 0.1;
  let g = c.createLinearGradient(x, y - w, x, y);
  g.addColorStop(0, tone(col, 0.12)); g.addColorStop(1, tone(col, -0.14));
  c.fillStyle = g; roundRect(c, x, y - w, w, w, w * 0.12); c.fill();
  c.restore();
  g = c.createLinearGradient(x, y - w - d, x, y - w);
  g.addColorStop(0, tone(col, 0.62)); g.addColorStop(1, tone(col, 0.38));
  c.fillStyle = g; c.beginPath(); c.moveTo(x + w * 0.04, y - w); c.lineTo(x + d, y - w - d); c.lineTo(x + w + d, y - w - d); c.lineTo(x + w * 0.98, y - w); c.closePath(); c.fill();
  g = c.createLinearGradient(x + w, 0, x + w + d, 0);
  g.addColorStop(0, tone(col, -0.3)); g.addColorStop(1, tone(col, -0.48));
  c.fillStyle = g; c.beginPath(); c.moveTo(x + w, y - w * 0.97); c.lineTo(x + w + d, y - w - d); c.lineTo(x + w + d, y - d); c.lineTo(x + w, y - w * 0.03); c.closePath(); c.fill();
}
// ゆかの タイル（ひしがた）
function tile(c, x, y, w, h, sk, col) {
  c.save();
  c.shadowColor = 'rgba(30,20,10,0.28)'; c.shadowBlur = 3; c.shadowOffsetY = 1.5;
  const g = c.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, tone(col, 0.45)); g.addColorStop(1, tone(col, 0.05));
  c.fillStyle = g;
  c.beginPath(); c.moveTo(x + sk, y); c.lineTo(x + sk + w, y); c.lineTo(x + w, y + h); c.lineTo(x, y + h); c.closePath(); c.fill();
  c.restore();
}
// まるい せん（やじるし）。hs を わたすと りょうはしに やじり
function softLine(c, pts, lw, c0, c1, hs) {
  c.save();
  c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = lw;
  c.shadowColor = 'rgba(120,20,50,0.3)'; c.shadowBlur = 4; c.shadowOffsetY = 2;
  const a = pts[0], b = pts[pts.length - 1];
  const g = c.createLinearGradient(0, Math.min(a[1], b[1]) - lw, 0, Math.max(a[1], b[1]) + lw);
  g.addColorStop(0, c0); g.addColorStop(1, c1);
  c.strokeStyle = g;
  c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  if (hs) {
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    for (const [px, py, d] of [[b[0], b[1], 1], [a[0], a[1], -1]]) {
      c.moveTo(px - Math.cos(ang - 0.6) * hs * d, py - Math.sin(ang - 0.6) * hs * d);
      c.lineTo(px, py);
      c.lineTo(px - Math.cos(ang + 0.6) * hs * d, py - Math.sin(ang + 0.6) * hs * d);
    }
  }
  c.stroke();
  c.restore();
}

export { FONT };
