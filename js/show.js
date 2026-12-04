// 1かいぶんの「くらべっこ」：ならべる → まほうが きれる → げんじつ
import { drawItemAt, fillTiles, avgColor, getMask } from './sprites.js';
import { Co, Tweens, Rng, clamp, lerp, ease, TAU } from './util.js';
import { sfx, say } from './audio.js';

export const CAP = 170;   // うごかす かたまりの さいだい数
export const FZ = 0.5;    // ゆかの おくゆきの ちぢみ

export class Unit {
  constructor(item, vk) {
    this.item = item; this.vk = vk || '';
    this.x = 0; this.y = 0; this.rot = 0;
    this.sx = 1; this.sy = 1; this.q = 0; this.qv = 0;   // q: ぷにっと つぶれ
    this.expr = 'normal'; this.expr0 = null;
    this.alpha = 1; this.flip = false;
    this.kx = 1; this.ky = 1;       // かたまりの ならび
    this.cw = 1; this.ch = 1;       // 1こ の おおきさ（m）
    this.n = 1; this.shown = 0; this.a0 = 0;
    this.home = { x: 0, y: 0 };
    this.mode = 'home';             // home phys actor gone
    this.body = null;
    this.pop = 1;
    this.idx = 0;
    // ゆか（ひろさ モード）
    this.fz = 0; this.e = 0; this.cd = 1; this.kz = 1;
    this.vx = 0; this.vy = 0; this.vz = 0;
  }
  get w() { return this.kx * this.cw; }
  get h() { return this.ky * this.ch; }
  get dh() { return this.ch * this.sy; }
  get single() { return this.kx * this.ky === 1; }
}

const KEY = { h: 'h', w: 'w', a: 'area', v: 'vol' };

export class Show {
  constructor(game, a, b, mode, seed, opts) {
    this.g = game; this.fx = game.fx; this.cam = game.cam;
    this.a = a; this.b = b; this.mode = mode;
    this.opts = opts || {};
    this.seed = seed;
    this.rng = new Rng(seed);
    this.co = new Co(); this.tw = new Tweens();
    this.twin = a.id === b.id;
    this.t = 0;
    this.state = 'intro';
    this.magic = 1;        // 1: まほうが きいている
    this.wantReal = false;
    this.holdT = 0; this.holdDur = 3.4;
    this.units = []; this.drops = []; this.waters = []; this.phys = null;
    this.extras = [];      // おまけの とうじょうぶつ（とり など）
    this.count = 0;        // いまの かず（ひょうじ）
    this.plank = null;
    this.realN = 0;        // なんかいめの げんじつ か
    this.shadow = 1;
    this.setup();
    this.co.run(this.main());
  }

  // ------------------------------------------------------------
  setup() {
    const { a, b, mode: m, rng } = this;
    const key = KEY[m];
    let big, unit;
    if (this.twin) { big = unit = a; }
    else if (a[key] >= b[key]) { big = a; unit = b; }
    else { big = b; unit = a; }
    this.big = big; this.unit = unit;
    this.unitFirst = unit === a;
    this.dir = this.unitFirst ? 1 : -1;
    let uw, uh, bw, bh;
    if (m === 'w' || m === 'a') {
      uw = unit.w; uh = unit.w * unit.ah / unit.aw; bw = big.w; bh = big.w * big.ah / big.aw;
    } else {
      uh = unit.h; uw = unit.h * unit.aw / unit.ah; bh = big.h; bw = big.h * big.aw / big.ah;
    }
    Object.assign(this, { uw, uh, bw, bh });
    this.ratio = big[key] / unit[key];
    this.N = this.twin ? rng.int(6, 11) : Math.max(1, Math.round(this.ratio));
    this.vk = unit.mat === 'liquid' ? 'lump' : '';
    this.S = uh;   // ばめんの きほん スケール
    this.bigU = null;
    if (!this.twin) {
      const B = this.bigU = new Unit(big, '');
      B.cw = bw; B.ch = bh; B.shown = 1; B.isBig = true;
    }
    if (m === 'h') this.layoutH();
    else if (m === 'w') this.layoutW();
    else if (m === 'a') this.layoutA();
    else this.layoutV();
    let acc = 0, i = 0;
    for (const u of this.units) {
      u.a0 = acc; acc += u.n; u.idx = i++;
      u.x = u.home.x; u.y = u.home.y;
      u.flip = this.unitFlip;
    }
    if (!this.frameWhole) this.frameWhole = this.frameAll;
    this.D = acc;                                 // がめんに ならぶ こすう
    if (m === 'a') this.N = Math.max(1, Math.round(acc));
    if (m !== 'v') this.N = Math.max(this.N, 1);
    this.layers = this.N / Math.max(1, this.D);
  }

  mkUnit(kx, ky, n) {
    const u = new Unit(this.unit, this.vk);
    u.kx = kx; u.ky = ky; u.cw = this.uw; u.ch = this.uh; u.n = n;
    this.units.push(u);
    return u;
  }

  // がめんの つかえる はんいの たてよこ ひ
  viewAsp() {
    const cam = this.cam, s = cam.safe;
    return (cam.vw - s.l - s.r) / Math.max(1, cam.vh - s.t - s.b);
  }

  // ---- たかさ：よこに タワー ----
  layoutH() {
    const { uw, uh, bw, bh, N, dir } = this;
    const asp = this.viewAsp();
    const H = Math.max(N * uh, this.twin ? 0 : bh);
    const fh = H * 1.19, fw = fh * asp;
    const gap = Math.max(uw * 0.3, bw * 0.03);
    // よこに ながい ものは、タワーを てまえに たてる
    const front = this.front = !this.twin && (uw + gap + bw) * 1.16 > fw * 1.5;
    let xT, bx;
    if (this.twin) { xT = 0; bx = 0; }
    else if (front) { xT = -dir * fw * 0.2; bx = dir * fw * 0.17; }
    else { xT = -dir * (gap / 2 + uw / 2); bx = dir * (gap / 2 + bw / 2); }
    this.xT = xT;
    const k = Math.ceil(N / CAP);
    for (let i0 = 0; i0 < N; i0 += k) {
      const n = Math.min(k, N - i0);
      const u = this.mkUnit(1, n, n);
      u.home = { x: xT, y: -(i0 + n / 2) * uh };
    }
    this.unitFlip = dir < 0;
    if (this.bigU) {
      const B = this.bigU;
      B.home = { x: bx, y: -bh / 2 };
      B.flip = dir > 0;
    }
    if (this.twin) this.frameAll = sideFrame(-fw * 0.42, fw * 0.42, H);
    else if (front) this.frameAll = { x0: -fw / 2, x1: fw / 2, y0: -H * 1.06, y1: H * 0.13 };
    else this.frameAll = sideFrame(Math.min(xT - uw / 2, bx - bw / 2), Math.max(xT + uw / 2, bx + bw / 2), H);
    this.frameWhole = this.frameAll;
    this.frameStart = sideFrame(xT - uw * 2.2, xT + uw * 2.2, uh * 2.6);
    this.startFocus = { x: xT, y: -uh / 2 };
  }

  // ---- よこ：うえの いたに ならべる ----
  layoutW() {
    const { uw, uh, bw, bh, N, dir } = this;
    const asp = this.viewAsp();
    const k = Math.ceil(N / CAP);
    const yR = this.twin ? -uh / 2 : -bh - uh / 2;
    const xS = this.twin ? -dir * N * uw / 2 : -dir * bw / 2;
    for (let i0 = 0; i0 < N; i0 += k) {
      const n = Math.min(k, N - i0);
      const u = this.mkUnit(n, 1, n);
      u.home = { x: xS + dir * (i0 + n / 2) * uw, y: yR };
      u.rtl = dir < 0;
    }
    this.unitFlip = dir < 0;
    const len = N * uw;
    if (this.bigU) {
      this.bigU.home = { x: 0, y: -bh / 2 };
      const x0 = Math.min(xS, xS + dir * len, -bw / 2), x1 = Math.max(xS, xS + dir * len, bw / 2);
      this.plank = { x0, x1, y: -bh, a: 1 };
      const whole = this.frameWhole = sideFrame(x0, x1, bh + uh);
      // ならんだ れつが おおきく みえる ように（したは きれても よい）
      const pad = (x1 - x0) * 0.07, fw = x1 - x0 + pad * 2;
      const y0 = -(bh + uh * 1.3);
      const y1 = Math.min(Math.max(y0 + fw / asp, -bh + uh * 0.6), whole.y1);
      this.frameAll = { x0: x0 - pad, x1: x1 + pad, y0, y1 };
    } else {
      this.frameAll = this.frameWhole = sideFrame(-len / 2 - uw, len / 2 + uw, uh * 2.2);
    }
    const fx = xS + dir * uw * 1.5;
    this.frameStart = { x0: fx - uw * 2.6, x1: fx + uw * 2.6, y0: yR - uh * 1.5, y1: yR + uh * 1.3 };
    this.startFocus = { x: xS + dir * uw / 2, y: yR };
  }

  // ---- ひろさ：ゆかに しきつめる ----
  layoutA() {
    const { uw, uh, bw, bh, unit, big } = this;
    const ud = unit.d, bd = this.twin ? unit.d * 3 : big.d;
    const W = this.twin ? uw * 4 : bw;
    this.bd = bd; this.ud = ud;
    const cols = Math.max(1, Math.round(W / uw)), rows = Math.max(1, Math.round(bd / ud));
    this.cols = cols; this.rows = rows;
    const x0 = -cols * uw / 2, z0 = (bd - rows * ud) / 2;
    const ell = !this.twin && big.tr.round2 && cols * rows >= 6;
    this.ell = ell;
    const inside = (cx, cz) => {
      if (!ell) return true;
      const u = cx / (W / 2), v = (cz - bd / 2) / (bd / 2);
      return u * u + v * v <= 1.02;
    };
    let kx = 1, kz = 1;
    if (cols * rows > CAP) {
      const s = Math.sqrt((cols * uw) * (rows * ud * FZ) / (CAP * 0.9));
      kx = Math.max(1, Math.ceil(s / uw)); kz = Math.max(1, Math.ceil(s / (ud * FZ)));
    }
    for (let r = 0; r < rows; r += kz) {
      const nz = Math.min(kz, rows - r);
      for (let c0 = 0; c0 < cols; c0 += kx) {
        const nx = Math.min(kx, cols - c0);
        const cx = x0 + (c0 + nx / 2) * uw, cz = z0 + (r + nz / 2) * ud;
        let cover = 1;
        if (ell) {
          if (nx * nz === 1) cover = inside(cx, cz) ? 1 : 0;
          else {
            let hit = 0;
            for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++)
              if (inside(x0 + (c0 + nx * (i + 0.5) / 4) * uw, z0 + (r + nz * (j + 0.5) / 4) * ud)) hit++;
            cover = hit / 16;
          }
        }
        if (cover < 0.3) continue;
        const u = this.mkUnit(nx, 1, Math.max(1, Math.round(nx * nz * cover)));
        u.kz = nz; u.cd = ud; u.fz = cz; u.home = { x: cx, y: 0, fz: cz };
        u.floor = true;
      }
    }
    this.unitFlip = this.dir < 0;
    const ush = uh;
    if (this.bigU) {
      const B = this.bigU;
      this.hoverE = bd * FZ + Math.max(ush * 1.2, bh * 0.12);
      B.home = { x: 0, y: 0, fz: bd / 2 };
      B.fz = bd / 2; B.e = 0; B.floor = true;
    }
    const top = this.bigU ? -(this.hoverE + bh) : -ush * 1.6;
    const hh = bd * FZ - top;
    this.frameAll = { x0: -W / 2 - W * 0.07, x1: W / 2 + W * 0.07, y0: top - hh * 0.04, y1: bd * FZ + hh * 0.1 };
    const fx = x0 + uw * 1.2, fy = z0 * FZ;
    this.frameStart = { x0: fx - uw * 3.2, x1: fx + uw * 3.2, y0: fy - ush * 1.8, y1: fy + ush * 1.3 };
    this.startFocus = { x: x0 + uw / 2, y: z0 * FZ };
  }

  // ---- かさ：かたちの なかに つめる ----
  layoutV() {
    const { uw, uh, bw, bh, unit, big } = this;
    let N = this.N;
    if (this.twin) {
      // おなじ もの どうし：ピラミッドに つむ
      const base = 4;
      let i = 0;
      for (let r = 0; r < base; r++) for (let c0 = 0; c0 < base - r; c0++) {
        const u = this.mkUnit(1, 1, 1);
        u.home = { x: (c0 - (base - r - 1) / 2) * uw, y: -(r + 0.5) * uh };
        i++;
      }
      this.N = i;
      this.unitFlip = false;
      this.frameAll = sideFrame(-base * uw * 0.7, base * uw * 0.7, base * uh);
      this.frameStart = sideFrame(-base * uw / 2 - uw, -base * uw / 2 + uw * 3, uh * 2.6);
      this.startFocus = { x: -(base - 1) / 2 * uw, y: -uh / 2 };
      return;
    }
    const cont = big.tr.container && big.inner;
    this.cont = cont;
    const sx = bw / big.aw, sy = bh / big.ah;
    // つめる はんい
    let rx0 = -bw / 2, ry0 = -bh, rw = bw, rh = bh;
    if (cont) { rx0 = -bw / 2 + big.inner.x * sx; ry0 = -bh + big.inner.y * sy; rw = big.inner.w * sx; rh = big.inner.h * sy; }
    this.region = { x0: rx0, y0: ry0, w: rw, h: rh };
    const mask = cont ? null : getMask(big, '');
    const cols = Math.max(1, Math.round(rw / uw)), rows = Math.max(1, Math.round(rh / uh));
    const gx0 = rx0 + (rw - cols * uw) / 2, gyB = ry0 + rh; // した から つむ
    const inside = (wx, wy) => !mask || mask.inside((wx + bw / 2) / bw, (wy + bh) / bh);
    let kx = 1, ky = 1;
    if (cols * rows > CAP * 1.3) {
      const s = Math.sqrt(rw * rh * (cont ? 1 : 0.7) / (CAP * 0.9));
      kx = Math.max(1, Math.ceil(s / uw)); ky = Math.max(1, Math.ceil(s / uh));
    }
    let left = N, made = 0;
    for (let r = 0; r < rows && left > 0; r += ky) {
      const ny = Math.min(ky, rows - r);
      for (let c0 = 0; c0 < cols && left > 0; c0 += kx) {
        const nx = Math.min(kx, cols - c0);
        const cx = gx0 + (c0 + nx / 2) * uw, cy = gyB - (r + ny / 2) * uh;
        let cover = 1;
        if (mask) {
          if (nx * ny === 1) cover = inside(cx, cy) ? 1 : 0;
          else {
            let hit = 0;
            for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++)
              if (inside(gx0 + (c0 + nx * (i + 0.5) / 4) * uw, gyB - (r + ny * (j + 0.5) / 4) * uh)) hit++;
            cover = hit / 16;
          }
        }
        if (cover < 0.4) continue;
        let n = Math.max(1, Math.round(nx * ny * cover));
        if (n > left) n = left;
        left -= n;
        const u = this.mkUnit(nx, ny, n);
        u.home = { x: cx, y: cy };
        made++;
      }
    }
    if (!made) { const u = this.mkUnit(1, 1, 1); u.home = { x: 0, y: -uh / 2 }; }
    this.chunked = kx * ky > 1;
    this.unitFlip = false;
    this.bigU.home = { x: 0, y: -bh / 2 };
    const H = Math.max(bh, uh);
    this.frameAll = sideFrame(Math.min(-bw / 2, -uw / 2), Math.max(bw / 2, uw / 2), H);
    const f = this.units[0].home;
    this.frameStart = { x0: f.x - uw * 2.6, x1: f.x + uw * 2.6, y0: f.y - uh * 2, y1: f.y + uh * 1.2 };
    this.startFocus = { x: f.x, y: f.y };
  }

  // ------------------------------------------------------------
  *main() {
    yield* this.intro();
    yield* this.build();
    yield* this.hold();
    yield* this.real();
  }

  frame(r, o) { this.cam.frame(r, o); }

  *intro() {
    const B = this.bigU, cam = this.cam;
    this.state = 'intro';
    this.frame(this.frameStart, { snap: !this.opts.soft, speed: 5 });
    if (B) {
      B.x = B.home.x; B.y = B.home.y;
      if (this.mode === 'a') { B.e = this.hoverE * 2.2; B.alpha = 1; }
      const drop = Math.max(this.frameStart.y1 - this.frameStart.y0, this.bh * 0.3);
      B.y = B.home.y - drop * 1.3;
      this.tw.to(B, { y: B.home.y }, 0.45, ease.in2);
      if (this.mode === 'a') this.tw.to(B, { e: 0 }, 0.45, ease.in2);
      yield 0.45;
      sfx.thud(1);
      cam.shake(7);
      B.q = 0.14;
      this.fx.dust(B.x, this.mode === 'a' ? B.fz * FZ : 0, Math.min(this.bw * 0.08, (this.frameStart.x1 - this.frameStart.x0) * 0.06), 8, { spread: this.mode === 'a' ? 6 : 8 });
      yield 0.35;
      if (this.mode === 'v') this.tw.to(B, { alpha: this.cont ? 0.5 : 0.28 }, 0.4);
      if (this.mode === 'a') {
        sfx.slideUp();
        this.tw.to(B, { e: this.hoverE, alpha: 0.6 }, 0.6, ease.out3);
        yield 0.5;
      }
      if (this.mode === 'w' && this.plank) { this.plank.a = 0; this.tw.to(this.plank, { a: 1 }, 0.3); sfx.sparkle(); }
    } else yield 0.2;
  }

  setShown(s) {
    let newest = null;
    for (const u of this.units) {
      const v = clamp(Math.floor(s - u.a0 + 1e-6), 0, u.n);
      if (v > u.shown && u.single) { u.pop = 0; newest = u; }
      if (v > u.shown) newest = u;
      u.shown = v;
    }
    this.shownD = s;
    return newest;
  }

  *build() {
    const { D, N, cam } = this;
    this.state = 'build';
    const m = Math.min(D, 6);
    let shown = 0;
    // はじめの いくつかは ひとつずつ
    let gap = 0.44;
    for (let i = 0; i < m; i++) {
      shown = i + 1;
      const u = this.setShown(shown);
      this.count = D <= m && i === m - 1 ? N : Math.min(N, shown);
      sfx.count(i, Math.min(D, 15));
      this.popFx(u);
      this.g.ui.bumpCount();
      this.followBuild(shown);
      yield gap;
      gap = Math.max(0.2, gap * 0.86);
      if (this.skipBuild) break;
    }
    // そのあとは どんどん はやく
    if (D > m || N > D) {
      const T2 = clamp(0.72 * Math.log2(Math.max(1, D / m)), 0.3, 4.2) + clamp(0.3 * Math.log10(Math.max(1, N / D)), 0, 1.3);
      let t = 0, lastTick = 0, ticks = 0;
      const nTicks = Math.max(8, Math.round(T2 * 14));
      while (t < T2) {
        yield;
        t += this.dt * (this.skipBuild ? 6 : 1);
        const p = Math.min(1, t / T2);
        const pe = p * p * (3 - 2 * p) * 0.35 + p * 0.65;
        const s = Math.min(D, m * Math.pow(D / m, pe));
        const u = this.setShown(s);
        this.count = Math.min(N, Math.round(m * Math.pow(N / m, pe)));
        if (t - lastTick > Math.max(0.05, 0.16 - p * 0.14)) {
          lastTick = t; ticks++;
          sfx.count(Math.min(nTicks - 1, ticks), nTicks);
          this.g.ui.bumpCount();
          if (u && u.single) this.popFx(u);
        }
        this.followBuild(s);
      }
    }
    this.setShown(D);
    this.count = N;
    this.frame(this.frameAll, { speed: 4 });
  }

  popFx(u) {
    if (!u) return;
    const p = this.unitPos(u, Math.max(0, u.shown - 1));
    this.fx.sparkle(p.x, p.y, this.uh * 0.5, 3, { speed: 0.8 });
  }

  // かたまりの なかの i ばんめの いち
  unitPos(u, i) {
    if (u.floor) {
      const c0 = i % u.kx, r = Math.floor(i / u.kx);
      return { x: u.home.x - u.w / 2 + (c0 + 0.5) * u.cw, y: (u.home.fz - u.kz * u.cd / 2 + (r + 0.5) * u.cd) * FZ - this.uh * 0.5 };
    }
    let c0 = i % u.kx; const r = Math.floor(i / u.kx);
    if (u.rtl) c0 = u.kx - 1 - c0;
    return { x: u.home.x - u.w / 2 + (c0 + 0.5) * u.cw, y: u.home.y + u.h / 2 - (r + 0.5) * u.ch };
  }

  followBuild(s) {
    // いま みえている ぶぶんを うつす
    const D = this.D, fa = this.frameAll, fs = this.frameStart;
    let x0 = fs.x0, x1 = fs.x1, y0 = fs.y0, y1 = fs.y1;
    for (const u of this.units) {
      if (u.shown <= 0) break;
      const p = this.unitPos(u, u.shown - 1);
      const mx = this.uw * 1.6, my = this.uh * 1.3;
      if (p.x - mx < x0) x0 = p.x - mx; if (p.x + mx > x1) x1 = p.x + mx;
      if (p.y - my < y0) y0 = p.y - my; if (p.y + my > y1) y1 = p.y + my;
    }
    const k = Math.pow(clamp(s / D, 0, 1), 1.5);
    const w = x1 - x0, h = y1 - y0;
    const px = w * 0.12, py = h * 0.12;
    let r = { x0: x0 - px, x1: x1 + px, y0: y0 - py, y1: y1 + py * 0.6 };
    r = { x0: lerp(r.x0, fa.x0, k), x1: lerp(r.x1, fa.x1, k), y0: lerp(r.y0, fa.y0, k), y1: lerp(r.y1, fa.y1, k) };
    this.frame(r, { speed: 3.2 });
  }

  *hold() {
    this.state = 'hold';
    this.wantReal = false;
    this.holdT = 0;
    this.magic = 1;
    sfx.fanfare();
    this.g.ui.bumpCount(1.6);
    this.frame(this.frameAll, { speed: 3 });
    if (this.bigU && this.mode !== 'v') this.bigU.expr = 'happy';
    for (const u of this.units) u.expr = 'happy';
    this.sayResult();
    const fa = this.frameAll;
    this.fx.sparkle((fa.x0 + fa.x1) / 2, (fa.y0 + fa.y1) / 2, (fa.y1 - fa.y0) * 0.035, 26, { spreadX: (fa.x1 - fa.x0) * 0.8, spreadY: (fa.y1 - fa.y0) * 0.8, speed: 0.4 });
    const dur = this.holdDur * (this.realN ? 1.5 : 1);
    while (!this.wantReal) {
      yield;
      this.holdT += this.dt;
      if (this.holdT > dur) break;
    }
  }

  sayResult() {
    if (this.opts.quiet) return;
    const { big, unit, N } = this;
    const asp = { h: 'たかさ', w: 'ながさ', a: 'ひろさ', v: 'おおきさ' }[this.mode];
    if (this.twin) { say(`${unit.name}が、${N}${unit.counter}`); return; }
    const num = N < 1e8 ? `${N}${unit.counter}` : 'かぞえきれないくらい たくさん';
    if (N === 1) say(`${big.name}と、${unit.name}は、おなじくらい`);
    else say(`${big.name}の ${asp}は、${unit.name}、${num}ぶん`);
  }

  // ほしを タップ（または じかんぎれ）
  toggleMagic() {
    if (this.state === 'hold' || this.state === 'build' || this.state === 'intro') {
      if (this.state !== 'hold') this.skipBuild = true;
      this.wantReal = true;
    } else if (this.state === 'real' || this.state === 'settled') {
      this.co.clear();
      this.co.run(function* () {
        yield* this.rewind();
        yield* this.hold();
        yield* this.real();
      }.call(this));
    }
  }

  // ------------------------------------------------------------
  update(dt) {
    this.dt = dt;
    this.t += dt;
    this.tw.update(dt);
    this.co.update(dt);
    if (this.tick) this.tick(dt);
    if (this.phys) {
      this.phys.step(dt);
      this.physPost && this.physPost(dt);
    }
    for (const w of this.waters) w.update(dt);
    // ぷにっと ばね
    const all = this.units;
    for (let i = 0; i < all.length; i++) {
      const u = all[i];
      if (u.pop < 1) u.pop = Math.min(1, u.pop + dt / 0.24);
      if (u.q !== 0 || u.qv !== 0) {
        u.qv += (-u.q * 180 - u.qv * 9) * dt;
        u.q += u.qv * dt;
        if (u.q > 0.45) { u.q = 0.45; if (u.qv > 0) u.qv = 0; } else if (u.q < -0.35) { u.q = -0.35; if (u.qv < 0) u.qv = 0; }
        if (Math.abs(u.q) < 0.002 && Math.abs(u.qv) < 0.02) { u.q = 0; u.qv = 0; }
      }
    }
    const B = this.bigU;
    if (B && (B.q !== 0 || B.qv !== 0)) {
      B.qv += (-B.q * 120 - B.qv * 8) * dt;
      B.q += B.qv * dt;
      if (B.q > 0.16) { B.q = 0.16; if (B.qv > 0) B.qv = 0; } else if (B.q < -0.14) { B.q = -0.14; if (B.qv < 0) B.qv = 0; }
      if (Math.abs(B.q) < 0.002 && Math.abs(B.qv) < 0.02) { B.q = 0; B.qv = 0; }
    }
    for (const e of this.extras) e.update && e.update(dt);
    this.updateLens(dt);
    // まほうの きらきら
    if (this.magic > 0.5 && (this.state === 'hold' || this.state === 'build') && this.shownD > 0) {
      this.sparkT = (this.sparkT || 0) + dt;
      if (this.sparkT > 0.09) {
        this.sparkT = 0;
        const u = this.units[Math.floor(Math.random() * this.units.length)];
        if (u && u.shown > 0) {
          const p = this.unitPos(u, Math.floor(Math.random() * u.shown));
          const sz = Math.max(this.uh * 0.35, 5 / this.cam.z);
          this.fx.sparkle(p.x, p.y, sz, 1, { spreadX: this.uw, spreadY: this.uh, speed: 0.3 });
        }
      }
    }
  }

  // ------------------------------------------------------------
  // かく
  // ------------------------------------------------------------
  draw(c) {
    const cam = this.cam, B = this.bigU, m = this.mode;
    if (m === 'a') return this.drawFloor(c);
    // かげ
    if (B && B.mode !== 'gone') this.drawShadow(c, B.x, B.w * 0.5, 0);
    // おおきい もの（うしろ）
    if (B && m !== 'v') this.drawUnit(c, B);
    if (B && m === 'v') {
      this.drawUnit(c, B);
      this.drawBackLayers(c);
    }
    for (const w of this.waters) if (w.behind) w.draw(c, cam);
    this.fx.draw(c, cam, -1);
    if (this.plank && this.plank.a > 0.01) this.drawPlank(c);
    const us = this.units;
    if (m === 'v' && this.chunked && this.magic > 0.5 && this.state !== 'real') this.drawMaskedChunks(c);
    else for (let i = 0; i < us.length; i++) this.drawUnit(c, us[i]);
    for (const e of this.extras) e.draw && e.draw(c, cam);
    this.drawDrops(c);
    for (const w of this.waters) if (!w.behind) w.draw(c, cam);
    if (B && m === 'v' && this.cont && B.alpha < 1) {
      // いれものの てまえの かべを うすく かさねる
      c.save(); c.globalAlpha = 0.25;
      this.drawUnit(c, B, true);
      c.restore();
    }
  }

  // ---- むしめがね：ちいさすぎて みえない ときに おおきく うつす ----
  lensFocus() {
    const us = this.units;
    if (!us.length) return null;
    return this.mode === 'v' ? us[us.length >> 1] : us[Math.min(us.length - 1, Math.floor(us.length * 0.3))];
  }
  updateLens(dt) {
    const z = this.cam.z, st = this.state;
    const pmax = Math.max(this.uw, this.uh) * z, pmin = Math.min(this.uw, this.uh) * z;
    const u = this.lensFocus();
    let want = 0;
    if (u && u.shown > 0 && u.mode === 'home' && !this.phys && (st === 'build' || st === 'hold' || (st === 'real' && this.mode !== 'a'))) {
      const k = this.lensOn ? 1.6 : 1;
      want = (pmax < 20 * k || pmin < 9 * k) ? 1 : 0;
    }
    this.lensOn = want;
    this.lensA = (this.lensA || 0) + (want - (this.lensA || 0)) * (1 - Math.exp(-dt * 10));
  }
  drawLens(c) {
    const a = this.lensA || 0;
    if (a < 0.03) return;
    const u = this.lensFocus();
    if (!u) return;
    const cam = this.cam, s = cam.safe;
    const R0 = Math.min(104, cam.vh * 0.14), R = R0 * (a > 0.97 ? 1 : ease.outBack(clamp(a, 0, 1)));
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
    const P = this.lensP || (this.lensP = { x: tx, y: ty });
    if (a < 0.15) { P.x = tx; P.y = ty; } else { P.x += (tx - P.x) * 0.12; P.y += (ty - P.y) * 0.12; }
    const lx = P.x, ly = P.y;
    const zl = Math.min(R0 * 1.15 / Math.max(this.uw, this.uh), 62 / Math.min(this.uw, this.uh));
    c.save();
    // どこを みているか（しっぽ）
    const ang = Math.atan2(fys - ly, fxs - lx), dist = Math.hypot(fxs - lx, fys - ly);
    if (dist > R * 1.05) {
      c.globalAlpha = 0.85 * a;
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.moveTo(fxs, fys);
      c.lineTo(lx + Math.cos(ang + 0.5) * R, ly + Math.sin(ang + 0.5) * R);
      c.lineTo(lx + Math.cos(ang - 0.5) * R, ly + Math.sin(ang - 0.5) * R);
      c.closePath(); c.fill();
      c.globalAlpha = a;
    }
    // え（もちて）
    const ha = this.mode === 'w' ? -0.9 : (lx < fxs ? 2.4 : 0.75);
    c.lineCap = 'round';
    c.strokeStyle = '#5a3d2b'; c.lineWidth = 22;
    c.beginPath(); c.moveTo(lx + Math.cos(ha) * R, ly + Math.sin(ha) * R); c.lineTo(lx + Math.cos(ha) * (R + 44), ly + Math.sin(ha) * (R + 44)); c.stroke();
    c.strokeStyle = '#ff9ec4'; c.lineWidth = 14;
    c.beginPath(); c.moveTo(lx + Math.cos(ha) * (R + 6), ly + Math.sin(ha) * (R + 6)); c.lineTo(lx + Math.cos(ha) * (R + 44), ly + Math.sin(ha) * (R + 44)); c.stroke();
    // なかみ
    c.save();
    c.beginPath(); c.arc(lx, ly, R, 0, TAU); c.clip();
    c.fillStyle = '#e4f6ff'; c.fillRect(lx - R, ly - R, R * 2, R * 2);
    const sv = { x: cam.x, y: cam.y, z: cam.z, ox: cam.ox, oy: cam.oy };
    cam.x = hx; cam.y = hy; cam.z = zl * (R / R0); cam.ox = lx - cam.vw / 2; cam.oy = ly - cam.vh / 2;
    const gy = floor ? ly - R : cam.sy(0);
    if (gy < ly + R) { c.fillStyle = '#a9e38c'; c.fillRect(lx - R, gy, R * 2, ly + R - gy); }
    this.inLens = true;
    try {
      if (floor) {
        // ゆかに ならんだ なかまを すこし すきまを あけて みせる
        const it = this.unit, k = Math.min(R0 * 0.62 / it.ah, R0 * 0.62 / it.aw) * (R / R0);
        const w = it.aw * k, h = it.ah * k, px = w * 1.04, py = Math.max(h * 0.82, R0 * 0.3);
        for (let r = -3; r <= 3; r++) for (let q = -3; q <= 3; q++) {
          const x = lx + (q + (r & 1 ? 0.5 : 0)) * px, y = ly + r * py + h * 0.1;
          if (Math.hypot(x - lx, y - ly) > R + Math.max(w, h)) continue;
          const bob = Math.sin(this.t * 3 + q * 1.7 + r * 2.3) * h * 0.02;
          drawItemAt(c, it, u.expr, this.vk, x, y + bob, w, h, 0, this.unitFlip, 1);
        }
      } else this.draw(c);
    } finally { this.inLens = false; Object.assign(cam, sv); }
    c.restore();
    // ふち
    c.strokeStyle = '#5a3d2b'; c.lineWidth = 13;
    c.beginPath(); c.arc(lx, ly, R, 0, TAU); c.stroke();
    c.strokeStyle = '#fff7d6'; c.lineWidth = 7;
    c.beginPath(); c.arc(lx, ly, R, 0, TAU); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 5;
    c.beginPath(); c.arc(lx, ly, R - 14, Math.PI * 1.08, Math.PI * 1.42); c.stroke();
    c.restore();
  }

  drawShadow(c, x, rw, y) {
    const cam = this.cam;
    const sx = cam.sx(x), sy = cam.sy(y), w = rw * cam.z;
    if (w < 3) return;
    c.save();
    c.globalAlpha = 0.16 * this.shadow;
    c.fillStyle = '#2b5a1e';
    c.beginPath(); c.ellipse(sx, sy + Math.min(w * 0.05, 6), w * 1.02, Math.max(2, Math.min(w * 0.12, 26)), 0, 0, TAU); c.fill();
    c.restore();
  }

  drawPlank(c) {
    const cam = this.cam, p = this.plank;
    const x0 = cam.sx(p.x0), x1 = cam.sx(p.x1), y = cam.sy(p.y);
    const th = clamp(this.uh * 0.12 * cam.z, 3, 12);
    c.save();
    c.globalAlpha = p.a * 0.9;
    const g = c.createLinearGradient(x0, 0, x1, 0);
    const cols = ['#ff9ec4', '#ffd166', '#a8f0a0', '#8fd3ff', '#c9a8ff'];
    const off = (this.t * 0.25) % 1;
    for (let i = 0; i <= 10; i++) g.addColorStop(i / 10, cols[(i + Math.floor(off * 5)) % 5]);
    c.fillStyle = g;
    c.strokeStyle = '#ffffff'; c.lineWidth = 2;
    roundRect(c, x0 - 4, y - th * 0.15, x1 - x0 + 8, th, th / 2);
    c.fill(); c.stroke();
    c.restore();
  }

  drawDrops(c) {
    const cam = this.cam, ds = this.drops;
    if (!ds.length) return;
    c.save();
    for (let i = 0; i < ds.length; i++) {
      const d = ds[i];
      const x = cam.sx(d.x), y = cam.sy(d.y), r = Math.max(1.5, d.r * cam.z);
      c.globalAlpha = 0.9;
      c.fillStyle = d.col;
      c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
      if (r > 5) {
        c.globalAlpha = 0.7; c.fillStyle = '#ffffff';
        c.beginPath(); c.arc(x - r * 0.3, y - r * 0.35, r * 0.25, 0, TAU); c.fill();
      }
    }
    c.restore();
  }

  drawBackLayers(c) {
    // おくゆきが あることを しめす うすい かさなり
    const L = Math.min(3, Math.ceil(this.layers) - 1);
    if (L <= 0 || this.magic < 0.5 || this.state === 'real') return;
    const cam = this.cam, us = this.units;
    const cell = Math.min(this.uw, this.uh) * cam.z;
    if (this.chunked || cell < 5) return;
    c.save();
    for (let j = L; j >= 1; j--) {
      c.globalAlpha = 0.42;
      const ox = this.uw * 0.22 * j * cam.z, oy = -this.uh * 0.2 * j * cam.z;
      c.translate(ox, oy);
      for (let i = 0; i < us.length; i++) if (us[i].shown > 0 && us[i].mode === 'home') this.drawUnit(c, us[i]);
      c.translate(-ox, -oy);
    }
    c.restore();
  }

  drawMaskedChunks(c) {
    // かたまりを ぬってから、シルエットで くりぬく
    const cam = this.cam, g = this.g;
    const oc = g.scratch(), o = oc.getContext('2d');
    o.save();
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.clearRect(0, 0, oc.width, oc.height);
    o.scale(g.dpr, g.dpr);
    for (const u of this.units) this.drawUnit(o, u);
    const B = this.bigU;
    if (!this.cont && !this.inLens) {
      o.globalCompositeOperation = 'destination-in';
      drawItemAt(o, B.item, 'none', '', cam.sx(B.x), cam.sy(B.y), B.w * cam.z, B.h * cam.z, 0, B.flip, 1);
    }
    o.restore();
    c.drawImage(oc, 0, 0, cam.vw, cam.vh);
  }

  drawUnit(c, u, force) {
    if (u.mode === 'gone' || u.alpha <= 0.01 || (u.shown <= 0 && !force)) return;
    const cam = this.cam, z = cam.z;
    const cx = cam.sx(u.x), cy = cam.sy(u.y);
    const W = u.w * z, H = u.h * z;
    const R = Math.max(W, H) * 0.75 + 20;
    if (cx < -R || cx > cam.vw + R || cy < -R || cy > cam.vh + R) return;
    let sx = u.sx, sy = u.sy;
    if (u.q) { sy *= 1 - u.q; sx *= 1 + u.q * 0.7; }
    const item = u.item;
    if (u.kx * u.ky === 1) {
      const p = u.pop < 1 ? ease.outBack(u.pop) : 1;
      const w = W * sx * p, h = H * sy * p;
      if (w < 2.2 && h < 2.2) {
        c.globalAlpha = u.alpha; c.fillStyle = avgColor(item, u.vk).css;
        c.fillRect(cx - 1.1, cy - 1.1, 2.2, 2.2); c.globalAlpha = 1;
        return;
      }
      // ぷにっと つぶれる ときは あしもとを うごかさない
      const off = u.mode === 'phys' ? 0 : (H * u.sy * p * u.q) / 2;
      let al = u.alpha;
      if (u === this.bigU && this.mode !== 'v') {
        // ものすごく ちかづいた ときは うすく（ふちの せんが かべに ならない ように）
        const k = Math.max(w / cam.vw, h / cam.vh);
        if (k > 7) al *= clamp(1 - (k - 7) / 16, 0.22, 1);
      }
      if (u.clipY != null) {
        // みずに つかって いる ぶぶんは かくす
        c.save(); c.beginPath(); c.rect(cx - w * 2, cy - h * 2, w * 4, cam.sy(u.clipY) - (cy - h * 2)); c.clip();
        drawItemAt(c, item, u.expr, u.vk, cx, cy, w, h, u.rot, u.flip, al);
        c.restore();
        return;
      }
      drawItemAt(c, item, u.expr, u.vk, cx - Math.sin(u.rot) * off, cy + Math.cos(u.rot) * off, w, h, u.rot, u.flip, al);
      return;
    }
    const shown = u.shown;
    const cw = u.cw * z * sx, ch = u.ch * z * sy;
    const kx = u.kx, ky = u.ky;
    const fullRows = Math.min(ky, Math.floor(shown / kx)), rem = fullRows < ky ? shown - fullRows * kx : 0;
    c.save();
    c.translate(cx, cy);
    if (u.rot) c.rotate(u.rot);
    if (u.alpha < 1) c.globalAlpha *= u.alpha;
    const x0 = -kx * cw / 2, yB = H / 2;
    const small = Math.min(cw, ch);
    if (small < 2.4) {
      c.fillStyle = avgColor(item, u.vk).css;
      const mw = Math.max(kx * cw, 1.6);
      if (fullRows) c.fillRect(-mw / 2, yB - fullRows * ch, mw, Math.max(fullRows * ch, 1.6));
      if (rem) c.fillRect(u.rtl ? -x0 - rem * cw : x0, yB - (fullRows + 1) * ch, Math.max(rem * cw, 1.6), Math.max(ch, 1.6));
    } else if (small < 30 || u.rot || kx * ky > 600) {
      if (u.flip) c.scale(-1, 1);
      if (fullRows) fillTiles(c, item, u.expr, u.vk, x0, yB - fullRows * ch, kx, fullRows, cw, ch);
      if (rem) fillTiles(c, item, u.expr, u.vk, (u.rtl !== u.flip) ? -x0 - rem * cw : x0, yB - (fullRows + 1) * ch, rem, 1, cw, ch);
    } else {
      // ひとつずつ（みえる ぶんだけ）
      const r0 = clamp(Math.floor((cy + yB - cam.vh - ch) / ch), 0, ky), r1 = clamp(Math.ceil((cy + yB + ch) / ch), 0, ky);
      const c0 = clamp(Math.floor((-cx - x0 - cw) / cw), 0, kx), c1 = clamp(Math.ceil((cam.vw - cx - x0 + cw) / cw), 0, kx);
      for (let r = r0; r < r1; r++) {
        for (let q = c0; q < c1; q++) {
          const col = u.rtl ? kx - 1 - q : q;
          const i = r * kx + col;
          if (i >= shown) continue;
          const ex = i === 0 && u.expr0 ? u.expr0 : u.expr;
          drawItemAt(c, item, ex, u.vk, x0 + (q + 0.5) * cw, yB - (r + 0.5) * ch, cw, ch, 0, u.flip, 1);
        }
      }
    }
    c.restore();
  }

  // ---- ゆか（ひろさ モード）----
  drawFloor(c) {
    const cam = this.cam, B = this.bigU, z = cam.z;
    // あしもとの かたち（かげ）
    if (B) {
      const W = this.bw, D = this.bd;
      const x = cam.sx(0), y0 = cam.sy(0), y1 = cam.sy(D * FZ);
      c.save();
      const lift = clamp(B.e / this.hoverE, 0, 1);
      c.globalAlpha = 0.5 - lift * 0.22;
      c.fillStyle = '#3f7d2c';
      c.beginPath();
      if (this.ell) c.ellipse(x, (y0 + y1) / 2, W / 2 * z, (y1 - y0) / 2, 0, 0, TAU);
      else roundRect(c, x - W / 2 * z, y0, W * z, y1 - y0, Math.min(12, W * z * 0.05));
      c.fill();
      if (this.magic > 0.5) {
        c.globalAlpha = 0.9; c.strokeStyle = '#ffffff'; c.lineWidth = 2.5;
        // とても おおきく うつって いる ときは てんせんに しない（てんせんの けいさんが おもい ため）
        if (W * z < cam.vw * 3) { c.setLineDash([8, 7]); c.lineDashOffset = -this.t * 14; }
        c.stroke();
      }
      c.restore();
    }
    for (const w of this.waters) w.drawFlat && w.drawFlat(c, cam);
    this.fx.draw(c, cam, -1);
    const us = this.units;
    // おくから てまえへ
    const landed = B && B.e < this.uh * 0.5 && B.mode !== 'gone';
    let bigDrawn = !B || B.mode === 'gone';
    const bz = B ? B.fz : 0;
    for (let i = 0; i < us.length; i++) {
      const u = us[i];
      if (!bigDrawn && landed && u.fz > bz) { this.drawFloorBig(c); bigDrawn = true; }
      this.drawFloorUnit(c, u);
    }
    for (const e of this.extras) e.draw && e.draw(c, cam);
    if (!bigDrawn) this.drawFloorBig(c);
  }

  drawFloorBig(c) {
    const cam = this.cam, B = this.bigU;
    const base = B.fz * FZ - B.e;
    let sy = B.sy, sx = B.sx;
    if (B.q) { sy *= 1 - B.q; sx *= 1 + B.q * 0.7; }
    const h = B.h * cam.z * sy, w = B.w * cam.z * sx;
    B.y = base - B.h / 2;
    drawItemAt(c, B.item, B.expr, '', cam.sx(B.x), cam.sy(base) - h / 2, w, h, B.rot, B.flip, B.alpha);
  }

  drawFloorUnit(c, u) {
    if (u.mode === 'gone' || u.alpha <= 0.01 || u.shown <= 0) return;
    const cam = this.cam, z = cam.z, item = u.item;
    const cw = u.cw * z, pitch = u.cd * FZ * z, sh = u.ch * z;
    let sy = u.sy, sx = u.sx;
    if (u.q) { sy *= 1 - u.q; sx *= 1 + u.q * 0.7; }
    if (u.kx * u.kz === 1) {
      const base = cam.sy(u.fz * FZ - u.e);
      const cx = cam.sx(u.x);
      if (cx < -cw || cx > cam.vw + cw || base < -sh || base > cam.vh + sh * 2) return;
      u.y = u.fz * FZ - u.e - u.ch / 2;
      const p = u.pop < 1 ? ease.outBack(u.pop) : 1;
      const w = cw * sx * p, h = sh * sy * p;
      if (u.e > 0.01) {
        c.save(); c.globalAlpha = 0.18; c.fillStyle = '#2b5a1e';
        c.beginPath(); c.ellipse(cx, cam.sy(u.fz * FZ), cw * 0.45, Math.max(1.5, cw * 0.14), 0, 0, TAU); c.fill(); c.restore();
      }
      if (w < 2.2 && h < 2.2) { c.fillStyle = avgColor(item, u.vk).css; c.fillRect(cx - 1, base - 2, 2.2, 2.2); return; }
      drawItemAt(c, item, u.expr, u.vk, cx, base - h / 2 + (u.rot ? 0 : 0), w, h, u.rot, u.flip, u.alpha);
      return;
    }
    const kx = u.kx, kz = u.kz;
    const X0 = cam.sx(u.x - u.w / 2), Y0 = cam.sy((u.fz - kz * u.cd / 2) * FZ - u.e);
    const Wd = kx * cw, Hd = kz * pitch;
    if (X0 > cam.vw + 10 || X0 + Wd < -10 || Y0 - sh > cam.vh + 10 || Y0 + Hd < -10) return;
    u.y = u.fz * FZ - u.e - u.ch / 2;
    const cells = kx * kz;
    const shown = Math.min(cells, Math.round(u.shown / u.n * cells));
    const fullRows = Math.min(kz, Math.floor(shown / kx)), rem = fullRows < kz ? shown - fullRows * kx : 0;
    c.save();
    if (u.alpha < 1) c.globalAlpha *= u.alpha;
    if (pitch < 3.2 || cw < 2.6) {
      c.fillStyle = avgColor(item, u.vk).css;
      const top = Math.min(sh * 0.6, 6);
      if (fullRows) c.fillRect(X0, Y0 - top, Wd + 0.6, fullRows * pitch + top + 0.6);
      if (rem) c.fillRect(X0, Y0 + fullRows * pitch - top, rem * cw, pitch + top);
    } else if (cw < 64 || pitch < 12) {
      const r0 = clamp(Math.floor((-Y0) / pitch) - 1, 0, kz), r1 = clamp(Math.ceil((cam.vh + sh - Y0) / pitch), 0, kz);
      for (let r = r0; r < r1; r++) {
        const n = r < fullRows ? kx : (r === fullRows ? rem : 0);
        if (!n) break;
        fillTiles(c, item, u.expr, u.vk, X0, Y0 + (r + 0.75) * pitch - sh, n, 1, cw, sh);
      }
    } else {
      const r0 = clamp(Math.floor((-Y0) / pitch) - 1, 0, kz), r1 = clamp(Math.ceil((cam.vh + sh - Y0) / pitch), 0, kz);
      const c0 = clamp(Math.floor(-X0 / cw) - 1, 0, kx), c1 = clamp(Math.ceil((cam.vw - X0) / cw) + 1, 0, kx);
      for (let r = r0; r < r1; r++) for (let q = c0; q < c1; q++) {
        if (r * kx + q >= shown) break;
        drawItemAt(c, item, u.expr, u.vk, X0 + (q + 0.5) * cw, Y0 + (r + 0.75) * pitch - sh / 2, cw, sh, 0, u.flip, 1);
      }
    }
    c.restore();
  }

  dispose() {
    this.co.clear(); this.tw.clear();
    if (this.phys) { this.phys.dispose(); this.phys = null; }
    this.drops.length = 0; this.waters.length = 0; this.extras.length = 0;
    this.disposed = true;
  }
}

function B0(B, bw) { return B ? B.home.x - bw / 2 : 0; }
function B1(B, bw) { return B ? B.home.x + bw / 2 : 0; }

// よこから みた ばめんの わく（じめんの したも すこし みせる）
export function sideFrame(x0, x1, H) {
  const w = x1 - x0;
  return { x0: x0 - w * 0.07, x1: x1 + w * 0.07, y0: -H * 1.06, y1: H * 0.13 };
}

export function roundRect(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y);
  c.lineTo(x + w - r, y); c.arcTo(x + w, y, x + w, y + r, r);
  c.lineTo(x + w, y + h - r); c.arcTo(x + w, y + h, x + w - r, y + h, r);
  c.lineTo(x + r, y + h); c.arcTo(x, y + h, x, y + h - r, r);
  c.lineTo(x, y + r); c.arcTo(x, y, x + r, y, r);
  c.closePath();
}
