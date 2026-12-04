// えんしゅつ の つぶつぶ（ほこり・きらきら・しずく・かんじょうマーク）
// ざひょう と おおきさは すべて ワールド（メートル）。cam.sx/sy で がめんへ。
import { TAU, clamp } from './util.js';

function star(c, x, y, r, rot, pts, inner) {
  c.beginPath();
  for (let i = 0; i < pts * 2; i++) {
    const a = rot + (i * Math.PI) / pts, rr = i % 2 ? r * inner : r;
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    if (i) c.lineTo(px, py); else c.moveTo(px, py);
  }
  c.closePath();
}
export function drawStarShape(c, x, y, r, rot, pts, inner) { star(c, x, y, r, rot, pts || 5, inner || 0.5); }

function heart(c, x, y, s) {
  c.beginPath();
  c.moveTo(x, y + s * 0.9);
  c.bezierCurveTo(x - s * 1.4, y - s * 0.1, x - s * 0.7, y - s * 1.1, x, y - s * 0.35);
  c.bezierCurveTo(x + s * 0.7, y - s * 1.1, x + s * 1.4, y - s * 0.1, x, y + s * 0.9);
  c.closePath();
}

export class Fx {
  constructor() { this.p = []; this.emotes = []; }
  clear() { this.p.length = 0; this.emotes.length = 0; }
  add(o) {
    o.t = o.t0 || 0;
    o.life = o.life || 1;
    o.vx = o.vx || 0; o.vy = o.vy || 0;
    o.rot = o.rot || 0; o.vr = o.vr || 0;
    if (this.p.length < 1400) this.p.push(o);
    return o;
  }
  update(dt) {
    const l = this.p;
    let w = 0;
    for (let i = 0; i < l.length; i++) {
      const o = l[i];
      o.t += dt;
      if (o.t >= o.life) continue;
      if (o.t >= 0) {
        if (o.g) o.vy += o.g * dt;
        if (o.drag) { const k = Math.exp(-o.drag * dt); o.vx *= k; o.vy *= k; }
        o.x += o.vx * dt; o.y += o.vy * dt;
        o.rot += o.vr * dt;
        if (o.floor != null && o.y > o.floor) {
          if (o.onFloor) { o.onFloor(o); o.t = o.life; continue; }
          o.y = o.floor; o.vy *= -(o.bounce || 0); o.vx *= 0.7;
        }
      }
      l[w++] = o;
    }
    l.length = w;
    const e = this.emotes;
    w = 0;
    for (let i = 0; i < e.length; i++) {
      e[i].t += dt;
      if (e[i].t < e[i].life && !(e[i].u && e[i].u.gone)) e[w++] = e[i];
    }
    e.length = w;
  }

  // ---- つくる ----
  dust(x, y, size, n, o) {
    o = o || {};
    for (let i = 0; i < n; i++) {
      const a = o.up ? -Math.PI * Math.random() : Math.random() * TAU, sp = size * (1 + Math.random() * 2.5) * (o.speed || 1);
      this.add({ type: 'puff', x: x + (Math.random() - 0.5) * size * (o.spread || 1), y: y - Math.random() * size * 0.3,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6 - size * 0.6, drag: 2.5,
        size: size * (0.5 + Math.random() * 0.7), life: 0.5 + Math.random() * 0.5, col: o.col || '#fff7e6' });
    }
  }
  sparkle(x, y, size, n, o) {
    o = o || {};
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, sp = size * (0.5 + Math.random() * 3) * (o.speed == null ? 1 : o.speed);
      this.add({ type: 'spark', x: x + (Math.random() - 0.5) * (o.spreadX || size), y: y + (Math.random() - 0.5) * (o.spreadY || size),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 2, g: o.g || 0,
        size: size * (0.25 + Math.random() * 0.4), life: 0.5 + Math.random() * 0.7, t0: -(o.delay || 0) * Math.random(),
        col: o.col || ['#fff6a8', '#ffffff', '#ffd1ec', '#c9f1ff'][i % 4], rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 6 });
    }
  }
  confetti(x, y, size, n, o) {
    o = o || {};
    const cols = ['#ff8fb1', '#ffd166', '#7bc950', '#5aa9e6', '#b388eb', '#ff9f43'];
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * (o.arc || 2.4), sp = size * (4 + Math.random() * 9);
      this.add({ type: 'conf', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: size * 14, drag: 1.2,
        size: size * (0.4 + Math.random() * 0.5), life: 1.2 + Math.random() * 1.2, col: cols[i % cols.length],
        rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 16 });
    }
  }
  drops(x, y, size, n, o) {
    o = o || {};
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * (o.arc || 2.6), sp = size * (3 + Math.random() * 8) * (o.speed || 1);
      this.add({ type: 'drop', x: x + (Math.random() - 0.5) * (o.spread || size), y: y - Math.random() * size * 0.5,
        vx: Math.cos(a) * sp + (o.vx || 0), vy: Math.sin(a) * sp, g: size * (o.g || 26),
        size: size * (0.3 + Math.random() * 0.5), life: 0.6 + Math.random() * 0.9, col: o.col || '#6ecbf5',
        floor: o.floor, onFloor: o.onFloor });
    }
  }
  ring(x, y, size, o) {
    o = o || {};
    this.add({ type: 'ring', x, y, size, life: o.life || 0.6, col: o.col || '#ffffff', flat: o.flat });
  }
  crack(x, y, size) { this.add({ type: 'crack', x, y, size, life: 30, seed: Math.random() * 100 }); }
  line(x, y, vx, vy, size, o) {
    o = o || {};
    this.add({ type: 'line', x, y, vx, vy, size, life: o.life || 0.35, col: o.col || '#ffffff' });
  }
  // かんじょうマーク: u は {x,y,dh}（あたまの うえに つく）
  emote(u, kind, o) {
    o = o || {};
    // おなじ ものは かさねない
    for (const e of this.emotes) if (e.u === u && e.kind === kind) { e.t = Math.min(e.t, 0.15); e.life = o.life || 1.4; return e; }
    if (this.emotes.length > 90) return null;
    const e = { u, kind, t: 0, life: o.life || 1.4, size: o.size, dx: o.dx || 0, dy: o.dy || 0, seed: Math.random() * 10 };
    this.emotes.push(e);
    return e;
  }

  // ---- 3D で かく もの（しずく・かみふぶき）----
  drawGL(R, cam) {
    this.gl = true;
    const l = this.p;
    const x0 = cam.wx(-60), x1 = cam.wx(cam.vw + 60), y0 = cam.wy(-60), y1 = cam.wy(cam.vh + 120);
    for (let i = 0; i < l.length; i++) {
      const o = l[i];
      if (o.t < 0 || (o.type !== 'drop' && o.type !== 'conf')) continue;
      if (o.x < x0 || o.x > x1 || o.y < y0 || o.y > y1) continue;
      const k = o.t / o.life;
      if (o.type === 'drop') {
        let s = Math.max(o.size * 1.5, 2.4 / cam.z) * (k > 0.75 ? (1 - k) * 4 : 1);
        const sp = Math.hypot(o.vx, o.vy), st = Math.min(0.5, sp / (o.size * 60 + 1e-9) * 0.25);
        const a = Math.atan2(o.vy, o.vx) + Math.PI / 2;
        if (!o.col || o.col === '#6ecbf5') R.item('drop', o.x, o.y, s * (1 - st * 0.4), s * (1 + st), a, false, 1, { px: 60, z: o.z || 0 });
        else R.item('orb', o.x, o.y, s * (1 - st * 0.4), s * (1 + st), a, false, 1, { px: 60, tint: o.col, z: o.z || 0 });
      } else {
        const s = Math.max(o.size, 3 / cam.z) * (k > 0.8 ? (1 - k) * 5 : 1);
        R.item('cube', o.x, o.y, s, s * (0.25 + 0.75 * Math.abs(Math.cos(o.t * 9 + o.rot))), o.rot, false, 1, { px: 40, tint: o.col, depth: s * 0.1 });
      }
    }
  }

  // ---- かく ----
  draw(c, cam, layer) {
    const l = this.p;
    for (let i = 0; i < l.length; i++) {
      const o = l[i];
      if (o.t < 0 || (o.layer || 0) !== layer) continue;
      if (this.gl && (o.type === 'drop' || o.type === 'conf')) continue;
      const k = o.t / o.life;
      const x = cam.sx(o.x), y = cam.sy(o.y);
      let s = o.size * cam.z;
      if (o.type !== 'crack' && o.type !== 'ring') { if (s < 0.8) s = 0.8; }
      if (x < -200 || x > cam.vw + 200 || y < -200 || y > cam.vh + 300) continue;
      switch (o.type) {
        case 'puff':
          c.globalAlpha = (1 - k) * 0.8;
          c.fillStyle = o.col;
          c.beginPath(); c.arc(x, y, s * (0.6 + k * 0.9), 0, TAU); c.fill();
          break;
        case 'spark': {
          const tw = Math.sin(k * Math.PI);
          c.globalAlpha = tw;
          c.fillStyle = o.col;
          star(c, x, y, Math.max(1.5, s * (0.6 + tw * 0.6)), o.rot, 4, 0.35); c.fill();
          break;
        }
        case 'conf':
          c.globalAlpha = k > 0.8 ? (1 - k) * 5 : 1;
          c.fillStyle = o.col;
          c.save(); c.translate(x, y); c.rotate(o.rot); c.scale(1, Math.cos(o.t * 9 + o.rot));
          c.fillRect(-s * 0.5, -s * 0.3, s, s * 0.6); c.restore();
          break;
        case 'drop': {
          c.globalAlpha = k > 0.75 ? (1 - k) * 4 : 0.95;
          c.fillStyle = o.col;
          const a = Math.atan2(o.vy, o.vx);
          c.save(); c.translate(x, y); c.rotate(a);
          c.beginPath(); c.ellipse(0, 0, Math.max(1.2, s * 0.9), Math.max(1, s * 0.6), 0, 0, TAU); c.fill();
          c.restore();
          break;
        }
        case 'ring': {
          c.globalAlpha = (1 - k) * 0.8;
          c.strokeStyle = o.col;
          c.lineWidth = Math.max(1.5, s * 0.12 * (1 - k));
          c.beginPath(); c.ellipse(x, y, s * (0.3 + k), s * (0.3 + k) * (o.flat || 1), 0, 0, TAU); c.stroke();
          break;
        }
        case 'crack': {
          c.globalAlpha = clamp(o.t * 8, 0, 1) * 0.55 * clamp((o.life - o.t) * 2, 0, 1);
          c.strokeStyle = '#5a3d2b';
          c.lineWidth = Math.max(1, s * 0.035);
          c.lineCap = 'round';
          c.beginPath();
          for (let b = 0; b < 5; b++) {
            const a = (b / 5) * Math.PI + Math.sin(o.seed + b) * 0.4;
            let px = x, py = y + 2;
            c.moveTo(px, py);
            for (let j = 1; j <= 3; j++) {
              px += Math.cos(a + Math.sin(o.seed * j + b) * 0.7) * s * 0.3 * (b % 2 ? 1 : 0.7);
              py += Math.abs(Math.sin(a + Math.cos(o.seed + j) * 0.5)) * s * 0.07;
              c.lineTo(px, py);
            }
          }
          c.stroke();
          break;
        }
        case 'line':
          c.globalAlpha = (1 - k) * 0.9;
          c.strokeStyle = o.col;
          c.lineWidth = Math.max(1.5, s * 0.15);
          c.lineCap = 'round';
          c.beginPath(); c.moveTo(x, y);
          c.lineTo(x - o.vx * 0.06 * cam.z, y - o.vy * 0.06 * cam.z); c.stroke();
          break;
        case 'heart':
          c.globalAlpha = k > 0.7 ? (1 - k) * 3.3 : 1;
          c.fillStyle = o.col || '#ff7a9c';
          heart(c, x, y, Math.max(3, s * 0.5)); c.fill();
          break;
        case 'note': {
          c.globalAlpha = k > 0.7 ? (1 - k) * 3.3 : 1;
          const r = Math.max(3, s * 0.3);
          c.fillStyle = o.col || '#7a5cff'; c.strokeStyle = o.col || '#7a5cff';
          c.lineWidth = r * 0.45; c.lineCap = 'round';
          c.beginPath(); c.ellipse(x, y, r, r * 0.75, -0.3, 0, TAU); c.fill();
          c.beginPath(); c.moveTo(x + r * 0.85, y); c.lineTo(x + r * 0.85, y - r * 2.6); c.lineTo(x + r * 2, y - r * 2); c.stroke();
          break;
        }
      }
    }
    c.globalAlpha = 1;
  }

  drawEmotes(c, cam) {
    for (const e of this.emotes) {
      const u = e.u;
      const k = e.t / e.life;
      const hs = (u.dh || 1) * cam.z; // がめんでの たかさ
      if (hs < 9) continue;
      let s = e.size ? e.size * cam.z : clamp(hs * 0.3, 9, 46);
      const x = cam.sx(u.x + (u.emx || 0)) + e.dx * s, yTop = cam.sy(u.y) - hs * 0.5 * (u.sy || 1);
      const pop = Math.min(1, e.t * 8), fade = k > 0.8 ? (1 - k) * 5 : 1;
      c.save();
      c.globalAlpha = fade;
      c.lineCap = 'round'; c.lineJoin = 'round';
      switch (e.kind) {
        case 'anger': { // おこりマーク
          const cx = x + s * 0.9, cy = yTop + s * 0.1, r = s * 0.55 * pop * (1 + Math.sin(e.t * 18) * 0.12);
          c.strokeStyle = '#ff3b4a'; c.lineWidth = Math.max(2, r * 0.32);
          for (let q = 0; q < 4; q++) {
            const a = q * Math.PI / 2 + Math.PI / 4;
            c.beginPath();
            c.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, r * 0.62, a + Math.PI * 0.72, a + Math.PI * 1.28);
            c.stroke();
          }
          break;
        }
        case 'steam': { // ぷんぷん
          c.fillStyle = '#ffffff';
          for (const sx of [-1, 1]) {
            const kk = (e.t * 2.2 + (sx > 0 ? 0.5 : 0)) % 1;
            c.globalAlpha = fade * (1 - kk);
            c.beginPath(); c.arc(x + sx * s * (0.8 + kk * 0.9), yTop + s * 0.4 - kk * s * 0.8, s * (0.2 + kk * 0.25), 0, TAU); c.fill();
          }
          break;
        }
        case 'sweat': { // あせ
          const kk = (e.t * 1.3) % 1;
          const cx = x + s * 0.95, cy = yTop + s * (0.3 + kk * 1.1), r = s * 0.26 * pop;
          c.globalAlpha = fade * (1 - kk * 0.8);
          c.fillStyle = '#7fd4ff'; c.strokeStyle = '#3b93c9'; c.lineWidth = Math.max(1, r * 0.22);
          c.beginPath(); c.moveTo(cx, cy - r * 1.7);
          c.bezierCurveTo(cx + r * 1.3, cy, cx + r * 0.9, cy + r, cx, cy + r);
          c.bezierCurveTo(cx - r * 0.9, cy + r, cx - r * 1.3, cy, cx, cy - r * 1.7);
          c.fill(); c.stroke();
          break;
        }
        case 'stars': { // くらくら
          for (let q = 0; q < 3; q++) {
            const a = e.t * 5 + q * TAU / 3;
            const px = x + Math.cos(a) * s * 0.9, py = yTop - s * 0.25 + Math.sin(a) * s * 0.28;
            c.fillStyle = '#ffd84a'; c.strokeStyle = '#c98a00'; c.lineWidth = Math.max(1, s * 0.05);
            star(c, px, py, s * 0.3 * pop, a, 5, 0.5); c.fill(); c.stroke();
          }
          break;
        }
        case 'heart': {
          const cy = yTop - s * (0.4 + k * 0.8);
          c.fillStyle = '#ff7a9c'; c.strokeStyle = '#d6456d'; c.lineWidth = Math.max(1, s * 0.07);
          heart(c, x + Math.sin(e.t * 5 + e.seed) * s * 0.15, cy, s * 0.42 * pop); c.fill(); c.stroke();
          break;
        }
        case 'note': {
          const cy = yTop - s * (0.3 + k * 0.9), cx = x + s * 0.5 + Math.sin(e.t * 6 + e.seed) * s * 0.2, r = s * 0.2 * pop;
          c.fillStyle = '#7a5cff'; c.strokeStyle = '#7a5cff'; c.lineWidth = r * 0.5;
          c.beginPath(); c.ellipse(cx, cy, r, r * 0.75, -0.3, 0, TAU); c.fill();
          c.beginPath(); c.moveTo(cx + r * 0.85, cy); c.lineTo(cx + r * 0.85, cy - r * 2.6); c.lineTo(cx + r * 2.1, cy - r * 2); c.stroke();
          break;
        }
        case 'bang': { // びっくり
          const cx = x + s * 0.2, cy = yTop - s * 0.55, h = s * 0.8 * pop;
          c.fillStyle = '#ff5a3c'; c.strokeStyle = '#fff'; c.lineWidth = Math.max(1.5, s * 0.1);
          c.beginPath(); c.moveTo(cx - h * 0.16, cy - h * 0.55); c.lineTo(cx + h * 0.16, cy - h * 0.55); c.lineTo(cx + h * 0.07, cy + h * 0.15); c.lineTo(cx - h * 0.07, cy + h * 0.15); c.closePath();
          c.stroke(); c.fill();
          c.beginPath(); c.arc(cx, cy + h * 0.4, h * 0.11, 0, TAU); c.stroke(); c.fill();
          break;
        }
        case 'zzz': { // ねむり あわ
          for (let q = 0; q < 3; q++) {
            const kk = (e.t * 0.6 + q / 3) % 1;
            c.globalAlpha = fade * (1 - kk);
            c.strokeStyle = '#ffffff'; c.fillStyle = 'rgba(200,235,255,0.6)'; c.lineWidth = Math.max(1, s * 0.06);
            c.beginPath(); c.arc(x + s * (0.5 + kk * 0.8), yTop - kk * s * 1.4, s * (0.12 + kk * 0.22), 0, TAU); c.fill(); c.stroke();
          }
          break;
        }
        case 'happy': { // きらきら
          for (let q = 0; q < 3; q++) {
            const a = q * 2.1 + e.seed, kk = (e.t * 1.4 + q * 0.33) % 1;
            c.globalAlpha = fade * Math.sin(kk * Math.PI);
            c.fillStyle = '#fff6a8';
            star(c, x + Math.cos(a) * s * 1.0, yTop + Math.sin(a) * s * 0.5 - s * 0.2, s * 0.26, e.t * 2, 4, 0.35); c.fill();
          }
          break;
        }
      }
      c.restore();
    }
  }
}
