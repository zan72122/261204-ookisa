// おおきな もの：のりもの・たてもの・やま
import * as S from '../sdf/sdf.mjs';

const { PI, sin, cos, abs, min, max, hypot, atan2, sqrt, floor } = Math;

// ---------- どうぐ ----------
// SVG ふうの みち（M L Q C）を てんの ならびに する（poly2 よう）
function path(d, seg = 8) {
  const tok = d.match(/[MLQCZ]|-?[\d.]+/g);
  const out = [];
  let i = 0, cx = 0, cy = 0, cmd = '';
  const num = () => parseFloat(tok[i++]);
  while (i < tok.length) {
    if (/[MLQCZ]/.test(tok[i])) cmd = tok[i++];
    if (cmd === 'Z') break;
    if (cmd === 'M' || cmd === 'L') { cx = num(); cy = num(); out.push(cx, cy); }
    else if (cmd === 'Q') {
      const x1 = num(), y1 = num(), x2 = num(), y2 = num();
      for (let s = 1; s <= seg; s++) { const t = s / seg, u = 1 - t; out.push(u * u * cx + 2 * u * t * x1 + t * t * x2, u * u * cy + 2 * u * t * y1 + t * t * y2); }
      cx = x2; cy = y2;
    } else if (cmd === 'C') {
      const x1 = num(), y1 = num(), x2 = num(), y2 = num(), x3 = num(), y3 = num();
      for (let s = 1; s <= seg; s++) {
        const t = s / seg, u = 1 - t;
        out.push(u * u * u * cx + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * cy + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3);
      }
      cx = x3; cy = y3;
    }
  }
  return out;
}
// 2D の きょりを こうしに ためて はやく する（そとがわは もとの かんすう）
function grid2(f, x0, y0, x1, y1, h) {
  const nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1;
  const a = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) a[j * nx + i] = f(x0 + i * h, y0 + j * h);
  return (x, y) => {
    const u = (x - x0) / h, v = (y - y0) / h;
    if (!(u >= 0 && v >= 0 && u < nx - 1 && v < ny - 1)) return f(x, y);
    const i = u | 0, j = v | 0, fu = u - i, fv = v - j, q = j * nx + i;
    return (a[q] * (1 - fu) + a[q + 1] * fu) * (1 - fv) + (a[q + nx] * (1 - fu) + a[q + nx + 1] * fu) * fv;
  };
}
// (x,y) で z を そとから うちへ さがして ひょうめんの z を かえす
const surfZ = (f, x, y, zo = 80, zi = 0) => {
  let a = zi, b = zo;
  for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (f(x, y, m) < 0) a = m; else b = m; }
  return (a + b) / 2;
};
// おれせんを こまかく きざむ（2D）
function resample(pts, step) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 1; k <= n; k++) out.push(a.map((v, j) => v + (b[j] - v) * k / n));
  }
  return out;
}
// うえから みた かたち（x,z の 2D）を たてに のばした はしら
const prismY = (shape) => (x, y, z) => shape(x, z);
// 2D の くみあわせ
const u2 = (...fs) => (x, y) => { let d = Infinity; for (const f of fs) d = min(d, f(x, y)); return d; };
const i2 = (...fs) => (x, y) => { let d = -Infinity; for (const f of fs) d = max(d, f(x, y)); return d; };
const off2 = (f, r) => (x, y) => f(x, y) - r;
const smoothstep = S.sstep;

// ============================================================ くるま（220×80）
const car = (() => {
  const GY = 80, WR = 16, WY = GY - WR, WXR = 46, WXF = 173;   // タイヤ
  const HZ = 42.5;                                              // からだの はんぶんの はば
  // よこから みた からだ（した）と キャビン（うえ）
  const lowP = grid2(S.poly2(path(
    'M2.5 63 L0.6 50 Q0.4 37.2 11 35.4 L32 33.4 L166 33 Q196 34.2 208 38.6 Q219 42.6 219.5 52 L219 63 Q219 69.5 212 69.5 L9 69.5 Q2.5 69.5 2.5 63 Z', 10)), -10, 20, 230, 80, 0.5);
  const cabP = grid2(S.poly2(path(
    'M27 36 Q36 31.5 47 20 Q58 6.6 74 4.4 Q101 -0.6 126 4.6 Q136 6.6 145 15.5 L168 35 L168 42 L27 42 Z', 10)), 10, -10, 190, 50, 0.5);
  const plan = prismY(S.rect2(110, 0, 110.6, HZ + 0.4, 20));
  const low = S.sinter(7, S.extrude(lowP, HZ, 7), plan);
  // キャビンは うえに いくほど せまく（タンブルホーム）
  const TU = 0.27, cabHW = (y) => 38.6 - TU * (34 - y);
  const tumble = S.mirrorZ(S.plane(0, -TU, 1, (38.6 - TU * 34) / hypot(TU, 1)));
  const planC = prismY(S.rect2(100, 0, 78, 41, 20));
  const cab = S.sinter(5, S.sinter(7, S.extrude(cabP, 60, 0), tumble), planC);
  const shell = S.blend(3, low, cab);
  // タイヤハウス
  const well = S.mirrorZ(S.union(S.cyl(WXR, WY, 25, WXR, WY, 70, WR + 3.2), S.cyl(WXF, WY, 25, WXF, WY, 70, WR + 3.2)));
  // まどの あな（ふちを まるく えぐって、なかの ガラスを みせる）
  const sideWin = (x, y) => max(cabP(x, y) + 4.8, y - 31.4, 2.6 - abs(x - 103), 1.5 - abs(x - 60 + (y - 20) * 0.25));
  const trap = (hw0, hw1, y0, y1, r) => off2(S.poly2([-hw1 + r, y1 - r, hw1 - r, y1 - r, hw0 - r, y0 + r, -hw0 + r, y0 + r]), r);
  const frontWin = trap(cabHW(7.6) - 4.4, cabHW(31.6) - 4.6, 7.6, 31.6, 4);
  const rearWin = trap(cabHW(8) - 4.6, cabHW(30.6) - 5, 8, 30.6, 4);
  const winPrism = (x, y, z) => min(
    max(sideWin(x, y) + 2, 20 - abs(z)) - 2,
    max(frontWin(z, y), 131 - x),
    max(rearWin(z, y), x - 69));
  // まどの ところだけ ぬりの かわを なだらかに へこませ、なかの ガラス（キャビンの しん）を のぞかせる
  const dented = (x, y, z) => { const d = shell(x, y, z); return d > 6 || d < -8 ? d : d + 2.3 * smoothstep(0.5, -2.1, winPrism(x, y, z)); };
  const body = S.ssub(1.2, dented, well);
  const glass = S.inter(S.round(cab, -1.25), S.plane(0, 1, 0, 34.5));

  // タイヤと ホイール
  const tyre1 = (wx) => S.sub(S.cyl(wx, WY, 29.5, wx, WY, 43.8, WR, 3.4), S.cyl(wx, WY, 40.5, wx, WY, 50, 11.4, 0.6));
  const tyres = S.mirrorZ(S.union(tyre1(WXR), tyre1(WXF)));
  const hub1 = (wx) => {
    let d = S.cyl(wx, WY, 38.5, wx, WY, 44.1, 11.1, 0.9);
    d = S.ssub(1.2, d, S.sphere(wx, WY, 44.1 + 21, 22.6));              // さらの ように へこむ
    const holes = [];
    for (let i = 0; i < 5; i++) { const a = i * 2 * PI / 5 + 0.3; holes.push(S.ellipsoid(wx + cos(a) * 6.7, WY + sin(a) * 6.7, 43, 2.5, 2.5, 6)); }
    d = S.ssub(0.8, d, S.union(holes));
    return S.union(d, S.cyl(wx, WY, 40, wx, WY, 43.6, 2.6, 0.8));
  };
  const hubs = S.mirrorZ(S.union(hub1(WXR), hub1(WXF)));

  // ライト（からだの かわに そわせる）
  const skinB = S.round(shell, 0.5);
  const head = S.sinter(1.6, skinB, S.mirrorZ(S.rot(S.ellipsoid(207, 43.4, 31, 14, 3.7, 12), 'z', 14, 207, 43.4, 0)));
  const tail = S.sinter(1.6, skinB, S.mirrorZ(S.ellipsoid(3, 43.6, 31, 9.5, 4.8, 11.5)));
  const grille = S.sinter(1.2, S.round(shell, 0.35), S.union(S.box2(206, 55.2, -25, 226, 63, 25, 3), S.box2(-6, 57.5, -24, 9, 64, 24, 2.5)));
  // ミラー・とって
  const mirror = S.mirrorZ(S.union(
    S.ellipsoid(158.5, 31.4, 45.6, 4.6, 3.2, 2.5),
    S.capsule(158, 33, 39.5, 158.5, 32.2, 44.5, 1.5)));
  const zS = (x, y) => surfZ(body, x, y);
  const handle = (x, y) => { const z = zS(x, y); return S.capsule(x - 3.4, y, z + 0.1, x + 3.4, y, z + 0.1, 1.2); };
  const handles = S.union(handle(91, 38.4), handle(133, 38.4));
  // ドアの すじ（ほそい みぞの かわりに くらい ほそい くだ）
  const seam = (pts) => ({ name: 'seam', mat: 'seam', hiOnly: true, tube: { pts: resample(pts, 1.6).map(([x, y]) => [x, y, zS(x, y) + 0.1]), rad: 0.46, sides: 4 } });
  const arcPts = (cx, cy, r, a0, a1, n) => { const o = []; for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * PI / 180; o.push([cx + cos(a) * r, cy + sin(a) * r]); } return o; };
  const seams = [
    seam([[152, 35], [152.6, 45], [150.6, 56], [148, 66.4]]),                       // まえドアの まえ
    seam([[104, 35], [104, 50], [104, 66.4]]),                                      // まんなか
    seam([[63, 35], [63.4, 40], ...arcPts(WXR, WY, WR + 6.4, -60, -6, 6), [69.5, 66.4]]), // うしろドアの うしろ
    seam([[69.5, 66.4], [104, 66.5], [148, 66.4]]),                                 // した
    seam([[161, 36.4], [186, 38.4], [205, 42.6]]),                                  // ボンネットの わき
  ];

  const RED = '#b3121c';
  return {
    id: 'car', depth: 90, res: { hi: 116, lo: 44 }, aoR: 0.55,
    mats: {
      paint: { col: RED, rough: 0.35, coat: 1 },
      glass: { col: '#131b20', rough: 0.05, coat: 1 },
      rubber: { col: '#1a1a1c', rough: 0.9, bump: 'fine', bs: 1.2, bk: 0.5 },
      hub: { col: '#c9ccd0', rough: 0.28, metal: 1 },
      lamp: { col: '#f3f1e4', rough: 0.08, coat: 1, emit: 0.12 },
      tail: { col: '#a30c14', rough: 0.14, coat: 1, sss: 0.3, emit: 0.1 },
      trim: { col: '#1c1d20', rough: 0.55 },
      seam: { col: '#3a0a0d', rough: 0.6 },
    },
    parts: [
      {
        name: 'body', mat: 'paint', sdf: body,
        color: (x, y, z, nx, ny) => {
          const dw = min(hypot(x - WXR, y - WY), hypot(x - WXF, y - WY));
          const k = max(smoothstep(WR + 4.6, WR + 3.4, dw) * smoothstep(HZ - 2.5, HZ - 7, abs(z)),   // タイヤハウスの おく
            smoothstep(64, 68, y) * smoothstep(0.35, 0.9, ny));                                          // うら
          return S.mix(RED, '#121214', k);
        },
      },
      { name: 'glass', mat: 'glass', sdf: glass, res: 0.85 },
      { name: 'tyres', mat: 'rubber', sdf: tyres },
      { name: 'hubs', mat: 'hub', sdf: hubs, res: 1.6 },
      { name: 'head', mat: 'lamp', sdf: head, res: 1.4 },
      { name: 'tail', mat: 'tail', sdf: tail, res: 1.4 },
      { name: 'grille', mat: 'trim', sdf: grille, res: 1.3 },
      { name: 'mirror', mat: 'paint', sdf: mirror, res: 2 },
      { name: 'handles', mat: 'hub', sdf: handles, res: 2, hiOnly: true },
      ...seams,
    ],
  };
})();

// ============================================================ バス（355×100）
const bus = (() => {
  const GY = 100, WR = 16.5, WY = GY - WR, WXR = 96, WXF = 271, HZ = 39.8, BOT = 88.6;
  const prof = grid2(S.poly2(path('M1.2 97 L1.2 13 Q1.2 4.6 10 4.6 L337 4.6 Q346.4 4.6 347.8 13 L353.2 60 L353.6 97 Z', 10)), -10, -8, 366, 100, 0.5);
  const shell = S.inter(S.extrude(prof, HZ, 6.5), S.plane(0, 1, 0, BOT));
  const well = S.mirrorZ(S.union(S.cyl(WXR, WY, 24, WXR, WY, 70, WR + 3), S.cyl(WXF, WY, 24, WXF, WY, 70, WR + 3)));
  const cooler = S.union(S.box2(120, 0, -25, 212, 9, 25, 3.2), S.box2(248, 2.2, -13, 276, 9, 13, 2));   // やねの クーラー
  const body = S.union(S.ssub(1, shell, well), cooler);
  // まど（かべから すこしだけ でた うすい はこ）
  const WY0 = 15, WY1 = 46;
  const wbox = (x0, y0, x1, y1) => S.box2(x0, y0, HZ - 12, x1, y1, HZ + 0.5, 1.3);
  const wins = [[12, 50], [54, 92], [96, 134], [138, 164], [212, 250], [254, 293]].map(([a, b]) => wbox(a, WY0, b, WY1));
  const doors = [[171.6, 187.2], [188.8, 204.4], [301.6, 315.2], [316.8, 330.4]].map(([a, b]) => wbox(a, 17, b, 79));
  const skin = (x, y, z) => { const d = shell(x, y, z); return max(d - 0.5, -(d + 10)); };
  const windshield = S.sinter(1.4, skin, S.box2(337, 8.6, -70, 380, 58, 70, 3));
  const rearWin = S.box2(0.7, 14, -31, 12, 44, 31, 1.3);
  const glass = S.union(S.mirrorZ(S.union(wins, doors)), windshield, rearWin);
  // タイヤ
  const tyre1 = (wx) => S.sub(S.cyl(wx, WY, 25, wx, WY, 38.4, WR, 3.2), S.cyl(wx, WY, 34.2, wx, WY, 50, 10.4, 0.5));
  const tyres = S.mirrorZ(S.union(tyre1(WXR), tyre1(WXF)));
  const hubF = S.union(
    S.sub(S.cyl(WXF, WY, 32.5, WXF, WY, 37.4, 10.1, 0.8), S.torus(WXF, WY, 37.6, 7.6, 1.1, 'z')),
    S.blend(1.5, S.cyl(WXF, WY, 35, WXF, WY, 39.2, 4.2, 0.9), S.ellipsoid(WXF, WY, 37, 5.6, 5.6, 1.6)));
  const hubR = S.union(
    S.ssub(1, S.cyl(WXR, WY, 32.5, WXR, WY, 37.4, 10.1, 0.8), S.cone(WXR, WY, 34.6, WXR, WY, 39, 4.5, 8.6)),
    S.cyl(WXR, WY, 33, WXR, WY, 37, 3.6, 0.8));
  const hubs = S.mirrorZ(S.union(hubF, hubR));
  // バンパー・エンジンの あみ
  const bumpers = S.union(S.box2(345, 79.4, -38.6, 355, BOT, 38.6, 2.6), S.box2(0, 79.4, -38.6, 9, BOT, 38.6, 2.6));
  const grille = S.mirrorZ(S.box2(12, 60, HZ - 11, 46, 78, HZ + 0.35, 0.8));
  // ライト
  const skinL = S.round(shell, 0.5);
  const head = S.mirrorZ(S.cyl(350, 70.5, 25, 354.4, 70.6, 25, 4.6, 1.3));
  const blink = S.sinter(1.2, skinL, S.mirrorZ(S.box2(343, 66.4, 31, 360, 74.6, 60, 2)));
  const tail = S.sinter(1.2, skinL, S.mirrorZ(S.box2(-6, 56, 27, 9, 74, 60, 2.5)));
  // ミラー
  const mirror = S.mirrorZ(S.union(
    S.capsule(345, 13.5, 38.5, 351, 19, 44.5, 1.1), S.capsule(351, 19, 44.5, 351.4, 24, 45, 1.1),
    S.box2(349.6, 22, 43, 353, 37, 47.6, 1.5)));

  const asin0 = Math.asin((BOT - WY) / (WR + 3.4));
  const tubeP = (mat, pts, rad, name) => ({ name: name || mat, mat, hiOnly: true, tube: { pts: pts.map(([x, y, z]) => [x, y, z == null ? HZ - 0.42 : z]), rad, sides: 4 } });
  const rectPts = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
  const lines = [];
  // おびの せん（まど の した）
  for (const [a, b] of [[4, 169], [207, 299], [332.4, 340]]) lines.push(tubeP('band', [[a, 52.2, HZ - 0.9], [b, 52.2, HZ - 0.9]], 1.6));
  // ドアの わく と つぎ目
  for (const [a, b] of [[170, 206], [300, 332]]) {
    lines.push(tubeP('seam', rectPts(a, 13.2, b, 86.6), 0.6));
    lines.push(tubeP('seam', [[(a + b) / 2, 13.2, HZ + 0.25], [(a + b) / 2, 86.6, HZ + 0.25]], 0.62));
  }
  for (const x of [52, 136, 232]) lines.push(tubeP('seam', [[x, 54.6], [x, BOT - 0.4]], 0.5));
  // タイヤハウスの ふち（くろい ゴム）
  for (const wx of [WXR, WXF]) {
    const pts = [];
    for (let i = 0; i <= 20; i++) { const a = PI + asin0 + (PI - 2 * asin0) * i / 20; pts.push([wx + cos(a) * (WR + 3.4), WY + sin(a) * (WR + 3.4), HZ - 0.5]); }
    lines.push({ name: 'arch', mat: 'trim', tube: { pts, rad: 1.5, sides: 4 } });
  }
  lines.push(tubeP('seam', [[52, 68], [72, 68]], 0.5), tubeP('seam', [[120, 68], [169, 68]], 0.5), tubeP('seam', [[207, 68], [246, 68]], 0.5));

  const YEL = '#f0a70c';
  return {
    id: 'bus', depth: 81, res: { hi: 140, lo: 50 }, aoR: 0.4,
    mats: {
      paint: { col: '#efece2', col2: YEL, pat: 'stripe', ps: 91.2, pk: 1, rough: 0.36, coat: 0.8 },
      glass: { col: '#141c22', rough: 0.05, coat: 1 },
      rubber: { col: '#1a1a1c', rough: 0.9, bump: 'fine', bs: 1.2, bk: 0.5 },
      hub: { col: '#b9bcc0', rough: 0.38, metal: 0.9 },
      trim: { col: '#26272a', rough: 0.6 },
      grille: { col: '#2c2d30', col2: '#0b0b0c', pat: 'stripe', ps: 1.5, pk: 1, rough: 0.6 },
      lamp: { col: '#f3f1e4', rough: 0.08, coat: 1, emit: 0.12 },
      amber: { col: '#e8820c', rough: 0.15, coat: 1, sss: 0.3, emit: 0.08 },
      tail: { col: '#a30c14', rough: 0.14, coat: 1, sss: 0.3, emit: 0.1 },
      band: { col: '#c2401c', rough: 0.4, coat: 0.6 },
      seam: { col: '#5a3c06', rough: 0.6 },
    },
    parts: [
      {
        name: 'body', mat: 'paint', sdf: body,
        color: (x, y, z, nx, ny) => {
          const dw = min(hypot(x - WXR, y - WY), hypot(x - WXF, y - WY));
          const k = max(smoothstep(WR + 4.4, WR + 3.2, dw) * smoothstep(HZ - 3, HZ - 8, abs(z)), smoothstep(0.5, 0.95, ny) * smoothstep(80, 86, y));
          return S.mix('#efece2', '#141416', k);
        },
      },
      { name: 'glass', mat: 'glass', sdf: glass },
      { name: 'tyres', mat: 'rubber', sdf: tyres },
      { name: 'hubs', mat: 'hub', sdf: hubs, res: 1.8 },
      { name: 'bumpers', mat: 'trim', sdf: bumpers },
      { name: 'grille', mat: 'grille', sdf: grille },
      { name: 'head', mat: 'lamp', sdf: head, res: 1.5 },
      { name: 'blink', mat: 'amber', sdf: blink, res: 1.5 },
      { name: 'tail', mat: 'tail', sdf: tail, res: 1.5 },
      { name: 'mirror', mat: 'trim', sdf: mirror, res: 1.5 },
      ...lines,
    ],
  };
})();

// ============================================================ しんかんせん（405×60）
const shinkansen = (() => {
  const HZ = 27.5, X0 = 276, X1 = 403.4, BOT = 53.4;
  const cl = (v) => min(1, max(0, v));
  // はなさきに むかって ほそく ひくく なる からだ（だんめんは かどまるの しかく）
  const top = (x) => 1 + 42.5 * Math.pow(cl((x - X0) / (X1 - X0)), 1.9);
  const hw = (x) => HZ - 17 * Math.pow(cl((x - 300) / (X1 - 300)), 1.9);
  const bot = (x) => BOT + 1.2 * cl((x - 340) / 60);
  const loft = (x, y, z) => {
    const yT = top(x), yB = bot(x), w = hw(x), hh = (yB - yT) / 2;
    const py = y - (yT + yB) / 2, r = py < 0 ? min(11.5, hh * 0.92, w * 0.92) : 2.6;
    const qz = abs(z) - w + r, qy = abs(py) - hh + r;
    return (hypot(max(qz, 0), max(qy, 0)) + min(max(qz, qy), 0) - r) * 0.84;
  };
  const shell = S.inter(S.sinter(7, loft, S.plane(1, 0, 0, X1 + 0.4)), S.plane(-1, 0, 0, -1));
  // だいしゃの くぼみ
  const BG = [44, 284];
  const bogieCut = S.mirrorZ(S.union(BG.map((c) => S.box2(c - 28, 45.5, 19, c + 28, 70, 40, 3))));
  const body = S.ssub(1, shell, bogieCut);
  // まど
  const win = (x) => S.extrude(S.rect2(x + 6.5, 18.6, 6.5, 4.6, 2.6), 6.3, 0.7, HZ - 5.85);
  const wx = [];
  for (let i = 0; i < 11; i++) wx.push(30 + i * 20.6);
  const doorWin = (x) => S.extrude(S.rect2(x, 19.5, 2.6, 5.4, 1.6), 6.3, 0.6, HZ - 5.85);
  const skin = (x, y, z) => { const d = shell(x, y, z); return max(d - 0.45, -(d + 9)); };
  const cockpit = S.sinter(1.6, skin, (x, y, z) => max(y - 20.6, 312 - x, (x - 0.95 * (y - 8) - 337) * 0.72));
  // ライト
  const lampAt = (cx, cy, rx, ry, p) => S.sinter(1.2, S.round(shell, p), S.mirrorZ(S.rot(S.ellipsoid(cx, cy, hw(cx) - 1, rx, ry, 6), 'z', 27, cx, cy, 0)));
  const headBox = lampAt(366, 28.4, 11.5, 2.9, 0.4);
  const head = lampAt(368, 29.3, 6, 1.5, 0.85);
  const glass = S.union(S.mirrorZ(S.union(wx.map(win), doorWin(16), doorWin(267))), cockpit, headBox);
  // だいしゃ：わく・しゃりん
  const WR = 6.5, WY = 60 - WR;
  const wheels = S.mirrorZ(S.union(BG.flatMap((c) => [c - 17.5, c + 17.5]).map((x) => S.cyl(x, WY, 18.5, x, WY, 23.6, WR, 0.8))));
  const frames = S.mirrorZ(S.union(BG.map((c) => S.union(
    S.box2(c - 25, 49.2, 20, c + 25, 55.2, 25.6, 1.6),
    S.box2(c - 8, 46, 19.5, c + 8, 52, 24.6, 1.5),
    S.cyl(c - 17.5, WY, 23, c - 17.5, WY, 26.2, 3.3, 0.7), S.cyl(c + 17.5, WY, 23, c + 17.5, WY, 26.2, 3.3, 0.7)))));

  // あおい おび（ほそい しかくの くだ を ひょうめんに そわせる）
  const zS = (x, y) => surfZ(shell, x, y, 60);
  // しかくい くだを うめて、ひとつの めん だけを すこし だす（あらい メッシュでも きえない）
  const stripe = (y, wid, x1, yEnd) => {
    const pts = [], rr = [];
    const xs = [1.3, 150, 290];
    for (let i = 1; i <= 44; i++) xs.push(290 + (x1 - 290) * i / 44);
    for (const x of xs) {
      const t = cl((x - 300) / (x1 - 300));
      const yy = y + (yEnd - y) * t * t;
      const R = wid / 1.414 * (1 - 0.8 * smoothstep(0.7, 1, t));
      pts.push([x, yy, zS(x, yy) - R * 0.707 + 0.3]); rr.push(R);
    }
    return { name: 'stripe', mat: 'blue', tube: { pts, rad: rr, sides: 4 } };
  };
  const seam = (pts, rad = 0.4) => ({ name: 'seam', mat: 'seam', hiOnly: true, tube: { pts: resample(pts, 3).map(([x, y]) => [x, y, zS(x, y) + 0.08]), rad, sides: 4 } });
  const rectPts = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
  const lines = [
    stripe(33.4, 3.3, 372, 30.6), stripe(37.7, 1.15, 366, 34.4),
    seam(rectPts(10.5, 9.5, 21.5, 45.6)), seam(rectPts(262.5, 10.5, 271.5, 45.6)),
    seam([[386, 36], [386.6, 44], [385, 53.6]], 0.36),
  ];

  const WHITE = '#f1f2f0';
  return {
    id: 'shinkansen', depth: 55, res: { hi: 190, lo: 78 }, aoR: 0.3,
    mats: {
      paint: { col: WHITE, rough: 0.3, coat: 1 },
      glass: { col: '#10171d', rough: 0.05, coat: 1 },
      blue: { col: '#1746a8', rough: 0.5, coat: 0.25 },
      steel: { col: '#6f7378', rough: 0.45, metal: 0.8 },
      dark: { col: '#34373c', rough: 0.7 },
      lamp: { col: '#fff6d8', rough: 0.08, coat: 1, emit: 0.5 },
      seam: { col: '#8d9399', rough: 0.6 },
    },
    parts: [
      {
        name: 'body', mat: 'paint', sdf: body,
        color: (x, y, z, nx, ny) => {
          const inB = min(abs(x - BG[0]), abs(x - BG[1])) < 29.5 ? smoothstep(HZ - 1.5, HZ - 5, abs(z)) * smoothstep(43, 46, y) : 0;
          const k = max(inB, smoothstep(0.5, 0.95, ny) * smoothstep(49, 53, y));
          return S.mix(WHITE, '#2b2d31', k);
        },
      },
      { name: 'glass', mat: 'glass', sdf: glass, res: 1.5 },
      { name: 'head', mat: 'lamp', sdf: head, res: 2 },
      { name: 'wheels', mat: 'steel', sdf: wheels },
      { name: 'frames', mat: 'dark', sdf: frames },
      ...lines,
    ],
  };
})();

// ============================================================ ロケット（60×318）
const rocket = (() => {
  const CX = 30, RF = 17.8, RC = 16.6, RB = 5.9, BO = 23.6;     // フェアリング・コア・ブースターの はんけい、ブースターの きょり
  // コア：まるい あたま（フェアリング）→ どう
  const coreP = [-1, 0.4];
  for (let i = 0; i <= 24; i++) { const t = i / 24; coreP.push(RF * Math.pow(t, 0.6), 0.5 + 63.5 * t); }
  coreP.push(RF, 100, RC, 108, RC, 299.5, RC - 1.4, 302.6, -1, 302.6);
  const coreProf = grid2(S.poly2(coreP), -2, -4, 24, 310, 0.25);
  const core = S.lathe(CX, 0, coreProf);
  // ブースター（4ほん）
  const BY0 = 184;
  const boostP = [-1, BY0 - 0.1];
  for (let i = 0; i <= 12; i++) { const t = i / 12; boostP.push(RB * Math.pow(t, 0.72), BY0 + 24 * t); }
  boostP.push(RB, 303, RB + 0.5, 304.6, RB + 0.5, 308, RB - 1.4, 309.6, -1, 309.6);
  const boostProf = grid2(S.poly2(boostP), -2, BY0 - 4, 10, 314, 0.25);
  const BPOS = [[CX + BO, 0], [CX - BO, 0], [CX, BO], [CX, -BO]];
  const at4 = (f) => S.union(BPOS.map(([x, z]) => f(x, z)));
  const boosters = at4((x, z) => S.lathe(x, z, boostProf));
  const boostCaps = at4((x, z) => S.sinter(1.2, S.lathe(x, z, boostProf, 0.45), S.plane(0, 1, 0, BY0 + 15.4)));
  // ひろい おび（ふちを まるめて、どうの ひょうめんと ななめに まじわらせる）
  const ring = (cx, cz, r, y0, y1, p = 0.45) => S.lathe(cx, cz, S.rect2(r - 3.4 + p, (y0 + y1) / 2, 3.4, (y1 - y0) / 2, 0.9));
  const roll = ring(CX, 0, RC, 122, 146);                        // しろくろの ロール もよう
  const bands = ring(CX, 0, RC, 276.5, 300.4);                   // エンジンの ぶぶん
  // ほそい おび（しかくい わ）
  const hoop = (mat, cx, cz, R, yc, h, p = 0.3, n = 28) => {
    const rad = h / 1.414, rc = R + p - rad * 0.707, pts = [];
    for (let i = 0; i <= n; i++) { const a = -PI / 2 + i / n * 2 * PI; pts.push([cx + cos(a) * rc, yc, cz + sin(a) * rc]); }
    return { name: 'hoop', mat, tube: { pts, rad, sides: 4, caps: false } };
  };
  const hoops = [
    hoop('dark', CX, 0, RF, 64.2, 2.2, 0.25), hoop('dark', CX, 0, RC, 110.4, 3.6), hoop('dark', CX, 0, RC, 149.4, 3.6), hoop('dark', CX, 0, RC, 118.6, 3.6),
    ...BPOS.flatMap(([x, z]) => [hoop('dark', x, z, RB, 226, 4.2, 0.3, 16), hoop('dark', x, z, RB, 291, 4.2, 0.3, 16)]),
  ];
  // ノズル（した）
  const bell = (x, z, y0, r0, r1) => S.sub(S.cone(x, y0, z, x, 318, z, r0, r1), S.cone(x, 318 - (318 - y0) * 0.55, z, x, 318.5, z, 0.2, r1 - 0.9));
  const D = 6.9;
  const nozzles = S.union(
    bell(CX, 0, 300, 2.6, 5), bell(CX + D, D, 300, 2.4, 4.6), bell(CX - D, D, 300, 2.4, 4.6), bell(CX + D, -D, 300, 2.4, 4.6), bell(CX - D, -D, 300, 2.4, 4.6),
    at4((x, z) => bell(x, z, 306.5, 2.5, 5.2)));
  // つなぎ（コアと ブースター）
  const strutAt = (y) => S.union(
    S.mirrorX(S.box2(CX + RC - 1, y, -1.6, CX + BO - 2, y + 3.2, 1.6, 0.5), CX),
    S.mirrorZ(S.box2(CX - 1.6, y, RC - 1, CX + 1.6, y + 3.2, BO - 2, 0.5)));
  const struts = S.union(strutAt(232), strutAt(284));
  // ケーブルの おおい（たての ほそい でっぱり）
  const duct = (ang) => { const a = ang * PI / 180, x = CX + cos(a) * (RC - 0.2), z = sin(a) * (RC - 0.2); return { name: 'duct', mat: 'paint', tube: { pts: [[x, 152, z], [x, 274, z]], rad: 1.5, sides: 4 } }; };

  return {
    id: 'rocket', depth: 60, res: { hi: 204, lo: 80 }, aoR: 0.22,
    mats: {
      paint: { col: '#eceae4', col2: '#c3c6c9', pat: 'panel', ps: 21, pk: 0.2, rough: 0.42, coat: 0.3 },
      roll: { col: '#eceae4', col2: '#1c1d20', pat: 'rings', ps: 4, pk: 1, rough: 0.45, coat: 0.2 },
      dark: { col: '#25262a', rough: 0.5, coat: 0.2 },
      nozzle: { col: '#4a4c50', rough: 0.42, metal: 1, bump: 'brush', bs: 1.2, bk: 0.4 },
    },
    parts: [
      { name: 'core', mat: 'paint', sdf: core },
      { name: 'boosters', mat: 'paint', sdf: boosters },
      { name: 'boostCaps', mat: 'dark', sdf: boostCaps },
      { name: 'roll', mat: 'roll', sdf: roll },
      { name: 'bands', mat: 'dark', sdf: bands },
      { name: 'nozzles', mat: 'nozzle', sdf: nozzles, res: 1.3 },
      { name: 'struts', mat: 'dark', sdf: struts },
      duct(62), duct(118), ...hoops,
    ],
  };
})();

export default [car, bus, shinkansen, rocket];
