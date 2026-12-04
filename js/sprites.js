// アイコン（3D モデルを ちいさく とった しゃしん）と、モデルの いろ・かたち
let GLR = null, ICON = null, ICON_DEEP = null;
const DEEP = { cup: 1, bathtub: 1 };
const icons = new Map(), iconQ = [];
export function setGL(R, iconLook, deepLook) { GLR = R; ICON = iconLook; ICON_DEEP = deepLook || iconLook; }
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
    icons.set(q.key, GLR.icon(sh.id, 176, DEEP[sh.id] ? ICON_DEEP : ICON, { w: sh.w, h: sh.h, pad: 1.16 }));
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

const masks = new Map();
const colors = new Map();

// へいきんの いろ
export function avgColor(item, vk) {
  const key = item.id + '|' + (vk || '');
  let col = colors.get(key);
  if (!col) {
    const M = GLR && GLR.models[vk === 'lump' ? 'lump' : vk === 'cone' ? 'cone' : item.id], a = M ? M.j.avg : [0.5, 0.5, 0.5];
    col = { r: a[0] * 255, g: a[1] * 255, b: a[2] * 255, cover: M && M.j.cover != null ? M.j.cover : 0.7 };
    col.css = `rgb(${col.r | 0},${col.g | 0},${col.b | 0})`;
    if (M) colors.set(key, col);
  }
  return col;
}

// シルエット（かたち の マスク）  u,v: 0..1（はこの なかの いち）
const BOX = { w: 1, h: 1, a: new Uint8Array([255]), inside(u, v) { return u >= 0 && u < 1 && v >= 0 && v < 1; } };
export function getMask(item, vk) {
  const key = item.id + '|' + (vk || '');
  let m = masks.get(key);
  if (!m) {
    const t = GLR && GLR.maskTex(item.id);
    if (!t) return BOX;
    const { w, h, px } = t;
    m = { w, h, a: px, inside(u, v) { if (u < 0 || u >= 1 || v < 0 || v >= 1) return false; return px[Math.floor(v * h) * w + Math.floor(u * w)] > 100; } };
    masks.set(key, m);
  }
  return m;
}

// アイコン（わくに おさまる ように かく）
// chibi: ほそながい ものを すこし ずんぐり させて みやすく する（たなの アイコン用）
export function drawIcon(ctx, item, cx, cy, size, expr, rot, vk, chibi) {
  drawPhoto(ctx, item, vk, chibi, cx, cy, size * 1.12, rot || 0);
}
