// かさねて かく ちいさな え（ひかりの つぶ・しずく・きもちの しるし）。
// りんかくせん や べたぬり は つかわず、ひかり・つや・かげ で「そこに ある もの」に みせる。
const TAU = Math.PI * 2;
const cache = new Map();

function mk(size, draw) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const c = cv.getContext('2d');
  draw(c, size);
  return cv;
}
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

// つやの ある かたまり（path: かたちを つくる かんすう）
function glossy(c, S, path, col, o) {
  o = o || {};
  // おちる かげ
  c.save();
  c.shadowColor = 'rgba(20,10,0,0.38)'; c.shadowBlur = S * 0.07; c.shadowOffsetY = S * 0.035;
  c.fillStyle = col; path(c); c.fill();
  c.restore();
  // からだ（うえが あかるく、したが くらい）
  const g = c.createRadialGradient(S * 0.38, S * 0.3, S * 0.04, S * 0.5, S * 0.52, S * 0.6);
  g.addColorStop(0, shade(col, 0.5)); g.addColorStop(0.45, col); g.addColorStop(1, shade(col, -0.42));
  c.fillStyle = g; path(c); c.fill();
  c.save(); path(c); c.clip();
  // したからの てりかえし
  const b = c.createLinearGradient(0, S * 0.6, 0, S);
  b.addColorStop(0, 'rgba(255,255,255,0)'); b.addColorStop(1, o.bounce || 'rgba(255,230,200,0.28)');
  c.fillStyle = b; c.fillRect(0, 0, S, S);
  // ハイライト
  const hx = S * (o.hx || 0.37), hy = S * (o.hy || 0.27);
  const h = c.createRadialGradient(hx, hy, 0, hx, hy, S * 0.17);
  h.addColorStop(0, 'rgba(255,255,255,0.95)'); h.addColorStop(0.35, 'rgba(255,255,255,0.55)'); h.addColorStop(1, 'rgba(255,255,255,0)');
  c.translate(hx, hy); c.rotate(-0.6); c.scale(1.5, 0.75); c.translate(-hx, -hy);
  c.fillStyle = h; c.fillRect(0, 0, S, S);
  c.restore();
}

const P = {
  heart(c, S) {
    const x = S / 2, y = S * 0.5, s = S * 0.36;
    c.beginPath(); c.moveTo(x, y + s * 0.95);
    c.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.8, y - s * 1.15, x, y - s * 0.4);
    c.bezierCurveTo(x + s * 0.8, y - s * 1.15, x + s * 1.5, y - s * 0.1, x, y + s * 0.95); c.closePath();
  },
  star(c, S) {
    const x = S / 2, y = S * 0.52, r = S * 0.38;
    c.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.52 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    c.closePath();
  },
  drop(c, S) {
    const x = S / 2, y = S * 0.56, r = S * 0.24;
    c.beginPath(); c.moveTo(x, y - r * 2.1);
    c.bezierCurveTo(x + r * 1.45, y - r * 0.1, x + r, y + r, x, y + r);
    c.bezierCurveTo(x - r, y + r, x - r * 1.45, y - r * 0.1, x, y - r * 2.1); c.closePath();
  },
  bang(c, S) {
    const x = S / 2, w = S * 0.11;
    c.beginPath(); c.moveTo(x - w * 1.25, S * 0.14); c.quadraticCurveTo(x, S * 0.08, x + w * 1.25, S * 0.14);
    c.lineTo(x + w * 0.55, S * 0.6); c.quadraticCurveTo(x, S * 0.66, x - w * 0.55, S * 0.6); c.closePath();
    c.moveTo(x + w, S * 0.8); c.arc(x, S * 0.8, w, 0, TAU);
  },
  note(c, S) {
    const x = S * 0.4, y = S * 0.7, r = S * 0.17;
    c.beginPath(); c.ellipse(x, y, r, r * 0.76, -0.35, 0, TAU);
    c.moveTo(x + r * 0.72, y - r * 0.2); c.lineTo(x + r * 0.72, S * 0.16); c.lineTo(x + r * 2.3, S * 0.27); c.lineTo(x + r * 2.3, S * 0.42); c.lineTo(x + r * 1.02, S * 0.33); c.lineTo(x + r * 1.02, y); c.closePath();
  },
};

const MAKE = {
  heart: () => mk(96, (c, S) => glossy(c, S, (q) => P.heart(q, S), '#ff5f86')),
  star: () => mk(96, (c, S) => glossy(c, S, (q) => P.star(q, S), '#ffc533', { hy: 0.33 })),
  bang: () => mk(96, (c, S) => glossy(c, S, (q) => P.bang(q, S), '#ff5433', { hx: 0.46, hy: 0.2 })),
  note: () => mk(96, (c, S) => glossy(c, S, (q) => P.note(q, S), '#7d63ff', { hx: 0.36, hy: 0.64 })),
  // しずく（ガラスの ように すけて、ふちが こい）
  drop: () => mk(96, (c, S) => {
    c.save(); c.shadowColor = 'rgba(0,30,60,0.3)'; c.shadowBlur = S * 0.06; c.shadowOffsetY = S * 0.03;
    const g = c.createRadialGradient(S * 0.5, S * 0.6, S * 0.02, S * 0.5, S * 0.58, S * 0.3);
    g.addColorStop(0, 'rgba(190,235,255,0.35)'); g.addColorStop(0.7, 'rgba(120,200,250,0.6)'); g.addColorStop(1, 'rgba(40,120,200,0.9)');
    c.fillStyle = g; P.drop(c, S); c.fill(); c.restore();
    c.save(); P.drop(c, S); c.clip();
    const h = c.createRadialGradient(S * 0.42, S * 0.5, 0, S * 0.42, S * 0.5, S * 0.1);
    h.addColorStop(0, 'rgba(255,255,255,1)'); h.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = h; c.fillRect(0, 0, S, S);
    const b = c.createRadialGradient(S * 0.56, S * 0.72, 0, S * 0.56, S * 0.72, S * 0.12);
    b.addColorStop(0, 'rgba(255,255,255,0.55)'); b.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = b; c.fillRect(0, 0, S, S);
    c.restore();
  }),
  // シャボンだま
  bubble: () => mk(96, (c, S) => {
    const x = S / 2, y = S / 2, r = S * 0.4;
    const g = c.createRadialGradient(x, y, r * 0.55, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.03)'); g.addColorStop(0.8, 'rgba(210,235,255,0.25)'); g.addColorStop(0.95, 'rgba(255,220,250,0.7)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    const h = c.createRadialGradient(x - r * 0.35, y - r * 0.4, 0, x - r * 0.35, y - r * 0.4, r * 0.3);
    h.addColorStop(0, 'rgba(255,255,255,0.95)'); h.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = h; c.fillRect(0, 0, S, S);
  }),
  // おこった ときの あかい ゆげ（ねつ）
  hot: () => mk(96, (c, S) => {
    const g = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.48);
    g.addColorStop(0, 'rgba(255,120,60,0.85)'); g.addColorStop(0.4, 'rgba(255,70,50,0.45)'); g.addColorStop(1, 'rgba(255,40,40,0)');
    c.fillStyle = g; c.fillRect(0, 0, S, S);
  }),
  // けむり・ほこり の かたまり
  puff: () => mk(96, (c, S) => {
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4, d = i ? S * 0.14 : 0, x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d * 0.8, r = S * (i ? 0.2 : 0.3);
      const g = c.createRadialGradient(x - r * 0.2, y - r * 0.25, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(0.6, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, S, S);
    }
  }),
  // ひかりの つぶ（レンズに はいった きらめき）
  glint: () => mk(128, (c, S) => {
    const x = S / 2, y = S / 2;
    const g = c.createRadialGradient(x, y, 0, x, y, S * 0.5);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.08, 'rgba(255,250,230,0.85)'); g.addColorStop(0.25, 'rgba(255,235,190,0.22)'); g.addColorStop(1, 'rgba(255,220,160,0)');
    c.fillStyle = g; c.fillRect(0, 0, S, S);
    c.globalCompositeOperation = 'lighter';
    for (const [sx, sy] of [[1, 0.035], [0.035, 1]]) {
      c.save(); c.translate(x, y); c.scale(sx, sy);
      const s = c.createRadialGradient(0, 0, 0, 0, 0, S * 0.5);
      s.addColorStop(0, 'rgba(255,255,255,0.9)'); s.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = s; c.beginPath(); c.arc(0, 0, S * 0.5, 0, TAU); c.fill(); c.restore();
    }
  }),
  // やわらかい ひかりの たま（ボケ）
  bokeh: () => mk(64, (c, S) => {
    const g = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.48);
    g.addColorStop(0, 'rgba(255,255,255,0.5)'); g.addColorStop(0.75, 'rgba(255,255,255,0.42)'); g.addColorStop(0.9, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, S, S);
  }),
  // ひろがる わ（しょうげき）
  ring: () => mk(128, (c, S) => {
    const g = c.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S * 0.5);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.7, 'rgba(255,255,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, S, S);
  }),
};

export function spr(name) {
  let s = cache.get(name);
  if (!s) { s = MAKE[name](); cache.set(name, s); }
  return s;
}
// いろを つけた もの（けむり など）
export function sprTint(name, col) {
  const key = name + col;
  let s = cache.get(key);
  if (!s) {
    const base = spr(name);
    s = mk(base.width, (c, S) => { c.drawImage(base, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = col; c.fillRect(0, 0, S, S); c.globalCompositeOperation = 'destination-in'; c.drawImage(base, 0, 0); });
    cache.set(key, s);
    if (cache.size > 80) cache.delete(cache.keys().next().value);
  }
  return s;
}
// まんなかに おいて かく
export function put(c, s, x, y, size, rot) {
  if (rot) { c.save(); c.translate(x, y); c.rotate(rot); c.drawImage(s, -size / 2, -size / 2, size, size); c.restore(); }
  else c.drawImage(s, x - size / 2, y - size / 2, size, size);
}
