// えを かく ための どうぐ（ペン と かお）
// すべての アイテムは「デザインたんい」の はこ (aw × ah) の なかに かく。

export const OUT = '#5a3d2b'; // りんかくの いろ

export const C = {
  skin: '#ffd8b5', skin2: '#f3b98f', blush: '#ff8a9a', hair: '#5b3a29',
  blue: '#5aa9e6', navy: '#3b5b92', sky: '#bfe6ff', red: '#f25f5c', pink: '#ff8fb1',
  yellow: '#ffd166', green: '#7bc950', dgreen: '#3f9b57', orange: '#ff9f43',
  purple: '#b388eb', gray: '#aab4c0', dgray: '#6b7480', white: '#fffdf8',
  water: '#6ecbf5', water2: '#a9e4ff', wood: '#e0a96d', cream: '#fff1c9',
  brown: '#a9714b', black: '#3a2a22',
};

export class Pen {
  constructor(ctx, lw) {
    this.x = ctx;
    this.lw = lw;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
  }
  _fs(path, fill, o) {
    const c = this.x;
    o = o || {};
    if (o.a != null) { c.save(); c.globalAlpha *= o.a; }
    if (fill) { c.fillStyle = fill; c.fill(path); }
    if (o.o !== 0) {
      c.strokeStyle = o.s || OUT;
      c.lineWidth = this.lw * (o.lw || 1);
      c.stroke(path);
    }
    if (o.a != null) c.restore();
  }
  // SVG パスもじれつ
  p(d, fill, o) { this._fs(new Path2D(d), fill, o); return this; }
  // だえん
  e(cx, cy, rx, ry, fill, o) {
    const p = new Path2D();
    p.ellipse(cx, cy, rx, ry, (o && o.rot) || 0, 0, Math.PI * 2);
    this._fs(p, fill, o); return this;
  }
  // まる
  c(cx, cy, r, fill, o) { return this.e(cx, cy, r, r, fill, o); }
  // かどまる しかく
  r(x, y, w, h, rad, fill, o) {
    const p = new Path2D();
    const r = Math.min(rad || 0, w / 2, h / 2);
    p.moveTo(x + r, y);
    p.lineTo(x + w - r, y); p.arcTo(x + w, y, x + w, y + r, r);
    p.lineTo(x + w, y + h - r); p.arcTo(x + w, y + h, x + w - r, y + h, r);
    p.lineTo(x + r, y + h); p.arcTo(x, y + h, x, y + h - r, r);
    p.lineTo(x, y + r); p.arcTo(x, y, x + r, y, r);
    p.closePath();
    this._fs(p, fill, o); return this;
  }
  // せん だけ
  l(d, o) {
    const c = this.x;
    o = o || {};
    c.save();
    if (o.a != null) c.globalAlpha *= o.a;
    c.strokeStyle = o.s || OUT;
    c.lineWidth = this.lw * (o.lw || 1);
    c.stroke(new Path2D(d));
    c.restore();
    return this;
  }
  // チューブ（りんかくつきの ふとい せん。てあし・しっぽ・ひも など）
  t(d, fill, w, o) {
    const c = this.x, path = new Path2D(d);
    o = o || {};
    c.save();
    if (o.a != null) c.globalAlpha *= o.a;
    if (o.butt) c.lineCap = 'butt';
    if (o.o !== 0) { c.strokeStyle = o.s || OUT; c.lineWidth = w + this.lw * 2 * (o.lw || 1); c.stroke(path); }
    c.strokeStyle = fill; c.lineWidth = w; c.stroke(path);
    c.restore();
    return this;
  }
  // たかっけい
  poly(pts, fill, o) {
    const p = new Path2D();
    p.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]);
    p.closePath();
    this._fs(p, fill, o); return this;
  }
  // ひかり（しろい ハイライト）
  hi(cx, cy, rx, ry, rot, a) {
    return this.e(cx, cy, rx, ry, '#ffffff', { o: 0, a: a == null ? 0.4 : a, rot: rot || 0 });
  }
}

// ---------------------------------------------------------------
// かお
// f = {x, y, s}  x,y: かおの ちゅうしん / s: め と め の きょり くらい
// expr: normal happy wow worry angry dizzy squeeze sleep laugh scared blink yum
// ---------------------------------------------------------------
export function drawFace(ctx, f, expr, o) {
  if (!f) return;
  o = o || {};
  const s = f.s, x = f.x, y = f.y;
  const ex = s * 0.5, er = s * 0.14;
  const ink = f.ink || '#3a2a22';
  const c = ctx;
  c.save();
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.strokeStyle = ink; c.fillStyle = ink;
  const lw = s * 0.085;
  c.lineWidth = lw;

  // ほっぺ
  if (!f.noBlush) {
    c.save();
    c.globalAlpha *= (expr === 'angry' ? 0.75 : 0.5);
    c.fillStyle = expr === 'angry' ? '#ff5a5a' : (f.blush || C.blush);
    for (const sx of [-1, 1]) {
      c.beginPath();
      c.ellipse(x + sx * s * 0.82, y + s * 0.3, s * 0.2, s * 0.13, 0, 0, 7);
      c.fill();
    }
    c.restore();
  }

  const dotEye = (cx, cy, r) => {
    c.beginPath(); c.arc(cx, cy, r, 0, 7); c.fill();
    c.save(); c.fillStyle = '#fff';
    c.beginPath(); c.arc(cx - r * 0.3, cy - r * 0.35, r * 0.38, 0, 7); c.fill();
    c.restore();
  };
  const arcEye = (cx, cy, up) => { // ^ ^  または  ‿ ‿
    c.beginPath();
    if (up) c.arc(cx, cy + er * 0.6, er * 1.25, Math.PI * 1.15, Math.PI * 1.85);
    else c.arc(cx, cy - er * 0.7, er * 1.25, Math.PI * 0.15, Math.PI * 0.85);
    c.stroke();
  };
  const brow = (sx, slant) => { // slant>0: おこり  <0: こまり
    c.beginPath();
    c.moveTo(x + sx * (ex - er * 1.5), y - er * 2.0 - slant * er * 0.9 * 1);
    c.lineTo(x + sx * (ex + er * 1.5), y - er * 2.0 + slant * er * 0.9 * 1);
    c.stroke();
  };

  // --- め ---
  switch (expr) {
    case 'happy': case 'laugh': case 'yum':
      arcEye(x - ex, y, true); arcEye(x + ex, y, true); break;
    case 'sleep':
      arcEye(x - ex, y, false); arcEye(x + ex, y, false); break;
    case 'blink':
      c.beginPath(); c.moveTo(x - ex - er, y); c.lineTo(x - ex + er, y);
      c.moveTo(x + ex - er, y); c.lineTo(x + ex + er, y); c.stroke(); break;
    case 'wow': case 'scared':
      for (const sx of [-1, 1]) {
        c.save(); c.fillStyle = '#fff';
        c.beginPath(); c.arc(x + sx * ex, y, er * 1.7, 0, 7); c.fill(); c.stroke();
        c.restore();
        c.beginPath(); c.arc(x + sx * ex, y, er * (expr === 'scared' ? 0.5 : 0.8), 0, 7); c.fill();
      }
      break;
    case 'squeeze': // > <
      for (const sx of [-1, 1]) {
        c.beginPath();
        c.moveTo(x + sx * (ex + er * 1.1), y - er * 1.1);
        c.lineTo(x + sx * (ex - er * 0.9), y);
        c.lineTo(x + sx * (ex + er * 1.1), y + er * 1.1);
        c.stroke();
      }
      break;
    case 'dizzy': // ぐるぐる
      for (const sx of [-1, 1]) {
        c.save(); c.lineWidth = lw * 0.8;
        c.beginPath();
        const cx = x + sx * ex;
        for (let a = 0; a < Math.PI * 4.2; a += 0.3) {
          const r = er * 0.2 + (a / (Math.PI * 4.2)) * er * 1.5;
          const px = cx + Math.cos(a) * r, py = y + Math.sin(a) * r;
          if (a === 0) c.moveTo(px, py); else c.lineTo(px, py);
        }
        c.stroke(); c.restore();
      }
      break;
    case 'angry':
      dotEye(x - ex, y + er * 0.2, er); dotEye(x + ex, y + er * 0.2, er);
      brow(-1, -1.3); brow(1, -1.3);
      break;
    case 'worry':
      dotEye(x - ex, y, er); dotEye(x + ex, y, er);
      brow(-1, 1.1); brow(1, 1.1);
      break;
    default:
      dotEye(x - ex, y, er * 1.08); dotEye(x + ex, y, er * 1.08);
  }

  // --- くち ---
  const my = y + s * 0.42;
  c.lineWidth = lw;
  switch (expr) {
    case 'happy':
      c.beginPath(); c.arc(x, my - s * 0.1, s * 0.2, Math.PI * 0.1, Math.PI * 0.9); c.stroke(); break;
    case 'laugh': case 'yum': {
      c.save();
      c.fillStyle = '#b5413f';
      c.beginPath();
      c.moveTo(x - s * 0.24, my - s * 0.1);
      c.quadraticCurveTo(x, my + s * 0.42, x + s * 0.24, my - s * 0.1);
      c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#ff9aa8';
      c.beginPath(); c.ellipse(x, my + s * 0.12, s * 0.1, s * 0.06, 0, 0, 7); c.fill();
      c.restore();
      break;
    }
    case 'wow':
      c.save(); c.fillStyle = '#b5413f';
      c.beginPath(); c.ellipse(x, my + s * 0.02, s * 0.1, s * 0.13, 0, 0, 7); c.fill(); c.stroke();
      c.restore(); break;
    case 'scared': {
      c.save(); c.fillStyle = '#b5413f';
      c.beginPath();
      c.moveTo(x - s * 0.22, my);
      c.quadraticCurveTo(x - s * 0.1, my - s * 0.14, x, my - s * 0.04);
      c.quadraticCurveTo(x + s * 0.1, my - s * 0.14, x + s * 0.22, my);
      c.quadraticCurveTo(x, my + s * 0.36, x - s * 0.22, my);
      c.closePath(); c.fill(); c.stroke();
      c.restore(); break;
    }
    case 'angry':
      c.beginPath(); c.arc(x, my + s * 0.16, s * 0.18, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); break;
    case 'worry': case 'dizzy': case 'squeeze': {
      c.beginPath();
      const w = s * 0.24;
      c.moveTo(x - w, my);
      c.quadraticCurveTo(x - w * 0.5, my - s * 0.1, x, my);
      c.quadraticCurveTo(x + w * 0.5, my + s * 0.1, x + w, my);
      c.stroke(); break;
    }
    case 'sleep':
      c.save(); c.fillStyle = '#b5413f';
      c.beginPath(); c.arc(x, my, s * 0.06, 0, 7); c.fill(); c.restore(); break;
    default:
      c.beginPath(); c.arc(x, my - s * 0.12, s * 0.16, Math.PI * 0.15, Math.PI * 0.85); c.stroke();
  }
  c.restore();
}

// アイテムを デザインたんい で かく（原点は はこの ひだりうえ）
export function drawItem(ctx, item, expr, variant) {
  const pen = new Pen(ctx, item.lw || Math.max(item.aw, item.ah) * 0.022);
  item.draw(pen, variant || {});
  const f = (variant && variant.face) || item.face;
  if (f && expr !== 'none' && !(variant && variant.noFace)) drawFace(ctx, f, expr || 'normal');
}
