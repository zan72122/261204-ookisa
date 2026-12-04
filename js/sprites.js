// スプライト（えを あらかじめ ちいさな キャンバスに かいておく）
import { drawItem, drawFace, Pen, C } from './draw.js';

let DPR = 1;
export function setDpr(d) { DPR = d; }

// ---- 3D（WebGL）で かく とき ----
let GLR = null, ICON = null;
const icons = new Map(), iconQ = [];
export function setGL(R, iconLook) { GLR = R; ICON = iconLook; }
function iconShape(item, vk, chibi) {
  let w = item.aw, h = item.ah;
  if (vk === 'lump') return { id: 'lump', w, h };
  if (chibi && item.mat !== 'living') {
    const a = item.aw / item.ah;
    if (a > 2.2) h *= Math.min(1.7, a / 2.2);
    else if (a < 1 / 2.4) w *= Math.min(1.45, 1 / a / 2.4);
  }
  return { id: item.id, w, h };
}
export function iconFor(item, vk, chibi) {
  const key = item.id + '|' + (vk || '') + '|' + (chibi ? 1 : 0);
  if (!icons.has(key)) { icons.set(key, null); iconQ.push({ key, item, vk, chibi }); }
  return icons.get(key);
}
// すこしずつ しゃしんを とる（1フレームに n まい）
export function pumpIcons(n) {
  while (n-- > 0 && iconQ.length && GLR) {
    const q = iconQ.shift(), sh = iconShape(q.item, q.vk, q.chibi);
    icons.set(q.key, GLR.icon(sh.id, 176, ICON, { w: sh.w, h: sh.h, pad: 1.16 }));
  }
  return iconQ.length;
}
export function drawPhoto(ctx, item, vk, chibi, cx, cy, size, rot, round) {
  const im = iconFor(item, vk, chibi);
  ctx.save();
  ctx.translate(cx, cy);
  if (rot) ctx.rotate(rot);
  const r = round == null ? size * 0.2 : round;
  ctx.beginPath();
  if (r >= size / 2) ctx.arc(0, 0, size / 2, 0, Math.PI * 2);
  else { const x = -size / 2, y = -size / 2, w = size, h = size; ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  if (im) { ctx.save(); ctx.clip(); ctx.drawImage(im, -size / 2, -size / 2, size, size); ctx.restore(); }
  else { ctx.fillStyle = '#ece6d8'; ctx.fill(); }
  ctx.restore();
}

const PADF = 0.04;
const cache = new Map();
const tiles = new Map();
const masks = new Map();
const colors = new Map();

function variantObj(vk) { return vk ? { [vk]: 1 } : {}; }

// みずの かたまり（まほうで かたまった みず）
function lumpFace(item) {
  return { x: item.aw / 2, y: item.ah * 0.52, s: Math.min(item.aw, item.ah) * 0.27, blush: '#ff9fb5' };
}
function paintLump(ctx, item, expr) {
  const lw = Math.min(item.aw, item.ah) * 0.035;
  const p = new Pen(ctx, lw);
  const { aw, ah } = item;
  const r = Math.min(aw, ah) * 0.24;
  p.r(lw, lw, aw - lw * 2, ah - lw * 2, r, C.water, { s: '#3b93c9' });
  p.r(lw * 2.2, lw * 2.2, aw - lw * 4.4, Math.max(ah * 0.16, lw * 2), r * 0.6, '#c4efff', { o: 0, a: 0.75 });
  p.hi(aw * 0.2, ah * 0.36, Math.min(aw, ah) * 0.06, Math.min(aw, ah) * 0.12, 0.4, 0.7);
  drawFace(ctx, lumpFace(item), expr || 'normal');
}

function paint(ctx, item, expr, vk) {
  if (vk === 'lump') paintLump(ctx, item, expr);
  else drawItem(ctx, item, expr, variantObj(vk));
}

function bucket(item, need) {
  const maxDim = Math.max(item.aw, item.ah);
  let b = Math.pow(2, Math.ceil(Math.log2(Math.max(need, 1e-6))));
  const minB = Math.pow(2, Math.ceil(Math.log2(10 / maxDim)));
  if (b < minB) b = minB;
  return b;
}

export function getSprite(item, expr, vk, need) {
  const b = bucket(item, need);
  const maxDim = Math.max(item.aw, item.ah);
  if (maxDim * b > 1300) return null;
  const key = item.id + '|' + expr + '|' + (vk || '') + '|' + b;
  let sp = cache.get(key);
  if (sp) sp.last = ++tick;
  if (!sp) {
    const pad = maxDim * PADF;
    const cv = document.createElement('canvas');
    cv.width = Math.max(2, Math.ceil((item.aw + pad * 2) * b));
    cv.height = Math.max(2, Math.ceil((item.ah + pad * 2) * b));
    const c = cv.getContext('2d');
    c.scale(b, b);
    c.translate(pad, pad);
    paint(c, item, expr, vk);
    sp = { cv, b, pad, w: cv.width / b, h: cv.height / b, last: ++tick, bytes: cv.width * cv.height * 4 };
    cache.set(key, sp);
    total += sp.bytes;
    if (total > LIMIT) evict();
  }
  return sp;
}

// メモリを つかいすぎない ように、ながく つかって いない えを すてる（iPad の Safari たいさく）
const LIMIT = 110e6;
let tick = 0, total = 0;
function evict() {
  const list = [...cache.entries()].sort((a, b) => a[1].last - b[1].last);
  for (const [k, sp] of list) {
    if (total < LIMIT * 0.6) break;
    if (sp.last === tick) continue;
    total -= sp.bytes;
    sp.cv.width = 0; sp.cv.height = 0;
    cache.delete(k);
  }
}

// まんなか (cx,cy) に、おおきさ (w,h) で かく。ctx は CSSピクセル（DPR ずみ）
export function drawItemAt(ctx, item, expr, vk, cx, cy, w, h, rot, flip, alpha) {
  if (w < 0.3 && h < 0.3) return;
  const sx = w / item.aw, sy = h / item.ah;
  let sp = getSprite(item, expr || 'normal', vk, Math.max(sx, sy) * DPR);
  // がめんより ずっと おおきく うつる ときは、せんで かきなおさず、いちばん おおきな えを ひきのばす（おもく ならない ように）
  if (!sp && Math.max(w, h) * DPR > 3200) sp = getSprite(item, expr || 'normal', vk, 1300 / Math.max(item.aw, item.ah) / 2 * 1.01);
  if (sp && !rot && !flip && (alpha == null || alpha >= 1)) {
    ctx.drawImage(sp.cv, cx - w / 2 - sp.pad * sx, cy - h / 2 - sp.pad * sy, sp.w * sx, sp.h * sy);
    return;
  }
  ctx.save();
  ctx.translate(cx, cy);
  if (rot) ctx.rotate(rot);
  ctx.scale(flip ? -sx : sx, sy);
  if (alpha != null && alpha < 1) ctx.globalAlpha *= alpha;
  if (sp) ctx.drawImage(sp.cv, -item.aw / 2 - sp.pad, -item.ah / 2 - sp.pad, sp.w, sp.h);
  else { ctx.translate(-item.aw / 2, -item.ah / 2); paint(ctx, item, expr || 'normal', vk); }
  ctx.restore();
}

// タイル（しきつめ もよう よう。よはく なし）
export function getTile(item, expr, vk, need) {
  let b = bucket(item, need);
  const md = Math.max(item.aw, item.ah);
  while (md * b > 520 && b > 1e-3) b /= 2;      // タイルは おおきく しすぎない
  const key = item.id + '|' + expr + '|' + (vk || '') + '|' + b;
  let t = tiles.get(key);
  if (!t) {
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(item.aw * b));
    cv.height = Math.max(1, Math.round(item.ah * b));
    const c = cv.getContext('2d');
    c.scale(cv.width / item.aw, cv.height / item.ah);
    paint(c, item, expr, vk);
    t = { cv, pat: null };
    tiles.set(key, t);
  }
  return t;
}

// しきつめ: (x,y) から cols×rows こ、1こ の おおきさ cw×ch（CSS px）。ctx の へんかんは そのまま
export function fillTiles(ctx, item, expr, vk, x, y, cols, rows, cw, ch) {
  const t = getTile(item, expr || 'normal', vk, Math.max(cw / item.aw, ch / item.ah) * DPR);
  if (!t.pat) t.pat = ctx.createPattern(t.cv, 'repeat');
  const m = new DOMMatrix();
  m.translateSelf(x, y);
  m.scaleSelf(cw / t.cv.width, ch / t.cv.height);
  t.pat.setTransform(m);
  ctx.fillStyle = t.pat;
  ctx.fillRect(x, y, cols * cw, rows * ch);
}

// へいきんの いろ
export function avgColor(item, vk) {
  const key = item.id + '|' + (vk || '');
  let col = colors.get(key);
  if (!col && GLR) {
    const M = GLR.models[vk === 'lump' ? 'lump' : item.id], a = M ? M.j.avg : [0.5, 0.5, 0.5];
    col = { r: a[0] * 255, g: a[1] * 255, b: a[2] * 255, cover: M && M.j.cover != null ? M.j.cover : 0.7 };
    col.css = `rgb(${col.r | 0},${col.g | 0},${col.b | 0})`;
    colors.set(key, col);
  }
  if (!col) {
    const cv = document.createElement('canvas');
    const s = 24 / Math.max(item.aw, item.ah);
    cv.width = Math.max(1, Math.round(item.aw * s)); cv.height = Math.max(1, Math.round(item.ah * s));
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.scale(cv.width / item.aw, cv.height / item.ah);
    paint(c, item, 'none', vk);
    const d = c.getImageData(0, 0, cv.width, cv.height).data;
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3] / 255;
      r += d[i] * a; g += d[i + 1] * a; b += d[i + 2] * a; n += a;
    }
    n = n || 1;
    col = { r: r / n, g: g / n, b: b / n, cover: n / (cv.width * cv.height) };
    col.css = `rgb(${col.r | 0},${col.g | 0},${col.b | 0})`;
    colors.set(key, col);
  }
  return col;
}

// シルエット（かたち の マスク）
export function getMask(item, vk) {
  const key = item.id + '|' + (vk || '');
  let m = masks.get(key);
  if (!m && GLR) {
    const t = GLR.maskTex(item.id);
    if (t) {
      const { w, h, px } = t;
      m = { w, h, a: px, inside(u, v) { if (u < 0 || u >= 1 || v < 0 || v >= 1) return false; return px[Math.floor(v * h) * w + Math.floor(u * w)] > 100; } };
      masks.set(key, m);
    }
  }
  if (!m) {
    const s = 200 / Math.max(item.aw, item.ah);
    const w = Math.max(2, Math.round(item.aw * s)), h = Math.max(2, Math.round(item.ah * s));
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.scale(w / item.aw, h / item.ah);
    paint(c, item, 'none', vk);
    const d = c.getImageData(0, 0, w, h).data;
    const a = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) a[i] = d[i * 4 + 3];
    m = {
      w, h, a,
      // u,v: 0..1（はこの なかの いち）
      inside(u, v) {
        if (u < 0 || u >= 1 || v < 0 || v >= 1) return false;
        return a[Math.floor(v * h) * w + Math.floor(u * w)] > 100;
      },
    };
    masks.set(key, m);
  }
  return m;
}

// アイコン（わくに おさまる ように かく）
// chibi: ほそながい ものを すこし ずんぐり させて みやすく する（たなの アイコン用）
export function drawIcon(ctx, item, cx, cy, size, expr, rot, vk, chibi) {
  if (GLR) { drawPhoto(ctx, item, vk, chibi, cx, cy, size * 1.12, rot || 0); return; }
  const s = Math.min(size / item.aw, size / item.ah);
  let w = item.aw * s, h = item.ah * s;
  if (chibi && item.mat !== 'living') {
    const a = item.aw / item.ah;
    if (a > 2.2) h *= Math.min(1.7, a / 2.2);
    else if (a < 1 / 2.4) w *= Math.min(1.45, 1 / a / 2.4);
  }
  drawItemAt(ctx, item, expr || 'normal', vk, cx, cy, w, h, rot || 0, false, 1);
}
