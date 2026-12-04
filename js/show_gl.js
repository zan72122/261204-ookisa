// くらべっこ の え を 3D で かく（WebGL）。ゲームの うごき（show.js / real.js）は そのまま
import { Show, FZ } from './show.js';
import { clamp, ease } from './util.js';

const P = Show.prototype;

// きもち → うごき（かお では なく、からだの うごきと いろで つたえる）
const EX = {
  normal: null, none: null, blink: null,
  happy: { hop: 0.5 },
  laugh: { hop: 1, sway: 0.5 },
  yum: { hop: 0.7 },
  wow: { stretch: 0.05 },
  worry: { shake: 0.35 },
  scared: { shake: 1, lean: 0.06 },
  angry: { flush: 1, shake: 0.7, puff: 0.05 },
  squeeze: { flush: 0.45, shake: 0.25 },
  dizzy: { sway: 2.2 },
  sleep: { breathe: 1, lean: 0.1 },
};

const free0 = (u) => u.mode !== 'phys' && !u.rot;
function modelId(u) { return u.vk === 'lump' ? 'lump' : u.vk === 'cone' ? 'cone' : u.item.id; }
function hexRgb(c) { const n = parseInt(c.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
const WATER = '#6ecbf5';

// ものの おくゆき（ワールド）
P.depthW = function (R, item, w, h) {
  const k = Math.sqrt((w / item.aw) * (h / item.ah));
  return R.depthOf(item.id) * k;
};

// おおきい ものの おくゆきの いち
P.bigZ = function (R) {
  const B = this.bigU;
  if (!B) return 0;
  const bd = this.depthW(R, B.item, B.w, B.h), ud = this.depthW(R, this.unit, this.uw, this.uh);
  const back = -(bd / 2 + ud / 2 + Math.max(ud, bd) * 0.06);
  if (this.mode === 'h' && this.front) return back;
  if (this.mode === 'v' && !this.cont) {
    // まほうが きれたら うしろへ さがる（なかみが まえに こぼれる）
    const want = (this.state === 'real' || this.state === 'settled') ? 1 : 0;
    this.vPush = (this.vPush || 0) + (want - (this.vPush || 0)) * Math.min(1, (this.dt || 0.016) * 5);
    return back * this.vPush;
  }
  return 0;
};

// ---- 1こ（または かたまり）を おく ----
P.emitUnit = function (R, V, u, z, force) {
  if (u.mode === 'gone' || u.alpha <= 0.01 || (u.shown <= 0 && !force)) return;
  const W = u.w, H = u.h;
  if (!z) {
    const r = Math.max(W, H) * 0.8 + 20 / V.z;
    if (u.x + r < V.x0 || u.x - r > V.x1 || u.y + r < V.y0 || u.y - r > V.y1) return;
  }
  u.gz = z;
  let sx = u.sx, sy = u.sy;
  if (u.q) { sy *= 1 - u.q; sx *= 1 + u.q * 0.7; }
  const id = modelId(u), mo = this.motion || {};
  if (u.kx * u.ky === 1) {
    let p = 1;
    if (u.pop < 1) p = mo.pop ? mo.pop(u.pop) : ease.outBack(u.pop);
    let w = W * sx, h = H * sy;
    if (u.pop < 1 && mo.popSquash) { const k = mo.popSquash(u.pop); h *= k; w *= 2 - k; }
    w *= p; h *= p;
    const off = u.mode === 'phys' ? 0 : (H * u.sy * p * u.q) / 2 + (H * u.sy - h) * 0.5 * (u.pop < 1 ? 1 : 0);
    let x = u.x - Math.sin(u.rot) * off, y = u.y + Math.cos(u.rot) * off, rot = u.rot;
    if (u.pop < 1 && mo.drop) y -= mo.drop(u.pop) * H * (u.isBig ? 0.25 : 1);     // うえから おちてくる
    if (mo.thud && !u.isBig) { if (u.pop >= 0.7 && u._pp < 0.7 && Math.max(w, h) * V.z > 26) this.cam.shake(clamp(Math.max(w, h) * V.z / 900, 0.03, 0.22)); u._pp = u.pop; }
    const o = { z, seed: u.idx * 0.137 + (u.isBig ? 0.5 : 0), px: Math.max(w, h) * V.z };
    if (u.clipY != null) o.clipY = u.clipY;
    // きもち
    const e = EX[u.expr], t = this.t, ph = u.idx * 1.7;
    const small = Math.max(w, h) * V.z < 5;
    if (e && !small) {
      const free = u.mode !== 'phys';
      if (e.flush) o.flush = e.flush;
      if (e.shake) x += Math.sin(t * 43 + ph) * w * 0.018 * e.shake;
      if (e.hop && free) {
        const k = Math.abs(Math.sin(t * 5.2 + ph));
        if (mo.antic) { const c = Math.max(0, 0.28 - k) / 0.28; const sq = 1 - 0.1 * c * e.hop; y += h * (1 - sq) / 2; h *= sq; w *= 2 - sq; y -= Math.pow(k, 1.5) * h * 0.075 * e.hop; }   // ちぢんでから とぶ
        else y -= k * k * h * 0.045 * e.hop * (mo.hopK || 1);
      }
      if (e.sway) rot += Math.sin(t * 3.1 + ph) * 0.055 * e.sway;
      if (e.lean) rot += e.lean * (u.flip ? -1 : 1);
      if (e.breathe) { const k = 1 + Math.sin(t * 1.6 + ph) * 0.025; y += h * (1 - k) / 2; h *= k; }
      if (e.stretch) { y -= h * e.stretch / 2; h *= 1 + e.stretch; }
      if (e.puff) { w *= 1 + e.puff * (0.6 + 0.4 * Math.sin(t * 9 + ph)); }
    }
    // しなり・ゆれ（二次運動）
    if (!small) {
      const vx = u._lx != null ? (u.x - u._lx) / Math.max(this.dt || 0.016, 0.004) : 0;
      u._lx = u.x;
      // ばねで おくれて ついてくる（k: かたさ d: おさまりやすさ）
      const tgt = clamp(-vx / Math.max(h, 1e-9) * (mo.lag || 0.03), -0.4, 0.4);
      u._bv = ((u._bv || 0) + (tgt - (u._b || 0)) * (mo.k || 0.16)) * (1 - (mo.d || 0.4));
      u._b = clamp((u._b || 0) + u._bv, -0.5, 0.5);
      if (mo.jelly && u.pop >= 1 && u._pj !== 1) { u._bv += 0.07 * (u.idx % 2 ? 1 : -1); u._pj = 1; }
      if (Math.abs(u._b) > 0.002) o.bend = u._b;
      if (mo.idle && u.mode !== 'phys') {
        const mat = u.item.mat, liv = mat === 'living' || mat === 'floaty' || mat === 'soft' || mat === 'melty';
        if (liv) o.wob = mo.idle * (mat === 'floaty' ? 0.05 : 0.016);
        if (mo.breath && (mat === 'living' || mo.idle > 2) && free0(u)) { const k = 1 + Math.sin(t * (u.isBig ? 1.1 : 1.9) + ph) * (u.isBig ? 0.008 : 0.018); y += h * (1 - k) / 2; h *= k; w *= 2 - k; }
        if (mo.dangle && liv) rot += Math.sin(t * 2.1 + ph) * 0.012 + (u._b || 0) * 0.25;
      }
    }
    if (u.glow) o.glow = u.glow;
    // ちいさく うつる ものは「しゃしん」で かく（さんかくの かずを おさえる）
    const M = R.models[id], cost = M ? M.lo.ni / 3 : 0;
    if (!u.isBig && u.clipY == null && (o.px < 30 || (this._tri > 1.3e6 * this._triK && o.px < 90)) && R.impostor(id, id, u.cw, u.ch)) {
      R.tiles(id, x - w / 2, y - h / 2, x + w / 2, y + h / 2, z, 1, 1, u.flip, u.alpha, null, rot, x, y);
      return;
    }
    this._tri += cost;
    R.item(id, x, y, w, h, rot, u.flip, u.alpha, o);
    return;
  }
  // かたまり
  const kx = u.kx, ky = u.ky, shown = u.shown;
  const cw = u.cw * sx, ch = u.ch * sy;
  const fullRows = Math.min(ky, Math.floor(shown / kx)), rem = fullRows < ky ? shown - fullRows * kx : 0;
  const x0 = u.x - kx * cw / 2, yB = u.y + H / 2;
  const cellPx = Math.min(cw, ch) * V.z;
  let single = cellPx >= 26 && !u.rot;
  let r0 = 0, r1 = 0, c0 = 0, c1 = 0;
  if (single) {
    r0 = clamp(Math.floor((yB - V.y1) / ch) - 1, 0, ky); r1 = clamp(Math.ceil((yB - V.y0) / ch) + 1, 0, ky);
    c0 = clamp(Math.floor((V.x0 - x0) / cw) - 1, 0, kx); c1 = clamp(Math.ceil((V.x1 - x0) / cw) + 1, 0, kx);
    const M = R.models[id], need = (r1 - r0) * (c1 - c0) * (M ? M.lo.ni / 3 : 0);
    if ((r1 - r0) * (c1 - c0) > 700 || (this._tri + need > 1.5e6 * this._triK && cellPx < 90)) single = false;
    else this._tri += need;
  }
  if (single) {
    const px = Math.max(cw, ch) * V.z;
    for (let r = r0; r < r1; r++) for (let q = c0; q < c1; q++) {
      const col = u.rtl ? kx - 1 - q : q;
      const i = r * kx + col;
      if (i >= shown) continue;
      R.item(id, x0 + (q + 0.5) * cw, yB - (r + 0.5) * ch, cw, ch, 0, u.flip, u.alpha, { z, seed: (u.idx * 31 + i) * 0.137, px });
    }
    return;
  }
  if (!R.impostor(id, id, u.cw, u.ch)) return;
  const mk = V.mask || null;
  if (fullRows) R.tiles(id, x0, yB - fullRows * ch, x0 + kx * cw, yB, z, kx, fullRows, u.flip, u.alpha, mk, u.rot, u.x, u.y);
  if (rem) {
    const xr = u.rtl ? x0 + (kx - rem) * cw : x0;
    R.tiles(id, xr, yB - (fullRows + 1) * ch, xr + rem * cw, yB - fullRows * ch, z, rem, 1, u.flip, u.alpha, mk, u.rot, u.x, u.y);
  }
};

// ---- みず（よこから）：たかさの れつ → たちあがった みずの かたち ----
P.emitWater = function (R, w, zc, zh, walled) {
  const n = w.n, h = w.h, dx = w.dx, eps = w.S * 1e-4;
  const glass = !w.col || w.col === WATER;
  const kind = glass ? 'water' : 'gloss';
  const col = glass ? [0.5, 0.78, 0.95] : hexRgb(w.col);
  const Y0 = w.y, t = w.t || 0;
  let s = 0;
  const pts = [];
  while (s < n) {
    while (s < n && h[s] <= eps) s++;
    if (s >= n) break;
    let e = s;
    while (e + 1 < n && h[e + 1] > eps) e++;
    const m = e - s + 1;
    pts.length = 0;
    const hh = (i) => {
      let v = h[i];
      if (!walled) { const k = Math.min(i - s, e - i) + 0.5; if (k < 3) v *= Math.sqrt(k / 3); }
      return v + Math.sin(t * 3 + i * 0.5) * Math.min(v, w.S * 0.01);
    };
    const half = (i, v) => {
      if (walled) return zh;
      const k = Math.min(1, (Math.min(i - s, e - i) + 0.5) / Math.max(2, m * 0.2));
      return Math.min(v * 2.2 + w.S * 0.12, zh) * Math.sqrt(k);
    };
    const xa = w.x0 + s * dx, xb = w.x0 + (e + 1) * dx;
    pts.push([xa, walled ? hh(s) : 0, half(s, walled ? h[s] : 0) * (walled ? 1 : 0.3)]);
    for (let i = s; i <= e; i++) { const v = hh(i); pts.push([w.x0 + (i + 0.5) * dx, v, half(i, v)]); }
    pts.push([xb, walled ? hh(e) : 0, half(e, walled ? h[e] : 0) * (walled ? 1 : 0.3)]);
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1];
      const pa = pts[Math.max(0, i - 1)], nb = pts[Math.min(pts.length - 1, i + 2)];
      const sa = (b[1] - pa[1]) / Math.max(b[0] - pa[0], 1e-9), sb = (nb[1] - a[1]) / Math.max(nb[0] - a[0], 1e-9);
      const la = Math.hypot(sa, 1), lb = Math.hypot(sb, 1);
      const na = [sa / la, -1 / la, 0], nbn = [sb / lb, -1 / lb, 0];
      const ya = Y0 - a[1], yb = Y0 - b[1];
      const fa = walled ? 1 : 0.8, bev = walled ? 0 : 1;
      // うえの めん
      const a0 = [a[0], ya, zc - a[2]], a1 = [a[0], ya, zc + a[2] * fa], b0 = [b[0], yb, zc - b[2]], b1 = [b[0], yb, zc + b[2] * fa];
      R.tri(kind, a0, b0, b1, na, nbn, nbn, col, 0.8); R.tri(kind, a0, b1, a1, na, nbn, na, col, 0.8);
      // てまえの めん
      const a2 = [a[0], Y0, zc + a[2]], b2 = [b[0], Y0, zc + b[2]];
      const nf = bev ? [0, -0.55, 0.83] : [0, 0, 1];
      R.tri(kind, a1, b1, b2, nf, nf, nf, col, 0.8); R.tri(kind, a1, b2, a2, nf, nf, nf, col, 0.8);
    }
    s = e + 1;
  }
};

// ---- ゆかに ひろがった みず（ひろさ モード）----
P.emitPuddle = function (R, g) {
  const glass = !g.col || g.col === WATER;
  const kind = glass ? 'water' : 'gloss', col = glass ? [0.5, 0.78, 0.95] : hexRgb(g.col);
  const N = 40, y = -Math.max(g.rx, g.rz) * 0.004 - (g.lift || 0);
  const up = [0, -1, 0], c0 = [g.x, y, g.z];
  for (let i = 0; i < N; i++) {
    const a0 = i / N * Math.PI * 2, a1 = (i + 1) / N * Math.PI * 2;
    const w0 = 1 + 0.04 * Math.sin(a0 * 5 + (g.t || 0)), w1 = 1 + 0.04 * Math.sin(a1 * 5 + (g.t || 0));
    const p0 = [g.x + Math.cos(a0) * g.rx * w0, y, g.z + Math.sin(a0) * g.rz * w0], p1 = [g.x + Math.cos(a1) * g.rx * w1, y, g.z + Math.sin(a1) * g.rz * w1];
    R.tri(kind, c0, p0, p1, up, up, up, col, 0.9);
    const q0 = [p0[0] + Math.cos(a0) * g.rx * 0.02, 0, p0[2] + Math.sin(a0) * g.rz * 0.02], q1 = [p1[0] + Math.cos(a1) * g.rx * 0.02, 0, p1[2] + Math.sin(a1) * g.rz * 0.02];
    const n0 = [Math.cos(a0) * 0.7, -0.7, Math.sin(a0) * 0.7], n1 = [Math.cos(a1) * 0.7, -0.7, Math.sin(a1) * 0.7];
    R.tri(kind, p0, q0, q1, n0, n0, n1, col, 0.9); R.tri(kind, p0, q1, p1, n0, n1, n1, col, 0.9);
  }
};

// ---- よこから みる ばめん（たかさ・ながさ・かさ）----
P.emitSide = function (R, V) {
  const B = this.bigU, m = this.mode, us = this.units;
  const zB = this.bigZ(R);
  const ud = this.depthW(R, this.unit, this.uw, this.uh);
  if (B && B.mode !== 'gone') this.emitUnit(R, V, B, zB);
  // かさ：おくにも つまって いる
  let zU = 0;
  if (B && m === 'v' && !this.chunked && this.magic > 0.5 && this.state !== 'real') {
    const L = Math.min(3, Math.ceil(this.layers) - 1);
    const cell = Math.min(this.uw, this.uh) * V.z;
    if (L > 0 && cell >= 5) {
      zU = L * ud * 0.5;
      for (let j = 1; j <= L; j++) for (let i = 0; i < us.length; i++) if (us[i].shown > 0 && us[i].mode === 'home') this.emitUnit(R, V, us[i], zU - j * ud);
    }
  }
  if (this.plank && this.plank.a > 0.01) {
    const p = this.plank;
    const th = clamp(this.uh * 0.12, 3 / V.z, 12 / V.z);
    R.item('plank', (p.x0 + p.x1) / 2, p.y + th * 0.42, p.x1 - p.x0 + 8 / V.z, th, 0, false, 1, { depth: Math.max(ud * 1.15, th * 3), glow: 0.25 * p.a, px: 40, clipY: p.y + th * (0.1 + 0.9 * p.a) });
  }
  if (m === 'v' && this.chunked && this.magic > 0.5 && this.state !== 'real' && !this.cont && B) {
    // かたまりを おおきい ものの かたちで くりぬく
    const mk = R.maskTex(B.item.id);
    const V2 = Object.assign({}, V);
    if (mk && !V.lens) V2.mask = B.flip ? { tex: mk.tex, x0: B.x + B.w / 2, y0: B.y - B.h / 2, w: -B.w, h: B.h } : { tex: mk.tex, x0: B.x - B.w / 2, y0: B.y - B.h / 2, w: B.w, h: B.h };
    for (let i = 0; i < us.length; i++) this.emitUnit(R, V2, us[i], 0);
  } else {
    const zR = (m === 'v' && !this.cont && B) ? -zB * 0 : 0;
    for (let i = 0; i < us.length; i++) this.emitUnit(R, V, us[i], us[i].mode === 'home' ? zU + zR : zR);
  }
  // しずく
  const ds = this.drops;
  for (let i = 0; i < ds.length; i++) {
    const d = ds[i], r = Math.max(d.r, 1.5 / V.z);
    if (!d.col || d.col === WATER) R.item('drop', d.x, d.y, r * 2, r * 2, 0, false, 1, { px: r * 2 * V.z });
    else R.item('orb', d.x, d.y, r * 2, r * 2, 0, false, 1, { px: r * 2 * V.z, tint: d.col });
  }
  // みず
  for (const w of this.waters) {
    if (!w.h) continue;
    if (w.walls && B) {
      const bd = this.depthW(R, B.item, B.w, B.h);
      this.emitWater(R, w, zB, bd * 0.4, true);
    } else this.emitWater(R, w, 0, Math.max(ud * 1.5, w.S * 1.1), false);
  }
};

// ---- ゆかを ななめ うえから みる ばめん（ひろさ）----
P.emitFloor = function (R, V) {
  const B = this.bigU, us = this.units;
  if (B) {
    const lift = clamp(B.e / this.hoverE, 0, 1);
    R.setDecal({ x: 0, z: this.bd / 2, hw: this.bw / 2, hd: this.bd / 2, ell: this.ell, a: B.mode === 'gone' ? 0.25 : 0.62 - lift * 0.2, edge: this.magic > 0.5 ? 1 : 0, r: Math.min(this.bw, this.bd) * 0.04 });
  }
  for (const w of this.waters) if (w.gl) this.emitPuddle(R, w.gl());
  for (let i = 0; i < us.length; i++) this.emitFloorUnit(R, V, us[i]);
  if (B && B.mode !== 'gone') {
    let sy = B.sy, sx = B.sx;
    if (B.q) { sy *= 1 - B.q; sx *= 1 + B.q * 0.7; }
    const h = B.h * sy, w = B.w * sx;
    B.y = B.fz * FZ - B.e - B.h / 2;
    const o = { z: B.fz, depth: this.bd, seed: 0.5, px: Math.max(w, h) * V.z };
    const e = EX[B.expr];
    let x = B.x, rot = B.rot;
    if (e) {
      if (e.flush) o.flush = e.flush;
      if (e.shake) x += Math.sin(this.t * 43) * w * 0.012 * e.shake;
      if (e.sway) rot += Math.sin(this.t * 3.1) * 0.04 * e.sway;
    }
    R.item(B.item.id, x, -B.e - h / 2, w, h, rot, B.flip, B.alpha, o);
  }
};

P.emitFloorUnit = function (R, V, u) {
  if (u.mode === 'gone' || u.alpha <= 0.01 || u.shown <= 0) return;
  const id = modelId(u), ud = u.cd;
  let sy = u.sy, sx = u.sx;
  if (u.q) { sy *= 1 - u.q; sx *= 1 + u.q * 0.7; }
  u.y = u.fz * FZ - u.e - u.ch / 2;
  if (u.kx * u.kz === 1) {
    const sxs = u.x, sys = u.fz * FZ - u.e;
    if (sxs < V.x0 - u.cw * 2 || sxs > V.x1 + u.cw * 2 || sys < V.y0 - u.ch || sys > V.y1 + u.ch * 2) return;
    const p = u.pop < 1 ? ease.outBack(u.pop) : 1;
    let w = u.cw * sx * p, h = u.ch * sy * p;
    const o = { z: u.fz, depth: ud * 0.92 * p, seed: u.idx * 0.137, px: Math.max(w, h) * V.z };
    let x = u.x, y = -u.e - h / 2, rot = u.rot;
    const e = EX[u.expr], t = this.t, ph = u.idx * 1.7;
    if (e && o.px > 5) {
      if (e.flush) o.flush = e.flush;
      if (e.shake) x += Math.sin(t * 43 + ph) * w * 0.018 * e.shake;
      if (e.hop) { const k = Math.abs(Math.sin(t * 5.2 + ph)); y -= k * k * h * 0.05 * e.hop; }
      if (e.sway) rot += Math.sin(t * 3.1 + ph) * 0.055 * e.sway;
    }
    R.item(id, x, y, w, h, rot, u.flip, u.alpha, o);
    return;
  }
  const kx = u.kx, kz = u.kz, cw = u.cw, sh = u.ch * sy;
  const X0 = u.x - u.w / 2, Z0 = u.fz - kz * ud / 2;
  const Y0s = Z0 * FZ - u.e, Hd = kz * ud * FZ;
  if (X0 > V.x1 || X0 + kx * cw < V.x0 || Y0s - sh > V.y1 || Y0s + Hd < V.y0) return;
  const cells = kx * kz;
  const shown = Math.min(cells, Math.round(u.shown / u.n * cells));
  const fullRows = Math.min(kz, Math.floor(shown / kx)), rem = fullRows < kz ? shown - fullRows * kx : 0;
  const pitch = ud * FZ * V.z, cpx = cw * V.z;
  const r0 = clamp(Math.floor((V.y0 - Y0s) / (ud * FZ)) - 1, 0, kz), r1 = clamp(Math.ceil((V.y1 + sh - Y0s) / (ud * FZ)) + 1, 0, kz);
  const c0 = clamp(Math.floor((V.x0 - X0) / cw) - 1, 0, kx), c1 = clamp(Math.ceil((V.x1 - X0) / cw) + 1, 0, kx);
  if (cpx >= 22 && pitch >= 7 && (r1 - r0) * (c1 - c0) <= 900) {
    const px = Math.max(cw, sh) * V.z;
    for (let r = r0; r < r1; r++) for (let q = c0; q < c1; q++) {
      if (r * kx + q >= shown) break;
      R.item(id, X0 + (q + 0.5) * cw, -u.e - sh / 2, cw, sh, 0, u.flip, u.alpha, { z: Z0 + (r + 0.5) * ud, depth: ud * 0.92, seed: (u.idx * 31 + r * kx + q) * 0.137, px });
    }
    return;
  }
  const imp = R.impostor(id, id, u.cw, u.ch);
  if (!imp) return;
  // ちいさい ときは、れつを まびいて たてた いた に する
  const rows = fullRows + (rem ? 1 : 0);
  const step = Math.max(1, Math.ceil(5 / Math.max(pitch, 0.01)));
  if (pitch * step < 2.2 || cpx < 2.4) {
    // とても ちいさい：ゆかに しいた いろの めん
    const y = -u.e - sh * 0.55, a = imp.avg, col = [Math.pow(a[0], 1 / 2.2), Math.pow(a[1], 1 / 2.2), Math.pow(a[2], 1 / 2.2)].map((v) => Math.min(1, v * 0.9));
    const up = [0, -1, 0];
    if (fullRows) R.quad('matte', [X0, y, Z0], [X0 + kx * cw, y, Z0], [X0 + kx * cw, y, Z0 + fullRows * ud], [X0, y, Z0 + fullRows * ud], up, col);
    if (rem) R.quad('matte', [X0, y, Z0 + fullRows * ud], [X0 + rem * cw, y, Z0 + fullRows * ud], [X0 + rem * cw, y, Z0 + (fullRows + 1) * ud], [X0, y, Z0 + (fullRows + 1) * ud], up, col);
    return;
  }
  for (let r = Math.max(0, r0 - (r0 % step)); r < Math.min(rows, r1); r += step) {
    const nn = r < fullRows ? kx : rem;
    if (!nn) break;
    R.tiles(id, X0, -u.e - sh, X0 + nn * cw, -u.e, Z0 + (r + 0.75) * ud, nn, 1, u.flip, u.alpha, null, 0, 0, 0);
  }
};

// ---- むしめがね の いち（がめん）----
P.lensInfo = function () {
  const a = this.lensA || 0;
  if (a < 0.03) return null;
  const u = this.lensFocus();
  if (!u) return null;
  const cam = this.cam, s = cam.safe;
  const R0 = Math.min(104, cam.vh * 0.14), Rr = R0 * (a > 0.97 ? 1 : ease.outBack(clamp(a, 0, 1)));
  const floor = this.mode === 'a';
  const hx = u.home.x, hy = floor ? u.home.fz * FZ - this.uh * 0.45 : u.home.y;
  const fxs = cam.sx(hx), fys = cam.sy(hy);
  const d = R0 + 46, sd = -this.dir;
  const cands = this.mode === 'w' ? [[0, -1], [0, 1], [sd, 0], [-sd, 0]]
    : this.mode === 'v' ? [[sd * 1.6, -0.3], [-sd * 1.6, -0.3], [0, -1.4], [0, 1.4]]
      : floor ? [[sd * 2.2, -0.5], [-sd * 2.2, -0.5], [sd * 1.2, -1], [0, -1.2]]
        : [[sd, -0.3], [-sd, -0.3], [0, -1]];
  const minX = s.l + R0 + 8, maxX = cam.vw - s.r - R0 - 8, minY = s.t + R0 + 8, maxY = cam.vh - s.b - R0 - 8;
  let tx = 0, ty = 0, ok = false;
  for (const [kx, ky] of cands) {
    tx = fxs + kx * d; ty = fys + ky * d;
    if (tx >= minX && tx <= maxX && ty >= minY && ty <= maxY) { ok = true; break; }
  }
  if (!ok) { tx = clamp(fxs + cands[0][0] * d, minX, maxX); ty = clamp(fys + cands[0][1] * d, minY, maxY); }
  const Pp = this.lensP || (this.lensP = { x: tx, y: ty });
  if (a < 0.15) { Pp.x = tx; Pp.y = ty; } else if (this.lensT !== this.t) { Pp.x += (tx - Pp.x) * 0.12; Pp.y += (ty - Pp.y) * 0.12; }
  this.lensT = this.t;
  const zl = Math.min(R0 * 1.15 / Math.max(this.uw, this.uh), 62 / Math.min(this.uw, this.uh));
  return { a, R0, R: Rr, x: Pp.x, y: Pp.y, fx: fxs, fy: fys, hx, hy, zl: zl * (Rr / R0), floor };
};

// ---- 1フレーム ぶん ----
// いちばん てまえに でる ぶぶんの おくゆき（レンズの ひろさを おさえる めやす）
P.nearDepth = function (R) {
  if (this.mode === 'a') return 0;
  const dU = this.depthW(R, this.vk === 'lump' ? { id: 'lump', aw: 100, ah: 100 } : this.unit, this.uw, this.uh);
  const dB = this.bigU && !(this.mode === 'h' && this.front) ? this.depthW(R, this.big, this.bw, this.bh) : 0;
  return Math.max(dU, dB) / 2;
};

P.drawGL = function (R) {
  const cam = this.cam;
  const V = cam.view(); V.z = cam.z * R.dpr * R.scale;
  const floor = this.mode === 'a';
  R.layer('main');
  this._tri = 0; this._triK = this.g.geoK || 1;
  if (floor) this.emitFloor(R, V); else this.emitSide(R, V);
  // (shoulder)
  // かたごし：てまえに おおきく ぼけた「ちいさい もの」を おく
  const look = this.g.look, sh = look && look.cam.shoulder;
  if (sh && !floor) {
    const Cc = R.camParams(cam, look, cam.vw, cam.vh);
    const Hv = cam.vh / cam.z, Wv = cam.vw / cam.z, it = this.unit;
    const kz = 0.6, k = 1 / (1 - kz);
    let hS = Hv * 0.95, wS = hS * it.aw / it.ah;
    const sc = Math.min(1, Wv * 0.46 / wS); hS *= sc; wS *= sc;
    const Xs = cam.x + sh.side * (Wv * 0.5 - wS * 0.26), Ys = cam.y + Hv * 0.5 - hS * 0.3;
    R.item(this.vk === 'lump' ? 'lump' : it.id, Cc.ex + (Xs - Cc.ex) / k, Cc.ey + (Ys - Cc.ey) / k, wS / k, hS / k, 0, sh.side > 0, 1, { z: Cc.D * kz, seed: 9.3, px: 400 });
  }
  // かげの はこ（ゆかの ばめん）
  if (floor) {
    const Hm = Math.max(this.bigU ? this.bh + this.hoverE : 0, this.uh) * 1.05;
    const bd = this.bd || 1;
    R.setBox({ x0: V.x0, x1: V.x1, y0: -Hm, y1: 0.001 * Hm, z0: Math.max(V.y0 / FZ, -0.3 * bd), z1: Math.min((V.y1 + Hm) / FZ, 1.3 * bd) });
  }
  const li = this.lensInfo();
  this.lensI = li;
  if (li) {
    R.layer('lens');
    const half = li.R0 / (li.zl * (li.R0 / li.R));
    const V2 = { x0: li.hx - half * 1.2, x1: li.hx + half * 1.2, y0: li.hy - half * 1.2, y1: li.hy + half * 1.4, z: li.zl * (512 / (li.R * 2)), lens: true };
    this.inLens = true;
    if (floor) this.emitFloor(R, V2); else this.emitSide(R, V2);
    this.inLens = false;
    let box = null;
    if (floor) { const Hm = this.uh * 3; box = { x0: V2.x0, x1: V2.x1, y0: -Hm, y1: 0.001 * Hm, z0: V2.y0 / FZ, z1: (V2.y1 + Hm) / FZ }; }
    R.setLens({ x: li.x, y: li.y, r: li.R, a: li.a, cam: { x: li.hx, y: li.hy, z: li.zl }, layer: 'lens', oblique: floor ? true : undefined, box });
    R.layer('main');
  }
};

// むしめがね の わく（2D の かさね え）
P.drawLensRing = function (c) {
  const li = this.lensI;
  if (!li) return;
  const { x: lx, y: ly, R: Rr, a } = li;
  c.save();
  c.globalAlpha = a;
  // どこを みて いるか（ひかりの すじ）
  const ang = Math.atan2(li.fy - ly, li.fx - lx), dist = Math.hypot(li.fx - lx, li.fy - ly);
  if (dist > Rr * 1.05) {
    const g = c.createLinearGradient(li.fx, li.fy, lx, ly);
    g.addColorStop(0, 'rgba(255,255,255,0.0)'); g.addColorStop(1, 'rgba(255,255,255,0.5)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(li.fx, li.fy);
    c.lineTo(lx + Math.cos(ang + 0.5) * Rr, ly + Math.sin(ang + 0.5) * Rr);
    c.lineTo(lx + Math.cos(ang - 0.5) * Rr, ly + Math.sin(ang - 0.5) * Rr);
    c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.9)';
    c.beginPath(); c.arc(li.fx, li.fy, 3.5, 0, Math.PI * 2); c.fill();
  }
  // もちて（き の え）
  const ha = this.mode === 'w' ? -0.9 : (lx < li.fx ? 2.4 : 0.75);
  const hx0 = lx + Math.cos(ha) * (Rr + 4), hy0 = ly + Math.sin(ha) * (Rr + 4), hx1 = lx + Math.cos(ha) * (Rr + 50), hy1 = ly + Math.sin(ha) * (Rr + 50);
  c.lineCap = 'round';
  c.shadowColor = 'rgba(0,0,0,0.35)'; c.shadowBlur = 10; c.shadowOffsetY = 4;
  let g = c.createLinearGradient(hx0 - Math.sin(ha) * 10, hy0 + Math.cos(ha) * 10, hx0 + Math.sin(ha) * 10, hy0 - Math.cos(ha) * 10);
  g.addColorStop(0, '#5b3a22'); g.addColorStop(0.45, '#b98552'); g.addColorStop(1, '#3d2616');
  c.strokeStyle = g; c.lineWidth = 19;
  c.beginPath(); c.moveTo(hx0, hy0); c.lineTo(hx1, hy1); c.stroke();
  // きんぞくの わ
  g = c.createLinearGradient(lx - Rr, ly - Rr, lx + Rr, ly + Rr);
  g.addColorStop(0, '#fff6d8'); g.addColorStop(0.3, '#c9a24a'); g.addColorStop(0.55, '#7a5a1e'); g.addColorStop(0.8, '#e9c877'); g.addColorStop(1, '#8a6a2a');
  c.strokeStyle = g; c.lineWidth = 11;
  c.beginPath(); c.arc(lx, ly, Rr + 3, 0, Math.PI * 2); c.stroke();
  c.shadowColor = 'transparent';
  c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1.5;
  c.beginPath(); c.arc(lx, ly, Rr + 7.5, Math.PI * 1.05, Math.PI * 1.6); c.stroke();
  c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1.5;
  c.beginPath(); c.arc(lx, ly, Rr - 2, 0, Math.PI * 2); c.stroke();
  c.restore();
};
