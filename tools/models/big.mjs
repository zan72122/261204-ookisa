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
  const sideWin = (x, y) => max(cabP(x, y) + 4.8, y - 31.4, 2.6 - abs(x - 103), 60.5 - (y - 20) * 0.22 - x);
  const trap = (hw0, hw1, y0, y1, r) => off2(S.poly2([-hw1 + r, y1 - r, hw1 - r, y1 - r, hw0 - r, y0 + r, -hw0 + r, y0 + r]), r);
  const frontWin = trap(cabHW(7.6) - 4.4, cabHW(31.6) - 4.6, 7.6, 31.6, 4);
  const rearWin = trap(cabHW(8) - 7.4, cabHW(30.6) - 7.6, 8, 30.6, 4);
  const winPrism = (x, y, z) => min(
    max(sideWin(x, y) + 2, 20 - abs(z)) - 2,
    max(frontWin(z, y), 131 - x),
    max(rearWin(z, y), x - 69));
  // まどの ところだけ ぬりの かわを ゆるやかに へこませ、なかの ガラス（キャビンの しん）を のぞかせる。
  // さかいめは ゴムの わく（くだ）で かくす
  const TL = -1.3;
  const dented = (x, y, z) => { const d = shell(x, y, z); return d > 6 || d < -8 ? d : d + 2.4 * smoothstep(0.9, -3.5, winPrism(x, y, z)); };
  const body = S.ssub(2.6, dented, well);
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

  // まどわくの ゴム（へこみの ふちを くっきり させる）
  const contour = (f, cx, cy, level, n) => {
    const o = [];
    for (let i = 0; i <= n; i++) {
      const a = i / n * 2 * PI, dx = cos(a), dy = sin(a);
      let t0 = 0, t1 = 0.5;
      while (t1 < 80 && f(cx + dx * t1, cy + dy * t1) < level) { t0 = t1; t1 += 0.5; }
      for (let k = 0; k < 18; k++) { const m = (t0 + t1) / 2; if (f(cx + dx * m, cy + dy * m) < level) t0 = m; else t1 = m; }
      o.push([cx + dx * t0, cy + dy * t0]);
    }
    return o;
  };
  const surfX = (y, z, xo, xi) => { let a = xi, b = xo; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (body(m, y, z) < 0) a = m; else b = m; } return (a + b) / 2; };
  const trims = [];
  const TRAD = 1.05;
  for (const [cx, cy] of [[126, 22], [82, 21]]) {
    const c = contour(sideWin, cx, cy, TL, 44);
    for (const sg of [1, -1]) trims.push({ name: 'wtrim', mat: 'trim', hiOnly: true, tube: { pts: c.map(([x, y]) => [x, y, sg * (zS(x, y) + 0.15)]), rad: TRAD, sides: 5, caps: false } });
  }
  const lift = ([x, y, z], h) => { const e = 0.3, gx = body(x + e, y, z) - body(x - e, y, z), gy = body(x, y + e, z) - body(x, y - e, z), gz = body(x, y, z + e) - body(x, y, z - e), l = hypot(gx, gy, gz) || 1; return [x + gx / l * h, y + gy / l * h, z + gz / l * h]; };
  trims.push({ name: 'wtrim', mat: 'trim', hiOnly: true, tube: { pts: contour(frontWin, 0, 20, TL, 56).map(([z, y]) => lift([surfX(y, z, 230, 131), y, z], 0.3)), rad: TRAD, sides: 5, caps: false } });
  trims.push({ name: 'wtrim', mat: 'trim', hiOnly: true, tube: { pts: contour(rearWin, 0, 20, TL, 56).map(([z, y]) => lift([surfX(y, z, -10, 69), y, z], 0.3)), rad: TRAD, sides: 5, caps: false } });
  // ピラー（まどと まどの あいだの ほそい はしら）を くだで なめらかに
  const pillars = [];
  for (const front of [1, 0]) {
    const pts = [], PR = front ? 2.1 : 2.6;
    for (let y = front ? 12.5 : 13; y <= (front ? 32.5 : 31) + 1e-6; y += 1.5) {
      let a = 100, b = front ? 200 : 15;
      for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (shell(m, y, 0) < 0) a = m; else b = m; }
      const sx = front ? 1 : -1, x0 = a - sx * 10, z0 = cabHW(y) - 10;
      let t0 = 0, t1 = 22;
      for (let i = 0; i < 24; i++) { const m = (t0 + t1) / 2; if (shell(x0 + sx * m * 0.7071, y, z0 + m * 0.7071) < 0) t0 = m; else t1 = m; }
      const t = t0 - PR + 0.5;
      pts.push([x0 + sx * t * 0.7071, y, z0 + t * 0.7071]);
    }
    const rr = pts.map((_, i) => PR * (0.55 + 0.45 * smoothstep(0, 2, min(i, pts.length - 1 - i))));
    for (const sg of [1, -1]) pillars.push({ name: 'pillar', mat: 'paint', hiOnly: true, tube: { pts: pts.map(([x, y, z]) => [x, y, sg * z]), rad: rr, sides: 7 } });
  }
  // ホイールの ふちの わ（くっきり まるく）
  const rims = [];
  for (const wx of [WXR, WXF]) for (const sg of [1, -1]) rims.push({ name: 'rim', mat: 'hub', tube: { pts: arcPts(wx, WY, 10.5, 0, 360, 32).map(([x, y]) => [x, y, sg * 43.9]), rad: 0.95, sides: 6, caps: false } });
  // タイヤハウスの ふち（まるめた へり）
  const lips = [];
  for (const wx of [WXR, WXF]) for (const sg of [1, -1]) {
    const pts = arcPts(wx, WY, WR + 4.1, 167, 373, 30).map(([x, y]) => [x, y, sg * (surfZ(shell, x, y) - 1.0)]);
    lips.push({ name: 'lip', mat: 'paint', tube: { pts, rad: pts.map((_, i) => 0.7 + smoothstep(0, 3, min(i, 30 - i))), sides: 6 } });
  }

  const RED = '#b3121c';
  return {
    id: 'car', depth: 90, res: { hi: 116, lo: 44 }, aoR: 0.55,
    mats: {
      paint: { col: RED, rough: 0.35, coat: 1 },
      glass: { col: '#131b20', rough: 0.05, coat: 1 },
      rubber: { col: '#1a1a1c', rough: 0.9, bump: 'fine', bs: 1.2, bk: 0.5 },
      hub: { col: '#c9ccd0', rough: 0.28, metal: 1 },
      lamp: { col: '#eef0ee', rough: 0.16, metal: 1, coat: 1, emit: 0.1 },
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
      ...rims,
      ...lips,
      ...pillars,
      ...trims,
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
    hoop('dark', CX, 0, RF, 64.2, 2.2, 0.25), hoop('dark', CX, 0, RC, 110.4, 3.6), hoop('dark', CX, 0, RC, 146.6, 3.6, 0.7), hoop('dark', CX, 0, RC, 121.4, 3.6, 0.7), hoop('dark', CX, 0, RC, 276.6, 3, 0.7),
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

// ============================================================ いえ（180×150）
const house = (() => {
  const ZW = 67, ZR = 75, WX0 = 10, WX1 = 170, TH = 8;
  const A = [1.6, 65.6], R = [90, 1.6];
  const L = hypot(R[0] - A[0], A[1] - R[1]), dn = [(A[0] - R[0]) / L, (A[1] - R[1]) / L];   // むねから のきへ（ひだり）
  const nIn = [dn[1], -dn[0]];                                                               // やねの うらへ むかう むき（ひだりの やね）
  const A2 = [A[0] + nIn[0] * TH, A[1] + nIn[1] * TH], R2y = R[1] + TH / nIn[1];
  const mx = (pt) => [180 - pt[0], pt[1]];
  const wy = A2[1] - (WX0 - A2[0]) * (A[1] - R[1]) / (R[0] - A[0]);                           // かべが やねうらに あたる たかさ
  const midP = S.poly2([...A, ...R, ...mx(A), ...mx(A2), WX1, wy, WX1, 150, WX0, 150, WX0, wy, ...A2]);
  const slabP = S.poly2([...A, ...R, ...mx(A), ...mx(A2), 90, R2y, ...A2]);
  const shell = S.union(S.extrude(midP, ZW), S.extrude(slabP, ZR));
  const topD = (x, y) => { const px = 90 - abs(x - 90) - A[0], py = y - A[1]; const t = min(1, max(0, (px * (R[0] - A[0]) + py * (R[1] - A[1])) / (L * L))); return hypot(px - (R[0] - A[0]) * t, py - (R[1] - A[1]) * t); };

  // ---- かわら（まるい かわらの れつ）
  const rolls = [];
  const NR = 19;
  for (let k = 0; k < NR; k++) {
    const z = -73.5 + 147 * k / (NR - 1);
    for (const sgn of [-1, 1]) {
      const P = (sd, up) => [90 + sgn * (-dn[0] * sd + nIn[0] * up), R[1] + dn[1] * sd - nIn[1] * up, z];   // むねから sd くだり、やねから up うく
      const pts = [], rad = [], NT = 12, TL = (L + 0.8 - 2.4) / NT;
      for (let i = 0; i < NT; i++) { pts.push(P(2.4 + i * TL, 0.45), P(2.4 + (i + 1) * TL, 0.45)); rad.push(1.25, 1.8); }
      rolls.push({ name: 'rolls', mat: 'tile', hiOnly: true, tube: { pts, rad, sides: 6 } });
      rolls.push({ name: 'rollsLo', mat: 'tile', tube: { pts: [P(2.4, 0.3), P(L + 0.8, 0.3)], rad: 1.2, sides: 4 } });
    }
  }
  // むねの かわら
  const ridge = (() => { const pts = [], rad = []; for (let i = 0; i < 15; i++) { const z0 = -75.8 + i * 10.1; pts.push([90, 2.9, z0], [90, 2.9, z0 + 10.1]); rad.push(2.9, 2.5); } return { name: 'ridge', mat: 'tile', tube: { pts, rad, sides: 8 } }; })();
  // とい
  const gut = (sgn) => ({ name: 'gutter', mat: 'gutter', tube: { pts: [[90 + sgn * 88.1, 68.7, -ZR - 0.6], [90 + sgn * 88.1, 68.7, ZR + 0.6]], rad: 1.9, sides: 6 } });
  const pipe = (sgn) => ({ name: 'pipe', mat: 'gutter', tube: { pts: [[90 + sgn * 87, 70, 67.5], [90 + sgn * 82.2, 75.5, 68.9], [90 + sgn * 82.2, 148.6, 68.9]], rad: 1.35, sides: 6 } });
  // はふ（やねの はしの しろい いた）
  const barge = [-1, 1].flatMap((sgn) => [-1, 1].map((zs) => ({ name: 'barge', mat: 'trim', tube: { pts: [[90 + sgn * 85.4, A[1] + 5.2, zs * (ZR - 0.6)], [90 + sgn * 0.8, R[1] + 6.6, zs * (ZR - 0.6)]], rad: 2.7, sides: 4 } })));
  // どだいの だん
  const baseLine = [
    { name: 'base', mat: 'concrete', tube: { pts: [[WX0, 142, ZW - 0.4], [WX1, 142, ZW - 0.4]], rad: 1.5, sides: 4 } },
    ...[WX0 + 0.4, WX1 - 0.4].map((x) => ({ name: 'base', mat: 'concrete', tube: { pts: [[x, 142, -ZW], [x, 142, ZW]], rad: 1.5, sides: 4 } })),
  ];

  // ---- まど（わく・さん は しかくい くだ、ガラスは うすい はこ）
  const glasses = [], trims = [];
  const bar = (pts, rad, hiOnly) => trims.push({ name: 'frame', mat: 'trim', hiOnly: !!hiOnly, tube: { pts, rad, sides: 4 } });
  const FR = 1.9, FP = 1.25;                           // わくの ふとさ・でっぱり
  // かべの うえの しかく（u: よこ, y: たて）を かべの むきに あわせて 3D に
  const onWall = (face) => face === 'z' ? ((u, y, d) => [u, y, ZW + d]) : ((u, y, d) => [face > 0 ? WX1 + d : WX0 - d, y, u]);
  const win = (face, u0, y0, u1, y1, cross = true, sill = true) => {
    const W = onWall(face), c = FP - FR * 0.707, e = FR * 0.707;
    bar([W(u0 - 2 * e, y0 - e, c), W(u1 + 2 * e, y0 - e, c)], FR); bar([W(u0 - 2 * e, y1 + e, c), W(u1 + 2 * e, y1 + e, c)], FR);
    bar([W(u0 - e, y0 - e, c), W(u0 - e, y1 + e, c)], FR); bar([W(u1 + e, y0 - e, c), W(u1 + e, y1 + e, c)], FR);
    if (cross) { bar([W((u0 + u1) / 2, y0, 0.1), W((u0 + u1) / 2, y1, 0.1)], 0.95, true); bar([W(u0, (y0 + y1) / 2, 0.1), W(u1, (y0 + y1) / 2, 0.1)], 0.95, true); }
    if (sill) bar([W(u0 - 5, y1 + 2 * e + 1.2, 0.9), W(u1 + 5, y1 + 2 * e + 1.2, 0.9)], 2.2, true);
    const p0 = W(u0 - 1, y0 - 1, -9), p1 = W(u1 + 1, y1 + 1, 0.35);
    glasses.push(S.box2(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2]));
  };
  win('z', 26, 96, 68, 127);
  for (const face of [-1, 1]) { win(face, 14, 96, 44, 124); win(face, -44, 96, -14, 124); }
  // まるい まど（やねうら）
  { const pts = []; for (let i = 0; i <= 20; i++) { const a = i / 20 * 2 * PI + 0.3; pts.push([90 + cos(a) * 8.9, 41 + sin(a) * 8.9, ZW - 0.1]); } trims.push({ name: 'frame', mat: 'trim', tube: { pts, rad: 1.9, sides: 4, caps: false } }); }
  glasses.push(S.cyl(90, 41, ZW - 9, 90, 41, ZW + 0.35, 8.6));
  bar([[90, 33, ZW + 0.1], [90, 49, ZW + 0.1]], 0.95, true); bar([[82, 41, ZW + 0.1], [98, 41, ZW + 0.1]], 0.95, true);
  // ---- げんかん
  const DX0 = 121, DX1 = 143, DY0 = 98, DY1 = 143;
  { const c = FP - 2.2 * 0.707 + 0.2, e = 2.2 * 0.707;
    bar([[DX0 - 2 * e, DY0 - e, ZW + c], [DX1 + 2 * e, DY0 - e, ZW + c]], 2.2); bar([[DX0 - e, DY0 - e, ZW + c], [DX0 - e, DY1 + 0.2, ZW + c]], 2.2); bar([[DX1 + e, DY0 - e, ZW + c], [DX1 + e, DY1 + 0.2, ZW + c]], 2.2); }
  const door = S.box2(DX0 - 1, DY0 - 1, ZW - 9, DX1 + 1, DY1, ZW + 0.5);
  glasses.push(S.box2(DX0 + 5, DY0 + 4.5, ZW - 8, DX1 - 5, DY0 + 16, ZW + 0.9, 0.3));
  const knob = S.union(S.sphere(DX1 - 3.2, 124, ZW + 2.2, 1.25), S.cyl(DX1 - 3.2, 124, ZW, DX1 - 3.2, 124, ZW + 2, 0.6));
  const step = S.box2(DX0 - 9, 143.2, ZW - 3, DX1 + 9, 150, ZW + 13, 0.7);
  const panel = (x0, y0, x1, y1) => ({ name: 'panel', mat: 'doorLine', hiOnly: true, tube: { pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]].map(([x, y]) => [x, y, ZW + 0.55]), rad: 0.5, sides: 4 } });
  // ---- えんとつ
  const chimney = S.union(S.box2(121, 6, 40, 137, 44, 56), S.box2(119.4, 3.2, 38.4, 138.6, 7, 57.6, 0.5));

  const TILE_A = '#a5492f', TILE_B = '#8b3a26', WALL = '#ebe1cb';
  return {
    id: 'house', depth: 150, res: { hi: 80, lo: 34 }, aoR: 0.5,
    mats: {
      wall: { col: WALL, col2: '#d9ccb2', pat: 'noise', ps: 14, pk: 0.35, rough: 0.9, bump: 'stone', bs: 2.2, bk: 0.4 },
      tile: { col: TILE_A, col2: TILE_B, pat: 'noise', ps: 5, pk: 0.6, rough: 0.72, bump: 'fine', bs: 0.9, bk: 0.4 },
      trim: { col: '#f3f0e8', rough: 0.5, coat: 0.2 },
      glass: { col: '#1d2a33', rough: 0.05, coat: 1 },
      door: { col: '#2c5f6e', rough: 0.4, coat: 0.5 },
      doorLine: { col: '#1d4450', rough: 0.5 },
      brass: { col: '#c9a24a', rough: 0.3, metal: 1 },
      concrete: { col: '#a9a59c', rough: 0.9, bump: 'stone', bs: 2, bk: 0.5 },
      gutter: { col: '#d8d6cf', rough: 0.45, coat: 0.2 },
      brick: { col: '#9a5438', col2: '#cfc4b2', pat: 'grid', ps: 4.4, pk: 0.22, rough: 0.85, bump: 'stone', bs: 1.5, bk: 0.5 },
    },
    parts: [
      {
        name: 'shell', mat: 'wall', sdf: shell, res: 0.85,
        color: (x, y, z) => {
          if (topD(x, y) < 1.1) return S.mix(TILE_A, TILE_B, S.fbm(x * 0.2, y * 0.2, z * 0.2, 2));
          if (abs(z) > ZW + 0.6 || x < WX0 - 0.6 || x > WX1 + 0.6) return '#f3f0e8';        // のきうら・はふ
          if (y > 142.6) return '#a9a59c';                                                   // どだい
          return S.mix(WALL, '#d6c9ae', smoothstep(118, 150, y) * 0.6 * S.fbm(x * 0.06, y * 0.06, z * 0.06, 3));
        },
      },
      ...rolls, ridge, gut(-1), gut(1), pipe(-1), pipe(1), ...barge, ...baseLine,
      { name: 'glass', mat: 'glass', sdf: S.union(glasses) },
      ...trims,
      { name: 'door', mat: 'door', sdf: door },
      panel(DX0 + 3.6, DY0 + 21, DX1 - 3.6, DY1 - 4.5),
      { name: 'knob', mat: 'brass', sdf: knob, res: 3, hiOnly: true },
      { name: 'step', mat: 'concrete', sdf: step, res: 1.3 },
      { name: 'chimney', mat: 'brick', sdf: chimney, res: 1.4 },
    ],
  };
})();

// ============================================================ ドーム（386×100、まるい たてもの）
const dome = (() => {
  const CX = 193, RA = 184, RTOP = 1.4, RB = 56.4;      // やねの だえん（はんけい・てっぺん・たかさ）
  const R1 = 186, R2 = 189.6;                            // うえの かべ・したの かべ
  const prof = [-2, RTOP];
  for (let i = 0; i <= 40; i++) { const t = i / 40 * 1.462; prof.push(RA * sin(t), RTOP + RB * (1 - cos(t))); }
  prof.push(R1 + 0.6, 57.2, R1 + 0.6, 61, R1, 61, R1, 78, R2, 78, R2, 100, -2, 100);
  const profG = grid2(S.poly2(prof), -4, -6, 200, 106, 0.5);
  const base = S.lathe(CX, 0, profG);
  // まくの ふくらみ（ななめの ケーブルで くぎられた ふとんの ような もよう）
  const P = 16.5, AMP = 1.7;
  const quilt = (x, z) => { const X = x - CX, u = (X + z) / (1.41421 * P), v = (X - z) / (1.41421 * P); return abs(sin(PI * u) * sin(PI * v)); };
  const solid = (x, y, z) => {
    const d = base(x, y, z);
    if (d > 5 || d < -7 || y > 57) return d;
    const r = hypot(x - CX, z);
    return (d - AMP * Math.pow(quilt(x, z), 0.55) * smoothstep(183, 166, r)) * 0.9;
  };
  const NG = 40;
  const gates = S.lathe(CX, 0, S.rect2(R2 - 2.2, 93.3, 3.1, 6.6, 0.7));       // 1かいの ガラス（ぐるり）
  const band = S.lathe(CX, 0, S.rect2(R1 - 2.2, 69, 3.1, 4.6, 0.7));        // 2かいの まどの おび
  const ringPts = (r, y, n = 72) => { const pts = []; for (let i = 0; i <= n; i++) { const a = -PI / 2 + i / n * 2 * PI; pts.push([CX + cos(a) * r, y, sin(a) * r]); } return pts; };
  const hoop = (mat, R, y, h, p) => { const rad = h / 1.414; return { name: 'hoop', mat, tube: { pts: ringPts(R + p - rad * 0.707, y), rad, sides: 4, caps: false } }; };
  const posts = [];
  for (let i = 0; i < 80; i++) { const a = (i + 0.5) / 80 * 2 * PI, c = cos(a), sn = sin(a); posts.push({ name: 'post', mat: 'concrete', hiOnly: true, tube: { pts: [[CX + c * (R1 + 0.6), 61.5, sn * (R1 + 0.6)], [CX + c * (R1 + 0.6), 77.5, sn * (R1 + 0.6)]], rad: 1.5, sides: 6 } }); }
  for (let i = 0; i < NG; i++) { const a = PI / 2 + (i + 0.5) / NG * 2 * PI, c = cos(a), sn = sin(a); posts.push({ name: 'pier', mat: 'concrete', hiOnly: true, tube: { pts: [[CX + c * (R2 + 0.6), 80, sn * (R2 + 0.6)], [CX + c * (R2 + 0.6), 99.6, sn * (R2 + 0.6)]], rad: 2.8, sides: 6 } }); }

  const WHITE = '#f3f2ec', WALL = '#cfc1a8';
  return {
    id: 'dome', depth: 386, res: { hi: 114, lo: 48 }, aoR: 0.22,
    mats: {
      skin: { col: WHITE, rough: 0.8, sss: 0.22, sheen: 0.15, bump: 'fine', bs: 1.4, bk: 0.3 },
      concrete: { col: '#cfc4ae', rough: 0.9, bump: 'stone', bs: 2, bk: 0.4 },
      glass: { col: '#18222b', rough: 0.06, coat: 1 },
    },
    parts: [
      {
        name: 'solid', mat: 'skin', sdf: solid,
        color: (x, y, z) => {
          const r = hypot(x - CX, z);
          if (y < 57.4 && r < R1 + 0.3) {                                     // やねの まく
            const q = quilt(x, z), dirt = S.fbm(x * 0.03, y * 0.05, z * 0.03, 3);
            return S.mix(S.mix('#b9b8b0', WHITE, smoothstep(0, 0.1, q)), '#e2e0d6', dirt * 0.5 * smoothstep(40, 58, y));
          }
          if (y < 61.6) return '#cfc4ae';                                      // わ（はり）
          if ((y > 63.4 && y < 74.6) || y > 85.6) return '#1c262e';              // ガラスの うら（あらい メッシュでは これが まどに みえる）
          return S.mix(WALL, '#bfb198', S.fbm(x * 0.05, y * 0.2, z * 0.05, 3));
        },
      },
      { name: 'gates', mat: 'glass', sdf: gates, hiOnly: true },
      { name: 'band', mat: 'glass', sdf: band, hiOnly: true },
      hoop('concrete', R1 + 0.6, 59.1, 4.4, 1.3), hoop('concrete', R2, 79.2, 3.6, 2.2), hoop('concrete', R2, 98.8, 2.4, 3.2),
      { ...hoop('concrete', R2, 85.6, 2.6, 1.6), hiOnly: true },
      { ...hoop('concrete', R1, 63.4, 1.8, 1), hiOnly: true }, { ...hoop('concrete', R1, 74.8, 1.8, 1), hiOnly: true },
      ...posts,
    ],
  };
})();

// ============================================================ タワー（100×350）
const tower = (() => {
  const CX = 50, YD = 205, YA = 296, YG = 349.6;
  // たかさ y での はんぶんの はば（あしが すそで ひろがる）
  const wAt = (y) => { const t = max(0, (y - 87) / 263); return 6.8 + 23.5 * t + 16.3 * Math.pow(t, 3.2); };
  const legR = (y) => 1.35 + 0.95 * max(0, (y - 97) / 253);
  // あし（トラス）の うちがわの はしらが かどから はなれる きょり
  const dLeg = (y) => 3.4 + 9.2 * Math.pow(max(0, (y - YD) / (YG - YD)), 1.25);
  const SG = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
  const corner = (i, y) => { const w = wAt(y), [sx, sz] = SG[i & 3]; return [CX + sx * w, y, sz * w]; };
  const onFace = (j, y, f) => { const a = corner(j, y), b = corner(j + 1, y); return [a[0] + (b[0] - a[0]) * f, y, a[2] + (b[2] - a[2]) * f]; };
  const fIn = (y) => dLeg(y) / (2 * wAt(y));
  // あしの うちがわの はしらの あいだを 0..1 で
  const onPanel = (j, y, g) => { const fi = fIn(y); return onFace(j, y, fi + (1 - 2 * fi) * g); };
  const parts = [];
  const T = (mat, pts, rad, o = {}) => parts.push({ name: o.name || 'steel', mat, hiOnly: !!o.hi, tube: { pts, rad, sides: o.sides || 4, caps: !!o.caps } });
  const O = 'orange', W = 'white';
  const ys = (a, b, n) => Array.from({ length: n + 1 }, (_, k) => a + (b - a) * k / n);

  // ---- した はんぶん：4ほんの あし（かど + うちがわの はしら）
  for (let i = 0; i < 4; i++) {
    const yy = ys(YG, YD, 12);
    T(O, yy.map((y) => corner(i, y)), yy.map((y) => legR(y) + 0.75 * max(0, (y - YA) / (YG - YA))), { name: 'leg' });
    T(O, yy.map((y) => onFace(i, y, fIn(y))), 1.3, { name: 'leg2' });
    T(O, yy.map((y) => onFace(i + 3, y, 1 - fIn(y))), 1.3, { name: 'leg2' });
  }
  // あしの なかの はしご・すじかい
  for (let j = 0; j < 4; j++) {
    const yy = ys(YG - 3, 240, 9);
    for (let k = 0; k < yy.length; k++) {
      const y = yy[k];
      T(O, [corner(j, y), onFace(j, y, fIn(y))], 1.2, { name: 'rung', hi: 1 });
      T(O, [corner(j + 1, y), onFace(j, y, 1 - fIn(y))], 1.2, { name: 'rung', hi: 1 });
      if (k < 5) {
        const y2 = yy[k + 1];
        T(O, [corner(j, y), onFace(j, y2, fIn(y2))], 1.2, { name: 'rung', hi: 1 });
        T(O, [corner(j + 1, y), onFace(j, y2, 1 - fIn(y2))], 1.2, { name: 'rung', hi: 1 });
      }
    }
  }
  // ---- アーチ
  for (let j = 0; j < 4; j++) {
    const arch = [];
    const ay = (g) => { const t = 2 * g - 1; return 302 + 30 * Math.pow(abs(t), 2.2); };
    for (let k = 0; k <= 16; k++) { const g = k / 16; arch.push(onPanel(j, ay(g), g)); }
    T(O, arch, 1.6, { name: 'arch' });
    for (const g of [0.1, 0.22, 0.36, 0.5, 0.64, 0.78, 0.9]) T(O, [onPanel(j, ay(g), g), onPanel(j, YA, g)], 1.2, { name: 'arch', hi: g !== 0.5 && g !== 0.22 && g !== 0.78 });
    T(O, [corner(j, YA), corner(j + 1, YA)], 1.9, { name: 'ring' });
  }
  // ---- こうし（だんごとに わ・すじかい）
  const LV = [[YA, 271, O, 2], [271, 247, O, 2], [247, 225, O, 2], [225, YD, O, 2]];
  for (const [ya, yb, mat, nb] of LV) {
    for (let j = 0; j < 4; j++) {
      for (let b = 0; b < nb; b++) {
        const g0 = b / nb, g1 = (b + 1) / nb;
        T(mat, [onPanel(j, ya, g0), onPanel(j, yb, g1)], 1.25, { name: 'brace' });
        T(mat, [onPanel(j, ya, g1), onPanel(j, yb, g0)], 1.25, { name: 'brace' });
        if (b > 0) T(mat, [onPanel(j, ya, g0), onPanel(j, yb, g0)], 1.25, { name: 'brace' });
      }
      T(mat, [corner(j, yb), corner(j + 1, yb)], 1.5, { name: 'ring' });
    }
  }
  // ---- てんぼうだい より うえ
  const UP = [[181, 164, O], [164, 148, W], [148, 134, O], [134, 121, W], [121, 109, O], [109, 97, O]];
  for (const [ya, yb, mat] of UP) {
    for (let i = 0; i < 4; i++) T(mat, [corner(i, ya), corner(i, yb)], [legR(ya) + 0.15, legR(yb) + 0.15], { name: 'leg' });
    for (let j = 0; j < 4; j++) {
      T(mat, [corner(j, ya), corner(j + 1, yb)], 1.2, { name: 'brace' });
      T(mat, [corner(j + 1, ya), corner(j, yb)], 1.2, { name: 'brace' });
      T(mat, [corner(j, yb), corner(j + 1, yb)], 1.4, { name: 'ring' });
    }
  }
  // ---- てんぼうだい（はこ）と まどの おび
  const deck = (y0, y1, hw, r) => S.box2(CX - hw, y0, -hw, CX + hw, y1, hw, r);
  const HD = 22.5;
  const decks = S.union(deck(183, 204.4, HD, 1.2), deck(180.6, 184, HD + 1.2, 0.9), deck(204, 209.6, 17.5, 1), deck(177.4, 181.4, 13, 1),
    deck(85.4, 97.4, 9.2, 1), deck(83.4, 86.2, 10, 0.8), deck(80.6, 84, 5.6, 0.8));
  const winBand = (y, hw, rad) => { const c = hw + 0.32 - rad * 0.707, e = hw - 0.9; for (const [a, b] of [[[-e, c], [e, c]], [[-e, -c], [e, -c]], [[c, -e], [c, e]], [[-c, -e], [-c, e]]]) T('glass', [[CX + a[0], y, a[1]], [CX + b[0], y, b[1]]], rad, { name: 'window' }); };
  winBand(189.2, HD, 2.6); winBand(198.4, HD, 2.6); winBand(91.6, 9.2, 2.6);
  // ---- エレベーターの とう と ふもとの たてもの
  T('shaft', ys(332, 212, 12).map((y) => [CX, y, 0]), 4.6, { name: 'shaft' });
  const HB = 20;
  const hall = S.union(deck(335.4, 350, HB, 0.8), deck(333.6, 336.6, HB + 1, 0.7), deck(329, 334.4, 7, 0.7));
  { const y = 343.4, rad = 2.7, c = HB + 0.32 - rad * 0.707, e = HB - 1.6;
    for (const [a, b] of [[[-e, c], [e, c]], [[-e, -c], [e, -c]], [[c, -e], [c, e]], [[-c, -e], [-c, e]]]) T('glass', [[CX + a[0], y, a[1]], [CX + b[0], y, b[1]]], rad, { name: 'window' }); }
  // ---- アンテナの はしら
  const mastHW = (y) => 1.9 + 1.5 * (y - 30) / 55;
  const mast = (x, y, z) => max(max(abs(x - CX), abs(z)) - mastHW(y), 30 - y, y - 82) * 0.96;
  T(O, [[CX, 31, 0], [CX, 14, 0], [CX, 1, 0]], [1.75, 1.3, 0.95], { name: 'antenna', sides: 6, caps: true });
  // ---- きそ（コンクリート）
  const foots = S.union(SG.map(([sx, sz]) => { const w = wAt(YG) - 2.2; return S.box2(CX + sx * w - 5, 345, sz * w - 5, CX + sx * w + 5, 350, sz * w + 5, 0.8); }));

  const ORANGE = '#e4491a', WHITE = '#f0eee8';
  return {
    id: 'tower', depth: 100, res: { hi: 120, lo: 60 }, aoR: 0.3,
    mats: {
      orange: { col: ORANGE, rough: 0.45, coat: 0.3 },
      white: { col: WHITE, rough: 0.45, coat: 0.3 },
      deck: { col: '#eceae4', rough: 0.5, coat: 0.2 },
      glass: { col: '#16212b', rough: 0.06, coat: 1 },
      mast: { col: WHITE, col2: '#8a8f94', pat: 'waffle', ps: 2.6, pk: 0.5, rough: 0.5 },
      shaft: { col: '#d4d2cc', col2: '#8d9399', pat: 'grid', ps: 6.5, pk: 0.14, rough: 0.6 },
      hall: { col: '#c9c2b6', rough: 0.8, bump: 'stone', bs: 1.5, bk: 0.3 },
      concrete: { col: '#a5a199', rough: 0.9, bump: 'stone', bs: 2, bk: 0.5 },
    },
    parts: [
      ...parts,
      { name: 'decks', mat: 'deck', sdf: decks, res: 1.5, color: (x, y, z, nx, ny) => S.mix('#eceae4', '#8d8a84', smoothstep(0.35, 0.8, ny)) },
      { name: 'hall', mat: 'hall', sdf: hall, res: 1.5 },
      { name: 'mast', mat: 'mast', sdf: mast, res: 3, color: (x, y) => (y > 66 || (y < 48)) ? WHITE : ORANGE },
      { name: 'foots', mat: 'concrete', sdf: foots, res: 1.5 },
    ],
  };
})();

// ============================================================ ふじさん（360×150）
const fuji = (() => {
  const CX = 180, H = 144.4, RR = 29, RB = 180, LIP = 3, GY = 150;
  // なめらかな すそ（うえが きゅう、したが ゆるい）
  const E0 = (r) => r <= RR ? H : LIP + (H - LIP) * Math.pow(max(0, 1 - (r - RR) / (RB - RR)), 1.58);
  const HA = 50 * PI / 180, hoX = CX + 84 * cos(HA), hoZ = 84 * sin(HA), hbX = CX + 99 * cos(HA), hbZ = 99 * sin(HA);
  const calc = (x, z) => {
    const X = x - CX, r = max(1e-3, hypot(X, z)), ux = X / r, uz = z / r;
    const e0 = E0(r);
    const n1 = S.noise(ux * 3.1 + 11.3, uz * 3.1 + 5.7, r * 0.004 + 1.5), v1 = sqrt((2 * n1 - 1) ** 2 + 0.012);
    const n2 = S.noise(ux * 8.5 + 3.1, uz * 8.5 + 7.9, r * 0.01 + 4.2), v2 = sqrt((2 * n2 - 1) ** 2 + 0.02);
    const fadeB = smoothstep(176, 140, r), fadeT = smoothstep(RR - 4, RR + 22, r);
    const lump = (S.fbm(x * 0.011 + 3, z * 0.011 + 8, 1.7, 3) - 0.5) * 7 * fadeB * smoothstep(10, 60, r);
    const rib = (v1 - 0.45) * 6 * fadeB * fadeT;
    const fine = (v2 - 0.45) * 3 * smoothstep(170, 125, r) * fadeT;
    // ふもとの おか（もり）
    const hill = (S.fbm(x * 0.045 + 1.3, z * 0.045 + 6.1, 4.4, 3) - 0.32) * 9 * smoothstep(96, 150, r);
    // かこう と ふちの でこぼこ
    const rimB = 0.6 + 4.2 * S.noise(ux * 2.6 + 2.2, uz * 2.6 + 9.1, 0.5);
    const rim = rimB * Math.exp(-(((r - 25) / 6.5) ** 2)) - 10 * smoothstep(21, 8, r);
    // ほうえい かこう（みぎ てまえの くぼみ）
    const hoei = -5.5 * Math.exp(-((hypot(x - hoX, z - hoZ) / 10) ** 2)) + 2.6 * Math.exp(-((hypot(x - hbX, z - hbZ) / 8) ** 2));
    // ゆきの さかいめの たかさ（たにに そって したへ のびる）
    const n3 = S.noise(ux * 15 + 1.7, uz * 15 + 4.4, r * 0.006 + 9), n4 = S.noise(ux * 4 + 6.6, uz * 4 + 2.3, 7.7);
    const L = 93 + 28 * (n3 - 0.5) + 16 * (n4 - 0.5) + 9 * (v2 - 0.5);
    // すその りんかく（まんまるに しない）
    const edge = RB + 4.5 - 7 * S.noise(ux * 2.3 + 4.1, uz * 2.3 + 0.7, 2.9) - r;
    return { rock: e0 + lump + rib + fine + rim + hoei + max(0, hill), snow: e0 + lump + rib * 0.8 + fine * 0.25 + rim + hoei, reg: L - e0, v1, v2, e0, edge };
  };
  const GH = 0.9;
  const gz = (f) => grid2(f, -2, -182, 362, 182, GH);
  // calc を 1かいずつ よんで こうしに ためる
  const [ER0, ES, RG0, EDGE] = (() => {
    const memo = new Map();
    const get = (x, z) => { const k = x * 4096 + z; let c = memo.get(k); if (!c) { c = calc(x, z); memo.set(k, c); } return c; };
    const g = ['rock', 'snow', 'reg', 'edge'].map((key) => gz((x, z) => get(x, z)[key]));
    memo.clear();
    return g;
  })();
  const slopeK = (F) => gz((x, z) => 1 / hypot(1, (F(x + GH, z) - F(x - GH, z)) / (2 * GH), (F(x, z + GH) - F(x, z - GH)) / (2 * GH)));
  // ゆきの はんいの きょり（うちがわが マイナス）
  const RG = gz((x, z) => RG0(x, z) / max(0.6, hypot((RG0(x + GH, z) - RG0(x - GH, z)) / (2 * GH), (RG0(x, z + GH) - RG0(x, z - GH)) / (2 * GH))));
  // ゆきの あつみ：さかいめで いわの したに もぐる（だんさを つくらない）
  const ESN = gz((x, z) => { const g = -RG(x, z) * 0.5 - 0.1; return g > 0 ? ES(x, z) + min(1.5, g) : min(ES(x, z), ER0(x, z)) + max(-3, g); });
  const KS = slopeK(ESN);
  // いわ：ゆきの したは すこし さげる。すその はしは ゆるい どてに して じめんへ
  const ER = gz((x, z) => { const e = ER0(x, z) - 10 * smoothstep(3, 12, -RG(x, z)), b = max(-3, EDGE(x, z)) * 2.4, k = 4, h = max(k - abs(e - b), 0) / k; return min(e, b) - h * h * k * 0.25; });
  const KR = slopeK(ER);
  const mount = (x, y, z) => { const a = ((GY - y) - ER(x, z)) * KR(x, z), b = y - GY, k = 3.2, h = max(k - abs(a - b), 0) / k; return max(a, b) + h * h * k * 0.25; };
  // ゆき：やまの うえ はんぶんを まるごと（さかいめの そとは いわの したに かくれる）
  const snow = (x, y, z) => max(((GY - y) - ESN(x, z)) * KS(x, z), y - (GY - 58));

  const rockCol = (x, y, z) => {
    const e = GY - y, c = calc(x, z);
    const m = S.fbm(x * 0.05, y * 0.05, z * 0.05, 3), m2 = S.fbm(x * 0.16 + 9, y * 0.16, z * 0.16, 2);
    const m3 = S.fbm(x * 0.42 + 2, y * 0.42, z * 0.42 + 5, 2);
    let col = S.mix('#243a33', '#40593f', m3);                                  // ふもとの もり
    col = S.mix(col, '#2c4640', 0.5 * m2);
    // もりの うえの はし（おねで たかく、たにで ひくく）
    const tl = e + 22 * (m - 0.5) + 10 * (m3 - 0.5) - 7 * (c.v1 - 0.5);
    col = S.mix(col, S.mix('#47546f', '#566283', m), smoothstep(17, 31, tl));
    col = S.mix(col, S.mix('#5d6588', '#746f86', m2), smoothstep(52, 92, e + 12 * (m - 0.5)));
    // たにの かげ・おねの あかるさ
    col = S.mix(col, '#353d5c', (0.4 * smoothstep(0.55, 0.1, c.v2) + 0.25 * smoothstep(0.5, 0.1, c.v1)) * smoothstep(20, 50, e));
    // ゆきの うすい ところ（ゆきの したは まっしろ：あらい メッシュで すけても よい ように）
    const dust = c.reg < -1.5 ? 1 : smoothstep(18, 2, c.reg + 12 * (m2 - 0.5)) * 0.75;
    return S.mix(col, '#eef1f6', dust);
  };
  const snowCol = (x, y, z) => {
    const c = calc(x, z);
    let col = S.mix('#f6f8fb', '#e3e9f2', S.fbm(x * 0.07, y * 0.07, z * 0.07, 2) * 0.7);
    return S.mix(col, '#c3d0e6', 0.55 * smoothstep(0.5, 0.08, c.v1) + 0.3 * smoothstep(0.45, 0.1, c.v2));
  };
  return {
    id: 'fuji', depth: 360, res: { hi: 118, lo: 47 }, aoR: 0.14,
    mats: {
      rock: { col: '#566283', rough: 0.92, bump: 'stone', bs: 3.2, bk: 0.7 },
      snow: { col: '#f5f7fa', rough: 0.55, sss: 0.3, sheen: 0.25, bump: 'fine', bs: 1.6, bk: 0.25 },
    },
    parts: [
      { name: 'mount', mat: 'rock', sdf: mount, color: rockCol, neps: 1.4 },
      { name: 'snow', mat: 'snow', sdf: snow, color: snowCol, neps: 1.4 },
    ],
  };
})();

export default [car, bus, shinkansen, rocket, house, dome, tower, fuji];
