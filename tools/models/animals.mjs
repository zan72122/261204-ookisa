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
// はこ b=[x0,y0,z0,x1,y1,z1] から m より とおい ところでは はこ までの きょりで すませる（はやく する）
function bound(f, b, m = 8) {
  const cx = (b[0] + b[3]) / 2, cy = (b[1] + b[4]) / 2, cz = (b[2] + b[5]) / 2, hx = (b[3] - b[0]) / 2, hy = (b[4] - b[1]) / 2, hz = (b[5] - b[2]) / 2;
  return (x, y, z) => { const d = hypot(max(abs(x - cx) - hx, 0), max(abs(y - cy) - hy, 0), max(abs(z - cz) - hz, 0)); return d > m ? d : f(x, y, z); };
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
    S.ellipsoid(75, 61, 0, 37, 15.5, 14.5),
    S.ellipsoid(100, 61.5, 0, 15, 17.5, 13.5), // むね
    S.ellipsoid(51, 60, 0, 17, 16.5, 14.5));   // こし
  const neck = S.capsule(103, 54.5, 0, 122.5, 38.5, 0, 13, 12);
  const head = S.blend(5,
    S.ellipsoid(128, 31, 0, 16, 15, 14.5),
    S.mirrorZ(S.sphere(134, 37.5, 5.5, 7.4)),  // ほお
    S.ellipsoid(140, 37.5, 0, 6.8, 5.6, 7.2)); // くちもと
  const tail = limb([[39, 54, 0], [25, 51.5, 0], [13.5, 43, 0], [7.5, 29, 0], [9, 15.5, 0], [17, 7.5, 0]], [5.6, 5.2, 4.8, 4.5, 4.2, 3.8], 5);
  // あし（z: てまえ + / おく -）
  const foreleg = (dx, z) => S.blend(4,
    S.capsule(104 + dx, 66, z * 0.9, 103.5 + dx, 83, z, 7.5, 5),
    S.capsule(103.5 + dx, 83, z, 105 + dx, 101, z, 4.8, 4.1),
    S.ellipsoid(107.5 + dx, 103, z, 6.6, 4, 5.2));
  const hindleg = (dx, z) => S.blend(5,
    S.rot(S.ellipsoid(49 + dx, 68, z * 0.85, 12, 16, 8), 'z', -18, 49 + dx, 68, 0),   // もも
    S.capsule(55 + dx, 80, z, 41 + dx, 90.5, z, 5.6, 4.2),                            // すね
    S.capsule(41 + dx, 90.5, z, 43.5 + dx, 101.5, z, 4.2, 3.9),                       // かかと から した
    S.ellipsoid(47 + dx, 103, z, 7, 4, 5.2));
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
    const onTail = S.sstep(9, 6, td) * S.sstep(46, 34, x);
    const wob = 7 * S.noise(x * 0.07, y * 0.07, z * 0.07);
    const bodyS = S.sstep(0.25, 0.75, sin((x - (y - 60) * 0.35 + wob) * 0.52) * 0.5 + 0.5);
    const legS = S.sstep(0.3, 0.75, sin((y + wob * 0.6) * 0.62) * 0.5 + 0.5);
    const legK = S.sstep(74, 84, y);
    let st = bodyS * (1 - legK) * S.sstep(114, 106, x) * S.sstep(0.55, -0.1, ny) + legS * legK * 0.8;
    // ひたいの しま
    const headK = S.sstep(112, 118, x) * S.sstep(33, 27, y);
    st = st * (1 - S.sstep(108, 115, x)) + headK * S.sstep(0.3, 0.75, sin(abs(z) * 1.25 + 0.6) * 0.5 + 0.5) * S.sstep(138, 130, x) * 0.8;
    const tailS = S.sstep(0.3, 0.7, sin(tt * 44) * 0.5 + 0.5);
    st = st * (1 - onTail) + tailS * onTail;
    c = S.mix(c, C.dark, st * 0.62);
    // せなかは すこし こく
    c = S.mix(c, C.dark, S.sstep(-0.3, -0.95, ny) * S.sstep(110, 100, x) * 0.25);
    // おなか・むね・くちもと・あしさきは しろっぽく
    const belly = S.sstep(0.35, 0.9, ny) * S.sstep(84, 70, y) * S.sstep(34, 44, x);
    const chest = S.sstep(104, 113, x) * S.sstep(44, 56, y) * S.sstep(90, 76, y);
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
  // めいさつ: むねの ひょうめんの すぐ まえに さがる
  let tx = 140; while (tx > 100 && body(tx, 62, 0) > 0) tx -= 0.05;
  const tag = S.cyl(tx + 0.5, 62, 0, tx + 1.7, 62.3, 0, 3.1, 0.5);
  const ring = S.torus(tx + 0.6, 58.6, 0, 1.5, 0.45, 'z');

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
  const gaster0 = S.rot(S.blend(8, S.ellipsoid(39, 50, 0, 31, 19.8, 20.5), S.ellipsoid(17, 51.5, 0, 14, 11.5, 11.5)), 'z', -6, 60, 52, 0);
  const segU = (x, y) => (x - 6 + (y - 49) * 0.12) / 13.2;
  const seg = (x, y, z) => { const u = segU(x, y), f = u - Math.floor(u); return 0.75 * S.sstep(0.0, 0.16, f) * S.sstep(1.0, 0.5, f) * S.sstep(66, 56, x); };
  const gaster = (x, y, z) => gaster0(x, y, z) - seg(x, y, z);
  const petiole = S.blend(2.5, S.ellipsoid(74.5, 53, 0, 3.6, 6.2, 4.6), S.capsule(69, 55, 0, 80, 54.5, 0, 2.6, 2.6));
  const thorax = S.blend(6,
    S.ellipsoid(104, 45.5, 0, 13.5, 11.5, 10.5),               // まえ むね
    S.ellipsoid(90, 49, 0, 11.5, 9.5, 8.6),                    // うしろ むね
    S.capsule(113, 46, 0, 121, 45, 0, 5, 4.2));                // くび
  const head0 = S.blend(5,
    S.rot(S.ellipsoid(134, 43, 0, 17.5, 13.8, 14.6), 'z', 36, 134, 43, 0),
    S.ellipsoid(143.5, 52.5, 0, 6.5, 5.6, 8.6));               // かおの さき
  // あしの つけね
  const coxae = S.mirrorZ(S.union(
    S.capsule(107, 53, 5, 109.5, 59, 7, 3.6, 3), S.capsule(98, 54.5, 5, 98, 60, 7.2, 3.6, 3), S.capsule(89, 55, 4.6, 87, 60.5, 6.8, 3.6, 3)));
  const body = S.union(S.blend(3, gaster, petiole, thorax, head0), S.blend(2.5, thorax, coxae));
  // おおあご
  const jaw = S.mirrorZ(S.blend(1.5,
    S.capsule(146.5, 55.8, 5.6, 154, 60.2, 3.5, 2.7, 1.9),
    S.capsule(154, 60.2, 3.5, 156.4, 62, 0.9, 1.9, 1.0)));
  const eyeC = [137.5, 37.2, 0];
  eyeC[2] = surfZ(head0, eyeC[0], eyeC[1]) - 0.6;
  const eyes = S.mirrorZ(S.rot(S.ellipsoid(...eyeC, 2.9, 3.8, 1.7), 'z', 30, eyeC[0], eyeC[1], 0));

  // あし: つけね c → ひざ k → すねの さき t → つまさき g（じめん）。ももは まんなかが ふとい
  const mid = (a, b, t, lift = 0) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - lift, a[2] + (b[2] - a[2]) * t];
  const legKeys = [
    [[109.5, 59, 7], [121.5, 47.5, 21.5], [129, 77, 29], [135.5, 88.6, 32]],
    [[98, 60, 7.2], [96.5, 44.5, 25], [92, 76, 34.5], [88.5, 88.6, 37.3]],
    [[87, 60.5, 6.8], [69.5, 43, 21], [52.5, 76, 29.5], [43, 88.6, 32.2]],
  ];
  const legs = [], joints = [];
  for (const [c, k, t, g] of legKeys) {
    // ふし ごとに なめらかな きょくせん（ひざ・かかと は かくっと まがる）
    const fem = smooth([c, mid(c, k, 0.5, 2.6), k], [2.4, 3.3, 2.2], 4);
    const tib = smooth([k, mid(k, t, 0.45, -1.4), t], [2.2, 2.25, 1.7], 3);
    const tar = smooth([t, mid(t, g, 0.5, -2.2), g, [g[0] + (g[0] - t[0]) * 0.28, g[1] - 0.4, g[2] + (g[2] - t[2]) * 0.28]], [1.7, 1.45, 1.2, 0.95], 3);
    const pts = [...fem.P, ...tib.P.slice(1), ...tar.P.slice(1)], rad = [...fem.R, ...tib.R.slice(1), ...tar.R.slice(1)];
    for (const s of [1, -1]) legs.push({ name: 'leg', mat: 'leg', tube: { pts: pts.map((p) => [p[0], p[1], p[2] * s]), rad, sides: 6 } });
    joints.push(S.sphere(k[0], k[1], k[2], 2.3), S.sphere(t[0], t[1], t[2], 1.75));
  }
  // しょっかく: つけね → ひじ → まえへ ゆるく まがる
  const elbow = [149, 5.8, 15.5];
  const scape = smooth([[145.5, 43.5, 6.5], [148, 25, 11.4], elbow], [1.7, 1.55, 1.4], 3);
  const funi = smooth([elbow, [152.4, 4.3, 18.2], [155.8, 7.6, 20.8], [157.9, 14.5, 22.8], [158.5, 23.5, 24.4]], [1.4, 1.45, 1.55, 1.75, 1.5], 4);
  const antPts = [...scape.P, ...funi.P.slice(1)], antRad = [...scape.R, ...funi.R.slice(1)];
  const antenna = [1, -1].map((s) => ({ name: 'antenna', mat: 'leg', tube: { pts: antPts.map((p) => [p[0], p[1], p[2] * s]), rad: antRad, sides: 6 } }));
  joints.push(S.sphere(elbow[0], elbow[1], elbow[2], 1.5), S.sphere(145.5, 43.5, 6.5, 2.5));
  const jointS = S.mirrorZ(S.union(joints));

  const bodyCol = (x, y, z, nx, ny, nz) => {
    const n = S.fbm(x * 0.12, y * 0.12, z * 0.12, 3);
    let c = S.mix(C.chitin, '#241714', n);
    // ふしの つぎめは すこし あかちゃ
    const u = segU(x, y), f = u - Math.floor(u);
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
      { name: 'jaw', mat: 'chitin', sdf: jaw, res: 2.5, color: () => '#24130e' },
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
  const earE = S.extrude(earPoly, 1.6, 1.6);
  // うしろの ふちが うちへ まるまる ＋ ゆるい なみ
  const earL = (x, y, z) => (earE(x, y, z + 0.0034 * x * x - 1.6 * sin(y * 0.07 + 1) * S.sstep(-10, -50, x)) - 2.1) * 0.85;
  const ea = 25 * PI / 180;
  const ears = S.mirrorZ(place(earL, [192, 47, 25.5], [0, 1, 0], [sin(ea), 0, cos(ea)]));

  const tusk = S.mirrorZ(limb([[219, 82, 12.5], [233, 95, 16], [247, 99, 17.5], [258, 94, 17]], [4.4, 3.9, 3, 1.5], 5));
  const eyeC = [221, 49.5, 0];
  eyeC[2] = surfZ(body, eyeC[0], eyeC[1]) - 1.9;
  const eyes = S.mirrorZ(S.sphere(...eyeC, 2.7));
  // しっぽは ほそいので くだ（tube）で つくる
  const tailT = smooth([[22, 42, 0], [9.5, 57, 0], [6.5, 80, 0], [9, 102, 0]], [5, 3.6, 2.7, 2.2], 4);
  const tuft = S.ellipsoid(10, 108, 0, 3.2, 7.5, 2.8);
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
      tail: { col: '#6a6661', rough: 0.9, bump: 'wrinkle', bs: 2.2, bk: 0.3 },
      ivory: { col: '#ece3cc', rough: 0.35, sss: 0.4, coat: 0.3 },
      nail: { col: '#c9bfae', rough: 0.5, coat: 0.15 },
      eye: { col: '#17100b', rough: 0.07, coat: 1 },
      hair: { col: '#2b2623', rough: 0.9, bump: 'fur', bs: 1.2, bk: 0.8 },
    },
    parts: [
      { name: 'body', mat: 'skin', sdf: body, color: skinCol },
      { name: 'ears', mat: 'ear', sdf: ears, res: 2,
        color: (x, y, z) => {
          const n = S.fbm(x * 0.05, y * 0.05, z * 0.05 + 2, 3);
          const edge = S.sstep(-6, -0.5, earPoly((x - 192) / cos(ea), y - 47));
          return S.mix(S.mix('#6a6661', '#7f7a72', n), '#57534f', edge * 0.5);
        } },
      { name: 'tusk', mat: 'ivory', sdf: tusk, res: 1.5, color: (x, y, z) => S.mix('#d9cdb0', '#f1ead8', S.sstep(222, 240, x)) },
      { name: 'eyes', mat: 'eye', sdf: eyes, res: 4 },
      { name: 'tail', mat: 'tail', tube: { pts: tailT.P, rad: tailT.R, sides: 7 } },
      { name: 'tuft', mat: 'hair', sdf: tuft, res: 3 },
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
      shin: { col: '#d6c296', rough: 0.85, sheen: 0.3, bump: 'fur', bs: 1.3, bk: 0.4 },
      hoof: { col: '#3a2f28', rough: 0.45, coat: 0.2 },
      hair: { col: '#5f3b20', rough: 0.9, sheen: 0.5, bump: 'fur', bs: 1.2, bk: 0.9 },
      eye: { col: '#0f0b08', rough: 0.06, coat: 1 },
    },
    parts: [
      { name: 'body', mat: 'coat', sdf: body, color: coatCol },
      { name: 'head', mat: 'face', sdf: S.blend(2, head, lid), res: 1.4, color: faceCol },
      { name: 'shins', mat: 'shin', sdf: shins, res: 1.4, color: (x, y, z) => S.mix('#c9b084', '#dccaa0', S.sstep(206, 226, y)) },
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
  const C = { green: '#526542', dgreen: '#2f402a', belly: '#c6bd96', olive: '#69714b' };
  const tail = limb([[166, 102, 0], [130, 121, 0], [94, 134, 0], [59, 141, 0], [28, 144.5, 0], [9, 143, 0]], [26, 20.5, 14.5, 9.2, 5.6, 3], 6);
  const trunk = S.blend(18,
    S.ellipsoid(170, 100, 0, 33, 30, 26),                        // こし
    S.ellipsoid(204, 82, 0, 28, 28, 23.5),                       // むね
    S.ellipsoid(196, 100, 0, 31, 23, 25));                       // おなか
  const neck = S.stretch(S.capsule(206, 74, 0, 228, 44, 0, 22, 19), 1, 1, 0.85);
  let head = S.blend(10,
    S.ellipsoid(236, 34, 0, 27, 24, 21.5),                       // あたま
    S.ellipsoid(267, 42, 0, 27, 17, 17),                         // はなづら
    S.mirrorZ(S.ellipsoid(249, 22, 12.5, 9, 6, 7)));             // めの うえの もりあがり
  // とじた くち: まっすぐな みぞ（わらわない）
  const slab = S.rot(S.box2(243, 49.1, -40, 300, 51.5, 40, 1.1), 'z', 3, 296, 50, 0);
  const head0 = head;
  const headD = S.ssub(1.5, S.ssub(2, head0, S.sub(slab, S.round(head0, -2.4))), S.mirrorZ(S.ellipsoid(287, 35.5, 9.5, 2.6, 1.7, 2.2)));   // くち と はなの あな
  head = (x, y, z) => (x < 236 ? head0(x, y, z) : headD(x, y, z));
  // うしろあし（z: てまえ + / おく -）
  const hind = (dx, z) => S.blend(7,
    S.rot(S.ellipsoid(183 + dx * 0.4, 108, z * 0.84, 18, 26, 12.5), 'z', -26, 183, 108, 0),   // もも
    S.capsule(197 + dx * 0.7, 125, z, 185 + dx, 140, z, 9.5, 7),                         // すね
    S.capsule(185 + dx, 142, z, 207 + dx, 144.8, z, 6.6, 5.8),                           // あし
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
    scutes.push(S.rot(S.round(S.stretch(S.cone(x, y + 3 * s, 0, x - 1.5 * s, y - 7 * s, 0, 7.4 * s, 1), 1, 1, 0.34 * max(0.75, s) / s), 0.9), 'z', ang * 180 / PI, x, y, 0));
  });
  const scuteS = bound(S.union(scutes), [30, -2, -4, 232, 150, 4], 6);

  const eyeC = [251.5, 30.5, 17.2];
  const eyes = S.mirrorZ(S.sphere(...eyeC, 4.3));
  const nails = [];
  for (const [dx, z] of [[7, 25], [-9, -25]]) for (const t of [-1, 0, 1]) nails.push(S.ellipsoid(219.6 + dx - abs(t) * 2.5, 146.4, z + t * 7.7, 3.2, 2.6, 2.6));
  for (const z of [22, -22]) for (const t of [-1, 0, 1]) nails.push(S.ellipsoid(254, 97.5 + abs(t) * 0.6 , z * 0.96 + t * 2.7, 2.2, 1.5, 1.4));
  const nailS = bound(S.inter(S.union(nails), S.plane(0, 1, 0, G)), [205, 93, -36, 258, 150, 36], 6);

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
    id: 'dino', depth: 75, res: { hi: 156, lo: 46 },
    mats: {
      skin: { col: C.green, rough: 0.6, bump: 'scale', bs: 3.2, bk: 0.8, sheen: 0.1 },
      scute: { col: '#7d6f43', rough: 0.55, bump: 'scale', bs: 2.2, bk: 0.4 },
      nail: { col: '#4a4438', rough: 0.4, coat: 0.2 },
      eye: { col: '#120d08', rough: 0.06, coat: 1 },
    },
    parts: [
      { name: 'body', mat: 'skin', sdf: body, color: skinCol },
      { name: 'scutes', mat: 'scute', sdf: scuteS, color: (x, y, z) => S.mix('#8a7a48', '#6a6a40', S.fbm(x * 0.2, y * 0.2, z * 0.2, 2)) },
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
  const C = { top: '#2a3846', side: '#3a4c5d', pale: '#c3cad0', white: '#e2e6e7' }, GROOVE = '#6f7d8a';
  const spine = limb([[310.5, 36, 0], [299, 36.4, 0], [283, 37.4, 0], [263, 38.9, 0], [237, 40.1, 0], [201, 40.3, 0], [166, 40.6, 0], [133, 39.5, 0], [101, 37, 0], [73, 34, 0], [51, 31.5, 0], [31, 30, 0]],
    [6.5, 13.5, 21.5, 30, 37.4, 39.3, 36, 28.5, 20, 13.5, 9.5, 7.5], 4);
  // よこはば: まえは ひろく、おの つけねは うすく
  const zs = (x) => 0.55 + 0.25 * S.sstep(60, 150, x);
  const tube = (x, y, z) => spine(x, y, z / zs(x)) * 0.6;
  const jaw = S.ellipsoid(266, 57, 0, 44, 17, 25);                 // したあご・のどの ふくらみ
  const blow = S.ellipsoid(259, 9.6, 0, 9, 3.4, 6);
  let bodyR = S.blend(4, S.blend(9, tube, jaw), blow);
  // あたまの こぶ（ザトウクジラの しるし）
  const knobs = [];
  for (const [x, z] of [[306, 3], [298, 7.5], [289, 11.5], [279, 14], [301, 0], [291, 0], [281, 0], [272, 6]]) {
    let y = 0; while (y < 60 && bodyR(x, y, z) > 0) y += 0.1;
    knobs.push(S.sphere(x, y + 0.5, z, 1.9));
  }
  const bodyK = S.blend(2, bodyR, bound(S.mirrorZ(S.union(knobs)), [268, 5, -18, 312, 40, 18], 5));
  const ground = S.plane(0, 1, 0, G);
  const body = S.inter(bodyK, ground);

  // のど（うね）: くちの せん より した。うしろへ いくほど からだに とけこむ
  const mouth = [322, 38.6, 316, 38.6, 300, 38.4, 284, 39.8, 268, 43.2, 256, 48.8, 249, 55.5, 244, 58.6, 228, 60.2, 205, 62, 182, 65, 164, 69.5, 152, 76.5, 148, 84];
  const mouth2 = S.poly2([...mouth, 148, 96, 322, 96]);
  const throatReg = S.extrude(mouth2, 60);
  const infl = (x) => -0.6 + 2.0 * S.sstep(150, 205, x);
  const throat = S.inter(S.inter((x, y, z) => bodyR(x, y, z) - infl(x), throatReg), ground);

  // おびれ（よこに ひろがる。うしろが すこし あがる）
  const flukePoly = S.poly2(loop2([45, 3.6, 35, 9, 23, 22, 12, 32, 5, 33.2, 6.5, 24, 11.5, 11, 15, 0, 11.5, -11, 6.5, -24, 5, -33.2, 12, -32, 23, -22, 35, -9, 45, -3.6], 3));
  const flukeE = S.extrude(flukePoly, 1.0, 1.0);
  // さきが うえへ そる（よこから みても おびれと わかる ように）
  const flukeFlat = (x, y, z) => (flukeE(x, z, y - 29.6 + 0.0085 * z * z) - 1.0 * S.sstep(2, 30, x) - 0.5) * 0.85;
  const flukes = S.rot(flukeFlat, 'z', 14, 42, 29.6, 0);
  // せびれ
  const dorsal = S.round(S.extrude(S.poly2(loop2([131, 21, 121, 14.5, 112, 7.5, 106.5, 5, 104.5, 6.8, 107, 13, 103, 22, 101, 30, 130, 30], 3)), 0.7, 0.7), 1.1);
  // むなびれ（ながい。からだに そって うしろへ）
  const finA = [231, 62, 24.3], finB = [152, 76.4, 32];
  const finDir = [finB[0] - finA[0], finB[1] - finA[1], finB[2] - finA[2]], finLen = hypot(...finDir);
  const finL = (x, y, z) => {
    // ローカル: y = つけね→さき（0..finLen）, x = はば, z = あつさ
    const t = sat(y / finLen);
    const w = 8.6 * (1 - 0.52 * t) * sqrt(max(0.02, 1 - (2 * t - 1) ** 8)) + 0.7 * sin(t * 30) * (x < 0 ? 1 : 0);
    const dx = abs(x) - w, dy = abs(y - finLen / 2) - finLen / 2, dz = abs(z) - 1.4 * (1 - 0.45 * t);
    const a = max(dx, dy);
    return (min(max(a, dz), 0) + hypot(max(a, 0), max(dz, 0)) - 1.3) * 0.7;
  };
  const fins = S.inter(S.mirrorZ(place(finL, finA, finDir, [0, -0.55, 0.83])), ground);

  const eyeC = [240.5, 52.5, 0];
  eyeC[2] = surfZ(bodyR, eyeC[0], eyeC[1], 45) - 0.8;
  const eyes = S.mirrorZ(S.sphere(...eyeC, 1.9));
  const holes = S.mirrorZ(S.ellipsoid(260, 6.75, 1.7, 3.2, 1.1, 0.9));

  const skin = (x, y, z, nx, ny, nz) => {
    const n = S.fbm(x * 0.03, y * 0.05, z * 0.04, 4), n2 = S.fbm(x * 0.12 + 3, y * 0.12, z * 0.12, 3);
    let c = S.mix(C.top, C.side, S.sstep(-0.7, 0.4, ny) * 0.8 + n * 0.3);
    c = S.mix(c, '#536475', S.sstep(0.62, 0.8, n2) * 0.35);             // うすい まだら
    // おなか（うしろ はんぶん）は しろっぽく
    c = S.mix(c, '#aab3ba', S.sstep(0.35, 0.85, ny) * S.sstep(52, 66, y) * S.sstep(60, 110, x));
    // めの まわり
    c = S.mix(c, '#1c2530', S.sstep(4.5, 2.2, hypot(x - eyeC[0], y - eyeC[1])) * S.sstep(10, 16, abs(z)) * 0.7);
    return c;
  };
  return {
    id: 'whale', depth: 67, res: { hi: 170, lo: 60 },
    mats: {
      skin: { col: C.top, rough: 0.3, coat: 0.5, bump: 'fine', bs: 2.5, bk: 0.25 },
      throat: { col: C.pale, col2: GROOVE, pat: 'stripe', ps: 2.7, pk: 1, rough: 0.34, coat: 0.45, bump: 'brush', bs: 1.6, bk: 0.5 },
      eye: { col: '#0b0b0d', rough: 0.05, coat: 1 },
      hole: { col: '#141a22', rough: 0.4 },
    },
    parts: [
      { name: 'body', mat: 'skin', sdf: body, color: skin },
      { name: 'throat', mat: 'throat', sdf: throat,
        color: (x, y, z) => {
          let c = S.mix(C.pale, C.white, S.fbm(x * 0.06, y * 0.06, z * 0.06, 3));
          // くちびる・うねの うえの ふちは うねの いろ（しまが きえる）→ せなかの いろへ つながる
          c = S.mix(c, GROOVE, S.sstep(-7, -1.5, mouth2(x, y)));
          return S.mix(c, GROOVE, S.sstep(205, 150, x));
        } },
      { name: 'flukes', mat: 'skin', sdf: flukes, res: 2,
        color: (x, y, z, nx, ny, nz) => S.mix(S.mix(C.top, C.side, S.fbm(x * 0.07, y * 0.07, z * 0.07, 3)), C.pale, S.sstep(0.2, 0.9, ny) * 0.8) },
      { name: 'dorsal', mat: 'skin', sdf: dorsal, res: 2.5, color: () => C.top },
      { name: 'fins', mat: 'skin', sdf: fins, res: 2,
        color: (x, y, z, nx, ny, nz) => {
          const t = sat(((x - finA[0]) * finDir[0] + (y - finA[1]) * finDir[1] + (abs(z) - finA[2]) * finDir[2]) / (finLen * finLen));
          const n = S.fbm(x * 0.09, y * 0.09, z * 0.09 + 7, 3);
          return S.mix(C.side, C.white, sat(S.sstep(0.2, 0.7, t + (n - 0.5) * 0.5) * 0.85 + S.sstep(0.2, 0.8, ny) * 0.7));
        } },
      { name: 'eyes', mat: 'eye', sdf: eyes, res: 4 },
      { name: 'blowholes', mat: 'hole', sdf: holes, res: 4 },
    ],
  };
})();

export default [cat, dog, ant, elephant, giraffe, dino, whale];
