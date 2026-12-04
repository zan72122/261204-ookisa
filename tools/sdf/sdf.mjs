// SDF（きょり かんすう）で かたちを つくる どうぐ
// ざひょう: x みぎ, y した（えの ざひょうと おなじ）, z てまえ。たんいは「えの たんい」。
// どの かんすうも (x,y,z)=>きょり を かえす。
const { sqrt, abs, max, min, hypot, cos, sin, sign } = Math;

// ---------- きほんの かたち ----------
export const sphere = (cx, cy, cz, r) => (x, y, z) => hypot(x - cx, y - cy, z - cz) - r;

export function ellipsoid(cx, cy, cz, rx, ry, rz) {
  const m = min(rx, ry, rz);
  return (x, y, z) => {
    const px = x - cx, py = y - cy, pz = z - cz;
    const k0 = hypot(px / rx, py / ry, pz / rz);
    if (k0 < 1e-6) return -m;
    const k1 = hypot(px / (rx * rx), py / (ry * ry), pz / (rz * rz));
    return k0 * (k0 - 1) / k1;
  };
}

// はこ（c: まんなか, h: はんぶんの おおきさ, r: かどの まるみ）
export function box(cx, cy, cz, hx, hy, hz, r = 0) {
  return (x, y, z) => {
    const qx = abs(x - cx) - hx + r, qy = abs(y - cy) - hy + r, qz = abs(z - cz) - hz + r;
    return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, max(qy, qz)), 0) - r;
  };
}
// はこ（x0,y0,z0 〜 x1,y1,z1 で してい）
export const box2 = (x0, y0, z0, x1, y1, z1, r = 0) =>
  box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, abs(x1 - x0) / 2, abs(y1 - y0) / 2, abs(z1 - z0) / 2, r);

// カプセル／まるい えんすい（a→b, はんけい ra→rb）
export function capsule(ax, ay, az, bx, by, bz, ra, rb = ra) {
  const bax = bx - ax, bay = by - ay, baz = bz - az;
  const l2 = bax * bax + bay * bay + baz * baz;
  if (l2 < 1e-12) return sphere(ax, ay, az, max(ra, rb));
  const rr = ra - rb, a2 = l2 - rr * rr, il2 = 1 / l2;
  return (x, y, z) => {
    const pax = x - ax, pay = y - ay, paz = z - az;
    const yy = pax * bax + pay * bay + paz * baz, zz = yy - l2;
    const qx = pax * l2 - bax * yy, qy = pay * l2 - bay * yy, qz = paz * l2 - baz * yy;
    const x2 = qx * qx + qy * qy + qz * qz, y2 = yy * yy * l2, z2 = zz * zz * l2;
    const k = sign(rr) * rr * rr * x2;
    if (sign(zz) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - rb;
    if (sign(yy) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - ra;
    return (sqrt(x2 * a2 * il2) + yy * rr) * il2 - ra;
  };
}

// えんちゅう（a→b, はんけい r, かどの まるみ rd）
export function cyl(ax, ay, az, bx, by, bz, r, rd = 0) {
  const bax = bx - ax, bay = by - ay, baz = bz - az;
  const baba = bax * bax + bay * bay + baz * baz, L = sqrt(baba);
  return (x, y, z) => {
    const pax = x - ax, pay = y - ay, paz = z - az;
    const paba = (pax * bax + pay * bay + paz * baz) / L;      // じくに そった いち
    const rad = sqrt(max(0, pax * pax + pay * pay + paz * paz - paba * paba));
    const dx = rad - r + rd, dy = abs(paba - L / 2) - L / 2 + rd;
    return min(max(dx, dy), 0) + hypot(max(dx, 0), max(dy, 0)) - rd;
  };
}

// えんすいだい（a→b, はんけい ra→rb）
export function cone(ax, ay, az, bx, by, bz, ra, rb) {
  const bax = bx - ax, bay = by - ay, baz = bz - az;
  const baba = bax * bax + bay * bay + baz * baz;
  const rba = rb - ra;
  return (x, y, z) => {
    const pax = x - ax, pay = y - ay, paz = z - az;
    const papa = pax * pax + pay * pay + paz * paz;
    const paba = (pax * bax + pay * bay + paz * baz) / baba;
    const xx = sqrt(max(0, papa - paba * paba * baba));
    const cax = max(0, xx - (paba < 0.5 ? ra : rb)), cay = abs(paba - 0.5) - 0.5;
    const k = rba * rba + baba;
    const f = min(1, max(0, (rba * (xx - ra) + paba * baba) / k));
    const cbx = xx - ra - f * rba, cby = paba - f;
    const s = (cbx < 0 && cay < 0) ? -1 : 1;
    return s * sqrt(min(cax * cax + cay * cay * baba, cbx * cbx + cby * cby * baba));
  };
}

// ドーナツ（axis: 'x' 'y' 'z' が あなの むき）
export function torus(cx, cy, cz, R, r, axis = 'y') {
  return (x, y, z) => {
    const px = x - cx, py = y - cy, pz = z - cz;
    let a, b;
    if (axis === 'y') { a = hypot(px, pz) - R; b = py; }
    else if (axis === 'x') { a = hypot(py, pz) - R; b = px; }
    else { a = hypot(px, py) - R; b = pz; }
    return hypot(a, b) - r;
  };
}

// はんくうかん（n の むきが そと）
export const plane = (nx, ny, nz, off) => { const l = hypot(nx, ny, nz); return (x, y, z) => (x * nx + y * ny + z * nz) / l - off; };

// ---------- 2D（まわす・おしだす ための だんめん）----------
// たかっけい の きょり。pts = [x0,y0,x1,y1,...]
export function poly2(pts) {
  const n = pts.length / 2;
  return (px, py) => {
    let d = Infinity, s = 1;
    for (let i = 0, j = n - 1; i < n; j = i, i++) {
      const vix = pts[i * 2], viy = pts[i * 2 + 1], vjx = pts[j * 2], vjy = pts[j * 2 + 1];
      const ex = vjx - vix, ey = vjy - viy, wx = px - vix, wy = py - viy;
      const t = min(1, max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-12)));
      const bx = wx - ex * t, by = wy - ey * t;
      d = min(d, bx * bx + by * by);
      const c1 = py >= viy, c2 = py < vjy, c3 = ex * wy > ey * wx;
      if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
    }
    return s * sqrt(d);
  };
}
export const circle2 = (cx, cy, r) => (x, y) => hypot(x - cx, y - cy) - r;
export const rect2 = (cx, cy, hx, hy, r = 0) => (x, y) => {
  const qx = abs(x - cx) - hx + r, qy = abs(y - cy) - hy + r;
  return hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - r;
};

// だんめん (はんけい, y) を y じく（x=cx, z=cz）の まわりに まわす
export const lathe = (cx, cz, prof, r = 0) => (x, y, z) => prof(hypot(x - cx, z - cz), y) - r;
// だんめん (x, y) を z ほうこうに おしだす（あつさ ±hz, かどの まるみ r）
export const extrude = (shape, hz, r = 0, cz = 0) => (x, y, z) => {
  const d = shape(x, y) + r, w = abs(z - cz) - hz + r;
  return min(max(d, w), 0) + hypot(max(d, 0), max(w, 0)) - r;
};
// だんめん (z, y) を x ほうこうに おしだす
export const extrudeX = (shape, hx, r = 0, cx = 0) => (x, y, z) => {
  const d = shape(z, y) + r, w = abs(x - cx) - hx + r;
  return min(max(d, w), 0) + hypot(max(d, 0), max(w, 0)) - r;
};

// ---------- くみあわせ ----------
export function union(...fs) {
  fs = fs.flat();
  if (fs.length === 1) return fs[0];
  return (x, y, z) => { let d = fs[0](x, y, z); for (let i = 1; i < fs.length; i++) { const e = fs[i](x, y, z); if (e < d) d = e; } return d; };
}
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
// なめらかに くっつける（k: なじむ はば）
export function blend(k, ...fs) {
  fs = fs.flat();
  if (fs.length === 1) return fs[0];
  return (x, y, z) => { let d = fs[0](x, y, z); for (let i = 1; i < fs.length; i++) d = smin(d, fs[i](x, y, z), k); return d; };
}
export const sub = (a, ...bs) => { const b = union(bs); return (x, y, z) => max(a(x, y, z), -b(x, y, z)); };
export const ssub = (k, a, b) => (x, y, z) => smax(a(x, y, z), -b(x, y, z), k);
export const inter = (a, b) => (x, y, z) => max(a(x, y, z), b(x, y, z));
export const sinter = (k, a, b) => (x, y, z) => smax(a(x, y, z), b(x, y, z), k);
export const round = (f, r) => (x, y, z) => f(x, y, z) - r;
export const shell = (f, t) => (x, y, z) => abs(f(x, y, z)) - t;       // うすい から
export const displace = (f, g) => (x, y, z) => f(x, y, z) + g(x, y, z);

// ---------- うごかす ----------
export const move = (f, dx, dy, dz = 0) => (x, y, z) => f(x - dx, y - dy, z - dz);
// (px,py,pz) を ちゅうしんに axis まわりに deg ど まわす
export function rot(f, axis, deg, px = 0, py = 0, pz = 0) {
  const a = -deg * Math.PI / 180, c = cos(a), s = sin(a);
  if (axis === 'z') return (x, y, z) => { const u = x - px, v = y - py; return f(px + u * c - v * s, py + u * s + v * c, z); };
  if (axis === 'x') return (x, y, z) => { const u = y - py, v = z - pz; return f(x, py + u * c - v * s, pz + u * s + v * c); };
  return (x, y, z) => { const u = z - pz, v = x - px; return f(px + v * c + u * s, y, pz - v * s + u * c); };
}
export const scale = (f, k, px = 0, py = 0, pz = 0) => (x, y, z) => f(px + (x - px) / k, py + (y - py) / k, pz + (z - pz) / k) * k;
export const stretch = (f, sx, sy, sz, px = 0, py = 0, pz = 0) => {
  const m = min(sx, sy, sz);
  return (x, y, z) => f(px + (x - px) / sx, py + (y - py) / sy, pz + (z - pz) / sz) * m;
};
// z=0 を かがみに して りょうがわに（てまえ がわの かたちを かけば よい）
export const mirrorZ = (f) => (x, y, z) => f(x, y, abs(z));
export const mirrorX = (f, cx = 0) => (x, y, z) => f(cx + abs(x - cx), y, z);

// ---------- ノイズ（でこぼこ・もよう よう）----------
function h3(x, y, z) { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
export function noise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let xf = x - xi, yf = y - yi, zf = z - zi;
  xf = xf * xf * (3 - 2 * xf); yf = yf * yf * (3 - 2 * yf); zf = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h3(xi, yi, zi), h3(xi + 1, yi, zi), xf), l(h3(xi, yi + 1, zi), h3(xi + 1, yi + 1, zi), xf), yf),
    l(l(h3(xi, yi, zi + 1), h3(xi + 1, yi, zi + 1), xf), l(h3(xi, yi + 1, zi + 1), h3(xi + 1, yi + 1, zi + 1), xf), yf), zf);
}
export function fbm(x, y, z, oct = 4) {
  let s = 0, a = 0.5, t = 0;
  for (let i = 0; i < oct; i++) { s += a * noise(x, y, z); t += a; x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; }
  return s / t;
}

// ---------- いろ ----------
export function hex(c) {
  if (Array.isArray(c)) return c;
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
}
export const mix = (a, b, t) => { a = hex(a); b = hex(b); t = min(1, max(0, t)); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
export const sstep = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
