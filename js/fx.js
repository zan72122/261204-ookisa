// ざひょう と おおきさは すべて ワールド（メートル）。cam.sx/sy で がめんへ。
// えんしゅつ の つぶつぶ（ほこり・きらきら・しずく・かんじょうマーク）
import { TAU, clamp } from './util.js';
import { spr, sprTint, put } from './fx_sprites.js';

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
        case 'puff': {
          // ほこり・けむり：やわらかい かたまりが ふくらんで きえる
          c.globalAlpha = (1 - k) * (1 - k) * 0.75;
          put(c, sprTint('puff', o.col), x, y, s * (1.6 + k * 2.6), o.rot || 0);
          break;
        }
        case 'spark': {
          // きらめき：レンズに はいった ひかり
          const tw = Math.sin(k * Math.PI);
          c.globalCompositeOperation = 'lighter';
          c.globalAlpha = tw * 0.8;
          put(c, spr('glint'), x, y, clamp(s * (1.5 + tw * 1.5), 6, 46), o.rot * 0.25);
          if (s > 3) { c.globalAlpha = tw * 0.16; put(c, sprTint('bokeh', o.col), x, y, clamp(s * 1.6, 4, 30), 0); }
          c.globalCompositeOperation = 'source-over';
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
          put(c, spr('drop'), x, y, Math.max(4, s * 3), Math.atan2(o.vy, o.vx) - Math.PI / 2);
          break;
        }
        case 'ring': {
          c.globalAlpha = (1 - k) * 0.7;
          const d = s * (0.6 + k * 2) * 1.25;
          c.save(); c.translate(x, y); c.scale(1, o.flat || 1); c.drawImage(sprTint('ring', o.col), -d / 2, -d / 2, d, d); c.restore();
          break;
        }
        case 'crack': {
          c.globalAlpha = clamp(o.t * 8, 0, 1) * 0.5 * clamp((o.life - o.t) * 2, 0, 1);
          c.strokeStyle = 'rgba(40,28,20,0.9)';
          c.lineWidth = Math.max(0.8, s * 0.018);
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
        case 'line': {
          // はやさの すじ：うごきの ぶれ
          const x2 = x - o.vx * 0.07 * cam.z, y2 = y - o.vy * 0.07 * cam.z;
          const g = c.createLinearGradient(x, y, x2, y2);
          g.addColorStop(0, 'rgba(255,255,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
          c.globalAlpha = (1 - k) * 0.8;
          c.strokeStyle = g;
          c.lineWidth = Math.max(1.5, s * 0.22);
          c.lineCap = 'round';
          c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke();
          break;
        }
        case 'heart':
          c.globalAlpha = k > 0.7 ? (1 - k) * 3.3 : 1;
          put(c, spr('heart'), x, y, Math.max(8, s * 1.5), Math.sin(o.t * 4 + (o.rot || 0)) * 0.2);
          break;
        case 'note':
          c.globalAlpha = k > 0.7 ? (1 - k) * 3.3 : 1;
          put(c, spr('note'), x, y, Math.max(8, s * 1.3), Math.sin(o.t * 5 + (o.rot || 0)) * 0.25);
          break;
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
        case 'anger': { // かっか：あたまから あかい ねつが たちのぼる
          c.globalCompositeOperation = 'lighter';
          for (let q = 0; q < 3; q++) {
            const kk = (e.t * 1.7 + q / 3) % 1;
            c.globalAlpha = fade * (1 - kk) * 0.8 * pop;
            put(c, spr('hot'), x + s * (0.55 + Math.sin(e.t * 9 + q * 2) * 0.12), yTop + s * (0.25 - kk * 1.0), s * (0.7 + kk * 0.7));
          }
          c.globalCompositeOperation = 'source-over';
          c.globalAlpha = fade;
          put(c, spr('bang'), x + s * 0.95, yTop - s * 0.15, s * 0.95 * pop * (1 + Math.sin(e.t * 18) * 0.08), 0.25);
          break;
        }
        case 'steam': { // ぷんぷん：しろい ゆげ
          for (const sx of [-1, 1]) {
            const kk = (e.t * 2.2 + (sx > 0 ? 0.5 : 0)) % 1;
            c.globalAlpha = fade * (1 - kk) * 0.9;
            put(c, spr('puff'), x + sx * s * (0.8 + kk * 0.9), yTop + s * 0.4 - kk * s * 0.8, s * (0.7 + kk * 0.8));
          }
          break;
        }
        case 'sweat': { // あせ：ガラスの しずく
          const kk = (e.t * 1.3) % 1;
          c.globalAlpha = fade * (1 - kk * 0.8);
          put(c, spr('drop'), x + s * 0.95, yTop + s * (0.3 + kk * 1.1), s * 1.05 * pop);
          break;
        }
        case 'stars': { // くらくら：きんいろの ほしが まわる
          for (let q = 0; q < 3; q++) {
            const a = e.t * 5 + q * TAU / 3, dep = Math.sin(a);
            c.globalAlpha = fade * (0.75 + dep * 0.25);
            put(c, spr('star'), x + Math.cos(a) * s * 0.9, yTop - s * 0.25 + dep * s * 0.28, s * (0.62 + dep * 0.12) * pop, a * 0.5);
          }
          break;
        }
        case 'heart':
          put(c, spr('heart'), x + Math.sin(e.t * 5 + e.seed) * s * 0.15, yTop - s * (0.4 + k * 0.8), s * 1.1 * pop, Math.sin(e.t * 4 + e.seed) * 0.15);
          break;
        case 'note':
          put(c, spr('note'), x + s * 0.5 + Math.sin(e.t * 6 + e.seed) * s * 0.2, yTop - s * (0.3 + k * 0.9), s * 1.0 * pop, Math.sin(e.t * 5 + e.seed) * 0.2);
          break;
        case 'bang': // びっくり
          put(c, spr('bang'), x + s * 0.2, yTop - s * 0.55, s * 1.25 * pop * (1 + Math.max(0, 0.2 - e.t) * 1.5));
          break;
        case 'zzz': { // ねむり：シャボンだま
          for (let q = 0; q < 3; q++) {
            const kk = (e.t * 0.6 + q / 3) % 1;
            c.globalAlpha = fade * (1 - kk);
            put(c, spr('bubble'), x + s * (0.5 + kk * 0.8), yTop - kk * s * 1.4, s * (0.3 + kk * 0.55));
          }
          break;
        }
        case 'happy': { // うれしい：ひかりの つぶ
          c.globalCompositeOperation = 'lighter';
          for (let q = 0; q < 3; q++) {
            const a = q * 2.1 + e.seed, kk = (e.t * 1.4 + q * 0.33) % 1;
            c.globalAlpha = fade * Math.sin(kk * Math.PI) * 0.9;
            put(c, spr('glint'), x + Math.cos(a) * s * 1.0, yTop + Math.sin(a) * s * 0.5 - s * 0.2, s * 0.9);
          }
          c.globalCompositeOperation = 'source-over';
          break;
        }
      }
      c.restore();
    }
  }
}
