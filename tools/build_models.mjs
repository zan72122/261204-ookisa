// モデル（SDF の せっけいず）を メッシュに して assets/ へ かきだす
//   node tools/build_models.mjs            … ぜんぶ
//   node tools/build_models.mjs apple cat  … えらんだ ものだけ
//   node tools/build_models.mjs --pack     … まとめ（models.json / lo.bin）だけ つくりなおす
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { surfaceNets, refine, findBounds, tube } from './sdf/mesher.mjs';
import { hex } from './sdf/sdf.mjs';
import { META } from '../js/meta.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// --out <dir>: かきだす さき（きほんは assets）   --files a.mjs,b.mjs: よみこむ せっけいず を しぼる
const argv = process.argv.slice(2);
const opt = {};
for (const k of ['--out', '--files']) { const i = argv.indexOf(k); if (i >= 0) { opt[k] = argv[i + 1]; argv.splice(i, 2); } }
const ASSETS = path.resolve(ROOT, opt['--out'] || 'assets');
const OUT = path.join(ASSETS, 'm');
fs.mkdirSync(OUT, { recursive: true });

// えの はこが ない もの（どうぐ・マーク など）
const EXTRA_META = {};

export const MAT_DEFAULT = {
  col: '#cccccc', col2: '#888888', pat: 'none', ps: 10, pk: 0.5,
  rough: 0.6, metal: 0, sheen: 0, sss: 0, coat: 0, emit: 0,
  bump: 'none', bs: 4, bk: 0.5, glass: 0, alpha: 1,
};
export const PATS = ['none', 'noise', 'stripe', 'voronoi', 'wood', 'grid', 'spots', 'gradY', 'waffle', 'panel', 'weave', 'rings', 'windows', 'speckle'];
export const BUMPS = ['none', 'fine', 'fur', 'weave', 'wrinkle', 'scale', 'brush', 'stone', 'wood', 'dimple'];

async function loadModels() {
  const dir = path.join(ROOT, 'tools', 'models');
  const all = {};
  const only = opt['--files'] ? opt['--files'].split(',') : null;
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.mjs') && (!only || only.includes(f))).sort()) {
    const mod = await import(pathToFileURL(path.join(dir, f)).href + '?t=' + Date.now());
    const list = [].concat(mod.default || []);
    for (const m of list) { m.file = f; all[m.id] = m; }
  }
  return all;
}

function buildOne(model, res, tag) {
  const meta = META[model.id] || EXTRA_META[model.id] || model.box;
  if (!meta) throw new Error('no meta for ' + model.id);
  const { aw, ah } = meta;
  const depth = model.depth || Math.min(aw, ah);
  const maxDim = Math.max(aw, ah, depth);
  const cell0 = maxDim / res;
  const matNames = Object.keys(model.mats);
  const sdfParts = model.parts.filter((p) => p.sdf && !p.noAO);
  const whole = (x, y, z) => { let d = Infinity; for (const p of sdfParts) { const e = p.sdf(x, y, z); if (e < d) d = e; } return d; };
  const B0 = [-aw * 0.25, -ah * 0.25, -depth * 0.9, aw * 1.25, ah * 1.25, depth * 0.9];
  const chunks = [];
  let nv = 0, ni = 0;
  for (const part of model.parts) {
    if (part.hiOnly && tag === 'lo') continue;
    const mi = matNames.indexOf(part.mat);
    if (mi < 0) throw new Error(`${model.id}: unknown mat ${part.mat}`);
    const mat = Object.assign({}, MAT_DEFAULT, model.mats[part.mat]);
    let m;
    if (part.tube) {
      const t = part.tube;
      m = tube(t.pts, t.rad, tag === 'lo' ? Math.max(3, Math.min(t.sides || 6, 4)) : (t.sides || 6), t.caps !== false);
    } else {
      const b = part.bounds || findBounds(part.sdf, B0, 48);
      if (!b) { console.warn(`  ! ${model.id}/${part.name || part.mat}: empty`); continue; }
      const dim = Math.min(b[3] - b[0], b[4] - b[1], b[5] - b[2]);
      let cell = cell0 / (part.res || 1);
      // ちいさい ぶひんは こまかく（あらい LOD でも きえない ように）
      cell = Math.min(cell, Math.max(dim / 5, cell0 / 6));
      const pad = cell * 2;
      m = surfaceNets(part.sdf, [b[0] - pad, b[1] - pad, b[2] - pad, b[3] + pad, b[4] + pad, b[5] + pad], cell);
      refine(part.sdf, m, cell, Math.min(cell * 0.3, maxDim * 0.004) * (part.neps || 1));
    }
    const n = m.pos.length / 3;
    if (!n) { console.warn(`  ! ${model.id}/${part.name || part.mat}: no verts`); continue; }
    const col = new Float32Array(n * 3), ao = new Float32Array(n), thin = new Float32Array(n);
    const base = hex(mat.col);
    const R = maxDim * 0.16 * (model.aoR || 1), T = maxDim * 0.1;
    for (let i = 0; i < n; i++) {
      const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2];
      const nx = m.nor[i * 3], ny = m.nor[i * 3 + 1], nz = m.nor[i * 3 + 2];
      let c = base;
      if (part.color) { c = part.color(x, y, z, nx, ny, nz); if (!Array.isArray(c)) c = hex(c); }
      col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
      let occ = 0, w = 0.5;
      if (sdfParts.length && !part.noAO) {
        for (let s = 1; s <= 5; s++) { const h = R * s / 5; const d = whole(x + nx * h, y + ny * h, z + nz * h); occ += Math.max(0, h - d) / h * w; w *= 0.62; }
      }
      ao[i] = Math.max(0.1, Math.min(1, 1 - occ * 1.25 * (model.aoK == null ? 1 : model.aoK)));
      let th = 0;
      if (sdfParts.length) for (let s = 1; s <= 4; s++) { const h = T * s / 4; th += Math.min(1, Math.max(0, -whole(x - nx * h, y - ny * h, z - nz * h)) / h); }
      thin[i] = 1 - th / 4;
    }
    chunks.push({ m, col, ao, thin, mi });
    nv += n; ni += m.idx.length;
  }
  // ぜんたいの はこ（x,y は えの はこに ぴったり あわせる）
  let bb = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const c of chunks) for (let i = 0; i < c.m.pos.length; i += 3) for (let a = 0; a < 3; a++) {
    bb[a] = Math.min(bb[a], c.m.pos[i + a]); bb[a + 3] = Math.max(bb[a + 3], c.m.pos[i + a]);
  }
  const fit = model.fit === false ? null : { sx: aw / (bb[3] - bb[0]), sy: ah / (bb[4] - bb[1]) };
  const fx = fit ? fit.sx : 1, fy = fit ? fit.sy : 1, fz = fit ? Math.sqrt(fx * fy) : 1;
  const ox = fit ? bb[0] : 0, oy = fit ? bb[1] : 0;
  // しゅつりょく ざひょう: x まんなか 0, y うえむき（あしもと 0）, z てまえ
  const hx = aw / 2 * (fit ? 1 : Math.max(1, Math.max(-bb[0], bb[3] - aw) / (aw / 2) + 1));
  const zmax = Math.max(Math.abs(bb[2]), Math.abs(bb[5])) * fz || 1;
  const q = fit ? [0, ah / 2, 0, aw / 2, ah / 2, zmax] : [(bb[0] + bb[3]) / 2 - aw / 2, ah - (bb[1] + bb[4]) / 2, 0, (bb[3] - bb[0]) / 2, (bb[4] - bb[1]) / 2, zmax];
  const buf = Buffer.alloc(nv * 16);
  const big = nv > 65535;
  const ibuf = Buffer.alloc(ni * (big ? 4 : 2));
  let vo = 0, io = 0;
  const cl = (v) => Math.max(-32767, Math.min(32767, Math.round(v * 32767)));
  // マスクと へいきんの いろ
  const ms = 200 / Math.max(aw, ah), mw = Math.max(2, Math.round(aw * ms)), mh = Math.max(2, Math.round(ah * ms));
  const zb = new Float32Array(mw * mh).fill(-Infinity), mc = new Float32Array(mw * mh * 3), ma = new Uint8Array(mw * mh);
  for (const c of chunks) {
    const n = c.m.pos.length / 3, P = c.m.pos, Nn = c.m.nor;
    const X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (P[i * 3] - ox) * fx - aw / 2, y = ah - (P[i * 3 + 1] - oy) * fy, z = P[i * 3 + 2] * fz;
      X[i] = x; Y[i] = y; Z[i] = z;
      const o = (vo + i) * 16;
      buf.writeInt16LE(cl((x - q[0]) / q[3]), o); buf.writeInt16LE(cl((y - q[1]) / q[4]), o + 2); buf.writeInt16LE(cl((z - q[2]) / q[5]), o + 4);
      // ほうせん（ひきのばしの ぶんを なおす）
      let nx = Nn[i * 3] / fx, ny = -Nn[i * 3 + 1] / fy, nz = Nn[i * 3 + 2] / fz;
      const l = Math.hypot(nx, ny, nz) || 1;
      buf.writeInt8(Math.round(nx / l * 127), o + 6); buf.writeInt8(Math.round(ny / l * 127), o + 7); buf.writeInt8(Math.round(nz / l * 127), o + 8);
      buf.writeUInt8(c.mi, o + 9);
      buf.writeUInt8(Math.round(Math.min(1, Math.max(0, c.col[i * 3])) * 255), o + 10);
      buf.writeUInt8(Math.round(Math.min(1, Math.max(0, c.col[i * 3 + 1])) * 255), o + 11);
      buf.writeUInt8(Math.round(Math.min(1, Math.max(0, c.col[i * 3 + 2])) * 255), o + 12);
      buf.writeUInt8(Math.round(c.ao[i] * 255), o + 13);
      buf.writeUInt8(Math.round(Math.min(1, Math.max(0, c.thin[i])) * 255), o + 14);
    }
    const I = c.m.idx;
    for (let t = 0; t < I.length; t += 3) {
      // y を うらがえしたので まわる むきも ぎゃくに
      const a = I[t], b = I[t + 2], d = I[t + 1];
      if (big) { ibuf.writeUInt32LE(vo + a, io); ibuf.writeUInt32LE(vo + b, io + 4); ibuf.writeUInt32LE(vo + d, io + 8); io += 12; }
      else { ibuf.writeUInt16LE(vo + a, io); ibuf.writeUInt16LE(vo + b, io + 2); ibuf.writeUInt16LE(vo + d, io + 4); io += 6; }
      // マスク（まえから みた かげ）
      if (tag !== 'lo') continue;
      const ax = (X[a] + aw / 2) * ms, ay = (ah - Y[a]) * ms, bx = (X[b] + aw / 2) * ms, by = (ah - Y[b]) * ms, cx = (X[d] + aw / 2) * ms, cy = (ah - Y[d]) * ms;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(mw - 1, Math.ceil(Math.max(ax, bx, cx)));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(mh - 1, Math.ceil(Math.max(ay, by, cy)));
      const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(den) < 1e-9) continue;
      const zt = (Z[a] + Z[b] + Z[d]) / 3;
      for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
        const sx = px + 0.5, sy = py + 0.5;
        const l1 = ((by - cy) * (sx - cx) + (cx - bx) * (sy - cy)) / den, l2 = ((cy - ay) * (sx - cx) + (ax - cx) * (sy - cy)) / den, l3 = 1 - l1 - l2;
        if (l1 < -0.02 || l2 < -0.02 || l3 < -0.02) continue;
        const k = py * mw + px;
        ma[k] = 255;
        if (zt > zb[k]) { zb[k] = zt; mc[k * 3] = c.col[a * 3]; mc[k * 3 + 1] = c.col[a * 3 + 1]; mc[k * 3 + 2] = c.col[a * 3 + 2]; }
      }
    }
    vo += n;
  }
  const info = { nv, ni, big, q: q.map((v) => +v.toFixed(4)) };
  if (tag === 'lo') {
    let r = 0, g = 0, b = 0, cnt = 0;
    for (let k = 0; k < mw * mh; k++) if (ma[k]) { r += mc[k * 3]; g += mc[k * 3 + 1]; b += mc[k * 3 + 2]; cnt++; }
    cnt = cnt || 1;
    info.avg = [r / cnt, g / cnt, b / cnt].map((v) => +v.toFixed(3));
    info.cover = +(cnt / (mw * mh)).toFixed(3);
    // 1ビットに つめる
    const bits = Buffer.alloc(Math.ceil(mw * mh / 8));
    for (let k = 0; k < mw * mh; k++) if (ma[k]) bits[k >> 3] |= 1 << (k & 7);
    info.mask = { w: mw, h: mh, b64: bits.toString('base64') };
  }
  info.fit = fit ? [+fx.toFixed(3), +fy.toFixed(3)] : null;
  return { vbuf: buf, ibuf, info };
}

function matJson(model) {
  return Object.keys(model.mats).map((k) => {
    const m = Object.assign({}, MAT_DEFAULT, model.mats[k]);
    const pat = PATS.indexOf(m.pat), bump = BUMPS.indexOf(m.bump);
    if (pat < 0) throw new Error(`${model.id}: unknown pat ${m.pat}`);
    if (bump < 0) throw new Error(`${model.id}: unknown bump ${m.bump}`);
    return { name: k, col2: hex(m.col2).map((v) => +v.toFixed(3)), pat, ps: m.ps, pk: m.pk, rough: m.rough, metal: m.metal, sheen: m.sheen, sss: m.sss, coat: m.coat, emit: m.emit, bump, bs: m.bs, bk: m.bk, glass: m.glass, alpha: m.alpha };
  });
}

function pack() {
  const all = {}, parts = [];
  let off = 0;
  for (const f of fs.readdirSync(OUT).filter((f) => f.endsWith('.json')).sort()) {
    const j = JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8'));
    const lo = fs.readFileSync(path.join(OUT, j.id + '.lo.bin'));
    j.lo.off = off; parts.push(lo); off += lo.length;
    const padn = (4 - off % 4) % 4;
    if (padn) { parts.push(Buffer.alloc(padn)); off += padn; }
    j.hi.bytes = fs.statSync(path.join(OUT, j.id + '.hi.bin')).size;
    all[j.id] = j;
  }
  fs.writeFileSync(path.join(ASSETS, 'lo.bin'), Buffer.concat(parts));
  fs.writeFileSync(path.join(ASSETS, 'models.json'), JSON.stringify(all));
  console.log(`packed ${Object.keys(all).length} models, lo.bin ${(off / 1024).toFixed(0)} KB`);
}

const args = argv;
if (args[0] === '--pack') { pack(); process.exit(0); }
const models = await loadModels();
const ids = args.length ? args : Object.keys(models);
for (const id of ids) {
  const model = models[id];
  if (!model) { console.error('unknown model ' + id); process.exitCode = 1; continue; }
  const t0 = Date.now();
  const R = model.res || {};
  const hi = buildOne(model, R.hi || 84, 'hi'), lo = buildOne(model, R.lo || 30, 'lo');
  const meta = META[id] || EXTRA_META[id] || model.box;
  const j = {
    id, aw: meta.aw, ah: meta.ah, mats: matJson(model),
    lo: lo.info, hi: hi.info,
  };
  j.avg = lo.info.avg; j.cover = lo.info.cover; j.mask = lo.info.mask; delete lo.info.avg; delete lo.info.cover; delete lo.info.mask;
  fs.writeFileSync(path.join(OUT, id + '.lo.bin'), Buffer.concat([lo.vbuf, lo.ibuf]));
  fs.writeFileSync(path.join(OUT, id + '.hi.bin'), Buffer.concat([hi.vbuf, hi.ibuf]));
  fs.writeFileSync(path.join(OUT, id + '.json'), JSON.stringify(j));
  console.log(`${id}: hi ${hi.info.nv}v/${hi.info.ni / 3}t  lo ${lo.info.nv}v/${lo.info.ni / 3}t  fit ${JSON.stringify(hi.info.fit)}  ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}
pack();
