// たべもの と みずの いれもの
import * as S from '../sdf/sdf.mjs';

const { hypot, atan2, sin, cos, abs, min, max, round, PI } = Math;

// ---------- どうぐ ----------
// うえから みて かどの まるい しかく（x,z）の きょり
const plan = (cx, hx, hz, rc) => (x, z) => {
  const qx = abs(x - cx) - hx + rc, qz = abs(z) - hz + rc;
  return hypot(max(qx, 0), max(qz, 0)) + min(max(qx, qz), 0) - rc;
};
// かどの まるい しかくを たてに のばした はしら（y0〜y1、ふちの まるみ re、taper: したほど ほそく）
const prism = (cx, hx, hz, rc, y0, y1, re = 0, taper = 0, yT = y0) => (x, y, z) => {
  const k = taper * max(0, y - yT);
  const qx = abs(x - cx) - (hx - k) + rc, qz = abs(z) - (hz - k) + rc;
  const a = hypot(max(qx, 0), max(qz, 0)) + min(max(qx, qz), 0) - rc + re;
  const b = abs(y - (y0 + y1) / 2) - (y1 - y0) / 2 + re;
  return min(max(a, b), 0) + hypot(max(a, 0), max(b, 0)) - re;
};
// みずの おもて の さざなみ（たかさ の ずれ）
const ripple = (x, z, s, a) => a * (sin(x * s + 1.7 * sin(z * s * 0.6)) * 0.55 + sin(z * s * 1.3 + 1.3 * sin(x * s * 0.7) + 2) * 0.45);

// ============================================================ りんご（はこ 85×90）
const apple = (() => {
  const cx = 42.5, cy = 52;
  // うえと したが くぼんだ まる
  let base = S.blend(7,
    S.ellipsoid(cx, cy - 2, 0, 41, 36.5, 40),
    S.ellipsoid(cx, cy + 12, 0, 32.5, 26.5, 31.5));
  base = S.ssub(10, base, S.ellipsoid(cx, cy - 41, 0, 12, 10, 12));
  base = S.ssub(6, base, S.sphere(cx, cy + 42, 0, 5.5));
  // おしりの 5つの こぶ と、わずかな いびつさ
  const body = (x, y, z) => {
    const dx = x - cx, r = hypot(dx, z), th = atan2(z, dx);
    const lobe = cos(th * 5 + 0.6) * S.sstep(cy + 6, cy + 36, y) * S.sstep(2, 14, r) * 0.9;
    const lop = (S.noise(x * 0.03 + 2, y * 0.03, z * 0.03 + 5) - 0.5) * 1.8;
    return base(x, y, z) - lobe - lop;
  };
  // はっぱ（ねもとが げんてん、+x に のびる）
  const leaf0 = (() => {
    const len = 27, wid = 7.2, R = (len * len / 4 + wid * wid) / (2 * wid);
    return (x, y, z) => {
      const lens = hypot(x - len / 2, abs(z) + (R - wid)) - R;
      const u = (x - len / 2) / len;
      const mid = y + abs(z) * 0.32 - u * u * 9 + 2.2;      // まんなかで おれ、さきが たれる
      return max(lens, abs(mid) - 0.55) - 0.35;
    };
  })();
  const leaf = S.move(S.rot(S.rot(leaf0, 'y', -22), 'z', -30), cx + 3.5, 13.5, 0.5);
  return {
    id: 'apple', depth: 84, res: { hi: 92, lo: 30 },
    mats: {
      skin: { col: '#b8151f', col2: '#ead9a4', pat: 'speckle', ps: 2.4, pk: 0.24, rough: 0.3, sss: 0.3, coat: 0.45, bump: 'fine', bs: 1.2, bk: 0.2 },
      stem: { col: '#4a3018', rough: 0.85, bump: 'wrinkle', bs: 1.6, bk: 0.5 },
      leaf: { col: '#356b25', col2: '#24501a', pat: 'noise', ps: 4, pk: 0.8, rough: 0.45, sss: 0.5, coat: 0.2, bump: 'wrinkle', bs: 2.5, bk: 0.35 },
    },
    parts: [
      {
        name: 'body', mat: 'skin', sdf: body,
        // きみどりの じはだに、あかい すじが たてに はしる
        color: (x, y, z) => {
          const dx = x - cx, r = hypot(dx, z) + 1e-6, ux = dx / r, uz = z / r;
          const wob = (S.noise(x * 0.05, y * 0.05, z * 0.05) - 0.5) * 1.2;
          const s1 = S.fbm(ux * 8 + 5 + wob, y * 0.03, uz * 8 + 2 + wob, 2);       // ふとい すじ
          const s2 = S.fbm(ux * 19 + 1, y * 0.05 + 3, uz * 19 + 9, 2);            // ほそい すじ
          const streak = s1 * 0.55 + s2 * 0.45;
          // きみどりが のこる ところ：くぼみの まわり と、かたほうの ほほ
          const dTop = hypot(dx, (y - 13) * 1.15, z);
          const top = S.sstep(34, 9, dTop);
          const l = hypot(dx, y - cy, z) + 1e-6;
          const side = S.sstep(0.35, 0.98, (dx * -0.8 + (y - cy) * 0.25 + z * 0.55) / l);
          const cover = max(top, side * 0.62);
          const red = 1 - S.sstep(0.28, 0.95, cover + (streak - 0.5) * 1.25);
          let c = S.mix('#860c19', '#c2231d', S.sstep(0.3, 0.7, streak));
          c = S.mix(c, '#d44a33', S.sstep(0.6, 0.85, s2) * 0.45);
          const ground = S.mix('#d6c463', '#b8bd58', top);
          c = S.mix(ground, c, 0.12 + 0.88 * red);
          // くぼみの おく と おしりは くすんだ ちゃいろ
          c = S.mix(c, '#8a7340', S.sstep(cy - 31, cy - 39, y) * S.sstep(9, 3, r));
          return S.mix(c, '#5d4a2c', S.sstep(cy + 35, cy + 38.5, y) * S.sstep(7, 2.5, r));
        },
      },
      {
        name: 'stem', mat: 'stem', res: 2,
        sdf: S.blend(1.5, S.capsule(cx, cy - 34, 0, cx + 1.2, 10, 0.4, 1.3, 1.6), S.capsule(cx + 1.2, 10, 0.4, cx + 3.6, 2.8, 1, 1.6, 2.2)),
      },
      {
        name: 'leaf', mat: 'leaf', res: 2.6, sdf: leaf,
        color: (x, y, z) => S.mix('#32682a', '#4f8a34', S.sstep(8, 26, x - cx) * 0.6),
      },
    ],
  };
})();

// ============================================================ プリン（はこ 135×105）
const pudding = (() => {
  const cx = 67.5;
  // だいけい を まわした かたち。じぶんの おもさで すこし すそが ひろがる。うえの かどは まるく、そこは たいら
  const PR = [[8.5, 36.4], [40, 42.6], [72, 49.7], [100, 57.6], [122, 63.6]];
  const prof = S.poly2([-60, 8.5, ...PR.flatMap(([y, r]) => [r, y]), -60, 122]);
  const body = S.sinter(3.5, S.lathe(cx, 0, prof, 7), S.plane(0, 1, 0, 104.5));
  const sideR = (y) => {                                                  // よこの めんの はんけい
    let i = 0; while (i < PR.length - 2 && y > PR[i + 1][0]) i++;
    const [y0, r0] = PR[i], [y1, r1] = PR[i + 1];
    return r0 + (r1 - r0) * (y - y0) / (y1 - y0) + 7.2;
  };
  // カラメル：うえを うすく おおい、ところどころ すじに なって たれる
  const edgeY = (x, z) => { const a = atan2(x - cx, z); return 10 + 1.6 * sin(a * 3 + 0.6) + 1.2 * sin(a * 5 + 2) + 0.8 * sin(a * 11 + 4); };
  const cap = (x, y, z) => max(body(x, y, z) - 0.9, y - edgeY(x, z));
  const pt = (a, y) => [cx + sideR(y) * sin(a), y, sideR(y) * cos(a)];
  const drip = (a, L, r) => { const p = pt(a, 8), q = pt(a + 0.02, 8 + L); return S.capsule(p[0], p[1], p[2], q[0], q[1], q[2], r * 0.75, r); };
  const drips = S.sinter(1.2, S.blend(3,
    drip(-1.22, 13, 2.4), drip(-0.72, 30, 2.9), drip(-0.3, 9, 2.3), drip(0.18, 21, 2.7), drip(0.7, 8, 2.3), drip(1.2, 26, 2.8),
    drip(1.95, 17, 2.6), drip(2.8, 11, 2.4), drip(-2.0, 20, 2.7), drip(-2.7, 10, 2.4)), S.round(body, 1.5));
  const caramel = S.blend(4, cap, drips);
  return {
    id: 'pudding', depth: 135,
    mats: {
      custard: { col: '#f0c962', rough: 0.3, sss: 0.8, coat: 0.4 },
      caramel: { col: '#3b1604', rough: 0.1, sss: 0.35, coat: 1 },
    },
    parts: [
      {
        name: 'custard', mat: 'custard', sdf: body,
        color: (x, y, z) => {
          const e = edgeY(x, z);
          let c = S.mix('#f3d070', '#edc45a', S.sstep(20, 100, y));
          c = S.mix(c, '#d18f38', S.sstep(e + 8, e - 1, y) * 0.8);           // カラメルが しみた ところ
          return S.mix(c, '#f9e09a', (S.fbm(x * 0.05, y * 0.05, z * 0.05, 2) - 0.5) * 0.5);
        },
      },
      {
        name: 'caramel', mat: 'caramel', sdf: caramel,
        color: (x, y, z) => {
          const r = hypot(x - cx, z);
          const sideT = S.sstep(7, 14, y);                                   // よこに たれた ぶんは うすくて あかるい
          const c = S.mix(S.mix('#260c02', '#4a2009', S.sstep(15, 43, r)), '#7c3b0f', sideT);
          return S.mix(c, '#9a5216', S.sstep(16, 34, y) * 0.6);
        },
      },
    ],
  };
})();

// ============================================================ アイス（はこ 70×160）
const icecream = (() => {
  const cx = 35;
  // コーン：さきを したに した えんすい。ワッフルの こうしは ひらいた おうぎがた の うえで しかくく ならぶ
  const K = 0.2695, YA = 163.4, CA = 0.9655, SA = 0.2602;      // かたむき、ちょうてんの y、cos / sin
  const cone0 = S.round(S.cone(cx, 62.5, 0, cx, 157.5, 0, 27.2, 1.6), 1);
  const coneR = (y) => K * (YA - y) + 1.04;
  const P = 7.4;
  const ridge = (x, y, z) => {
    const th = atan2(x - cx, z);                               // 0 = てまえ、±π = うしろ（つぎめ）
    const rho = (YA - y) / CA, phi = th * SA;
    const X = rho * cos(phi), Y = rho * sin(phi);
    const u = (X + Y) * 0.7071 / P, v = (X - Y) * 0.7071 / P;
    const f = min(abs(u - round(u)), abs(v - round(v))) * P;   // いちばん ちかい うねまでの きょり
    return 1 - S.sstep(0.45, 2.1, f);
  };
  const cone = S.blend(1.2,
    (x, y, z) => cone0(x, y, z) - 0.95 * ridge(x, y, z) * S.sstep(155, 143, y),
    S.torus(cx, 62.6, 0, 27.3, 1.5));
  // アイス：でこぼこの たま ＋ すくった ときに はみだした すそ
  const ball = (x, y, z) => {
    const d = hypot(x - cx, y - 34.6, z) - 33.4;
    const n = S.fbm(x * 0.06 + 1.3, y * 0.06 + 4.1, z * 0.06 + 2.2, 3) - 0.5;
    const w = S.noise(x * 0.04 + 7, y * 0.04, z * 0.04);
    const st = sin((y * 0.75 + x * 0.3 + w * 16) * 0.6);       // すくった あとの ゆるい すじ
    return d - n * 2.6 - st * 0.3;
  };
  const skirt = (x, y, z) => {
    const dx = x - cx, r = hypot(dx, z) + 1e-6, ux = dx / r, uz = z / r;
    const n1 = S.fbm(ux * 2.6 + 3, 1.7, uz * 2.6 + 5, 2), n2 = S.fbm(ux * 4.3 + 8, 4.2, uz * 4.3 + 1, 2);
    return hypot(r - (25.6 + 3.2 * n1), y - (58.6 + 2.6 * (n1 - 0.5))) - (4.5 + 2.8 * n2);
  };
  const scoop = S.blend(6, ball, skirt);
  // とけて たれた ところ
  const pt = (a, y) => [cx + coneR(y) * sin(a), y, coneR(y) * cos(a)];
  const drip = (a, L, r) => { const p = pt(a, 62.5), q = pt(a, 62.5 + L); return S.capsule(p[0], p[1], p[2], q[0], q[1], q[2], r * 0.75, r); };
  const melt = S.blend(3, S.torus(cx, 63.6, 0, 27.4, 2.1),
    drip(-1.0, 9, 2.3), drip(-0.3, 21, 2.7), drip(0.45, 12, 2.4), drip(1.2, 7, 2.2), drip(2.3, 13, 2.4), drip(-2.2, 9, 2.3));
  const pink = (x, y, z) => {
    const n = S.fbm(x * 0.07, y * 0.07, z * 0.07, 3);
    return S.mix('#f0a0b2', '#f8c4cd', S.sstep(0.35, 0.75, n) * 0.6);
  };
  return {
    id: 'icecream', depth: 70, res: { hi: 132, lo: 44 },
    mats: {
      cone: { col: '#d79a4f', rough: 0.78, sss: 0.15, bump: 'fine', bs: 0.9, bk: 0.55 },
      ice: { col: '#f0a0b2', rough: 0.62, sss: 0.5, coat: 0.1, bump: 'stone', bs: 3.2, bk: 0.4 },
      melt: { col: '#f0a0b2', rough: 0.15, sss: 0.5, coat: 1 },
    },
    parts: [
      {
        name: 'cone', mat: 'cone', sdf: cone,
        color: (x, y, z) => {
          const r = ridge(x, y, z) * S.sstep(155, 143, y);
          const n = S.fbm(x * 0.1 + 2, y * 0.1, z * 0.1 + 6, 3);
          let c = S.mix('#b87330', '#e6b267', r);                            // くぼみは こく、うねは あかるく
          c = S.mix(c, '#a5632a', S.sstep(0.5, 0.8, n) * 0.45);              // やきむら
          return S.mix(c, '#c98a44', S.sstep(150, 158, y) * 0.6);
        },
      },
      { name: 'scoop', mat: 'ice', sdf: scoop, color: pink },
      { name: 'melt', mat: 'melt', sdf: melt, color: (x, y, z) => S.mix('#f0a0b2', '#f4b3c0', S.sstep(64, 80, y)) },
    ],
  };
})();

// ============================================================ コップの みず（はこ 70×100、なか x7..63 y16..91）
const cup = (() => {
  const cx = 35, LID = 16.4;
  // そとがわ：そこの かどが まるい、わずかに すぼまった つつ
  const outer0 = S.lathe(cx, 0, S.poly2([-50, -12, 31.4, -12, 27.9, 96, -50, 96]), 3.5);
  const cavP = S.poly2([-50, -14, 28.6, -14, 25.7, 88, -50, 88]);
  const cavity = S.lathe(cx, 0, cavP, 3);
  // ガラス：みずの おもてより うえは うすい かべ（ふちは すこし ふとく）、したは そとがわの めんだけ
  //（あらい メッシュでは うすい かべが つくれない ので、みずに かくれる ところは なかを ぬかない）
  const band = S.blend(1.2, S.sub(S.inter(outer0, S.inter(S.plane(0, -1, 0, -2), S.plane(0, 1, 0, LID))), cavity), S.torus(cx, 2.3, 0, 32.9, 1.9));
  const lower = S.inter(outer0, S.plane(0, -1, 0, -LID));
  // みず：ガラスの うちがわ いっぱい（すこし ガラスに くいこませて すきまを なくす）
  const water0 = S.lathe(cx, 0, cavP, 3.9);
  const water = S.blend(1.5, S.inter(water0, S.plane(0, -1, 0, -15)), S.torus(cx, 15.4, 0, 30.9, 1.3));
  const baseCore = S.cyl(cx, 92.6, 0, cx, 98.6, 0, 29.2, 2.2);
  return {
    id: 'cup', depth: 70, res: { hi: 100, lo: 44 },
    mats: {
      glass: { col: '#6f9db8', rough: 0.05, glass: 2 },
      water: { col: '#86c8ee', rough: 0.05, glass: 1 },
      base: { col: '#c4e0dc', rough: 0.05, glass: 1 },
    },
    parts: [
      { name: 'rim', mat: 'glass', sdf: band, noAO: true },
      { name: 'glass', mat: 'glass', sdf: lower, noAO: true, res: 0.6 },
      { name: 'base', mat: 'base', sdf: baseCore, noAO: true, res: 0.7 },
      {
        name: 'water', mat: 'water', sdf: water, noAO: true, res: 0.5,
        color: (x, y, z, nx, ny) => (ny < -0.6 ? '#a8dcf6' : S.mix('#86cbf2', '#4aa6e6', S.sstep(15, 92, y))),
      },
    ],
  };
})();

// ============================================================ バケツの みず（はこ 128×120、なか x14..114 y24..116）
const bucket = (() => {
  const cx = 64;
  const Ro = (y) => 44.5 + 0.15 * (120 - y);                    // そとの はんけい
  const outer = S.cone(cx, 19.5, 0, cx, 120, 0, Ro(19.5), Ro(120));
  const WALL = 6.6;                                             // あらい メッシュでも あなが あかない あつさ
  const rim = (x, y, z) => hypot(max(abs(hypot(x - cx, z) - 56.3) - 2.7, 0), y - 20.9) - 3;      // まるく まいた ふち
  const cavity = S.cone(cx, 8, 0, cx, 114, 0, Ro(8) - WALL, Ro(114) - WALL);
  const lug = S.mirrorX(S.ellipsoid(cx + Ro(27) + 0.4, 27, 0, 3.2, 5.6, 5.6), cx);            // とっての つけね
  const body = S.sub(S.blend(3, outer, rim, S.torus(cx, 32, 0, Ro(32) - 0.9, 2.5), S.torus(cx, 117.4, 0, 44.4, 2.5), lug), cavity);
  // とって（はりがね）：よこの つけねから うえへ アーチ
  const hp = [];
  for (let i = 0; i <= 32; i++) { const t = i / 32 * PI; hp.push([cx - 60.6 * cos(t), 26.5 - 22.3 * sin(t), 0]); }
  const water = (x, y, z) => max(S.cone(cx, 20, 0, cx, 44, 0, Ro(20) - WALL + 1.2, Ro(44) - WALL + 1.2)(x, y, z), 26.5 + ripple(x - 50, z + 20, 0.42, 0.4) - y);
  return {
    id: 'bucket', depth: 128, res: { hi: 76, lo: 30 },
    mats: {
      plastic: { col: '#2b7fd2', rough: 0.36, coat: 0.3, sss: 0.25, bump: 'fine', bs: 1.5, bk: 0.12 },
      wire: { col: '#b4babd', rough: 0.35, metal: 1 },
      grip: { col: '#f1f0ea', rough: 0.45, coat: 0.2 },
      water: { col: '#8fd0f0', rough: 0.05, glass: 1 },
    },
    parts: [
      { name: 'body', mat: 'plastic', sdf: body },
      { name: 'handle', mat: 'wire', tube: { pts: hp, rad: 1.5, sides: 8 } },
      { name: 'grip', mat: 'grip', sdf: S.cyl(cx - 13, 4.25, 0, cx + 13, 4.25, 0, 3.2, 1.2), res: 2 },
      { name: 'water', mat: 'water', sdf: water, noAO: true, res: 0.7 },
    ],
  };
})();

// ============================================================ おふろ（はこ 250×100、なか x18..232 y20..86）
const bathtub = (() => {
  const cx = 125;
  const outer = prism(cx, 119, 56.5, 34, 17, 93, 10, 0.08);
  const rimC = plan(cx, 116, 53.9, 31);
  const rim = (x, y, z) => hypot(max(abs(rimC(x, z)) - 5, 0), y - 19.2) - 3.7;       // まるく まいた ふち
  const cavity = prism(cx, 107.5, 45.4, 25, -20, 86, 13, 0.044, 20);
  const tub = S.sub(S.blend(5, outer, rim), cavity);
  // ねこあし
  const foot = S.mirrorZ(S.mirrorX(S.blend(3.5,
    S.ellipsoid(cx + 91, 95, 38.5, 6.8, 5, 6.8),
    S.capsule(cx + 91, 93, 38.5, cx + 101, 80, 44.5, 3.8, 5.6)), cx));
  const water = (x, y, z) => max(prism(cx, 108.6, 46.5, 26, 10, 44, 0, 0.044, 20)(x, y, z), 21 + ripple(x, z, 0.2, 0.55) - y);
  // じゃぐち
  const sp = [[241, 17, 0], [241, 9, 0], [239.8, 5.2, 0], [236.5, 3.2, 0], [226, 2.9, 0], [220, 3.6, 0], [216.6, 6, 0], [215.6, 10.5, 0]];
  const taps = S.mirrorZ(S.union(
    S.cyl(241, 17, 14, 241, 9.5, 14, 2, 0.5), S.ellipsoid(241, 7.8, 14, 4.4, 2, 4.4),
    S.cyl(241, 17.5, 0, 241, 15, 0, 4, 0.6)));
  // あわ：ちいさな たまを たくさん よせあつめる
  const foam = (() => {
    let seed = 7;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const heap = (n, x0, z0, rx, rz, h, r0, r1) => {
      const fs = [];
      for (let i = 0; i < n; i++) {
        const a = rnd() * 2 * PI, d = Math.sqrt(rnd()), r = r0 + (r1 - r0) * rnd();
        fs.push(S.sphere(x0 + cos(a) * d * rx, 21.5 - r * 0.5 - h * (1 - d * d) * rnd(), z0 + sin(a) * d * rz, r));
      }
      return S.blend(3.2, fs);
    };
    return S.union(heap(30, 48, -2, 25, 30, 11, 3.6, 6.6), heap(8, 154, 12, 11, 10, 3, 3, 4.8));
  })();
  return {
    id: 'bathtub', depth: 125, res: { hi: 100, lo: 40 },
    mats: {
      enamel: { col: '#f6f5f0', rough: 0.2, coat: 1 },
      brass: { col: '#c9a046', rough: 0.28, metal: 1 },
      foam: { col: '#fdfdfb', rough: 0.55, sss: 0.7, sheen: 0.3, bump: 'scale', bs: 2.6, bk: 0.7 },
      water: { col: '#7fd6d8', rough: 0.05, glass: 1 },
    },
    parts: [
      { name: 'tub', mat: 'enamel', sdf: tub },
      { name: 'feet', mat: 'brass', sdf: foot, res: 1.6 },
      { name: 'spout', mat: 'brass', tube: { pts: sp, rad: 2.5, sides: 10 } },
      { name: 'taps', mat: 'brass', sdf: taps, res: 3 },
      { name: 'foam', mat: 'foam', sdf: foam, res: 1.5 },
      { name: 'water', mat: 'water', sdf: water, noAO: true, res: 0.6 },
    ],
  };
})();

// ============================================================ プール（はこ 400×80、なか x16..384 y16..66）
const pool = (() => {
  const HZ = 103.5, IZ = 88.5;
  const basin = S.sub(S.box2(1.5, 6.5, -HZ, 398.5, 80, HZ, 2), S.box2(16, -30, -IZ, 384, 66, IZ, 2.5));
  const coping = S.sub(S.box2(0.5, 4.6, -HZ - 1, 399.5, 10.5, HZ + 1, 1.6), S.box2(14.4, -30, -IZ + 1.6, 385.6, 40, IZ - 1.6, 1.2));
  const water = (x, y, z) => max(S.box2(15, 0, -IZ - 1, 385, 34, IZ + 1)(x, y, z), 11.4 + ripple(x, z, 0.2, 0.7) - y);
  const lanes = [-74.2, -44.5, -14.8, 14.8, 44.5, 74.2], ropesZ = [-59.3, -29.7, 0, 29.7, 59.3];
  const parts = [
    {
      name: 'basin', mat: 'tile', sdf: basin,
      color: (x, y, z) => {
        const inside = x > 15 && x < 385 && abs(z) < IZ + 1 && y > 9;
        if (inside) return S.mix('#a9dcf0', '#8fd0ea', S.sstep(40, 66, y));
        let c = S.mix('#2f7fd0', '#58aee4', S.sstep(15.5, 17.5, y));          // そとがわ：みずいろの タイル、うえに こい おび
        return S.mix(c, '#e6ecee', S.sstep(73, 75, y));                       // あしもとは しろ
      },
    },
    { name: 'coping', mat: 'stone', sdf: coping, res: 2, bounds: [-2, -8, -107, 402, 21.5, 107] },
    { name: 'water', mat: 'water', sdf: water, noAO: true, bounds: [13, -20, -91, 387, 60, 91] },
  ];
  // そこの コースの せん（4かくい ぼうを うめる）
  for (const zc of lanes) {
    parts.push({ name: 'line', mat: 'line', tube: { pts: [[44, 67.6, zc], [356, 67.6, zc]], rad: 3.6, sides: 4 } });
    for (const xe of [44, 356]) parts.push({ name: 'lineT', mat: 'line', tube: { pts: [[xe, 67.6, zc - 8], [xe, 67.6, zc + 8]], rad: 3.6, sides: 4 } });
  }
  // コースロープ（あお と しろ の うき、りょうはしは あか）
  const SEG = 12;
  for (const zc of ropesZ) {
    const pts = [];
    for (let x = 14; x < 386 - 0.01; x += SEG) pts.push([x + 0.2, 11.3, zc], [x + SEG - 0.2, 11.3, zc]);
    parts.push({
      name: 'rope', mat: 'float', tube: { pts, rad: 1.05, sides: 6 },
      color: (x) => { const k = Math.floor((x - 14) / SEG); return (x < 62 || x > 338) ? '#d93a34' : (k % 2 ? '#f4f4f0' : '#2f6fd0'); },
    });
  }
  // はしご（てすり 2ほん と ふみだん）
  const ladder = (zc, s) => {
    const X = (d) => (s > 0 ? 400 - d : d);
    for (const z of [zc - 4, zc + 4]) {
      parts.push({ name: 'rail', mat: 'chrome', tube: { pts: [[X(7), 5.5, z], [X(7), 3.2, z], [X(8.6), 1.5, z], [X(11.5), 1.5, z], [X(13.4), 3.2, z], [X(13.6), 8, z], [X(13.6), 46, z]], rad: 1.2, sides: 6 } });
    }
    for (const y of [18, 28, 38]) parts.push({ name: 'rung', mat: 'chrome', tube: { pts: [[X(13.6), y, zc - 4], [X(13.6), y, zc + 4]], rad: 0.9, sides: 5 } });
  };
  ladder(72, 1); ladder(-72, -1);
  // とびこみだい
  const blocks = (x, y, z) => {
    if (abs(z) > IZ) return 1e3;
    const zz = ((z + IZ) % (IZ / 3)) - IZ / 6;
    return S.box(8, 2.8, 0, 4.6, 2.4, 4.2, 0.8)(x, y - (x - 8) * 0.12, zz);
  };
  parts.push({ name: 'blocks', mat: 'block', sdf: blocks, res: 3, color: (x, y) => (y < 1.6 + (x - 8) * 0.12 ? '#3f86d4' : '#f2f2ee') });
  return {
    id: 'pool', depth: 208, res: { hi: 100, lo: 30 },
    mats: {
      tile: { col: '#58aee4', col2: '#d5ecf6', pat: 'panel', ps: 8, pk: 0.55, rough: 0.3, coat: 0.5 },
      stone: { col: '#eeece4', col2: '#d3cfc2', pat: 'speckle', ps: 2.5, pk: 0.5, rough: 0.7, bump: 'stone', bs: 2, bk: 0.5 },
      line: { col: '#0f2f6e', rough: 0.4 },
      float: { col: '#f4f4f0', rough: 0.4, coat: 0.3 },
      chrome: { col: '#c9ced2', rough: 0.2, metal: 1 },
      block: { col: '#f2f2ee', rough: 0.45 },
      water: { col: '#2f9ae4', rough: 0.05, glass: 1 },
    },
    parts,
  };
})();

// ============================================================ みずの かたまり（はこ 100×100）
const lump = (() => {
  const base = S.blend(16,
    S.box(50, 50, 0, 47.4, 47.4, 47.4, 18),
    S.sphere(30, 31, 31, 22), S.sphere(71, 66, 30, 22.5), S.sphere(66, 27, -30, 22), S.sphere(29, 69, -31, 22),
    S.sphere(31, 30, -5, 21.5), S.sphere(70, 70, -2, 21.5));
  const sdf = (x, y, z) => base(x, y, z) - (S.fbm(x * 0.028 + 3, y * 0.028 + 7, z * 0.028 + 1, 2) - 0.5) * 4;
  return {
    id: 'lump', depth: 100, box: { aw: 100, ah: 100 }, res: { hi: 56, lo: 22 },
    mats: { water: { col: '#74c2f0', rough: 0.05, glass: 1 } },
    parts: [{ name: 'water', mat: 'water', sdf, noAO: true, color: (x, y) => S.mix('#8fd0f4', '#57aeea', S.sstep(10, 95, y)) }],
  };
})();

export default [apple, pudding, icecream, cup, bucket, bathtub, pool, lump];
