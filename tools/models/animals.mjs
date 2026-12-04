// どうぶつ（ねこ・いぬ・あり・ぞう・きりん・きょうりゅう・くじら）
// みんな みぎむき（+x が あたま）。あしもとは y = ah。
import * as S from '../sdf/sdf.mjs';
const { sin, cos, PI, hypot, abs, min, max, atan2, sqrt } = Math;

// ---------- きょうつうの どうぐ ----------
// てんを なめらかに つなぐ（Catmull-Rom）。pts: [[x,y,z],...], rads: [r,...] → こまかい てんと はんけい
function smooth(pts, rads, seg = 5) {
  const n = pts.length, P = [], R = [];
  const g = (i) => pts[max(0, min(n - 1, i))];
  const gr = (i) => (Array.isArray(rads) ? rads[max(0, min(rads.length - 1, i))] : rads);
  for (let i = 0; i < n - 1; i++) {
    const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2);
    for (let s = 0; s < seg; s++) {
      const t = s / seg, t2 = t * t, t3 = t2 * t;
      const q = [0, 1, 2].map((a) => 0.5 * (2 * p1[a] + (-p0[a] + p2[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (-p0[a] + 3 * p1[a] - 3 * p2[a] + p3[a]) * t3));
      P.push(q); R.push(gr(i) + (gr(i + 1) - gr(i)) * (t * t * (3 - 2 * t)));
    }
  }
  P.push(pts[n - 1].slice()); R.push(gr(n - 1));
  return { P, R };
}
// なめらかな くだ（しっぽ・はな・くび）: みじかい カプセルを つなぐ
function limb(pts, rads, seg = 5) {
  const { P, R } = smooth(pts, rads, seg);
  const caps = [];
  let bx0 = Infinity, by0 = Infinity, bz0 = Infinity, bx1 = -Infinity, by1 = -Infinity, bz1 = -Infinity, rm = 0;
  for (let i = 0; i < P.length - 1; i++) caps.push(S.capsule(P[i][0], P[i][1], P[i][2], P[i + 1][0], P[i + 1][1], P[i + 1][2], R[i], R[i + 1]));
  for (let i = 0; i < P.length; i++) {
    bx0 = min(bx0, P[i][0]); by0 = min(by0, P[i][1]); bz0 = min(bz0, P[i][2]);
    bx1 = max(bx1, P[i][0]); by1 = max(by1, P[i][1]); bz1 = max(bz1, P[i][2]); rm = max(rm, R[i]);
  }
  const cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2, cz = (bz0 + bz1) / 2;
  const br = hypot(bx1 - bx0, by1 - by0, bz1 - bz0) / 2 + rm;
  const u = S.union(caps);
  const f = (x, y, z) => { const d = hypot(x - cx, y - cy, z - cz) - br; return d > br * 0.6 + 12 ? d : u(x, y, z); };
  f.P = P; f.R = R;
  return f;
}
// いちばん ちかい くだの いち（0..1）と きょり
function along(P, x, y, z) {
  let bd = Infinity, bt = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1];
    const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2];
    const t = max(0, min(1, ((x - a[0]) * ex + (y - a[1]) * ey + (z - a[2]) * ez) / (ex * ex + ey * ey + ez * ez || 1e-9)));
    const d = hypot(x - a[0] - ex * t, y - a[1] - ey * t, z - a[2] - ez * t);
    if (d < bd) { bd = d; bt = (i + t) / (P.length - 1); }
  }
  return [bt, bd];
}
const sat = (v) => max(0, min(1, v));
// セルもよう（ちょうてんの いろ よう）: [いちばん ちかい きょり, 2ばんめ]
function hash3(x, y, z, s) { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177) ^ Math.imul(s, 2246822519); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
function voro(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let f1 = 9, f2 = 9;
  for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = xi + i, cy = yi + j, cz = zi + k;
    const d = hypot(cx + hash3(cx, cy, cz, 1) - x, cy + hash3(cx, cy, cz, 2) - y, cz + hash3(cx, cy, cz, 3) - z);
    if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
  }
  return [f1, f2];
}
// (x,y) で そとから z を さげて いき、ひょうめんの z を さがす（めの いちぎめ よう）
function surfZ(f, x, y, z0 = 70) { let z = z0; while (z > 0 && f(x, y, z) > 0) z -= 0.05; return z; }
// とじた なめらかな りんかく（てんを Catmull-Rom で つなぐ）→ poly2 よう の はいれつ
function loop2(pts, seg = 5) {
  const n = pts.length / 2, out = [];
  const g = (i) => { i = ((i % n) + n) % n; return [pts[i * 2], pts[i * 2 + 1]]; };
  for (let i = 0; i < n; i++) {
    const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2);
    for (let k = 0; k < seg; k++) {
      const t = k / seg, t2 = t * t, t3 = t2 * t;
      for (const a of [0, 1]) out.push(0.5 * (2 * p1[a] + (-p0[a] + p2[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (-p0[a] + 3 * p1[a] - 3 * p2[a] + p3[a]) * t3));
    }
  }
  return out;
}
const nrm = (v) => { const l = hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// ぶひんを すきな むきに おく: ローカルの +y が yAxis、+z が zHint（に ちかい むき）、げんてんが o
function place(f, o, yAxis, zHint) {
  const ey = nrm(yAxis);
  const d = zHint[0] * ey[0] + zHint[1] * ey[1] + zHint[2] * ey[2];
  const ez = nrm([zHint[0] - ey[0] * d, zHint[1] - ey[1] * d, zHint[2] - ey[2] * d]);
  const ex = crs(ey, ez);
  return (x, y, z) => {
    const px = x - o[0], py = y - o[1], pz = z - o[2];
    return f(px * ex[0] + py * ex[1] + pz * ex[2], px * ey[0] + py * ey[1] + pz * ey[2], px * ez[0] + py * ez[1] + pz * ez[2]);
  };
}
// わ（くびわ など）: c を とおる じく axis の まわり、はんけい R、はば w、あつさ t
function band(c, axis, R, w, t, rd = 0.6) {
  const a = nrm(axis);
  return (x, y, z) => {
    const px = x - c[0], py = y - c[1], pz = z - c[2];
    const al = px * a[0] + py * a[1] + pz * a[2];
    const rad = hypot(px - a[0] * al, py - a[1] * al, pz - a[2] * al);
    const dx = abs(rad - R) - t + rd, dy = abs(al) - w + rd;
    return min(max(dx, dy), 0) + hypot(max(dx, 0), max(dy, 0)) - rd;
  };
}

// =====================================================================
// ねこ（はこ 150×107）: ちゃとら。しっぽを たてて たつ
const cat = (() => {
  const C = { base: '#c5874a', dark: '#8a5022', lite: '#e8c79c', white: '#f1e9dc' };
  const torso = S.blend(10,
    S.ellipsoid(70, 61, 0, 38, 15.5, 14.5),
    S.ellipsoid(96, 61.5, 0, 15, 17.5, 13.5),  // むね
    S.ellipsoid(46, 60, 0, 17, 16.5, 14.5));   // こし
  const neck = S.capsule(98, 54, 0, 122, 38, 0, 13, 12);
  const head = S.blend(5,
    S.ellipsoid(128, 31, 0, 16, 15, 14.5),
    S.mirrorZ(S.sphere(134, 37.5, 5.5, 7.4)),  // ほお
    S.ellipsoid(140, 37.5, 0, 6.8, 5.6, 7.2)); // くちもと
  const tail = limb([[34, 54, 0], [21, 51, 0], [11, 42, 0], [6.5, 28, 0], [9, 15, 0], [17, 7.5, 0]], [5.6, 5.2, 4.8, 4.5, 4.2, 3.8], 5);
  // あし（z: てまえ + / おく -）
  const foreleg = (dx, z) => S.blend(4,
    S.capsule(100 + dx, 66, z * 0.9, 99.5 + dx, 83, z, 7.5, 5),
    S.capsule(99.5 + dx, 83, z, 101 + dx, 101, z, 4.8, 4.1),
    S.ellipsoid(103.5 + dx, 103, z, 6.6, 4, 5.2));
  const hindleg = (dx, z) => S.blend(5,
    S.rot(S.ellipsoid(44 + dx, 68, z * 0.85, 12, 16, 8), 'z', -18, 44 + dx, 68, 0),   // もも
    S.capsule(50 + dx, 80, z, 36 + dx, 90.5, z, 5.6, 4.2),                            // すね
    S.capsule(36 + dx, 90.5, z, 38.5 + dx, 101.5, z, 4.2, 3.9),                       // かかと から した
    S.ellipsoid(42 + dx, 103, z, 7, 4, 5.2));
  const legs = S.union(foreleg(4, 8.5), foreleg(-5, -8.5), hindleg(-3, 8.5), hindleg(6, -8.5));
  const body = S.blend(8, S.blend(12, torso, neck, head), legs, tail);

  // みみ: あたまの なかから はえる、うすい さんかくの うつわ（まえ・そと むきに ひらく）
  const earO = [125.5, 30, 7], earUp = [-0.12, -1, 0.22], earZ = [0.36, 0, 0.93];
  const earShape = S.round(S.stretch(S.cone(0, 0, 0, 0, 27.5, 0, 12.5, 0.9), 1, 1, 0.46), 0.5);
  const earDish = S.move(S.stretch(S.cone(0, 10.5, 0, 0, 25.5, 0, 6.6, 0.3), 1, 1, 0.5), 0, 0, 3.5);
  const pe = (f) => S.mirrorZ(place(f, earO, earUp, earZ));
  const ears = pe(S.ssub(1.5, earShape, earDish)), earDishW = pe(earDish);

  const eyeC = [135, 29.8, 10.2], eyeA = nrm([0.55, -0.05, 0.83]);
  const eyes = S.mirrorZ(S.sphere(eyeC[0], eyeC[1], eyeC[2], 3.5));
  const nose = S.ellipsoid(146.3, 36.2, 0, 1.8, 1.6, 2.6);

  const furCol = (x, y, z, nx, ny, nz) => {
    const n = S.fbm(x * 0.06, y * 0.06, z * 0.06 + 3, 3);
    let c = S.mix(C.base, '#d4975a', n);
    // しま（からだは たて、あしは よこ、しっぽは わ）
    const [tt, td] = along(tail.P, x, y, z);
    const onTail = S.sstep(9, 6, td) * S.sstep(42, 30, x);
    const wob = 7 * S.noise(x * 0.07, y * 0.07, z * 0.07);
    const bodyS = S.sstep(0.25, 0.75, sin((x - (y - 60) * 0.35 + wob) * 0.52) * 0.5 + 0.5);
    const legS = S.sstep(0.3, 0.75, sin((y + wob * 0.6) * 0.62) * 0.5 + 0.5);
    const legK = S.sstep(74, 84, y);
    let st = bodyS * (1 - legK) * S.sstep(112, 104, x) * S.sstep(0.55, -0.1, ny) + legS * legK * 0.8;
    // ひたいの しま
    const headK = S.sstep(112, 118, x) * S.sstep(33, 27, y);
    st = st * (1 - S.sstep(106, 114, x)) + headK * S.sstep(0.3, 0.75, sin(abs(z) * 1.25 + 0.6) * 0.5 + 0.5) * S.sstep(138, 130, x) * 0.8;
    const tailS = S.sstep(0.3, 0.7, sin(tt * 44) * 0.5 + 0.5);
    st = st * (1 - onTail) + tailS * onTail;
    c = S.mix(c, C.dark, st * 0.62);
    // せなかは すこし こく
    c = S.mix(c, C.dark, S.sstep(-0.3, -0.95, ny) * S.sstep(110, 100, x) * 0.25);
    // おなか・むね・くちもと・あしさきは しろっぽく
    const belly = S.sstep(0.35, 0.9, ny) * S.sstep(84, 70, y) * S.sstep(30, 40, x);
    const chest = S.sstep(100, 110, x) * S.sstep(44, 56, y) * S.sstep(90, 76, y);
    const muzzle = S.sstep(134.5, 139, x) * S.sstep(32.5, 36, y) + S.sstep(37, 42, y) * S.sstep(122, 128, x) * S.sstep(54, 46, y);
    const sock = S.sstep(96, 100, y);
    c = S.mix(c, C.lite, sat(belly * 0.8 + chest * 0.85));
    c = S.mix(c, C.white, sat(muzzle + sock));
    // めの ふち
    c = S.mix(c, '#4a2f18', S.sstep(5.2, 3.6, hypot(x - eyeC[0], y - eyeC[1], abs(z) - eyeC[2])) * 0.7);
    return c;
  };

  return {
    id: 'cat', depth: 60, res: { hi: 112, lo: 36 },
    mats: {
      fur: { col: C.base, rough: 0.85, sheen: 0.6, bump: 'fur', bs: 1.8, bk: 0.6 },
      ear: { col: C.base, rough: 0.8, sheen: 0.5, sss: 0.45, bump: 'fur', bs: 1.6, bk: 0.4 },
      skin: { col: '#b9736c', rough: 0.5, sss: 0.5, coat: 0.2 },
      eye: { col: '#111111', rough: 0.06, coat: 1 },
      whisk: { col: '#f6f3ec', rough: 0.5, sss: 0.8 },
    },
    parts: [
      { name: 'body', mat: 'fur', sdf: body, color: furCol },
      { name: 'ears', mat: 'ear', sdf: ears, res: 2,
        color: (x, y, z) => S.mix(S.mix(C.base, C.dark, 0.35 * S.sstep(16, 5, y)), '#d9a39a', S.sstep(1.1, 0.2, earDishW(x, y, z))) },
      { name: 'eyes', mat: 'eye', sdf: eyes, res: 2.5,
        color: (x, y, z) => {
          const vx = x - eyeC[0], vy = y - eyeC[1], vz = abs(z) - eyeC[2], l = hypot(vx, vy, vz) || 1;
          const d = (vx * eyeA[0] + vy * eyeA[1] + vz * eyeA[2]) / l;
          const px = (vx * eyeA[2] - vz * eyeA[0]) / l;          // よこ ずれ
          const pup = S.sstep(0.66, 0.54, hypot(px * 1.3, vy / l)) * S.sstep(0.3, 0.5, d);   // おおきめの ひとみ（すこし たてなが）
          return S.mix(S.mix('#15110a', '#8f8236', S.sstep(0.15, 0.55, d)), '#060606', pup);
        } },
      { name: 'nose', mat: 'skin', sdf: nose, res: 2.5 },
      ...[[-3.5, 20, -4], [-1, 23, 0.5], [2, 20, 4.5]].flatMap(([dy, zz, ey]) => [1, -1].map((s) => ({
        name: 'whisker', mat: 'whisk', hiOnly: true,
        tube: { pts: [[141, 39 + dy * 0.3, s * 6.4], [145, 38.5 + ey * 0.5, s * (6 + zz * 0.5)], [147.5, 39 + ey, s * zz]], rad: [0.42, 0.34, 0.18], sides: 5 },
      }))),
    ],
  };
})();

// =====================================================================
// いぬ（はこ 156×120）: ビーグルふう。たれみみ、あかい くびわ
const dog = (() => {
  const C = { tan: '#b9773d', brown: '#7c4a25', black: '#2a2320', white: '#f2ece1', cream: '#e6d2b0' };
  const torso = S.blend(12,
    S.ellipsoid(70, 73, 0, 44, 15.5, 16),
    S.ellipsoid(99, 75, 0, 17, 19.5, 15.5),    // むね
    S.ellipsoid(42, 70.5, 0, 18, 15, 15.5));   // こし
  const neckA = [99, 66, 0], neckB = [113, 38, 0];
  const neck = S.capsule(...neckA, ...neckB, 15, 12.5);
  const head = S.blend(6,
    S.ellipsoid(117, 22, 0, 17, 16.5, 15),                      // あたま
    S.box2(126, 24.5, -7.6, 150.5, 40.5, 7.6, 6.5),             // はなづら（しかくい）
    S.ellipsoid(137, 38.5, 0, 10, 5, 7.8));                     // うわくちびる
  const tail = limb([[30, 64, 0], [16, 57, 0], [8, 43, 0], [9, 28, 0], [15, 17, 0]], [6, 5.4, 4.6, 3.8, 2.8], 5);
  const foreleg = (dx, z) => S.blend(5,
    S.capsule(103 + dx, 76, z * 0.9, 102 + dx, 92, z, 8, 5.6),
    S.capsule(102 + dx, 92, z, 103 + dx, 111, z, 5, 4.4),
    S.ellipsoid(106 + dx, 115.5, z, 7, 4.5, 5.6));
  const hindleg = (dx, z) => S.blend(6,
    S.rot(S.ellipsoid(40 + dx, 80, z * 0.85, 13, 18, 8.5), 'z', -16, 40 + dx, 80, 0),   // もも
    S.capsule(47 + dx, 93, z, 33 + dx, 103, z, 6, 4.6),                                // すね
    S.capsule(33 + dx, 103, z, 35 + dx, 112, z, 4.6, 4.3),
    S.ellipsoid(39 + dx, 115.5, z, 7.2, 4.5, 5.6));
  const legs = S.union(foreleg(4, 9.5), foreleg(-6, -9.5), hindleg(-3, 9.5), hindleg(7, -9.5));
  // たれみみ: あたまの よこから さがる ひらたい ふくろ
  const ear = S.mirrorZ(S.blend(3,
    place(S.round(S.stretch(S.capsule(0, 0, 0, 0, 24.5, 0, 5, 8.6), 1, 1, 0.2), 0.7), [109, 15, 14.3], [0.1, 1, 0.04], [-0.3, 0, 0.95]),
    S.ellipsoid(109.5, 15, 11.5, 6, 4.6, 4.2)));
  const body = S.blend(8, S.blend(13, torso, neck, head), legs, tail);

  const eyeC = [128.6, 22, 0];
  eyeC[2] = surfZ(head, eyeC[0], eyeC[1]) - 1.5;
  const eyes = S.mirrorZ(S.sphere(...eyeC, 2.5));
  const nose = S.ssub(0.6, S.ellipsoid(149.4, 29.3, 0, 3.5, 3.3, 4.8), S.mirrorZ(S.sphere(152.3, 30.3, 2, 1.05)));
  const nax = nrm([neckB[0] - neckA[0], neckB[1] - neckA[1], 0]);
  const colC = [106.5, 51, 0];
  const collar = band(colC, nax, 14.2, 2.6, 1.1, 0.7);
  const tag = S.rot(S.cyl(118.5, 60.5, -0.6, 118.5, 60.5, 0.6, 3.1, 0.5), 'y', 90, 118.5, 60.5, 0);
  const ring = S.torus(117.2, 57.6, 0, 1.6, 0.45, 'x');

  const furCol = (x, y, z, nx, ny, nz) => {
    const n = S.fbm(x * 0.05, y * 0.05, z * 0.05 + 9, 3);
    let c = S.mix(C.tan, '#c98a4c', n);
    // くろい くら（せなか）
    const sad = S.sstep(0.1, -0.5, (y - 70 - 5 * n) / 14) * S.sstep(96, 86, x - (y - 60) * 0.3) * S.sstep(22, 30, x);
    c = S.mix(c, C.black, sad);
    const [tt, td] = along(tail.P, x, y, z);
    const onTail = S.sstep(10, 7, td) * S.sstep(34, 26, x);
    c = S.mix(c, C.black, onTail * S.sstep(0.6, 0.45, tt) * S.sstep(0.3, -0.3, ny));
    // しろ: おなか、むね、あし、はなづら、ひたいの すじ、しっぽの さき
    const belly = S.sstep(0.2, 0.8, ny) * S.sstep(74, 82, y);
    const chest = S.sstep(102, 110, x + (y - 60) * 0.25) * S.sstep(50, 60, y) * S.sstep(96, 84, y);
    const leg = S.sstep(90, 98, y + 6 * n);
    const muz = S.sstep(133, 138, x - abs(y - 31) * 0.3) + S.sstep(126, 134, x) * S.sstep(33, 37, y);
    const blaze = S.sstep(4.2, 2.2, abs(z)) * S.sstep(8, 14, y) * S.sstep(112, 120, x);
    const tip = onTail * S.sstep(0.62, 0.74, tt);
    c = S.mix(c, C.white, sat(belly + chest + leg + muz + blaze * 0.9 + tip));
    // くちびるの くろい ふち・めの ふち
    c = S.mix(c, '#2a211d', S.sstep(0.15, 0.6, ny) * S.sstep(39.5, 41.5, y) * S.sstep(128, 133, x) * S.sstep(47, 44.5, y) * 0.85);
    c = S.mix(c, '#3a2617', S.sstep(4.6, 3, hypot(x - eyeC[0], y - eyeC[1], abs(z) - eyeC[2])) * 0.75);
    return c;
  };
  return {
    id: 'dog', depth: 62, res: { hi: 112, lo: 36 },
    mats: {
      fur: { col: C.tan, rough: 0.85, sheen: 0.5, bump: 'fur', bs: 2.0, bk: 0.6 },
      ear: { col: C.brown, rough: 0.9, sheen: 0.7, sss: 0.2, bump: 'fur', bs: 2.2, bk: 0.6 },
      nose: { col: '#1a1512', rough: 0.4, coat: 0.35, bump: 'fine', bs: 0.6, bk: 0.6 },
      eye: { col: '#120d09', rough: 0.06, coat: 1 },
      collar: { col: '#b3261e', rough: 0.55, bump: 'weave', bs: 0.9, bk: 0.5 },
      metal: { col: '#d8b45a', rough: 0.3, metal: 1 },
    },
    parts: [
      { name: 'body', mat: 'fur', sdf: body, color: furCol },
      { name: 'ears', mat: 'ear', sdf: ear, res: 1.6, color: (x, y, z) => S.mix(C.brown, '#5e3519', S.sstep(24, 44, y)) },
      { name: 'eyes', mat: 'eye', sdf: eyes, res: 2.5,
        color: (x, y, z) => S.mix('#3a2412', '#080606', S.sstep(0.55, 0.8, (abs(z) - eyeC[2]) / 2.5 * 0.8 + (x - eyeC[0]) / 2.5 * 0.45)) },
      { name: 'nose', mat: 'nose', sdf: nose, res: 2.5 },
      { name: 'collar', mat: 'collar', sdf: collar, res: 2 },
      { name: 'tag', mat: 'metal', sdf: S.union(tag, ring), res: 3 },
    ],
  };
})();

// =====================================================================
// あり（はこ 160×90）: くろい にわの あり。おなか（ひだり）・むね・あたま（みぎ）
const ant = (() => {
  const C = { chitin: '#1b1210', red: '#3a1c14' };
  // おなか: しずくがた。ふしの だんだん を すこし つける
  const gasterC = [37, 49, 0];
  const gaster0 = S.rot(S.blend(8, S.ellipsoid(39, 49, 0, 31, 21.5, 21.5), S.ellipsoid(17, 51, 0, 14, 12, 12)), 'z', -6, 60, 52, 0);
  const seg = (x, y, z) => { const u = (x - 6 + (y - 49) * 0.12) / 13.2; const f = u - Math.floor(u); return 0.75 * S.sstep(0.0, 0.16, f) * S.sstep(1.0, 0.5, f) * S.sstep(66, 56, x); };
  const gaster = (x, y, z) => gaster0(x, y, z) - seg(x, y, z);
  const petiole = S.blend(2.5, S.ellipsoid(74.5, 53, 0, 3.6, 6.2, 4.6), S.capsule(69, 55, 0, 80, 54.5, 0, 2.6, 2.6));
  const thorax = S.blend(6,
    S.ellipsoid(104, 45.5, 0, 13.5, 11.5, 10.5),               // まえ むね
    S.ellipsoid(90, 49, 0, 11.5, 9.5, 8.6),                    // うしろ むね
    S.capsule(113, 46, 0, 121, 45, 0, 5, 4.2));                // くび
  const head0 = S.blend(5,
    S.rot(S.ellipsoid(134, 43.5, 0, 16.5, 15, 15), 'z', 28, 134, 43.5, 0),
    S.ellipsoid(143.5, 52, 0, 7, 6, 9));                       // かおの さき
  // あしの つけね
  const coxae = S.mirrorZ(S.union(
    S.capsule(107, 53, 5, 109.5, 59, 7, 3.6, 3), S.capsule(98, 54.5, 5, 98, 60, 7.2, 3.6, 3), S.capsule(89, 55, 4.6, 87, 60.5, 6.8, 3.6, 3)));
  const body = S.union(S.blend(3, gaster, petiole, thorax, head0), S.blend(2.5, thorax, coxae));
  // おおあご
  const jaw = S.mirrorZ(S.blend(1.5,
    S.capsule(146.5, 55.5, 5.6, 153.5, 59.5, 3.6, 2.5, 1.9),
    S.capsule(153.5, 59.5, 3.6, 155.6, 61, 0.9, 1.9, 1.1)));
  const eyeC = [136.5, 37.5, 13.2];
  const eyes = S.mirrorZ(S.rot(S.ellipsoid(...eyeC, 3.6, 4.6, 2.2), 'z', 25, eyeC[0], eyeC[1], 0));

  // あし: つけね → もも → ひざ → すね → あしさき（じめん）
  const legPts = [
    [[109.5, 59, 7], [114, 55, 13], [121, 47.5, 21.5], [127.5, 68, 28], [130.5, 81, 30.5], [137, 88, 32.5]],
    [[98, 60, 7.2], [98, 55, 14], [96.5, 44.5, 25], [93, 67, 33], [91.5, 81, 35.5], [88, 88, 38]],
    [[87, 60.5, 6.8], [82, 55, 12.5], [70.5, 43, 21], [57, 66, 28], [50.5, 81, 30.5], [40.5, 88, 33]],
  ];
  const legRad = [2.9, 2.9, 2.5, 2.2, 1.9, 1.5];
  const legs = [];
  for (const P of legPts) for (const s of [1, -1]) legs.push({ name: 'leg', mat: 'leg', tube: { pts: P.map((p) => [p[0], p[1], p[2] * s]), rad: legRad, sides: 6 } });
  const joints = [];
  for (const P of legPts) { joints.push(S.sphere(P[2][0], P[2][1], P[2][2], 3)); joints.push(S.sphere(P[4][0], P[4][1], P[4][2], 2.3)); }
  // しょっかく: つけね → ひじ → さき
  const antPts = [[145.5, 44, 6.5], [148.5, 24, 12], [149.5, 6.5, 16.5], [154.5, 9.5, 20], [158, 21, 23.5]];
  const antenna = [1, -1].map((s) => ({ name: 'antenna', mat: 'leg', tube: { pts: antPts.map((p) => [p[0], p[1], p[2] * s]), rad: [1.9, 1.7, 1.7, 1.8, 1.9], sides: 6 } }));
  joints.push(S.sphere(149.5, 6.5, 16.5, 2.2), S.sphere(158, 21, 23.5, 2.1), S.sphere(145.5, 44, 6.5, 2.6));
  const jointS = S.mirrorZ(S.union(joints));

  const bodyCol = (x, y, z, nx, ny, nz) => {
    const n = S.fbm(x * 0.12, y * 0.12, z * 0.12, 3);
    let c = S.mix(C.chitin, '#241714', n);
    // ふしの つぎめは すこし あかちゃ
    const u = (x - 6 + (y - 49) * 0.12) / 13.2, f = u - Math.floor(u);
    c = S.mix(c, C.red, S.sstep(0.22, 0.02, f) * S.sstep(66, 56, x) * 0.8);
    // むね と くびれ は わずかに あかみ
    c = S.mix(c, '#2c1712', S.sstep(66, 82, x) * S.sstep(122, 110, x) * 0.6);
    return c;
  };
  return {
    id: 'ant', depth: 80, res: { hi: 120, lo: 40 }, aoK: 0.8,
    mats: {
      chitin: { col: C.chitin, rough: 0.25, coat: 0.6, sheen: 0.15, bump: 'fine', bs: 0.9, bk: 0.25 },
      leg: { col: '#22140f', rough: 0.3, coat: 0.5 },
      eye: { col: '#050505', rough: 0.08, coat: 1, bump: 'dimple', bs: 0.7, bk: 0.5 },
    },
    parts: [
      { name: 'body', mat: 'chitin', sdf: body, color: bodyCol },
      { name: 'jaw', mat: 'chitin', sdf: jaw, res: 2.5, color: () => '#2a1611' },
      { name: 'eyes', mat: 'eye', sdf: eyes, res: 3 },
      { name: 'joints', mat: 'leg', sdf: jointS, res: 2.2 },
      ...legs, ...antenna,
    ],
  };
})();

// =====================================================================
// ぞう（はこ 275×160）: おおきな みみ、たれた はな、ちいさな きば
const elephant = (() => {
  const G = 160;
  const torso = S.blend(24,
    S.ellipsoid(98, 66, 0, 80, 42.5, 41),
    S.ellipsoid(150, 62, 0, 36, 43, 37),       // かた
    S.ellipsoid(46, 65, 0, 34, 41, 37));       // こし
  const head = S.blend(12,
    S.ellipsoid(203, 48, 0, 32, 37, 27),
    S.ellipsoid(203, 26, 0, 25, 22, 24),       // ひたいの まるみ
    S.mirrorZ(S.sphere(216, 38, 16, 8)),       // めの うえ
    S.mirrorZ(S.sphere(214, 70, 13, 12)),      // ほお（きばの ねもと）
    S.ellipsoid(217, 94, 0, 11, 7, 9));        // したくちびる
  const trunk = limb([[224, 54, 0], [240, 72, 0], [249, 97, 0], [251.5, 122, 0], [249, 141, 0], [254, 152.5, 0], [263.5, 151, 0]],
    [17, 14.2, 11.6, 9.5, 8, 6.9, 5.8], 6);
  const leg = (x, z, hind) => {
    const top = hind ? S.capsule(x - 3, 86, z, x + 5, 120, z, 22, 16.5) : S.capsule(x, 84, z, x, 122, z, 19, 15.8);
    return S.blend(8, top,
      S.capsule(x + (hind ? 5 : 0), 120, z, x + (hind ? 1 : 0), 148, z, hind ? 16 : 15.6, 14.6),
      S.cyl(x + (hind ? 1 : 0), 143, z, x + (hind ? 1 : 0), G + 4, z, 16.6, 4));
  };
  const FL = [[157, 23], [142, -23]], HL = [[50, 22], [65, -22]];
  const legs = S.union(leg(FL[0][0], FL[0][1]), leg(FL[1][0], FL[1][1]), leg(HL[0][0], HL[0][1], 1), leg(HL[1][0], HL[1][1], 1));
  let body = S.blend(14, S.blend(22, torso, head), trunk, legs);
  body = S.inter(body, S.plane(0, 1, 0, G));

  // みみ: うすい おおきな うちわ。まえの ふちで あたまに つき、うしろが そとへ ひらく
  const earPoly = S.poly2(loop2([3, -22, -7, -38, -27, -45, -47, -39, -59, -20, -61, 5, -52, 27, -37, 43, -22, 55, -11, 55, -3, 40, 4, 16], 5));
  const earE = S.extrude(earPoly, 1.1, 1.1);
  // うしろの ふちが うちへ まるまる ＋ ゆるい なみ
  const earL = (x, y, z) => (earE(x, y, z + 0.0034 * x * x - 1.6 * sin(y * 0.07 + 1) * S.sstep(-10, -50, x)) - 1.5) * 0.85;
  const ea = 25 * PI / 180;
  const ears = S.mirrorZ(place(earL, [192, 47, 25.5], [0, 1, 0], [sin(ea), 0, cos(ea)]));

  const tusk = S.mirrorZ(limb([[219, 82, 12.5], [233, 95, 16], [247, 99, 17.5], [258, 94, 17]], [4.4, 3.9, 3, 1.5], 5));
  const eyeC = [221, 49.5, 0];
  eyeC[2] = surfZ(body, eyeC[0], eyeC[1]) - 1.9;
  const eyes = S.mirrorZ(S.sphere(...eyeC, 2.7));
  const tail = limb([[20, 44, 0], [9, 58, 0], [6.5, 80, 0], [9, 101, 0]], [4.6, 3.4, 2.6, 2.1], 5);
  const tuft = S.ellipsoid(10, 107, 0, 3, 7.5, 2.6);
  // つめ（あしの まえがわに 3つ ずつ）
  const nails = [];
  for (const [x, z, hind] of [[...FL[0], 0], [...FL[1], 0], [...HL[0], 1], [...HL[1], 1]]) {
    const cx = x + (hind ? 1 : 0);
    for (const a of [-42, 0, 42]) {
      const r = a * PI / 180;
      nails.push(S.ellipsoid(cx + cos(r) * 15.9, G - 4.4, z + sin(r) * 15.9, 2.5, 4.4, 3.6));
    }
  }
  const nailS = S.inter(S.union(nails), S.plane(0, 1, 0, G));

  const skinCol = (x, y, z, nx, ny, nz) => {
    const n = S.fbm(x * 0.03, y * 0.03, z * 0.03, 4), n2 = S.fbm(x * 0.11 + 5, y * 0.11, z * 0.11, 3);
    let c = S.mix('#6c6863', '#837e76', n);
    c = S.mix(c, '#5d5955', S.sstep(0.55, 0.8, n2) * 0.5);
    // せなかは ほこりで あかるく、おなか・あしの うちがわは くらく
    c = S.mix(c, '#9a9388', S.sstep(-0.2, -0.95, ny) * 0.35);
    // めの まわりは すこし くらい
    c = S.mix(c, '#55514e', S.sstep(8, 3, hypot(x - eyeC[0], y - eyeC[1])) * S.sstep(10, 16, abs(z)) * 0.6);
    c = S.mix(c, '#66625f', S.sstep(0.3, 0.95, ny) * 0.45);
    // あしもとは つちの いろ
    c = S.mix(c, '#8c7d6c', S.sstep(128, 158, y) * 0.5);
    // はなの よこじわ
    const [tt, td] = along(trunk.P, x, y, z);
    if (td < 22 && x > 222) c = S.mix(c, '#5e5a57', S.sstep(0.55, 0.95, sin(tt * 150) * 0.5 + 0.5) * 0.45 * S.sstep(0.05, 0.2, tt));
    return c;
  };
  return {
    id: 'elephant', depth: 125, res: { hi: 110, lo: 36 },
    mats: {
      skin: { col: '#75716c', rough: 0.9, bump: 'wrinkle', bs: 3.4, bk: 0.4 },
      ear: { col: '#726e69', rough: 0.9, sss: 0.25, bump: 'wrinkle', bs: 3, bk: 0.35 },
      ivory: { col: '#ece3cc', rough: 0.35, sss: 0.4, coat: 0.3 },
      nail: { col: '#c9bfae', rough: 0.5, coat: 0.15 },
      eye: { col: '#17100b', rough: 0.07, coat: 1 },
      hair: { col: '#2b2623', rough: 0.9, bump: 'fur', bs: 1.2, bk: 0.8 },
    },
    parts: [
      { name: 'body', mat: 'skin', sdf: body, color: skinCol },
      { name: 'ears', mat: 'ear', sdf: ears, res: 1.5,
        color: (x, y, z) => {
          const n = S.fbm(x * 0.05, y * 0.05, z * 0.05 + 2, 3);
          const edge = S.sstep(-6, -0.5, earPoly((x - 192) / cos(ea), y - 47));
          return S.mix(S.mix('#6a6661', '#7f7a72', n), '#57534f', edge * 0.5);
        } },
      { name: 'tusk', mat: 'ivory', sdf: tusk, res: 1.5, color: (x, y, z) => S.mix('#d9cdb0', '#f1ead8', S.sstep(222, 240, x)) },
      { name: 'eyes', mat: 'eye', sdf: eyes, res: 4 },
      { name: 'tail', mat: 'skin', sdf: tail, color: () => '#6f6b67' },
      { name: 'tuft', mat: 'hair', sdf: tuft },
      { name: 'nails', mat: 'nail', sdf: nailS },
    ],
  };
})();

// =====================================================================
// きりん（はこ 150×250）: ながい くびが みぎうえへ。あみめ もよう
const giraffe = (() => {
  const G = 250;
  const C = { cream: '#e8d6aa', patch: '#8b5a2c', tan: '#c9a46c', dark: '#4a3322' };
  const torso = S.blend(14,
    S.ellipsoid(82, 138, 0, 22, 28, 17),                         // むね・かた
    S.stretch(S.capsule(38, 144, 0, 82, 137, 0, 20.5, 22), 1, 1, 0.8),
    S.ellipsoid(31, 144, 0, 21, 22, 16));                        // こし
  const neckL = limb([[86, 130, 0], [96, 101, 0], [103, 71, 0], [107.5, 45, 0]], [18, 13, 10, 8.6], 6);
  const neck = S.stretch(neckL, 1, 1, 0.78);
  // あし: ひざ から うえ（からだと いっしょ）
  const foreUp = (x, z) => S.blend(4, S.capsule(x - 2, 150, z * 0.9, x, 204, z, 9.5, 5.4), S.sphere(x, 205, z, 6.3));
  const hindUp = (x, z) => S.blend(5,
    S.capsule(x + 4, 148, z * 0.85, x + 12, 178, z, 13, 8.5),
    S.capsule(x + 12, 178, z, x, 207, z, 8, 5.2), S.sphere(x, 208, z, 5.8));
  const FL = [[93, 9.5], [80, -9.5]], HL = [[25, 9], [38, -9]];
  const legsUp = S.union(foreUp(...FL[0]), foreUp(...FL[1]), hindUp(...HL[0]), hindUp(...HL[1]));
  const body = S.blend(9, S.blend(16, torso, neck), legsUp);
  // ひざ から した（むじ）と ひづめ
  const shin = (x, z, k) => S.blend(3, S.capsule(x, 205 + k, z, x + 1.5, 240, z, 4.9, 4.4), S.sphere(x + 1.8, 240.5, z, 5.3));
  const shins = S.union(shin(...FL[0], 0), shin(...FL[1], 0), shin(...HL[0], 3), shin(...HL[1], 3));
  const hoof = (x, z) => S.inter(S.cone(x + 3, 240, z, x + 4, G + 1, z, 5, 7.2), S.plane(0, 1, 0, G));
  const hoofs = S.union(hoof(...FL[0]), hoof(...FL[1]), hoof(...HL[0]), hoof(...HL[1]));

  // あたま（べつ ぶひん）
  let skull = S.blend(6,
    S.ellipsoid(112, 34, 0, 13, 10.5, 9),
    S.ellipsoid(114.5, 41, 0, 9.5, 6.5, 7.4),                    // あご・ほお
    S.stretch(S.capsule(118, 37.5, 0, 139, 49.5, 0, 7.6, 6), 1, 1, 0.85),
    S.ellipsoid(141, 51, 0, 6.4, 5.8, 5.6),                      // うわくちびる
    S.sphere(120.5, 28.5, 0, 5));                                // ひたいの こぶ
  // とじた くち（まっすぐな みぞ）と はなの あな
  const mslab = S.rot(S.box2(125, 52.5, -20, 150, 54.7, 20, 1), 'z', 19.5, 147, 53.6, 0);
  skull = S.ssub(2, skull, S.sub(mslab, S.round(skull, -1.1)));
  skull = S.ssub(1, skull, S.mirrorZ(S.ellipsoid(143.2, 46.8, 3.1, 1.9, 1.1, 1.2)));
  const horn = S.mirrorZ(S.capsule(108.5, 27, 4.4, 105, 11.5, 5.8, 2.8, 2.5));
  const earDir = nrm([-0.34, -0.16, 1]), earC = [98.6, 31, 17.5];
  const earF = place(S.round(S.ellipsoid(0, 0, 0, 4.4, 11, 1.1), 0.7), earC, earDir, [1, -0.25, 0.3]);
  const head = S.blend(3, skull, horn, S.mirrorZ(S.blend(3, earF, S.capsule(104, 32, 7.5, 101.5, 31.5, 11, 2.7, 2.5))));
  const hornTip = S.mirrorZ(S.ellipsoid(104.7, 9.4, 5.9, 3.3, 2.7, 3.3));
  const eyeC = [120.5, 32.2, 0];
  eyeC[2] = surfZ(skull, eyeC[0], eyeC[1]) - 0.7;
  const eyes = S.mirrorZ(S.sphere(...eyeC, 2.7));
  const lid = S.mirrorZ(S.ellipsoid(119.8, 30, eyeC[2] - 0.2, 4.4, 2.2, 2.9));

  // たてがみ: くびの うしろの ふちに そって
  const NP = neckL.P, NR = neckL.R, mp = [], mr = [];
  for (let i = 1; i < NP.length; i += 2) {
    const a = NP[max(0, i - 1)], b = NP[min(NP.length - 1, i + 1)];
    const t = nrm([b[0] - a[0], b[1] - a[1], 0]);
    mp.push([NP[i][0] + t[1] * (NR[i] - 0.3), NP[i][1] - t[0] * (NR[i] - 0.3), 0]);
    mr.push(2.5);
  }
  mp.push([104.5, 27, 0]); mr.push(2);
  mr[0] = 1.2;
  const mane = S.stretch(limb(mp, mr, 2), 1, 1, 0.75);
  const tuft = S.ellipsoid(8.6, 207, 0, 3.3, 12, 3);

  const coatCol = (x, y, z, nx, ny, nz) => {
    let c = S.mix(C.cream, '#efe2bf', S.fbm(x * 0.05, y * 0.05, z * 0.05, 3));
    // おなか・あしの うちがわは しろっぽく
    c = S.mix(c, '#f3ead2', S.sstep(0.3, 0.9, ny) * S.sstep(150, 162, y) * 0.8);
    return c;
  };
  const faceCol = (x, y, z, nx, ny, nz) => {
    const n = S.fbm(x * 0.09, y * 0.09, z * 0.09 + 4, 3);
    let c = S.mix('#b88f58', '#c9a46c', n);
    // ほお・あごの ちいさな ぶち
    const v = voro(x / 5.2 + 3.3, y / 5.2, z / 5.2 + 1.7);
    const spot = S.sstep(0.1, 0.28, v[1] - v[0]) * S.sstep(130, 122, x + (y - 40) * 0.5) * S.sstep(31, 35, y + (x - 112) * 0.25);
    c = S.mix(c, '#7f5127', spot * 0.9);
    // くちの せん
    c = S.mix(c, '#4a382c', S.sstep(1.3, 0.3, abs(mslab(x, y, 0) + 1)) * S.sstep(124, 130, x) * 0.6);
    // はなすじ・ひたいは すこし こい
    c = S.mix(c, '#a98352', S.sstep(0.2, -0.6, ny) * S.sstep(4.5, 2, abs(z)) * 0.6);
    // めの まわりは あかるい
    c = S.mix(c, '#dcc797', S.sstep(6, 3.5, hypot(x - eyeC[0], y - eyeC[1])) * S.sstep(4, 6, abs(z)) * 0.6);
    // はなづらは はいちゃ、くちびる・はなの あなは こく
    c = S.mix(c, '#7d6855', S.sstep(129, 141, x + (y - 50) * 0.3) * 0.9);
    c = S.mix(c, '#3a2c24', S.sstep(2.6, 1.3, hypot(x - 143.2, y - 46.8, abs(z) - 3.1)));
    // みみ: うちがわは しろっぽく、さきは こげちゃ
    const et = ((x - earC[0]) * earDir[0] + (y - earC[1]) * earDir[1] + (abs(z) - earC[2]) * earDir[2]) / 11;
    const onEar = S.sstep(11.5, 13.5, abs(z));
    c = S.mix(c, '#e6d9bb', onEar * S.sstep(0.1, 0.7, nx) * 0.9);
    c = S.mix(c, '#5a4030', onEar * S.sstep(0.7, 1.0, et) * 0.8);
    return c;
  };
  return {
    id: 'giraffe', depth: 60, res: { hi: 124, lo: 44 },
    mats: {
      coat: { col: C.cream, col2: C.patch, pat: 'voronoi', ps: 11.5, pk: 0.15, rough: 0.85, sheen: 0.4, bump: 'fur', bs: 1.5, bk: 0.4 },
      face: { col: C.tan, rough: 0.85, sheen: 0.4, bump: 'fur', bs: 1.3, bk: 0.4 },
      shin: { col: '#e6d9b8', rough: 0.85, sheen: 0.4, bump: 'fur', bs: 1.3, bk: 0.4 },
      hoof: { col: '#3a2f28', rough: 0.45, coat: 0.2 },
      hair: { col: '#5f3b20', rough: 0.9, sheen: 0.5, bump: 'fur', bs: 1.2, bk: 0.9 },
      eye: { col: '#0f0b08', rough: 0.06, coat: 1 },
    },
    parts: [
      { name: 'body', mat: 'coat', sdf: body, color: coatCol },
      { name: 'head', mat: 'face', sdf: S.blend(2, head, lid), res: 1.4, color: faceCol },
      { name: 'shins', mat: 'shin', sdf: shins, res: 1.4, color: (x, y, z) => S.mix('#d8c498', '#e6d9b6', S.sstep(206, 224, y)) },
      { name: 'hoofs', mat: 'hoof', sdf: hoofs, res: 1.4 },
      { name: 'hornTip', mat: 'hair', sdf: hornTip, color: () => '#3b2a1e' },
      { name: 'mane', mat: 'hair', sdf: mane, res: 1.4 },
      { name: 'tail', mat: 'shin', tube: { pts: [[13, 134, 0], [7.5, 150, 0], [6, 172, 0], [8, 197, 0]], rad: [2.4, 2, 1.7, 1.5], sides: 6 } },
      { name: 'tuft', mat: 'hair', sdf: tuft, color: () => '#33241a' },
      { name: 'eyes', mat: 'eye', sdf: eyes, res: 2 },
    ],
  };
})();

// =====================================================================
// きょうりゅう（はこ 300×150）: おだやかな くさたべ きょうりゅうふう。しっぽを じめんに つけて たつ
const dino = (() => {
  const G = 150;
  const C = { green: '#5f7548', dgreen: '#394e30', belly: '#cbc39a', olive: '#74804e' };
  const tail = limb([[168, 104, 0], [130, 122, 0], [94, 134, 0], [59, 141, 0], [28, 144.5, 0], [9, 143, 0]], [27, 20.5, 14.5, 9.2, 5.6, 3], 6);
  const trunk = S.blend(18,
    S.ellipsoid(172, 103, 0, 34, 31, 27),                        // こし
    S.ellipsoid(203, 84, 0, 29, 29, 24.5),                       // むね
    S.ellipsoid(197, 105, 0, 32, 24.5, 26));                     // おなか
  const neck = S.stretch(S.capsule(206, 74, 0, 228, 44, 0, 22, 19), 1, 1, 0.85);
  let head = S.blend(10,
    S.ellipsoid(236, 34, 0, 27, 24, 21.5),                       // あたま
    S.ellipsoid(267, 42, 0, 27, 17, 17),                         // はなづら
    S.mirrorZ(S.ellipsoid(249, 22, 12.5, 9, 6, 7)));             // めの うえの もりあがり
  // とじた くち: まっすぐな みぞ（わらわない）
  const slab = S.rot(S.box2(243, 49.4, -40, 300, 51.2, 40, 0.6), 'z', 3, 296, 50, 0);
  head = S.ssub(1.6, head, S.sub(slab, S.round(head, -2.6)));
  head = S.ssub(1.5, head, S.mirrorZ(S.ellipsoid(287, 35.5, 9.5, 2.6, 1.7, 2.2)));   // はなの あな
  // うしろあし（z: てまえ + / おく -）
  const hind = (dx, z) => S.blend(7,
    S.rot(S.ellipsoid(181 + dx * 0.4, 109, z * 0.84, 20, 28, 12.5), 'z', -24, 181, 109, 0),   // もも
    S.capsule(198 + dx * 0.7, 124, z, 184 + dx, 139.5, z, 10.5, 7.6),                    // すね
    S.capsule(184 + dx, 141.5, z, 207 + dx, 144.5, z, 7.2, 6.2),                         // あし
    ...[-1, 0, 1].map((t) => S.capsule(205 + dx, 144.5, z + t * 4, 217 + dx - abs(t) * 2.5, 146, z + t * 7.5, 4.6, 3.8)));
  const arm = (z) => S.blend(4,
    S.capsule(219, 86, z * 0.9, 232, 101, z, 7.5, 5.6),
    S.capsule(232, 101, z, 246, 98, z * 0.96, 5.4, 4.4),
    S.ellipsoid(249.5, 97.5, z * 0.96, 5.2, 4.2, 4.4));
  const limbs = S.union(hind(7, 25), hind(-9, -25), arm(22), arm(-22));
  let body = S.blend(9, S.blend(20, tail, trunk, neck, head), limbs);
  body = S.inter(body, S.plane(0, 1, 0, G));

  // せなかの まるい いた（くび から しっぽ まで）
  const topY = (x) => { let lo = -20, hi = 149; if (body(x, lo, 0) < 0) return lo; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (body(x, m, 0) < 0) hi = m; else lo = m; } return hi; };
  const scutes = [];
  const sx = [222, 211, 200, 188, 175, 161, 147, 133, 119, 105, 91, 78, 65, 53, 42];
  sx.forEach((x, i) => {
    const y = topY(x), y2 = topY(x - 3), ang = atan2(y - y2, 3);
    const s = i < 6 ? 1 - abs(i - 3.5) * 0.06 : max(0.34, 1 - (i - 5) * 0.075);
    scutes.push(S.rot(S.ellipsoid(x, y + 2 * s, 0, 8.6 * s, 6.4 * s, 2.9 * max(0.65, s)), 'z', ang * 180 / PI, x, y, 0));
  });
  const scuteS = S.union(scutes);

  const eyeC = [251.5, 30.5, 17.2];
  const eyes = S.mirrorZ(S.sphere(...eyeC, 4.3));
  const nails = [];
  for (const [dx, z] of [[7, 25], [-9, -25]]) for (const t of [-1, 0, 1]) nails.push(S.ellipsoid(219.6 + dx - abs(t) * 2.5, 146.4, z + t * 7.7, 3.2, 2.6, 2.6));
  for (const z of [22, -22]) for (const t of [-1, 0, 1]) nails.push(S.ellipsoid(254, 97.5 + abs(t) * 0.6 , z * 0.96 + t * 2.7, 2.2, 1.5, 1.4));
  const nailS = S.inter(S.union(nails), S.plane(0, 1, 0, G));

  const skinCol = (x, y, z, nx, ny, nz) => {
    const n = S.fbm(x * 0.035, y * 0.035, z * 0.035, 4);
    let c = S.mix(C.green, C.olive, n);
    // せなかの こい しま
    const up = S.sstep(0.25, -0.55, ny);
    const band = S.sstep(0.45, 0.8, sin((x + y * 0.55 + 9 * S.noise(x * 0.04, y * 0.04, z * 0.04)) * 0.2) * 0.5 + 0.5);
    c = S.mix(c, C.dgreen, band * up * 0.75 * S.sstep(262, 240, x));
    c = S.mix(c, C.dgreen, S.sstep(-0.6, -1, ny) * 0.35);
    // おなか・のど・しっぽの した は あかるい
    const under = S.sstep(0.15, 0.75, ny) * S.sstep(60, 80, y);
    const front = S.sstep(0.2, 0.75, nx) * S.sstep(56, 70, y) * S.sstep(140, 122, y) * S.sstep(200, 214, x) * S.sstep(12, 5, abs(z) - 6);
    const jaw = S.sstep(51, 55, y) * S.sstep(84, 70, y) * S.sstep(222, 236, x);
    c = S.mix(c, C.belly, sat(under + front + jaw) * 0.92);
    return c;
  };
  return {
    id: 'dino', depth: 75, res: { hi: 132, lo: 40 },
    mats: {
      skin: { col: C.green, rough: 0.6, bump: 'scale', bs: 3.2, bk: 0.8, sheen: 0.1 },
      scute: { col: '#4d6a3a', rough: 0.55, bump: 'scale', bs: 2.2, bk: 0.5 },
      nail: { col: '#4a4438', rough: 0.4, coat: 0.2 },
      eye: { col: '#120d08', rough: 0.06, coat: 1 },
    },
    parts: [
      { name: 'body', mat: 'skin', sdf: body, color: skinCol },
      { name: 'scutes', mat: 'scute', sdf: scuteS, color: (x, y, z) => S.mix('#3f5a30', '#7b8c4c', S.sstep(1.2, 3.2, abs(z))) },
      { name: 'eyes', mat: 'eye', sdf: eyes, res: 2,
        color: (x, y, z) => S.mix('#4a3418', '#070605', S.sstep(0.45, 0.72, ((abs(z) - eyeC[2]) * 0.85 + (x - eyeC[0]) * 0.5) / 4.3)) },
      { name: 'nails', mat: 'nail', sdf: nailS },
    ],
  };
})();

// =====================================================================
// くじら（はこ 320×80）: ザトウクジラふう。はらばい、おびれは よこに ひろがる
const whale = (() => {
  const G = 80;
  const C = { top: '#2e3f52', side: '#3f556b', pale: '#c5ccd2', white: '#e4e7e8' };
  const spine = limb([[305, 47.5, 0], [290, 45.5, 0], [266, 42.5, 0], [234, 40.8, 0], [196, 40.6, 0], [160, 41, 0], [125, 39.5, 0], [93, 36.5, 0], [64, 33, 0], [42, 30.5, 0], [28, 29.5, 0]],
    [10, 20.5, 32, 38.6, 39.4, 35.5, 27, 17.5, 10.5, 6.8, 5.2], 5);
  const blow = S.ellipsoid(262, 11.2, 0, 9, 3.6, 6.2);
  let bodyR = S.blend(5, S.stretch(spine, 1, 1, 0.8), blow);
  // あたまの こぶ（ザトウクジラの しるし）
  const knobs = [];
  for (const [x, y, z] of [[300, 39.5, 5], [291, 33.5, 9], [281, 27.5, 7], [296, 36, 0], [286, 30, 0], [276, 23.5, 0], [270, 22, 8.5], [306, 44, 2.5]]) knobs.push(S.sphere(x, y, z, 1.9));
  bodyR = S.blend(2.2, bodyR, S.mirrorZ(S.union(knobs)));
  const ground = S.plane(0, 1, 0, G);
  const body = S.inter(bodyR, ground);

  // のど（うね）: くちの せん より した。うしろへ いくほど からだに とけこむ
  const throatReg = S.extrude(S.poly2([330, 46.5, 316, 46.6, 300, 44.2, 281, 43.6, 264, 45.5, 253, 50, 240, 55.5, 216, 58.5, 190, 61.5, 166, 67, 152, 75, 147, 84, 147, 95, 330, 95]), 60);
  const infl = (x) => -0.6 + 1.9 * S.sstep(150, 205, x);
  const throat = S.inter(S.inter((x, y, z) => bodyR(x, y, z) - infl(x), throatReg), ground);

  // おびれ（よこに ひろがる。うしろが すこし あがる）
  const flukePoly = S.poly2([44, 3.5, 35, 9, 23, 23, 11, 33, 3.5, 32.5, 8, 22, 12.5, 10, 15.5, 0, 12.5, -10, 8, -22, 3.5, -32.5, 11, -33, 23, -23, 35, -9, 44, -3.5]);
  const flukeE = S.extrude(flukePoly, 0.9, 0.9);
  const flukeFlat = (x, y, z) => flukeE(x, z, y - 29.5) - 0.9 * S.sstep(2, 30, x) - 0.5;
  const flukes = S.rot(flukeFlat, 'z', 11, 42, 29.5, 0);
  // せびれ
  const dorsal = S.round(S.extrude(S.poly2([127, 19, 112, 6.5, 106, 4, 103.5, 5.5, 106.5, 11, 101, 23, 100, 30, 128, 30]), 0.7, 0.7), 1.1);
  // むなびれ（ながい。からだに そって うしろへ）
  const finA = [228, 63.5, 25.5], finB = [163, 76, 32];
  const finDir = [finB[0] - finA[0], finB[1] - finA[1], finB[2] - finA[2]], finLen = hypot(...finDir);
  const finL = (x, y, z) => {
    // ローカル: y = つけね→さき（0..finLen）, x = はば, z = あつさ
    const t = sat(y / finLen);
    const w = 8.2 * (1 - 0.5 * t) * sqrt(max(0.02, 1 - (2 * t - 1) ** 8)) + 0.6 * sin(t * 26) * (x < 0 ? 1 : 0);
    const dx = abs(x) - w, dy = abs(y - finLen / 2) - finLen / 2, dz = abs(z) - 1.4 * (1 - 0.45 * t);
    const a = max(dx, dy);
    return (min(max(a, dz), 0) + hypot(max(a, 0), max(dz, 0)) - 1.3) * 0.7;
  };
  const fins = S.inter(S.mirrorZ(place(finL, finA, finDir, [0, -0.55, 0.83])), S.plane(0, 1, 0, G));

  const eyeC = [246.5, 47.2];
  const eyeZ = (() => { let z = 40; while (z > 0 && bodyR(eyeC[0], eyeC[1], z) > 0) z -= 0.05; return z; })();
  const eyes = S.mirrorZ(S.sphere(eyeC[0], eyeC[1], eyeZ - 0.9, 1.9));
  const holes = S.mirrorZ(S.ellipsoid(263, 8.2, 1.7, 3.2, 1.2, 0.9));

  const skin = (x, y, z, nx, ny, nz) => {
    const n = S.fbm(x * 0.03, y * 0.05, z * 0.04, 4), n2 = S.fbm(x * 0.12 + 3, y * 0.12, z * 0.12, 3);
    let c = S.mix(C.top, C.side, S.sstep(-0.7, 0.4, ny) * 0.8 + n * 0.3);
    c = S.mix(c, '#55697c', S.sstep(0.62, 0.8, n2) * 0.35);             // うすい まだら
    // おなか（うしろ はんぶん）は しろっぽく
    c = S.mix(c, C.pale, S.sstep(0.35, 0.85, ny) * S.sstep(52, 66, y) * S.sstep(60, 110, x));
    return c;
  };
  return {
    id: 'whale', depth: 67, res: { hi: 170, lo: 60 },
    mats: {
      skin: { col: C.top, rough: 0.3, coat: 0.5, bump: 'fine', bs: 2.5, bk: 0.25 },
      throat: { col: C.pale, col2: '#7f8c98', pat: 'stripe', ps: 2.1, pk: 1, rough: 0.34, coat: 0.45, bump: 'brush', bs: 1.6, bk: 0.5 },
      eye: { col: '#0b0b0d', rough: 0.05, coat: 1 },
      hole: { col: '#141a22', rough: 0.4 },
    },
    parts: [
      { name: 'body', mat: 'skin', sdf: body, color: skin },
      { name: 'throat', mat: 'throat', sdf: throat,
        color: (x, y, z) => S.mix(S.mix(C.pale, C.white, S.fbm(x * 0.06, y * 0.06, z * 0.06, 3)), C.side, S.sstep(205, 150, x) * 0.6) },
      { name: 'flukes', mat: 'skin', sdf: flukes,
        color: (x, y, z, nx, ny, nz) => S.mix(S.mix(C.top, C.side, S.fbm(x * 0.07, y * 0.07, z * 0.07, 3)), C.pale, S.sstep(0.2, 0.9, ny) * 0.8) },
      { name: 'dorsal', mat: 'skin', sdf: dorsal, color: () => C.top },
      { name: 'fins', mat: 'skin', sdf: fins,
        color: (x, y, z, nx, ny, nz) => {
          const t = sat(((x - finA[0]) * finDir[0] + (y - finA[1]) * finDir[1] + (abs(z) - finA[2]) * finDir[2]) / (finLen * finLen));
          const n = S.fbm(x * 0.09, y * 0.09, z * 0.09 + 7, 3);
          return S.mix(C.side, C.white, sat(S.sstep(0.25, 0.75, t + (n - 0.5) * 0.5) * 0.85 + S.sstep(0.2, 0.8, ny) * 0.7));
        } },
      { name: 'eyes', mat: 'eye', sdf: eyes },
      { name: 'blowholes', mat: 'hole', sdf: holes },
    ],
  };
})();

export default [cat, dog, ant, elephant, giraffe, dino, whale];
