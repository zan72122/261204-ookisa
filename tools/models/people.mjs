// ひと・ぬいぐるみ・ふとん・おもちゃ
import * as S from '../sdf/sdf.mjs';

const { PI, sin, cos, abs, min, max, hypot, atan2, exp, floor } = Math;
const nrm = (v) => { const l = hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ---------------------------------------------------------------- ボール（はこ 100×100）
// ビニールの ビーチボール：6まいの パネルを つなぎ目（くぼみ）で くぎる。じくは てまえ うえに かたむける。
const ball = (() => {
  const C = [50, 50, 0], R = 49.4;
  const A = nrm([0.16, -0.66, 0.73]);                 // じく（うえ てまえ）
  const U = nrm(cross(A, [0, 0, 1])), V = cross(A, U);
  const N = 6, capR = 8.5;
  const pan = ['#d9272b', '#f4f1e8', '#1f5fb4', '#f4f1e8', '#f1b91c', '#f4f1e8'].map(S.hex);
  const local = (x, y, z) => {
    const px = x - C[0], py = y - C[1], pz = z - C[2];
    return [px * A[0] + py * A[1] + pz * A[2], px * U[0] + py * U[1] + pz * U[2], px * V[0] + py * V[1] + pz * V[2]];
  };
  // パネルの ばんごう と、つなぎ目までの きょり（たまの ひょうめんに そって。＋が じぶんの パネルの なか）
  const panel = (u, v) => {
    const f = (atan2(v, u) / (2 * PI) + 0.5 + 0.03) * N;
    const i = floor(f), fr = f - i, k = 2 * PI / N * hypot(u, v);
    return fr < 0.5 ? [i, i - 1, fr * k] : [i, i + 1, (1 - fr) * k];
  };
  const body = (x, y, z) => {
    const [, u, v] = local(x, y, z);
    const d = hypot(x - C[0], y - C[1], z - C[2]) - R;
    const s = panel(u, v)[2];
    return d + 0.7 * exp(-(s * s) / 3.2) + 0.3 * exp(-(s * s) / 60);
  };
  const pole = (sg, r) => [C[0] + A[0] * r * sg, C[1] + A[1] * r * sg, C[2] + A[2] * r * sg];
  const cap = (sg) => { const p = pole(sg, R); return S.sinter(0.5, S.sphere(C[0], C[1], C[2], R + 0.4), S.sphere(p[0], p[1], p[2], capR)); };
  // くうきを いれる せん（おしこんだ ふた）
  const vp = pole(1, R + 0.35);
  const valve = S.blend(0.4, S.torus(0, 0, 0, 1.7, 0.5, 'y'), S.cyl(0, 0.1, 0, 0, 0.9, 0, 1.3, 0.3));
  // y じくを A に むける
  const ax = nrm(cross([0, -1, 0], A)), ang = Math.acos(-A[1]);
  const toAxis = (f, at) => (x, y, z) => {
    const px = x - at[0], py = y - at[1], pz = z - at[2];
    const c = cos(-ang), s = sin(-ang), k = ax, d = k[0] * px + k[1] * py + k[2] * pz;
    const cx = k[1] * pz - k[2] * py, cy = k[2] * px - k[0] * pz, cz = k[0] * py - k[1] * px;
    return f(px * c + cx * s + k[0] * d * (1 - c), py * c + cy * s + k[1] * d * (1 - c), pz * c + cz * s + k[2] * d * (1 - c));
  };
  const mod = (i) => ((i % N) + N) % N;
  return {
    id: 'ball', depth: 100, res: { hi: 92, lo: 30 },
    mats: {
      vinyl: { col: '#f4f1e8', rough: 0.24, coat: 0.55, sss: 0.3, bump: 'fine', bs: 0.9, bk: 0.12 },
      cap: { col: '#f6f3ea', rough: 0.28, coat: 0.5, sss: 0.35, bump: 'fine', bs: 0.9, bk: 0.12 },
      valve: { col: '#e4e0d4', rough: 0.35, coat: 0.3, sss: 0.5 },
    },
    parts: [
      {
        name: 'body', mat: 'vinyl', sdf: body,
        color: (x, y, z) => {
          const [, u, v] = local(x, y, z);
          const [i, j, s] = panel(u, v);
          // さかいめは ちょくせんに なる よう、きょりで なめらかに まぜる
          const c = S.mix(pan[mod(j)], pan[mod(i)], 0.5 + s / 1.7);
          return S.mix(c, S.mix(c, '#2c2622', 0.3), exp(-(s * s) / 3));   // ようちゃくの あと
        },
      },
      { name: 'capT', mat: 'cap', sdf: cap(1) },
      { name: 'capB', mat: 'cap', sdf: cap(-1) },
      { name: 'valve', mat: 'valve', sdf: toAxis(valve, vp), res: 2, hiOnly: true },
    ],
  };
})();

// ---------------------------------------------------------------- つみき（はこ 100×100）
// ぶなの きの つみき。4つの めんに あさい くぼみが あり、そこに いろが そめて ある（もくめは すけて みえる）。
const block = (() => {
  const c = 50, h = 49.6;
  const rec = 1.5, pw = 36.5;
  const P = (cx, cy, cz, hx, hy, hz) => S.box(cx, cy, cz, hx, hy, hz, 5);
  const cube = S.ssub(1.2, S.box(c, c, 0, h, h, h, 7), S.union(
    P(c, c, h, pw, pw, rec), P(c, c - h, 0, pw, rec, pw), P(c - h, c, 0, rec, pw, pw), P(c + h, c, 0, rec, pw, pw)));
  // くぼみの そこに はまる いろの いた（おもては くぼみの そこより すこし うえ。ふちは きの なかに かくれる）
  const q = pw + 0.9, t = 12, o = h - rec - t + 0.5;
  const wood = { pat: 'wood', ps: 2.1, rough: 0.5, coat: 0.2, bump: 'wood', bs: 2.1, bk: 0.1 };
  const paint = { ...wood, pk: 0.4, rough: 0.4, coat: 0.3, bk: 0.05 };
  const cols = { blue: '#3f79b0', yellow: '#e6bb45', green: '#6fa258', red: '#c9553f' };
  return {
    id: 'block', depth: 100, res: { hi: 66, lo: 26 },
    mats: {
      wood: { ...wood, col: '#e2bf8c', col2: '#b88248', pk: 0.4 },
      blue: { ...paint, col: cols.blue, col2: '#346b9e' },
      red: { ...paint, col: cols.red, col2: '#9c3a29' },
      green: { ...paint, col: cols.green, col2: '#4d7e3b' },
      yellow: { ...paint, col: cols.yellow, col2: '#bf9226' },
    },
    parts: [
      {
        name: 'cube', mat: 'wood', sdf: cube,
        // きの いろむら
        color: (x, y, z) => S.mix('#e6c492', '#cfa169', S.fbm(x * 0.025, y * 0.1, z * 0.04, 3)),
      },
      { name: 'front', mat: 'blue', sdf: P(c, c, o, q, q, t), res: 0.5 },
      { name: 'top', mat: 'yellow', sdf: P(c, c - o, 0, q, t, q), res: 0.5 },
      { name: 'left', mat: 'green', sdf: P(c - o, c, 0, t, q, q), res: 0.5 },
      { name: 'right', mat: 'red', sdf: P(c + o, c, 0, t, q, q), res: 0.5 },
    ],
  };
})();

// ---------------------------------------------------------------- ふうせん（はこ 78×150）
const balloon = (() => {
  const cx = 39;
  // さかさの なし形：うえが まるく、したへ すぼむ
  const outer = S.blend(14,
    S.ellipsoid(cx, 39.5, 0, 38.4, 38.2, 37.5),
    S.ellipsoid(cx, 62, 0, 23, 26, 23),
    S.capsule(cx, 80, 0, cx, 91, 0, 6.5, 2.6));
  // なかを くりぬく（ひかりが すける ように。かべは あつめ）
  const wall = 7;
  const body = S.sub(outer, S.sinter(5, S.round(outer, -wall), S.plane(0, 1, 0, 64)));
  // くち（まいた ふち）と むすびめ
  const knot = S.blend(0.7,
    S.sphere(cx - 0.6, 94.2, 0.4, 2.0),                                  // むすびめ（でこぼこの こぶ）
    S.sphere(cx + 0.9, 94.9, -0.5, 1.8),
    S.rot(S.torus(cx, 94.7, 0, 1.5, 0.95, 'z'), 'y', 35, cx, 94.7, 0),
    S.capsule(cx, 96, 0, cx + 0.3, 98.4, 0.2, 1.15, 1.9),               // のこった くち
    S.torus(cx + 0.3, 98.9, 0.2, 2.0, 0.72, 'y'));                       // まいた ふち
  const str = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26, y = 96.5 + (150 - 96.5) * t;
    const w = sin(t * PI) * (1 - t * 0.3);
    str.push([cx + sin(t * 7.5) * 2.6 * w, y, cos(t * 6.1 + 1) * 2.2 * w]);
  }
  const red = '#d81f2a';
  return {
    id: 'balloon', depth: 76, res: { hi: 98, lo: 34 },
    mats: {
      rubber: { col: red, rough: 0.25, coat: 0.6, sss: 0.9 },
      knot: { col: '#b0131f', rough: 0.4, coat: 0.3, sss: 0.7 },
      string: { col: '#efe9dc', rough: 0.85, sheen: 0.3 },
    },
    parts: [
      {
        name: 'body', mat: 'rubber', sdf: body,
        // のびて うすい ところ（うえ）は あかるく、くちの ちかくは こい
        color: (x, y, z) => S.mix(S.mix(red, '#ee3a40', S.sstep(70, 10, y) * 0.6), '#9f0f1c', S.sstep(74, 93, y)),
      },
      { name: 'knot', mat: 'knot', sdf: knot, res: 2 },
      { name: 'string', mat: 'string', tube: { pts: str, rad: 0.45, sides: 6 } },
    ],
  };
})();

// ---------------------------------------------------------------- ひと の きょうつう どうぐ
// まえ（+z）から みて、(x,y) の ところの ひょうめんの z を さがす
const surfZ = (f, x, y, z0 = 40, z1 = -10) => {
  const st = (z1 - z0) / 240;
  let a = z0, b = z1, z = z0;
  for (let i = 0; i < 240; i++, z += st) if (f(x, y, z) < 0) { a = z - st; b = z; break; }
  for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (f(x, y, m) < 0) b = m; else a = m; }
  return (a + b) / 2;
};
const gauss = (d, w) => exp(-(d * d) / (w * w));
// とおい ところでは かんたんな かたち（bound）の きょりで すませて、けいさんを はやく する
const far = (f, bound, m = 3) => (x, y, z) => { const d = bound(x, y, z); return d > m ? d : f(x, y, z); };

// ---------------------------------------------------------------- おとこの ひと（はこ 50×170）
const man = (() => {
  const cx = 25;
  const MX = (f) => S.mirrorX(f, cx);
  // あたまは すこし おおきめ（にんぎょうの バランス）。あごの した (cx,31) を ちゅうしんに ひろげて さげる
  const HS = 1.08, HY = 1.0;
  const HT = (f) => S.move(S.scale(f, HS, cx, 31, 0), 0, HY, 0);
  const hInv = (x, y, z) => [cx + (x - cx) / HS, 31 + (y - HY - 31) / HS, z / HS];
  // ---- あたま
  let head = S.blend(5,
    S.ellipsoid(cx, 13.3, -0.8, 9.5, 11.6, 11.7),          // ずがい
    S.ellipsoid(cx, 20.6, 2.2, 7.8, 9.0, 8.5));            // かお・あご
  head = S.blend(2.5, head, S.ellipsoid(cx, 27.6, 6.6, 3.3, 2.4, 2.7));     // おとがい
  head = S.blend(4, head, MX(S.sphere(cx + 4.0, 24.2, 2.4, 2.4)));           // えら
  head = S.blend(3, head, S.capsule(cx - 5.0, 14.4, 8.3, cx + 5.0, 14.4, 8.3, 1.8));   // まゆの ほね
  head = S.blend(2.5, head, MX(S.sphere(cx + 5.2, 20.0, 6.2, 2.5)));         // ほおぼね
  const base = head;
  // め の くぼみ
  const ex = 4.1, ey = 17.0, er = 1.2;
  const es = surfZ(base, cx + ex, ey), ez = es - 0.8;
  head = S.ssub(1.8, head, MX(S.sphere(cx + ex, ey + 0.2, es + 1.75, 2.3)));
  // うわまぶた
  head = S.blend(0.4, head, MX(S.inter(S.sphere(cx + ex, ey, ez, er + 0.26), S.plane(0, 1, 0, ey - 0.62))));
  // はな
  const nz = surfZ(base, cx, 17.5);
  head = S.blend(1.5, head, S.capsule(cx, 16.8, nz - 0.9, cx, 21.2, nz + 1.35, 0.75, 1.25));
  head = S.blend(0.8, head, MX(S.sphere(cx + 1.2, 21.6, nz + 0.4, 0.85)));
  // くちびる と、まっすぐな くちの せん
  const my = 25.0, mz = surfZ(base, cx, my);
  head = S.blend(1.8, head, S.ellipsoid(cx, my, mz - 1.0, 3.0, 1.5, 1.4));
  head = S.ssub(0.45, head, S.capsule(cx - 2.3, my + 0.05, mz + 0.5, cx + 2.3, my + 0.05, mz + 0.5, 0.36));
  // みみ
  let ear = S.rot(S.ellipsoid(cx + 10.0, 18.4, -1.2, 1.2, 3.2, 2.1), 'y', -18, cx + 9.1, 18.4, -1.2);
  ear = S.ssub(0.6, ear, S.ellipsoid(cx + 11.6, 18.2, -0.3, 1.1, 2.0, 1.2));
  head = S.blend(1.0, head, MX(ear));
  // くび
  const neck = S.capsule(cx, 25, -1.6, cx, 39, -0.8, 4.6, 5.5);
  const skin = far(S.blend(3, HT(head), neck), S.sphere(cx, 20, 0, 25));
  // まゆ（はだに そった うすい け）
  const browShape = (x, y) => {
    const ax = abs(x - cx), t = min(1, max(0, (ax - 1.9) / 4.9));
    return hypot(ax - (1.9 + 4.9 * t), y - (14.5 - 0.85 * sin(t * PI * 0.8) + 0.45 * t * t)) - (0.6 - 0.26 * t);
  };
  const brows = far(HT(S.inter(S.round(head, 0.2), (x, y, z) => max(browShape(x, y), 4 - z))), S.sphere(cx, 15.5, 9, 9), 1);

  // ---- かみ（みじかい、よこわけ）
  let hair = S.blend(3,
    S.ellipsoid(cx, 12.6, -1.4, 10.5, 12.0, 12.6),
    S.capsule(cx - 4.5, 6.3, 5.6, cx + 5.5, 5.5, 6.4, 2.8, 2.5),          // まえがみの ふくらみ
    S.ellipsoid(cx + 1.5, 5.0, -0.5, 6.2, 3.6, 8));                        // てっぺん
  hair = S.ssub(1.4, hair, S.box2(cx - 8.1, 8.2, 3.6, cx + 8.1, 50, 40, 4.6));       // かお
  hair = S.ssub(1.2, hair, MX(S.sphere(cx + 9.9, 19.0, -0.8, 3.4)));                // みみの まわり
  hair = S.sinter(1.2, hair, S.plane(0, 1, 0.55, 19.6));                             // えりあし
  const strands = (x, y, z) => {
    // わけめ（ひだり うえ）から ながれる けの すじ
    const a = atan2(z + 1, x - (cx - 3.5)), r = hypot(x - (cx - 3.5), z + 1);
    return 0.1 * sin(a * 44 + sin(y * 0.9 + r * 0.6) * 1.6 + S.noise(x * 0.5, y * 0.5, z * 0.5) * 5)
      - 0.25 * (S.fbm(x * 0.35, y * 0.35, z * 0.35, 2) - 0.5);
  };
  hair = far(HT(S.displace(hair, strands)), S.sphere(cx, 12, -1, 16));

  // ---- シャツ
  const armU = S.capsule(cx + 18.4, 42.6, -0.6, cx + 20.1, 67, -1.2, 4.9, 4.1);
  const armL = S.capsule(cx + 20.1, 67, -1.2, cx + 20.4, 88.5, 1.6, 4.0, 3.3);
  const cuff = S.capsule(cx + 20.4, 87.2, 1.4, cx + 20.45, 90.2, 1.8, 3.55, 3.5);
  const sleeve = S.blend(1.2, S.blend(2.5, armU, armL), cuff);
  let torso = S.blend(6,
    S.ellipsoid(cx, 52, 0, 15.2, 16.5, 10.2),
    S.capsule(cx - 14.2, 40.8, -0.6, cx + 14.2, 40.8, -0.6, 5.9),
    S.ellipsoid(cx, 69, 0.6, 13.6, 17, 9.9),
    S.ellipsoid(cx, 83, 0.2, 14.9, 9, 10.6));
  const shirtBody = S.blend(3.5, torso, MX(sleeve));
  // ぬのの しわ（ひじ・わき・おなか）
  const fold = (x, y, z) => {
    const ax = abs(x - cx);
    const elbow = gauss(y - 67, 7) * S.sstep(15, 17.5, ax);
    const waist = gauss(y - 77, 9) * S.sstep(16, 11, ax);
    const n = sin(y * 1.15 + ax * 0.5 + S.noise(x * 0.25, y * 0.12, z * 0.25) * 5);
    return -(elbow * 0.42 + waist * 0.3) * n - 0.25 * (S.fbm(x * 0.13, y * 0.1, z * 0.13, 2) - 0.5);
  };
  let shirt = S.displace(shirtBody, fold);
  shirt = S.sinter(0.7, shirt, S.plane(0, 1, 0, 88.6));                      // すそ
  // えりもとの V（なかの しろい シャツが みえる）
  const vtop = 34.5, vbot = 41.6;
  const vcut = S.extrude(S.poly2([cx - 4.9, vtop, cx + 4.9, vtop, cx, vbot]), 9, 0.3, 12);
  shirt = S.ssub(0.6, shirt, vcut);
  shirt = S.ssub(0.8, shirt, S.capsule(cx, 30, -0.9, cx, 38.4, -0.8, 5.6, 6.2));     // くびの まわり
  const shirtB = S.box2(0, 34, -12.5, 50, 94, 12.5);
  shirt = far(shirt, shirtB);
  // まえたて
  const placket = far(S.inter(S.round(shirtBody, 0.32), S.box2(cx - 1.35, vbot - 0.6, 2, cx + 1.35, 88.2, 20, 0.3)), S.box2(cx - 1.5, 40, 6, cx + 1.5, 89, 13), 1.5);
  // えり
  const collarSrc = S.round(S.blend(2.5, shirtBody, S.capsule(cx, 33.5, -0.9, cx, 39, -0.8, 5.5, 6.4)), 0.75);
  const leaf = S.extrude(S.poly2([cx + 5.9, 34.6, cx + 0.25, vbot - 0.2, cx + 4.2, 45.4, cx + 7.8, 38.6]), 9, 0.5, 9.5);
  const band = S.sub(S.cyl(cx, 33.8, -0.9, cx, 39.0, -0.9, 8.1, 0.6), S.box2(cx - 5.6, 30, 3.5, cx + 5.6, 45, 20));
  const collar = far(S.sub(S.inter(collarSrc, S.union(MX(leaf), band)), S.capsule(cx, 28, -1.4, cx, 37.2, -1.0, 5.1, 5.5)), S.sphere(cx, 39, 0, 12), 2);
  // なかの しろい シャツ
  const tee = far(S.inter(S.round(torso, -0.7), S.box2(cx - 7, 34, 2, cx + 7, 44.5, 20, 1)), S.sphere(cx, 39, 6, 9), 2);
  // ボタン
  const btn = [46.6, 55.2, 63.8, 72.4, 81].map((y) => {
    const z = surfZ(placket, cx, y);
    return S.ellipsoid(cx, y, z - 0.05, 0.78, 0.78, 0.36);
  });

  // ---- ズボン
  const lx = 7.3;
  const leg = S.blend(2.5,
    S.capsule(cx + lx + 0.1, 90, -0.2, cx + lx, 126, 0.8, 7.0, 5.7),
    S.capsule(cx + lx, 126, 0.8, cx + lx - 0.2, 164, -0.6, 5.7, 5.1));
  let pants = S.blend(4, S.ellipsoid(cx, 86, -0.4, 14.3, 9.5, 9.9), S.blend(2.2, MX(leg)));
  const pfold = (x, y, z) => {
    const knee = gauss(y - 125, 7), hem = gauss(y - 160, 5);
    const n = sin(y * 1.3 + abs(x - cx) * 0.7 + S.noise(x * 0.3, y * 0.1, z * 0.3) * 5);
    // まんなかの おりめ（プレス）
    const crease = z > 0 ? gauss(abs(x - cx) - lx, 0.9) * S.sstep(97, 105, y) : 0;
    return -(knee * 0.3 + hem * 0.45) * n - crease * 0.3 - 0.22 * (S.fbm(x * 0.12, y * 0.08, z * 0.12, 2) - 0.5);
  };
  pants = S.displace(pants, pfold);
  pants = far(S.sinter(0.6, pants, S.plane(0, 1, 0, 164.2)), S.box2(10, 79, -11, 40, 165, 11));

  // ---- て（ちからを ぬいて、てのひらは からだ がわ）
  const wx = cx + 20.45, wy = 90.5, wz = 1.9;
  const fz = [3.0, 1.05, -0.9, -2.7], fl = [6.4, 7.1, 6.5, 5.1];
  const fingers = fz.map((dz, i) => S.blend(0.5,
    S.capsule(wx + 0.1, wy + 8.2, wz + dz + 0.6, wx - 0.5, wy + 8.2 + fl[i] * 0.55, wz + dz + 1.1, 1.0, 0.92),
    S.capsule(wx - 0.5, wy + 8.2 + fl[i] * 0.55, wz + dz + 1.1, wx - 1.6, wy + 8.2 + fl[i], wz + dz + 0.9, 0.92, 0.8)));
  const hand = S.blend(1.1,
    S.capsule(wx, wy - 3, wz - 0.2, wx, wy + 1.5, wz, 2.7, 2.5),                 // てくび
    S.ellipsoid(wx + 0.1, wy + 5.0, wz + 0.5, 1.9, 4.6, 3.9),                    // てのひら
    S.blend(0.55, ...fingers),
    S.blend(0.6,
      S.capsule(wx - 0.3, wy + 3.2, wz + 3.4, wx - 0.9, wy + 7.2, wz + 5.2, 1.5, 1.2),
      S.capsule(wx - 0.9, wy + 7.2, wz + 5.2, wx - 1.2, wy + 10.4, wz + 5.4, 1.2, 0.95)));  // おやゆび
  // すこし おおきく して、てのこうが ななめ まえを むく ように まわす
  const handT = S.rot(S.scale(hand, 1.12, wx, wy, wz), 'y', -38, wx, wy, wz);
  const hands = MX(far(handT, S.box2(wx - 6, wy - 6, wz - 6, wx + 5, wy + 19, wz + 8), 2));

  // ---- くつ（かわ）
  const sx = cx + lx - 0.1;
  let shoe = S.blend(3.2,
    S.ellipsoid(sx, 165.2, -3.4, 4.5, 5.0, 5.2),                                 // かかと
    S.ellipsoid(sx + 0.2, 166.6, 7.6, 4.9, 3.6, 7.6),                            // つまさき
    S.capsule(sx, 162.5, -1.2, sx, 164, 2.5, 4.6, 4.2));                         // はきぐち
  shoe = S.rot(shoe, 'y', 7, sx, 165, -3);
  const footprint = S.rot(S.blend(3, S.ellipsoid(sx, 169, -3.4, 4.75, 4, 5.4), S.ellipsoid(sx + 0.2, 169, 7.6, 5.15, 4, 7.9)), 'y', 7, sx, 165, -3);
  const shoeB = S.box2(sx - 7, 157, -11, sx + 8, 170, 17);
  const upper = far(S.inter(shoe, S.plane(0, 1, 0, 168.5)), shoeB, 2);
  const sole = S.inter(footprint, S.box2(0, 168.2, -30, 50, 169.95, 30));
  const heel = S.inter(footprint, S.box2(0, 167.4, -30, 50, 169.95, -2.2));

  const SKIN = '#cf9772';
  const skinCol = (X, Y, Z) => {
    let c = S.hex(SKIN);
    const [x, y, z] = hInv(X, Y, Z);
    if (y < 31) {
      const ax = abs(x - cx);
      c = S.mix(c, '#cf8872', 0.45 * gauss(hypot(ax - 5.4, y - 21.6), 2.8) * S.sstep(2, 6, z));     // ほお
      c = S.mix(c, '#cf8a74', 0.3 * gauss(hypot(x - cx, y - 20.8), 1.8) * S.sstep(9, 11, z));        // はなさき
      c = S.mix(c, '#b0655a', 0.55 * gauss((y - my) / 1.1, 1) * S.sstep(3.0, 2.0, ax) * S.sstep(7, 9, z));    // くちびる
      c = S.mix(c, '#cf8670', 0.4 * S.sstep(8.6, 10.5, ax) * gauss(y - 18.4, 4));                    // みみ
    }
    return c;
  };
  return {
    id: 'man', depth: 30, res: { hi: 152, lo: 56 },
    mats: {
      skin: { col: SKIN, rough: 0.55, sss: 0.5, sheen: 0.15, bump: 'fine', bs: 0.5, bk: 0.12 },
      hair: { col: '#2b1d16', rough: 0.6, sheen: 0.4 },
      eye: { col: '#17100c', rough: 0.06, coat: 1 },
      brow: { col: '#33241b', rough: 0.8, sheen: 0.3, bump: 'fur', bs: 0.35, bk: 0.6 },
      shirt: { col: '#7db0e2', rough: 0.85, sheen: 0.35, bump: 'weave', bs: 0.45, bk: 0.3 },
      tee: { col: '#f3f1ea', rough: 0.9, sheen: 0.3, bump: 'weave', bs: 0.4, bk: 0.3 },
      button: { col: '#eef0f2', rough: 0.3, coat: 0.5, sss: 0.3 },
      pants: { col: '#27375a', rough: 0.9, sheen: 0.3, bump: 'weave', bs: 0.5, bk: 0.4 },
      shoe: { col: '#6b4126', rough: 0.36, coat: 0.35, bump: 'fine', bs: 0.8, bk: 0.2 },
      sole: { col: '#2a211c', rough: 0.7 },
    },
    parts: [
      { name: 'head', mat: 'skin', sdf: skin, res: 1.6, color: skinCol },
      { name: 'hair', mat: 'hair', sdf: hair, res: 1.6,
        color: (x, y, z) => S.mix('#2b1d16', '#4a3323', S.noise(x * 1.3, y * 0.4, z * 1.3) * 0.6) },
      { name: 'eyes', mat: 'eye', sdf: HT(MX(S.sphere(cx + ex, ey, ez, er))), res: 3 },
      { name: 'brows', mat: 'brow', sdf: brows, res: 3, noAO: true },
      { name: 'shirt', mat: 'shirt', sdf: shirt },
      { name: 'placket', mat: 'shirt', sdf: placket, res: 1.6, noAO: true },
      { name: 'collar', mat: 'shirt', sdf: collar, res: 1.5 },
      { name: 'tee', mat: 'tee', sdf: tee, res: 1.6 },
      { name: 'buttons', mat: 'button', sdf: S.union(btn), res: 4, hiOnly: true, noAO: true },
      { name: 'pants', mat: 'pants', sdf: pants },
      { name: 'hands', mat: 'skin', sdf: hands, res: 1.9, color: () => SKIN },
      { name: 'shoes', mat: 'shoe', sdf: MX(upper), res: 1.3 },
      { name: 'soles', mat: 'sole', sdf: MX(far(S.union(sole, heel), shoeB, 2)), res: 1.3 },
    ],
  };
})();

// ---------------------------------------------------------------- おんなのこ（はこ 38×110）
// 5さい くらい。ふたつむすび（あかい たまの かみどめ）、ピンクの ワンピース、しろい えり と くつした、あかい くつ。
const girl = (() => {
  const gx = 19;
  const GX = (f) => S.mirrorX(f, gx);
  // ---- あたま（おとなと おなじ ざひょう（まんなか x=25、あご y≈28）で つくって、ちぢめて うつす）
  const cx = 25, HS = 0.95, HY = 0.4;
  const MX = (f) => S.mirrorX(f, cx);
  const HT = (f) => S.move(S.scale(f, HS, cx, 0, 0), gx - cx, HY, 0);
  const hInv = (x, y, z) => [cx + (x - gx) / HS, (y - HY) / HS, z / HS];
  let head = S.blend(5,
    S.ellipsoid(cx, 13.4, -0.8, 10.3, 11.3, 11.6),         // ずがい（こどもは おおきい）
    S.ellipsoid(cx, 19.6, 1.9, 8.4, 8.6, 8.5));            // かお（まるい ほっぺ）
  head = S.blend(3, head, S.sphere(cx, 26.0, 5.6, 2.3));                     // おとがい
  const base = head;
  const ex = 4.5, ey = 18.3, er = 1.3;
  const es = surfZ(base, cx + ex, ey), ez = es - 0.8;
  head = S.ssub(1.8, head, MX(S.sphere(cx + ex, ey + 0.2, es + 1.9, 2.3)));
  head = S.blend(0.4, head, MX(S.inter(S.sphere(cx + ex, ey, ez, er + 0.24), S.plane(0, 1, 0, ey - 0.72))));
  // ちいさな はな
  const nz = surfZ(base, cx, 20.9);
  head = S.blend(1.5, head, S.sphere(cx, 20.9, nz + 0.2, 1.05));
  // くち（ちいさく まっすぐ）
  const my = 24.2, mz = surfZ(base, cx, my);
  head = S.blend(1.4, head, S.ellipsoid(cx, my, mz - 1.0, 2.1, 1.15, 1.2));
  head = S.ssub(0.35, head, S.capsule(cx - 1.4, my + 0.05, mz + 0.3, cx + 1.4, my + 0.05, mz + 0.3, 0.28));
  // みみ
  let ear = S.rot(S.ellipsoid(cx + 10.7, 19.2, -1.2, 1.2, 2.9, 2.0), 'y', -20, cx + 9.8, 19.2, -1.2);
  ear = S.ssub(0.6, ear, S.ellipsoid(cx + 12.3, 19.0, -0.3, 1.1, 1.8, 1.1));
  head = S.blend(1.0, head, MX(ear));
  const neck = S.capsule(gx, 23, -1.2, gx, 33, -0.6, 3.0, 3.4);
  const skinHead = far(S.blend(2.2, HT(head), neck), S.sphere(gx, 17, 0, 20.5));
  const browShape = (x, y) => {
    const ax = abs(x - cx), t = min(1, max(0, (ax - 2.4) / 4.4));
    return hypot(ax - (2.4 + 4.4 * t), y - (15.2 - 0.5 * sin(t * PI * 0.8) + 0.4 * t * t)) - (0.4 - 0.16 * t);
  };
  const brows = far(HT(S.inter(S.round(head, 0.16), (x, y, z) => max(browShape(x, y), 4 - z))), S.sphere(gx, 15, 8, 9), 1);

  // ---- かみ：まえがみ ＋ ふたつむすび
  let hair = S.blend(3,
    S.ellipsoid(cx, 12.8, -1.3, 11.4, 12.1, 12.7),
    S.capsule(cx - 6.2, 9.4, 7.6, cx + 6.2, 9.4, 7.6, 3.0));                // まえがみの あつみ
  // かお（まえがみは まゆの うえ まで。まんなかが すこし さがる）
  const faceCut = S.box2(cx - 8.7, 13.4, 3.4, cx + 8.7, 50, 40, 3.2);
  hair = S.ssub(1.0, hair, faceCut);
  hair = S.ssub(1.0, hair, MX(S.sphere(cx + 10.6, 20.0, -0.4, 3.0)));        // みみの まわり
  hair = S.sinter(1.2, hair, S.plane(0, 1, 0.6, 20.6));                      // えりあし
  // むすんだ ふさ
  const tx = 11.9, ty = 16.2;
  const tailC = S.blend(2.5,
    S.capsule(cx + tx, ty, -1.6, cx + 15.2, ty + 5.0, -1.2, 2.4, 3.5),
    S.capsule(cx + 15.2, ty + 5.0, -1.2, cx + 16.2, ty + 12, -0.6, 3.5, 3.3),
    S.capsule(cx + 16.2, ty + 12, -0.6, cx + 15.6, ty + 19.5, 0.2, 3.3, 1.1));
  const strands = (x, y, z) => {
    const ax = abs(x - cx);
    // ふさ：したへ ながれる すじ／あたま：つむじから むすびめへ ながれる すじ
    if (ax > 12.6) { const a = atan2(z + 1, ax - 15.6); return 0.22 * sin(a * 9 + y * 0.35 + S.noise(ax * 0.4, y * 0.15, z * 0.4) * 4); }
    const a = atan2(z + 2, x - cx);
    const fr = S.sstep(4, 8, z) * S.sstep(7, 10, y);         // まえがみは たてに
    const s1 = sin(a * 40 + S.noise(x * 0.4, y * 0.4, z * 0.4) * 4), s2 = sin(x * 3.6 + S.noise(x * 0.3, y * 0.2, 3) * 3);
    return 0.11 * (s1 * (1 - fr) + s2 * fr);
  };
  hair = S.blend(1.8, hair, MX(tailC));
  hair = far(HT(S.displace(hair, strands)), S.box2(gx - 19.5, -1, -13.5, gx + 19.5, 37, 13));
  // かみどめ（あかい たまが 2つ ついた ゴム）
  const bob = S.union(S.sphere(cx + tx + 1.5, ty - 1.3, 1.6, 1.55), S.sphere(cx + tx + 0.2, ty + 1.3, 2.3, 1.55));
  const tie = S.torus(cx + tx + 0.9, ty + 0.4, -1.5, 2.75, 0.62, 'x');
  const bobB = S.box2(gx - 17, 9, -6, gx + 17, 23, 7);
  const bobs = far(HT(MX(bob)), bobB, 2), ties = far(HT(MX(S.rot(tie, 'z', 30, cx + tx + 0.9, ty + 0.4, -1.5))), bobB, 2);

  // ---- ワンピース
  const y0 = 30.6, yw = 46.2, y1 = 77.5;
  const skirt = (x, y, z) => {
    const t = min(1.15, max(-0.2, (y - y0) / (y1 - y0)));
    const tw = S.sstep(yw - 1, y1, y);
    const th = atan2(z, x - gx);
    const pleat = 1 + (0.04 * cos(th * 8) + 0.018 * cos(th * 13 + 1)) * tw * (0.3 + tw);
    const rx = (7.4 + 7.9 * Math.pow(max(0, t), 0.85)) * pleat, rz = (5.5 + 5.6 * Math.pow(max(0, t), 0.9)) * pleat;
    const dx = (x - gx) / rx, dz = z / rz;
    const k0 = hypot(dx, dz), k1 = hypot(dx / rx, dz / rz) || 1e-6;
    return k0 * (k0 - 1) / k1 * 0.92;
  };
  let dressBody = S.blend(3,
    S.sinter(1.5, skirt, S.plane(0, -1, 0, -(y0 + 1.5))),
    S.capsule(gx - 5.9, 33.9, -0.5, gx + 5.9, 33.9, -0.5, 3.3),            // かた
    GX(S.ellipsoid(gx + 9.3, 35.5, -0.4, 3.6, 3.4, 3.5)));                  // ふくらんだ そで
  // きりかえ（むねの した）
  const dressFold = (x, y, z) => 0.3 * gauss(y - yw, 0.9) - 0.2 * (S.fbm(x * 0.2, y * 0.12, z * 0.2, 2) - 0.5);
  let dress = S.sinter(0.6, S.displace(dressBody, dressFold), S.plane(0, 1, 0, y1));
  dress = S.ssub(1.2, dress, S.ellipsoid(gx, y1 + 1.5, 0, 13.6, 6.5, 9.9));   // すその うちがわ
  dress = S.ssub(0.6, dress, GX(S.capsule(gx + 9.9, 37.5, -0.3, gx + 12.4, 49, -0.3, 2.95, 2.6)));  // そでぐち
  dress = S.ssub(0.6, dress, S.capsule(gx, 24, -1.0, gx, 31.7, -0.7, 3.5, 4.0));                    // えりぐり
  dress = far(dress, S.box2(gx - 16.5, 29, -12.5, gx + 16.5, 78, 12.5));
  // まるい しろい えり
  const lobes = (x, y, z) => max(min(hypot(x - gx - 3.3, y - 33.2) - 3.6, hypot(x - gx + 3.3, y - 33.2) - 3.6), 0.8 - z);
  const collar = far(S.sub(S.inter(S.round(dressBody, 0.42), lobes),
    S.capsule(gx, 23, -1.2, gx, 31.3, -0.8, 3.25, 3.65)), S.sphere(gx, 33, 0, 9), 1.5);

  // ---- うで・て
  const wx = gx + 12.8, wy = 61.8, wz = 1.4;
  const arm = S.blend(1.6,
    S.capsule(gx + 9.9, 36.6, -0.3, gx + 12.1, 49, -0.5, 2.6, 2.3),
    S.capsule(gx + 12.1, 49, -0.5, wx, wy, wz, 2.3, 1.85));
  const fz = [1.75, 0.6, -0.55, -1.6], fl = [3.3, 3.7, 3.4, 2.7];
  const fingers = fz.map((dz, i) => S.blend(0.35,
    S.capsule(wx + 0.05, wy + 4.6, wz + dz + 0.3, wx - 0.3, wy + 4.6 + fl[i] * 0.55, wz + dz + 0.6, 0.66, 0.62),
    S.capsule(wx - 0.3, wy + 4.6 + fl[i] * 0.55, wz + dz + 0.6, wx - 0.9, wy + 4.6 + fl[i], wz + dz + 0.5, 0.62, 0.55)));
  let hand = S.blend(0.7,
    S.ellipsoid(wx + 0.05, wy + 2.9, wz + 0.3, 1.35, 2.7, 2.35),
    S.blend(0.4, ...fingers),
    S.blend(0.4,
      S.capsule(wx - 0.2, wy + 1.8, wz + 2.0, wx - 0.5, wy + 4.1, wz + 3.1, 0.95, 0.8),
      S.capsule(wx - 0.5, wy + 4.1, wz + 3.1, wx - 0.7, wy + 6.0, wz + 3.2, 0.8, 0.65)));
  hand = S.rot(hand, 'y', -38, wx, wy, wz);
  const arms = GX(far(S.blend(0.9, arm, hand), S.box2(gx + 6, 32, -5, gx + 17, 73, 7), 2));

  // ---- あし・くつした・くつ
  const lx = 4.5;
  const leg = S.blend(2.6,
    S.capsule(gx + lx, 66, 0, gx + lx - 0.1, 85.5, 0.3, 3.6, 2.95),
    S.sphere(gx + lx - 0.1, 86.0, 0.9, 2.5),                                    // ひざ
    S.capsule(gx + lx - 0.1, 85.5, 0.3, gx + lx, 92, -0.5, 2.9, 2.9),           // ふくらはぎ
    S.capsule(gx + lx, 92, -0.5, gx + lx, 101, -0.3, 2.9, 2.15));
  const legs = GX(far(leg, S.box2(gx + 0.5, 60, -4.5, gx + 8.5, 103, 4.5), 2));
  const sock = S.blend(0.6,
    S.capsule(gx + lx, 98.6, -0.3, gx + lx, 104.5, 0, 2.55, 2.5),
    S.torus(gx + lx, 98.2, -0.3, 2.25, 0.75, 'y'));
  const socks = GX(far(S.inter(sock, S.plane(0, -1, 0, -97.3)), S.box2(gx + 1, 96, -4, gx + 8, 106, 4), 2));
  const sx = gx + lx + 0.1;
  let shoe = S.blend(2.2,
    S.ellipsoid(sx, 106.6, -1.6, 3.15, 3.3, 3.5),
    S.ellipsoid(sx + 0.1, 107.5, 4.2, 3.45, 2.6, 4.6));
  shoe = S.ssub(0.7, shoe, S.ellipsoid(sx, 103.6, 0.6, 2.45, 3.1, 3.5));      // はきぐち
  shoe = S.blend(0.4, shoe, S.inter(S.torus(sx, 106.4, 0.5, 2.85, 0.5, 'z'), S.plane(0, 1, 0, 105.6)));   // ベルト
  shoe = S.inter(shoe, S.plane(0, 1, 0, 109.2));
  const shoeR = (f) => S.rot(f, 'y', 6, sx, 107, -2);
  const shoeB = S.box2(sx - 5, 101, -6.5, sx + 5.5, 110, 10);
  const shoes = GX(far(shoeR(shoe), shoeB, 2));
  const sole = S.inter(S.blend(2.2, S.ellipsoid(sx, 108, -1.6, 3.3, 4, 3.65), S.ellipsoid(sx + 0.1, 108, 4.2, 3.6, 4, 4.75)), S.box2(0, 108.9, -20, 38, 109.97, 20));
  const soles = GX(far(S.union(shoeR(sole), S.sphere(sx, 108.2, 1, 1.6)), shoeB, 2));

  const SKIN = '#d9a583';
  const skinCol = (X, Y, Z) => {
    let c = S.hex(SKIN);
    const [x, y, z] = hInv(X, Y, Z);
    if (y < 28.5) {
      const ax = abs(x - cx);
      c = S.mix(c, '#dc8478', 0.5 * gauss(hypot(ax - 5.4, y - 22.2), 2.9) * S.sstep(2, 6, z));      // ほお
      c = S.mix(c, '#d98c7a', 0.25 * gauss(hypot(x - cx, y - 20.8), 1.5) * S.sstep(8.5, 10.5, z));   // はなさき
      c = S.mix(c, '#c4665f', 0.6 * gauss((y - my) / 1.0, 1) * S.sstep(2.3, 1.5, ax) * S.sstep(7, 9, z));    // くちびる
      c = S.mix(c, '#d98676', 0.4 * S.sstep(9.2, 11, ax) * gauss(y - 19.2, 4));                      // みみ
    }
    return c;
  };
  const limbCol = (x, y, z) => S.mix(SKIN, '#d98c7c', 0.3 * gauss(hypot(y - 86.2, z - 3), 2.6));     // ひざ こぞう
  const HAIR = '#2a1c15';
  const cloth = { rough: 0.88, sheen: 0.4, bump: 'weave', bs: 0.4, bk: 0.3 };
  return {
    id: 'girl', depth: 24, res: { hi: 124, lo: 46 },
    mats: {
      skin: { col: SKIN, rough: 0.52, sss: 0.55, sheen: 0.18, bump: 'fine', bs: 0.4, bk: 0.08 },
      hair: { col: HAIR, rough: 0.5, sheen: 0.45 },
      eye: { col: '#17100c', rough: 0.06, coat: 1 },
      brow: { col: '#3a2a20', rough: 0.8, sheen: 0.3, bump: 'fur', bs: 0.3, bk: 0.5 },
      dress: { ...cloth, col: '#e9839f' },
      white: { ...cloth, col: '#f4f1ea', bs: 0.32 },
      bob: { col: '#d0222e', rough: 0.2, coat: 0.7, sss: 0.3 },
      tie: { col: '#8e1a24', rough: 0.9, sheen: 0.4 },
      shoe: { col: '#c02531', rough: 0.25, coat: 0.6 },
      sole: { col: '#efe6d6', rough: 0.7 },
    },
    parts: [
      { name: 'head', mat: 'skin', sdf: skinHead, res: 1.55, color: skinCol },
      { name: 'hair', mat: 'hair', sdf: hair, res: 1.4,
        color: (x, y, z) => S.mix(HAIR, '#4a3324', S.noise(x * 1.5, y * 0.5, z * 1.5) * 0.55) },
      { name: 'eyes', mat: 'eye', sdf: HT(MX(S.sphere(cx + ex, ey, ez, er))), res: 3 },
      { name: 'brows', mat: 'brow', sdf: brows, res: 3, noAO: true, hiOnly: true, bounds: [gx - 8, 11, 4, gx + 8, 18, 12.5] },
      { name: 'bobs', mat: 'bob', sdf: bobs, res: 2.2 },
      { name: 'ties', mat: 'tie', sdf: ties, res: 2 },
      { name: 'dress', mat: 'dress', sdf: dress,
        color: (x, y, z) => S.mix('#e9839f', '#d96f8e', S.sstep(yw, y1, y) * (0.5 - 0.5 * cos(atan2(z, x - gx) * 8)) * 0.6) },
      { name: 'collar', mat: 'white', sdf: collar, res: 1.4 },
      { name: 'arms', mat: 'skin', sdf: arms, res: 1.4, color: () => SKIN },
      { name: 'legs', mat: 'skin', sdf: legs, res: 1.0, color: limbCol },
      { name: 'socks', mat: 'white', sdf: socks, res: 1.3 },
      { name: 'shoes', mat: 'shoe', sdf: shoes, res: 1.4 },
      { name: 'soles', mat: 'sole', sdf: soles, res: 1.4 },
    ],
  };
})();

// ---------------------------------------------------------------- くまの ぬいぐるみ（はこ 120×160）
// すわった テディベア。けばだった ぬの、あかるい いろの くちもと・あしのうら、ししゅうの はな、ガラスだまの め。
const teddy = (() => {
  const cx = 60, ZB = -9;
  const MX = (f) => S.mirrorX(f, cx);
  const hy = 51, hz = ZB + 7;
  const headB = S.ellipsoid(cx, hy, hz, 42, 35.5, 35.5);
  const earPos = [cx + 31.5, 19.5, hz - 3];
  let earS = S.ellipsoid(earPos[0], earPos[1], earPos[2], 15.5, 15.5, 9);
  earS = S.ssub(4, earS, S.ellipsoid(earPos[0] - 0.5, earPos[1] + 1, earPos[2] + 9.5, 10.5, 10.5, 5.5));
  // からだ（なしがた）
  const bodyB = S.blend(12,
    S.ellipsoid(cx, 108, ZB, 34, 36, 30),
    S.ellipsoid(cx, 130, ZB + 1, 39.5, 29.5, 34));
  // うで：かたから まえ したへ
  const arm = S.blend(6,
    S.capsule(cx + 29, 92, ZB + 3, cx + 41.5, 110, ZB + 15, 12, 12.2),
    S.capsule(cx + 41.5, 110, ZB + 15, cx + 45, 127, ZB + 25, 12.2, 13.5));
  // あし：まえに なげだす。あしのうらが てまえを むく
  const fx = cx + 36, fz = ZB + 42;
  const leg = S.blend(8,
    S.capsule(cx + 20, 141, ZB + 8, fx - 1, 142, fz - 8, 17, 16.5),
    S.ellipsoid(fx, 136.5, fz, 16.5, 22, 12.5));
  // め の くぼみ
  const ex = 14.5, ey = 46.5;
  const ez = surfZ(headB, cx + ex, ey, 60, -20);
  let fur = S.blend(7, headB, MX(earS));
  fur = S.ssub(4, fur, MX(S.sphere(cx + ex, ey, ez + 2.5, 5.2)));
  fur = S.blend(9, fur, bodyB);
  fur = S.blend(3.5, fur, MX(arm));
  fur = S.blend(7, fur, MX(leg));
  // ぬいめ（かおの まんなか、おなか）と、ふわふわの でこぼこ
  const fluff = (x, y, z) => {
    const seam = 0.9 * gauss(x - cx, 1.3) * (S.sstep(30, 10, y) * S.sstep(-10, 10, z - ZB) + S.sstep(96, 104, y) * S.sstep(5, 15, z - ZB));
    return seam - 1.3 * (S.fbm(x * 0.11, y * 0.11, z * 0.11, 3) - 0.5) - 0.5 * (S.noise(x * 0.42, y * 0.42, z * 0.42) - 0.5);
  };
  const furD = far(S.displace(fur, fluff), S.box2(4, 0, -46, 116, 162, 46), 4);
  fur = S.inter(furD, S.plane(0, 1, 0, 159.8));
  // くちもと
  const mzc = surfZ(headB, cx, 62, 60, -20);
  const muzzle = S.displace(S.ellipsoid(cx, 62.5, mzc - 3.5, 18.5, 14.2, 13.5),
    (x, y, z) => 0.7 * gauss(x - cx, 1.1) * S.sstep(61, 66, y) - 0.6 * (S.fbm(x * 0.14, y * 0.14, z * 0.14, 2) - 0.5));
  const mfz = (x, y) => surfZ(muzzle, x, y, 60, -20);
  // はな（ししゅう）：かどの まるい さんかく
  const nzc = mfz(cx, 57);
  const nose = S.inter(S.round(S.extrude(S.poly2([cx - 5.6, 53.6, cx + 5.6, 53.6, cx, 59.6]), 6, 0, nzc - 4), 1.6), S.round(muzzle, 1.3));
  // くちの ぬいとり（はなの したから まっすぐ おりて、ひだり みぎへ すこし さがる。わらわない）
  const st = (pts) => pts.map(([x, y]) => [x, y, mfz(x, y) + 0.25]);
  const stitchV = st([[cx, 60.5], [cx, 63], [cx, 66.4]]);
  const stitchR = st([[cx, 66.4], [cx + 2.6, 67.6], [cx + 5.2, 68.4], [cx + 7.6, 68.8]]);
  const stitchL = st([[cx, 66.4], [cx - 2.6, 67.6], [cx - 5.2, 68.4], [cx - 7.6, 68.8]]);
  // みみの うちがわ・あしのうら・ての ひら
  // けの ひょうめんに そった うすい あてぬの（けを すこし うかせた めん × はんい）
  const onFur = (region, t = 1.1) => S.inter(S.round(furD, t), region);
  const ellCyl = (px, py, rx, ry, zmin) => (x, y, z) => max((hypot((x - px) / rx, (y - py) / ry) - 1) * min(rx, ry), zmin - z);
  const earIn = onFur(MX(ellCyl(earPos[0] - 0.5, earPos[1] + 1, 9.4, 9.4, earPos[2] + 1)), 0.9);
  const pad = onFur(MX(ellCyl(fx + 0.3, 136.5, 10.5, 15, fz + 5)));
  const palm = onFur(MX(S.sphere(cx + 46.5, 131.5, ZB + 38, 8.2)));
  // くびの リボン
  const ny = 88.5;
  const band = S.stretch(S.torus(cx, ny, ZB + 3, 27.5, 2.6, 'y'), 1, 1.5, 1, cx, ny, ZB + 3);
  const kz = surfZ(band, cx, ny, 60, -20);
  // わ：はばの ひろい リボンを わに した かたち（まんなかが へこむ）。たれは ひらたい おび
  const loop = (sg) => S.rot(S.ssub(1.2,
    S.sinter(1.5, S.ellipsoid(cx + sg * 11, ny, kz + 1.2, 11.5, 7.6, 3.4), S.plane(-sg, 0, 0, -sg * (cx + sg * 1.5))),
    S.ellipsoid(cx + sg * 13, ny, kz + 5.2, 6.2, 4.4, 3.0)), 'z', sg * 16, cx, ny, kz);
  const pinch = (f) => (x, y, z) => f(x, ny + (y - ny) / (0.42 + 0.58 * S.sstep(1.5, 9, abs(x - cx))), z);
  const tailS = (sg) => S.rot(S.box2(cx - 3.4, ny + 1, kz + 0.2, cx + 3.4, ny + 20, kz + 2.0, 0.9), 'z', -sg * 24, cx, ny, kz);
  const tails = S.sub(S.union(tailS(1), tailS(-1)),      // さきは ななめに きる
    S.rot(S.box2(cx - 40, ny + 18.2, kz - 5, cx + 40, ny + 40, kz + 8), 'z', 0, cx, ny, kz));
  const bow = S.union(pinch(S.union(loop(1), loop(-1))), tails, S.ellipsoid(cx, ny, kz + 2.6, 3.2, 3.8, 3.2));
  const FUR = '#b47d43', LIGHT = '#e3c79a';
  const furMat = { rough: 0.95, sheen: 0.75, bump: 'fur', bs: 1.5, bk: 1.1 };
  return {
    id: 'teddy', depth: 85, res: { hi: 100, lo: 34 },
    mats: {
      fur: { ...furMat, col: FUR },
      light: { ...furMat, col: LIGHT, bs: 1.1, bk: 0.8, sheen: 0.6 },
      pad: { col: '#e0c193', rough: 0.95, sheen: 0.5, bump: 'fine', bs: 0.7, bk: 0.5 },
      nose: { col: '#2b1b14', rough: 0.55, sheen: 0.5, bump: 'brush', bs: 0.5, bk: 0.9 },
      eye: { col: '#120c09', rough: 0.05, coat: 1 },
      ribbon: { col: '#b81f2b', rough: 0.68, sheen: 0.8, bump: 'brush', bs: 0.5, bk: 0.35 },
    },
    parts: [
      {
        name: 'fur', mat: 'fur', sdf: fur,
        color: (x, y, z) => {
          let c = S.mix('#a9723a', '#c08a4e', S.fbm(x * 0.07, y * 0.07, z * 0.07, 3));
          // おなか は すこし あかるい
          c = S.mix(c, '#cfa066', 0.55 * gauss(hypot((x - cx) / 22, (y - 122) / 25), 1) * S.sstep(8, 20, z - ZB));
          return c;
        },
      },
      { name: 'muzzle', mat: 'light', sdf: muzzle },
      { name: 'earIn', mat: 'pad', sdf: earIn },
      { name: 'pads', mat: 'pad', sdf: S.union(pad, palm) },
      { name: 'nose', mat: 'nose', sdf: nose, res: 2 },
      { name: 'eyes', mat: 'eye', sdf: MX(S.sphere(cx + ex, ey, ez - 0.6, 3.5)), res: 2 },
      { name: 'stitch1', mat: 'nose', tube: { pts: stitchV, rad: 0.55, sides: 6 }, hiOnly: true },
      { name: 'stitch2', mat: 'nose', tube: { pts: stitchR, rad: 0.55, sides: 6 }, hiOnly: true },
      { name: 'stitch3', mat: 'nose', tube: { pts: stitchL, rad: 0.55, sides: 6 }, hiOnly: true },
      { name: 'band', mat: 'ribbon', sdf: band },
      { name: 'bow', mat: 'ribbon', sdf: bow, res: 1.6 },
    ],
  };
})();

// ---------------------------------------------------------------- ふとん（はこ 400×90）
// しきぶとん の うえに、キルトの かけぶとん（えりカバー つき）と まくら。よこから みた ところ。
const futon = (() => {
  const zw = 95;
  // しきぶとん：ふちが まるく、うえが すこし ふくらむ
  const shikiB = S.blend(6, S.box2(3, 57, -zw, 397, 89.7, zw, 15.5), S.ellipsoid(200, 62, 0, 185, 8, 82));
  const shiki = S.displace(shikiB, (x, y, z) => -0.8 * (S.fbm(x * 0.03, y * 0.05, z * 0.03, 2) - 0.5));
  // かけぶとん
  const kx0 = 80, kx1 = 397.5, kz = 98, nx = 6, nzr = 3;
  const kakeB = S.blend(8, S.box2(kx0, 6.5, -kz, kx1, 67, kz, 26), S.ellipsoid((kx0 + kx1) / 2, 28, 0, 140, 21, 80));
  const puff = (x, z) => {
    const u = abs(sin(PI * (x - kx0) / ((kx1 - kx0) / nx))), v = abs(sin(PI * (z + kz) / (2 * kz / nzr)));
    return Math.pow(u, 0.55) * Math.pow(v, 0.55);
  };
  // キルトの ふくらみは うえの めん だけ（よこは なだらか）
  const kakeD = (x, y, z) => kakeB(x, y, z) - (5.2 * puff(x, z) - 1.6) * S.sstep(50, 24, y) - 1.0 * (S.fbm(x * 0.045, y * 0.06, z * 0.045, 2) - 0.5);
  // えりカバー（あたま がわの しろい ぬの）。さかいめは ぬいめの みぞに なる
  const ex1 = kx0 + 33;
  const kake = S.sinter(2.2, kakeD, S.plane(-1, 0, 0, -ex1));
  const eri = S.sinter(2.2, kakeD, S.plane(1, 0, 0, ex1));
  // まくら（ふちが つぶれた クッション形）
  const px = 45, py = 36.5;
  // まくら：まんなかが ふくらみ、ふちへ むかって うすく なる。かどは すこし とがる
  const phx = 36, phz = 54, pT = 17.5;
  const pillow = (x, y, z) => {
    const u = min(1.2, abs(x - px) / phx), v = min(1.2, abs(z) / phz);
    const e = max(0, 1 - Math.pow(u, 3.2)) * max(0, 1 - Math.pow(v, 3.2));
    const h = pT * Math.pow(e, 0.42) + 0.9 - 1.0 * (S.fbm(x * 0.07, 3, z * 0.07, 2) - 0.5);
    const dy = abs(y - py) - h;
    const qx = abs(x - px) - phx, qz = abs(z) - phz;
    const out = hypot(max(qx, 0), max(qz, 0));
    return out > 0 ? hypot(out, max(dy, 0)) - 0.9 + (dy < 0 ? 0 : 0) : dy * 0.45;
  };
  const cloth = { rough: 0.92, sheen: 0.45, bump: 'weave' };
  return {
    id: 'futon', depth: 200, res: { hi: 104, lo: 34 },
    mats: {
      shiki: { ...cloth, col: '#f1ede2', bs: 1.6, bk: 0.3 },
      kake: { ...cloth, col: '#eea3ba', col2: '#fbf3ee', pat: 'spots', ps: 22, pk: 0.2, bs: 1.4, bk: 0.3 },
      eri: { ...cloth, col: '#f7f4ec', bs: 1.2, bk: 0.25 },
      pillow: { ...cloth, col: '#efdf9f', bs: 1.2, bk: 0.3 },
    },
    parts: [
      { name: 'shiki', mat: 'shiki', sdf: shiki,
        color: (x, y, z) => S.mix('#f3efe5', '#e2dccd', S.sstep(70, 90, y) * 0.6) },
      { name: 'kake', mat: 'kake', sdf: kake,
        // ぬいめの たには すこし こい
        color: (x, y, z) => S.mix('#d98aa5', '#f0a8be', S.sstep(0.0, 0.5, puff(x, z))) },
      { name: 'eri', mat: 'eri', sdf: eri },
      { name: 'pillow', mat: 'pillow', sdf: pillow },
    ],
  };
})();

export default [man, girl, teddy, futon, balloon, ball, block];
