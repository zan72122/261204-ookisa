// SDF → さんかくメッシュ（サーフェスネット）。きめの あらい こうしで まず さがし、ひょうめんの ちかくだけ こまかく しらべる。
const F = 4;   // あらい ブロックの おおきさ（セル数）

export function surfaceNets(sdf, b, cell) {
  let [x0, y0, z0, x1, y1, z1] = b;
  const cnx = Math.max(F, Math.ceil((x1 - x0) / cell / F) * F), cny = Math.max(F, Math.ceil((y1 - y0) / cell / F) * F), cnz = Math.max(F, Math.ceil((z1 - z0) / cell / F) * F);
  const nx = cnx + 1, ny = cny + 1, nz = cnz + 1;
  if (nx * ny * nz > 60e6) throw new Error('grid too big ' + [nx, ny, nz]);
  const vals = new Float32Array(nx * ny * nz).fill(NaN);
  const idx = (i, j, k) => (k * ny + j) * nx + i;
  // あらい さがし
  const hb = cell * F / 2, rad = Math.sqrt(3) * hb * 1.35;
  for (let bk = 0; bk < cnz; bk += F) for (let bj = 0; bj < cny; bj += F) for (let bi = 0; bi < cnx; bi += F) {
    const d = sdf(x0 + (bi + F / 2) * cell, y0 + (bj + F / 2) * cell, z0 + (bk + F / 2) * cell);
    if (Math.abs(d) > rad) continue;
    for (let k = bk; k <= bk + F; k++) for (let j = bj; j <= bj + F; j++) for (let i = bi; i <= bi + F; i++) {
      const q = idx(i, j, k);
      if (vals[q] !== vals[q]) vals[q] = sdf(x0 + i * cell, y0 + j * cell, z0 + k * cell);
    }
  }
  // セルごとに ちょうてん
  const cellV = new Int32Array(cnx * cny * cnz).fill(-1);
  const cidx = (i, j, k) => (k * cny + j) * cnx + i;
  const pos = [];
  const c8 = new Float64Array(8);
  const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < cnz; k++) for (let j = 0; j < cny; j++) for (let i = 0; i < cnx; i++) {
    let mask = 0, bad = false;
    for (let c = 0; c < 8; c++) {
      const v = vals[idx(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1))];
      if (v !== v) { bad = true; break; }
      c8[c] = v;
      if (v < 0) mask |= 1 << c;
    }
    if (bad || mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, c] of EDGES) {
      const va = c8[a], vc = c8[c];
      if ((va < 0) === (vc < 0)) continue;
      const t = va / (va - vc);
      sx += (a & 1) + ((c & 1) - (a & 1)) * t;
      sy += ((a >> 1) & 1) + (((c >> 1) & 1) - ((a >> 1) & 1)) * t;
      sz += ((a >> 2) & 1) + (((c >> 2) & 1) - ((a >> 2) & 1)) * t;
      n++;
    }
    cellV[cidx(i, j, k)] = pos.length / 3;
    pos.push(x0 + (i + sx / n) * cell, y0 + (j + sy / n) * cell, z0 + (k + sz / n) * cell);
  }
  // めん
  const tris = [];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) tris.push(a, c, b, a, d, c); else tris.push(a, b, c, a, c, d);
  };
  for (let k = 0; k < cnz; k++) for (let j = 0; j < cny; j++) for (let i = 0; i < cnx; i++) {
    const d0 = vals[idx(i, j, k)];
    if (d0 !== d0) continue;
    // x の へん
    if (j > 0 && k > 0) {
      const d1 = vals[idx(i + 1, j, k)];
      if (d1 === d1 && (d0 < 0) !== (d1 < 0))
        quad(cellV[cidx(i, j, k)], cellV[cidx(i, j - 1, k)], cellV[cidx(i, j - 1, k - 1)], cellV[cidx(i, j, k - 1)], d0 >= 0);
    }
    // y の へん
    if (k > 0 && i > 0) {
      const d1 = vals[idx(i, j + 1, k)];
      if (d1 === d1 && (d0 < 0) !== (d1 < 0))
        quad(cellV[cidx(i, j, k)], cellV[cidx(i, j, k - 1)], cellV[cidx(i - 1, j, k - 1)], cellV[cidx(i - 1, j, k)], d0 >= 0);
    }
    // z の へん
    if (i > 0 && j > 0) {
      const d1 = vals[idx(i, j, k + 1)];
      if (d1 === d1 && (d0 < 0) !== (d1 < 0))
        quad(cellV[cidx(i, j, k)], cellV[cidx(i - 1, j, k)], cellV[cidx(i - 1, j - 1, k)], cellV[cidx(i, j - 1, k)], d0 >= 0);
    }
  }
  return { pos: new Float32Array(pos), idx: new Uint32Array(tris) };
}

export function gradient(sdf, x, y, z, e) {
  const gx = sdf(x + e, y, z) - sdf(x - e, y, z), gy = sdf(x, y + e, z) - sdf(x, y - e, z), gz = sdf(x, y, z + e) - sdf(x, y, z - e);
  const l = Math.hypot(gx, gy, gz) || 1;
  return [gx / l, gy / l, gz / l];
}

// ひょうめんへ よせる ＋ ほうせん
export function refine(sdf, m, cell, eps) {
  const n = m.pos.length / 3, nor = new Float32Array(n * 3), p = m.pos;
  for (let i = 0; i < n; i++) {
    let x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
    for (let it = 0; it < 2; it++) {
      const d = sdf(x, y, z);
      if (Math.abs(d) > cell * 1.5) break;
      const g = gradient(sdf, x, y, z, eps);
      x -= g[0] * d; y -= g[1] * d; z -= g[2] * d;
    }
    p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z;
    const g = gradient(sdf, x, y, z, eps);
    nor[i * 3] = g[0]; nor[i * 3 + 1] = g[1]; nor[i * 3 + 2] = g[2];
  }
  m.nor = nor;
  return m;
}

// かたちを ふくむ はこを さがす
export function findBounds(sdf, b, steps = 40) {
  const [x0, y0, z0, x1, y1, z1] = b;
  const cx = (x1 - x0) / steps, cy = (y1 - y0) / steps, cz = (z1 - z0) / steps;
  const r = Math.hypot(cx, cy, cz) * 0.5;
  let m = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let k = 0; k < steps; k++) for (let j = 0; j < steps; j++) for (let i = 0; i < steps; i++) {
    const x = x0 + (i + 0.5) * cx, y = y0 + (j + 0.5) * cy, z = z0 + (k + 0.5) * cz;
    if (sdf(x, y, z) > r) continue;
    m[0] = Math.min(m[0], x - cx); m[1] = Math.min(m[1], y - cy); m[2] = Math.min(m[2], z - cz);
    m[3] = Math.max(m[3], x + cx); m[4] = Math.max(m[4], y + cy); m[5] = Math.max(m[5], z + cz);
  }
  if (m[0] === Infinity) return null;
  return m;
}

// くだ（みちに そった ほそい ぼう）を ちょくせつ メッシュに
// pts: [[x,y,z],...], rad: すうじ または [r0,r1,...], sides: かどの かず
export function tube(pts, rad, sides = 6, capEnds = true) {
  const n = pts.length, pos = [], nor = [], idx = [];
  const R = (i) => Array.isArray(rad) ? rad[Math.min(rad.length - 1, i)] : rad;
  let ux = 0, uy = 0, uz = 1;   // さいしょの よこ むき
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const nrm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (let i = 0; i < n; i++) {
    const t = nrm(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]));
    let u = [ux, uy, uz];
    const d = u[0] * t[0] + u[1] * t[1] + u[2] * t[2];
    u = nrm([u[0] - t[0] * d, u[1] - t[1] * d, u[2] - t[2] * d]);
    if (!isFinite(u[0]) || Math.hypot(u[0], u[1], u[2]) < 0.5) u = nrm(cross(t, [0, 1, 0]));
    if (Math.hypot(u[0], u[1], u[2]) < 0.5) u = [1, 0, 0];
    [ux, uy, uz] = u;
    const v = cross(t, u);
    for (let s = 0; s < sides; s++) {
      const a = (s + 0.5) / sides * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
      const nx = u[0] * c + v[0] * sn, ny = u[1] * c + v[1] * sn, nz = u[2] * c + v[2] * sn;
      pos.push(pts[i][0] + nx * R(i), pts[i][1] + ny * R(i), pts[i][2] + nz * R(i));
      nor.push(nx, ny, nz);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < sides; s++) {
    const a = i * sides + s, b = i * sides + (s + 1) % sides, c = a + sides, d = b + sides;
    idx.push(a, b, d, a, d, c);
  }
  if (capEnds) {
    for (const [i, dir] of [[0, -1], [n - 1, 1]]) {
      const t = nrm(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]));
      const base = pos.length / 3;
      for (let s = 0; s < sides; s++) {
        const q = i * sides + s;
        pos.push(pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2]);
        nor.push(t[0] * dir, t[1] * dir, t[2] * dir);
      }
      for (let s = 1; s < sides - 1; s++) { if (dir > 0) idx.push(base, base + s, base + s + 1); else idx.push(base, base + s + 1, base + s); }
    }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint32Array(idx) };
}
