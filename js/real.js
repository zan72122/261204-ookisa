// 「げんじつ」パート：まほうが きれた あとに おこる こと
import { Show, Unit, FZ } from './show.js';
import { Phys, Water, CAT } from './phys.js';
import { clamp, lerp, ease, TAU, wrapAngle } from './util.js';
import { sfx } from './audio.js';
import { getMask } from './sprites.js';
import './real_floor.js';

const P = Show.prototype;

// ざいしつ の なかま わけ
export function matClass(it) {
  if (it.mat === 'liquid') return 'liquid';
  if (it.mat === 'floaty') return 'floaty';
  if (it.mat === 'melty') return 'melty';
  if (it.mat === 'soft') return 'soft';
  if (it.mat === 'round') return 'round';
  if (it.mat === 'living') {
    if (it.tr.swarm) return 'swarm';
    if (it.kind === 'person') return 'person';
    return it.tr.heavy ? 'heavyAnimal' : 'animal';
  }
  if (it.kind === 'vehicle') return 'vehicle';
  if (it.kind === 'building' || it.kind === 'nature') return 'building';
  return 'rigid';
}
const LIVING = { person: 1, animal: 1, heavyAnimal: 1, swarm: 1 };

const MP = {
  person: { friction: 0.7, restitution: 0.12, density: 0.001 },
  animal: { friction: 0.6, restitution: 0.2, density: 0.001 },
  heavyAnimal: { friction: 0.8, restitution: 0.03, density: 0.003 },
  swarm: { friction: 0.5, restitution: 0.1, density: 0.001 },
  round: { friction: 0.1, restitution: 0.6, density: 0.001, circle: true, frictionAir: 0.003, frictionStatic: 0.1 },
  soft: { friction: 0.95, restitution: 0.0, density: 0.0007, chamfer: 0.2 },
  liquid: { friction: 0.3, restitution: 0, density: 0.001 },
  floaty: { friction: 0.2, restitution: 0.5, density: 0.0002, frictionAir: 0.045, lift: 1.7, windy: 1 },
  melty: { friction: 0.9, restitution: 0, density: 0.001 },
  vehicle: { friction: 0.5, restitution: 0.08, density: 0.003, chamfer: 0.1 },
  building: { friction: 0.8, restitution: 0.02, density: 0.004 },
  rigid: { friction: 0.75, restitution: 0.06, density: 0.0015 },
};

// ------------------------------------------------------------
// ぜんたいの ながれ
// ------------------------------------------------------------
P.real = function* () {
  this.state = 'real';
  this.realN++;
  this.magic = 0;
  const mc = this.mc = matClass(this.unit);
  const fa = this.frameAll;
  sfx.magicOff();
  // きらきらが ぱらぱら おちる
  this.fx.sparkle((fa.x0 + fa.x1) / 2, (fa.y0 + fa.y1) / 2, (fa.y1 - fa.y0) * 0.03, 34,
    { spreadX: (fa.x1 - fa.x0) * 0.8, spreadY: (fa.y1 - fa.y0) * 0.7, speed: 0.2, g: (fa.y1 - fa.y0) * 1.5 });
  for (const u of this.units) { u.ry = u.home.y; u.vx0 = 0; if (u.shown > 0) u.expr = 'wow'; }
  if (this.bigU) this.bigU.expr = 'wow';
  yield 0.4;
  if (this.mode === 'a') yield* this.realFloor();
  else yield* this.realSide();
  this.state = 'settled';
  this.settledAt = this.g.t;
};

P.realSide = function* () {
  const mc = this.mc, B = this.bigU;
  // おなじくらいの おおきさ → なかよし エンド
  if (!this.twin && this.D === 1 && !({ liquid: 1, floaty: 1, melty: 1 })[mc]) {
    yield* this.endFriends();
    return;
  }
  yield* this.tension(mc);
  this.makePhys();
  this.release(mc);
  if (B) { B.expr = 'wow'; B.qv += 1.2; this.fx.emote(B, 'bang', { life: 0.9 }); }
  yield* this.waitCalm(mc);
  yield* this.aftermath(mc);
};

// ------------------------------------------------------------
// なかよし エンド（1こ ぶん）
// ------------------------------------------------------------
P.endFriends = function* () {
  const u = this.units[0], B = this.bigU;
  if (this.plank) this.tw.to(this.plank, { a: 0 }, 0.3);
  if (this.mode === 'v') this.tw.to(B, { alpha: 1 }, 0.3);
  if (this.mode !== 'h') {
    // となりに おりる
    const gx = B.x - (B.w / 2 + u.w * 0.8) * this.dir;
    yield* hopTo(this, u, gx, -u.h / 2, 0.5, u.h * 0.8);
    sfx.thud(0.4);
  }
  u.expr = 'happy'; B.expr = 'happy';
  for (let i = 0; i < 3; i++) {
    u.qv += 2.2; B.qv += 1.2;
    sfx.bounce();
    this.fx.emote(i % 2 ? B : u, 'note', { life: 1.2 });
    yield 0.45;
  }
  this.fx.emote(u, 'heart', { life: 1.6 }); this.fx.emote(B, 'heart', { life: 1.6 });
  sfx.chime();
  u.expr = 'laugh'; B.expr = 'laugh';
  yield 1.2;
};

// ------------------------------------------------------------
// きんちょう（まほうが きれて、くずれる までの あいだ）
// ------------------------------------------------------------
P.startSway = function () {
  const H = Math.max(this.N * this.uh, 1e-9);
  const s = this.sway = { A: 0, w: this.rng.range(3.2, 4.2), t: 0, H, dirn: this.rng.sign(), pow: 1.8 };
  this.tick = (dt) => {
    s.t += dt;
    const sn = Math.sin(s.t * s.w) * s.dirn, cs = Math.cos(s.t * s.w) * s.w * s.dirn;
    for (const u of this.units) {
      if (u.mode !== 'home') continue;
      const f = clamp(-u.ry / s.H, 0, 1.3);
      const amp = s.A * this.uw * Math.pow(f, s.pow);
      u.x = u.home.x + amp * sn;
      u.vx0 = amp * cs;
      u.rot = Math.atan(s.A * this.uw * s.pow * Math.pow(f, s.pow - 1) / s.H * sn) * 1.6;
      u.y = u.ry;
    }
  };
  return s;
};

P.tension = function* (mc) {
  const m = this.mode;
  if (m === 'w') { yield* this.tensionW(mc); return; }
  if (m === 'v') { yield* this.tensionV(mc); return; }
  const us = this.units, n = us.length, N = this.N, fx = this.fx, rng = this.rng;
  const bottom = us[0], top = us[n - 1];
  const single = bottom.single;
  const baseFrame = () => {
    const x = this.xT, uw = this.uw, uh = this.uh;
    this.frame({ x0: x - uw * 3.2, x1: x + uw * 3.2, y0: -uh * 4.6, y1: uh * 0.9 }, { speed: 4.5 });
  };
  const topFrame = () => {
    const x = this.xT, uw = this.uw, uh = this.uh, ty = -N * uh;
    this.frame({ x0: x - uw * 3.2, x1: x + uw * 3.2, y0: ty - uh * 1.6, y1: ty + uh * 3.6 }, { speed: 5 });
  };
  const setBottom = (ex) => { if (single) bottom.expr = ex; else bottom.expr0 = ex; };
  const closeup = N >= 7 && !this.pokeAt;

  switch (mc) {
    case 'person': case 'vehicle': case 'animal': {
      if (closeup) baseFrame();
      setBottom('angry'); bottom.qv += 2;
      fx.emote(bottom, 'anger', { life: 2.4 }); fx.emote(bottom, 'steam', { life: 2.4 });
      if (mc === 'vehicle') sfx.honk(); else if (mc === 'animal') sfx.voice(this.unit.tr.voice); else sfx.angry();
      for (let i = 1; i < Math.min(n, 4); i++) { us[i].expr = 'worry'; if (us[i].single) fx.emote(us[i], 'sweat', { life: 2 }); }
      yield closeup ? 0.5 : 0.25;
      for (let k = 0; k < 2; k++) { bottom.qv += 2.2; if (mc === 'person') sfx.angry(); yield 0.4; }
      if (closeup && N >= 12) {
        topFrame();
        yield 0.45;
        top.expr = 'scared'; fx.emote(top, 'sweat', { life: 1.6 }); sfx.scared();
        yield 0.75;
      }
      this.frame(this.frameAll, { speed: 4.5 });
      const s = this.startSway();
      for (const u of us) if (u !== bottom) u.expr = u.idx > n * 0.6 ? 'scared' : 'worry';
      const dur = N <= 3 ? 0.9 : 1.6;
      this.tw.to(s, { A: clamp(0.5 + N * 0.05, 0.6, 2.4) }, dur, ease.in2);
      // どうぶつは うえから とびおりる
      if (mc === 'animal' && n >= 3 && single) {
        const k = Math.min(3, Math.floor(n / 3));
        for (let j = 0; j < k; j++) {
          yield dur / (k + 1);
          const u = us[n - 1 - j];
          this.jumpOff(u, rng.sign());
        }
        yield dur / (k + 1);
      } else {
        for (let t = 0; t < dur; t += 0.42) { sfx.creak(); yield 0.42; }
      }
      break;
    }
    case 'heavyAnimal': case 'building': {
      if (closeup) baseFrame();
      setBottom('squeeze');
      fx.emote(bottom, 'sweat', { life: 2 });
      yield 0.35;
      // じめんが しずむ
      sfx.crack(); sfx.bigThud();
      this.cam.shake(12);
      fx.crack(this.xT, 0, this.uw * 1.3);
      fx.dust(this.xT, 0, this.uw * 0.2, 8, { up: true, spread: 5 });
      const sink = this.uh * 0.16;
      for (const u of us) this.tw.to(u, { ry: u.ry + sink }, 0.25, ease.outBounce);
      this.tick = () => { for (const u of us) if (u.mode === 'home') u.y = u.ry; };
      setBottom('angry'); fx.emote(bottom, 'anger', { life: 2.2 });
      sfx.voice(this.unit.tr.voice);
      yield 0.8;
      this.frame(this.frameAll, { speed: 4 });
      const s = this.startSway();
      s.w *= 0.6;
      for (const u of us) if (u !== bottom) u.expr = 'worry';
      this.tw.to(s, { A: clamp(0.4 + N * 0.04, 0.5, 2) }, 1.5, ease.in2);
      for (let t = 0; t < 1.5; t += 0.5) { sfx.creak(); yield 0.5; }
      break;
    }
    case 'rigid': {
      // ちいさい つみきの タワーは ほんとうに たつ
      this.stable = this.unit.tr.stable && N <= 7;
      if (this.stable) {
        for (const u of us) { u.expr = 'happy'; u.qv += 1; }
        sfx.thud(0.3);
        yield 0.5;
        sfx.ding();
        for (const u of us) fx.emote(u, 'happy', { life: 1.6 });
        yield 0.9;
      } else {
        const s = this.startSway();
        for (const u of us) u.expr = 'worry';
        this.tw.to(s, { A: clamp(0.4 + N * 0.05, 0.5, 2.2) }, 1.3, ease.in2);
        for (let t = 0; t < 1.3; t += 0.42) { sfx.creak(); yield 0.42; }
      }
      break;
    }
    case 'soft': case 'melty': {
      if (closeup) baseFrame();
      // ぎゅうっと つぶれる
      const D = this.D;
      let y = 0;
      for (const u of us) {
        const load = (D - u.a0 - u.n / 2) / D;
        const sy = 1 - (mc === 'melty' ? 0.35 : 0.52) * Math.pow(clamp(load, 0, 1), 0.7) * clamp(D / 5, 0.25, 1);
        const h = u.h * sy;
        this.tw.to(u, { sy, sx: 1 + (1 - sy) * 0.55, ry: -(y + h / 2) }, 0.9, ease.outBounce);
        y += h;
        u.expr = load > 0.5 ? 'squeeze' : 'worry';
      }
      this.tick = () => { for (const u of us) if (u.mode === 'home') u.y = u.ry; };
      for (let k = 0; k < 3; k++) { sfx.squish(); yield 0.28; }
      if (mc === 'melty') {
        // とけはじめる
        for (let k = 0; k < 10; k++) {
          const u = rng.pick(us);
          fx.drops(u.x, u.y, this.uh * 0.12, 2, { col: '#ffb3c7', arc: 0.6, speed: 0.3, floor: 0 });
          sfx.drip();
          yield 0.09;
        }
      }
      this.frame(this.frameAll, { speed: 4 });
      const s = this.startSway();
      this.tw.to(s, { A: clamp(0.3 + N * 0.04, 0.4, 1.6) }, 0.9, ease.in2);
      yield 0.9;
      break;
    }
    case 'round': {
      for (const u of us) { u.expr = 'wow'; u.qv += 1.5; }
      sfx.slideDown();
      const s = this.startSway();
      s.w *= 2;
      this.tw.to(s, { A: 0.35 }, 0.4);
      yield 0.4;
      break;
    }
    case 'liquid': {
      for (let k = 0; k < 3; k++) { for (const u of us) u.qv += rng.range(1.5, 3) * (k % 2 ? -1 : 1); sfx.drip(); yield 0.2; }
      break;
    }
    case 'floaty': {
      for (const u of us) u.expr = 'happy';
      const s = this.startSway();
      this.tw.to(s, { A: 0.5 }, 0.5);
      yield 0.5;
      break;
    }
    default: yield 0.2; // swarm など
  }
};

// いたの うえ（よこ モード）
P.tensionW = function* (mc) {
  const us = this.units, fx = this.fx;
  for (const u of us) { u.expr = LIVING[mc] ? 'scared' : 'wow'; }
  if (this.plank) {
    // いたが ちかちか して きえる
    for (let k = 0; k < 3; k++) { this.plank.a = 0.25; sfx.drip(); yield 0.09; this.plank.a = 0.9; yield 0.09; }
    this.tw.to(this.plank, { a: 0 }, 0.12);
    const mid = us[Math.floor(us.length / 2)];
    fx.emote(mid, 'bang', { life: 0.8 });
    if (LIVING[mc]) sfx.scared();
    yield 0.25;
  } else yield 0.3;
};

// かたち いっぱい（かさ モード）
P.tensionV = function* (mc) {
  const us = this.units, B = this.bigU;
  for (const u of us) u.expr = LIVING[mc] ? 'squeeze' : 'wow';
  for (let k = 0; k < 3; k++) {
    for (const u of us) u.qv += this.rng.range(0.6, 1.6) * (k % 2 ? -1 : 1);
    if (mc === 'liquid') sfx.drip(); else sfx.creak();
    yield 0.2;
  }
  if (B) this.tw.to(B, { alpha: this.cont ? 0.62 : 1 }, 0.5);
};

// どうぶつが ぴょんと とびおりる
P.jumpOff = function (u, dir) {
  const S = this;
  u.mode = 'actor'; u.rot = 0;
  u.expr = 'happy';
  sfx.voice(this.unit.tr.voice);
  this.co.run(function* () {
    const tx = S.xT + dir * S.uw * S.rng.range(2, 5);
    yield* hopTo(S, u, tx, -u.h / 2, 0.55 + Math.sqrt(Math.abs(u.y) / S.frameH()) * 0.5, S.uh * 1.2);
    u.qv += 2.5; sfx.thud(0.3);
    S.fx.dust(u.x, 0, S.uh * 0.15, 3, { up: true });
    yield 0.3;
    yield* S.runOff(u, dir);
  });
};

P.frameH = function () { return this.frameWhole.y1 - this.frameWhole.y0; };

// ------------------------------------------------------------
// ぶつりの せかいを つくる
// ------------------------------------------------------------
P.makePhys = function () {
  const H = this.frameH();
  const K = 2400 / H;
  const ph = this.phys = new Phys(K);
  ph.timeScale = clamp(1.15 - 0.11 * Math.log10(Math.max(H, 1e-6)), 0.6, 1.2);
  ph.onHit = (a, b, sp, x, y) => this.onHit(a, b, sp, x, y);
  const B = this.bigU, big = this.big;
  this.physPost = this.postStep;
  this.waterGround = null; this.waterCont = null;
  if (B && this.mode !== 'v' && !(this.mode === 'h' && this.front)) {
    const parts = partsOf(big, B.flip, this.mode === 'w');
    this.bigStatic = ph.addStaticItem(big, B.x - B.w / 2, B.y - B.h / 2, B.w / big.aw, B.h / big.ah,
      { parts, restitution: big.tr.bouncy ? 0.85 : 0.1, friction: big.tr.bouncy ? 0.2 : 0.5 });
    // いれものの うえに みずが おちたら、まざって あふれる
    this.overflow = null;
    if (this.mode === 'w' && big.tr.container && big.inner) {
      const sx = B.w / big.aw, sy = B.h / big.ah, n = big.inner;
      const ix = B.flip ? big.aw - n.x - n.w : n.x;
      this.overflow = { x0: B.x - B.w / 2 + ix * sx, x1: B.x - B.w / 2 + (ix + n.w) * sx, y: B.y - B.h / 2 + n.y * sy, n: 0 };
    }
  } else if (B && this.mode === 'v' && this.cont) {
    this.bigStatic = ph.addStaticItem(big, B.x - B.w / 2, B.y - B.h / 2, B.w / big.aw, B.h / big.ah, { container: true });
  }
};

// え の りんかく から、うえの かたちに そった あたりはんてい を つくる
const maskPartsCache = new Map();
function maskParts(item) {
  let r = maskPartsCache.get(item.id);
  if (r) return r;
  const m = getMask(item, ''), n = 18, tops = [];
  for (let i = 0; i <= n; i++) {
    const u0 = clamp((i - 0.5) / n, 0, 0.999), u1 = clamp((i + 0.5) / n, 0, 0.999);
    let best = null;
    for (let k = 0; k <= 4; k++) {
      const u = lerp(u0, u1, k / 4);
      for (let j = 0; j < 100; j++) { if (m.inside(u, (j + 0.5) / 100)) { if (best == null || j < best) best = j; break; } }
    }
    tops.push(best == null ? null : best / 100);
  }
  r = [];
  for (let i = 0; i < n; i++) {
    const a = tops[i], b = tops[i + 1];
    if (a == null || b == null) continue;
    if (a > 0.97 && b > 0.97) continue;
    const x0 = item.aw * i / n, x1 = item.aw * (i + 1) / n;
    r.push(['poly', [x0, a * item.ah, x1, b * item.ah, x1, item.ah, x0, item.ah]]);
  }
  if (!r.length) r = [['box', item.aw * 0.05, item.ah * 0.06, item.aw * 0.9, item.ah * 0.94]];
  maskPartsCache.set(item.id, r);
  return r;
}

function partsOf(item, flip, top) {
  let parts = item.shape;
  if (!parts || top) parts = maskParts(item);
  if (!flip) return parts;
  return parts.map((p) => {
    if (p[0] === 'box') return ['box', item.aw - p[1] - p[3], p[2], p[3], p[4]];
    if (p[0] === 'circ') return ['circ', item.aw - p[1], p[2], p[3]];
    const v = [];
    for (let i = p[1].length - 2; i >= 0; i -= 2) v.push(item.aw - p[1][i], p[1][i + 1]);
    return ['poly', v];
  });
}

P.toBody = function (u, mp, o) {
  o = o || {};
  const single = u.single;
  const dims = { x: u.x, y: u.y, rot: u.rot, w: u.w * u.sx, h: u.h * u.sy };
  const b = this.phys.addBox(dims, Object.assign({}, mp, { circle: mp.circle && single, vx: (u.vx0 || 0) + (o.vx || 0), vy: o.vy || 0, va: o.va || 0 }));
  b.unit = u; u.body = b; u.mode = 'phys';
  return b;
};

// ------------------------------------------------------------
// まほうが きれた しゅんかん
// ------------------------------------------------------------
P.release = function (mc) {
  const us = this.units, rng = this.rng, uw = this.uw, uh = this.uh, m = this.mode;
  this.sway = null; this.tick = null;
  const mp = Object.assign({}, MP[mc]);
  if (mc === 'round' && this.unit.tr.bouncy) mp.restitution = 0.84;
  // かたちの なかに つめた ものは、やまに ならずに ざらざらと ひろがる
  const slump = m === 'v' && !this.cont;
  if (slump) { mp.frictionAir = 0.012; mp.friction = Math.min(mp.friction, 0.06); mp.frictionStatic = 0.02; mp.chamfer = 0.3; }
  this.releasedAt = this.t;
  if (mc === 'liquid') { this.burstAll(); return; }
  if (mc === 'swarm') { this.swarmScatter(); return; }
  const side = rng.sign();
  for (const u of us) {
    if (u.mode !== 'home' || u.shown <= 0) continue;
    const o = {};
    if (mc === 'round') { o.vx = rng.range(-1, 1) * uw * 2.5; o.va = rng.range(-4, 4); }
    else if (mc === 'floaty') { o.vx = rng.range(-1, 1) * uw; o.vy = -rng.range(0.2, 1) * uh; }
    else if (m === 'h') { o.va = rng.range(-0.25, 0.25); o.vx = side * uw * 0.25 * (u.idx / us.length); }
    else if (m === 'w') { o.va = rng.range(-0.5, 0.5); o.vx = rng.range(-0.3, 0.3) * uw; }
    else { o.va = rng.range(-0.6, 0.6); o.vx = rng.range(-0.5, 0.5) * uw; }
    if (slump && this.bigU) o.vx = (o.vx || 0) + (u.x - this.bigU.x) / this.bw * this.bh * rng.range(0.5, 1.3);
    if (this.stable) { o.va = 0; o.vx = 0; u.vx0 = 0; u.rot = 0; }
    this.toBody(u, mp, o);
    if (!this.stable) u.expr = LIVING[mc] ? 'scared' : (mc === 'floaty' ? 'happy' : 'wow');
  }
  if (mc === 'floaty') { this.phys.wind = rng.range(-0.25, 0.25); sfx.whoosh(); }
  if (this.pokeAt && this.phys) this.kick(this.pokeAt.x, this.pokeAt.y);
  this.pokeAt = null;
};

// みず：かたまりが しずくに なって おちる
P.burstAll = function () {
  const us = this.units.filter((u) => u.mode === 'home' && u.shown > 0);
  const per = clamp(Math.floor(230 / Math.max(1, us.length)), 1, 9);
  let total = 0;
  for (const u of us) total += u.w * u.h * (u.shown / u.n);
  this.waterTotal = total;
  if (this.mode === 'v' && this.cont) { this.fillContainer(us, total); return; }
  // うえから じゅんに
  const S = this;
  const order = us.slice().sort((a, b) => a.y - b.y);
  this.co.run(function* () {
    const step = Math.min(0.05, 0.5 / order.length);
    let acc = 0;
    for (const u of order) {
      S.burst(u, per);
      acc += step;
      if (acc > 0.016) { yield acc; acc = 0; }
    }
  });
  sfx.splash(1);
};

P.burst = function (u, per) {
  const area = u.w * u.h * (u.shown / u.n), rng = this.rng;
  const cols = Math.max(1, Math.round(Math.sqrt(per * u.w / u.h))), rows = Math.max(1, Math.ceil(per / cols));
  const a = area / (cols * rows);
  const cs = Math.cos(u.rot), sn = Math.sin(u.rot);
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
    const lx = ((q + 0.5) / cols - 0.5) * u.w, ly = ((r + 0.5) / rows - 0.5) * u.h;
    this.addDrop(u.x + lx * cs - ly * sn, u.y + lx * sn + ly * cs, a, (u.vx0 || 0) + rng.range(-1, 1) * this.uw * 0.9, rng.range(-0.6, 0.1) * this.uh, u.dropCol);
  }
  u.mode = 'gone';
  this.fx.drops(u.x, u.y, Math.min(u.w, u.h) * 0.16, 3, { speed: 0.5, floor: 0 });
};

P.addDrop = function (x, y, area, vx, vy, col) {
  const r = Math.sqrt(area / Math.PI);
  const d = { x, y, rot: 0, r: r * 0.92, area, col: col || '#6ecbf5', t: 0, w: r * 2, h: r * 2 };
  const b = this.phys.addBox(d, { circle: true, friction: 0.01, frictionStatic: 0, restitution: 0.02, density: 0.001, frictionAir: 0.012,
    cat: CAT.DROP, mask: CAT.STATIC, vx, vy, label: 'drop', minPu: 3, shrink: 1 });
  d.body = b;
  this.drops.push(d);
  return d;
};

P.groundWater = function () {
  if (this.waterGround) return this.waterGround;
  // ゆかの みずは おくにも ひろがるので、よこから みえる りょうは すくなめ
  const KF = this.waterK = 0.4;
  const A = Math.max((this.waterTotal || 0) * KF, 1e-12);
  const Sw = Math.sqrt(A);
  // うすく ひろく ひろがる（がめんより ひろがったら カメラが ひく）
  const hmin = Sw * 0.085;
  const Wf = A / hmin;
  let cx = this.mode === 'h' ? this.xT : (this.bigU ? this.bigU.x : 0);
  const L = Wf * 0.8 + (this.mode === 'h' ? this.uw * 2 : this.bw * 0.65);
  const w = new Water({ x0: cx - L, x1: cx + L, y: 0, n: 200, S: Sw, hmin, col: this.waterCol || '#6ecbf5' });
  this.waters.push(w);
  this.waterGround = w;
  return w;
};

// いれものに みずを そそぐ（かさ モード）
P.fillContainer = function (us, total) {
  const R = this.region, S = this;
  const w = new Water({ x0: R.x0, x1: R.x0 + R.w, y: R.y0 + R.h, n: 80, S: R.h, hmin: 0, walls: true, rim: R.h * 1.02, front: 0,
    onSpill: (x, y, a, dir) => {
      S.fx.drops(x, y, S.uh * 0.3, 1, { vx: dir * R.h * 1.5, arc: 0.8, speed: 0.4, floor: 0 });
    } });
  w.behind = false;
  this.waters.push(w); this.waterCont = w;
  const order = us.slice().sort((a, b) => b.y - a.y); // した から
  this.co.run(function* () {
    const step = Math.min(0.04, 0.7 / order.length);
    let acc = 0, k = 0;
    for (const u of order) {
      w.add(u.x, u.w * u.h * (u.shown / u.n), 2);
      u.mode = 'gone';
      if (k++ % 3 === 0) S.fx.drops(u.x, u.y, Math.min(u.w, u.h) * 0.2, 2, { speed: 0.5 });
      acc += step;
      if (acc > 0.016) { sfx.drip(); yield acc; acc = 0; }
    }
    sfx.splash(0.8);
    w.slosh((w.x0 + w.x1) / 2 + R.w * 0.2, R.h * R.w * 0.3);
  });
};

// あり：ちりぢりに にげる
P.swarmScatter = function () {
  const S = this, us = this.units, rng = this.rng;
  sfx.whoosh();
  for (const u of us) {
    if (u.mode !== 'home' || u.shown <= 0) continue;
    u.mode = 'actor'; u.expr = 'happy';
    const dir = rng.sign();
    const delay = rng.range(0, 0.5);
    this.co.run(function* () {
      yield delay;
      const gy = -u.ch / 2;
      const fall = Math.sqrt(Math.abs(u.y - gy) / S.frameH());
      yield S.tw.to(u, { y: -u.h / 2, x: u.x + dir * S.uw * rng.range(0.5, 6), rot: 0 }, 0.25 + fall * 0.9, ease.in2);
      if (u.kx * u.ky > 1) {
        // かたまりは ひらたく ひろがって きえる
        S.tw.to(u, { alpha: 0, x: u.x + dir * S.frameH() * 0.4 }, 1.2, ease.out2);
        yield 1.2; u.mode = 'gone';
      } else yield* S.runOff(u, dir, 7);
    });
  }
};

// ------------------------------------------------------------
// ぶつかった とき
// ------------------------------------------------------------
P.onHit = function (a, b, sp, x, y) {
  if (a.label === 'drop' || b.label === 'drop') return;
  const K = this.phys.K, ref = Math.max(this.uh * K, 18);
  const rel = sp / ref;
  if (rel < 0.04) return;
  const v = clamp(rel * 2.4, 0, 1), mc = this.mc;
  const ua = a.unit instanceof Unit ? a.unit : null, ub = b.unit instanceof Unit ? b.unit : null;
  for (const u of [ua, ub]) {
    if (!u) continue;
    u.qv += clamp(rel * (mc === 'soft' ? 16 : 7), 0, mc === 'soft' ? 5 : 2.6);
    if (LIVING[mc] && rel > 0.14 && u.single) u.expr = 'squeeze';
    if (mc === 'round' && rel > 0.1) u.expr = 'laugh';
  }
  const ground = a.label === 'ground' || b.label === 'ground';
  const bigHit = a.label === 'big' || b.label === 'big';
  const heavy = this.unit.tr.heavy;
  if (mc === 'round') { if (this.unit.tr.bouncy) sfx.bounce(); else sfx.thud(v * 0.6); }
  else if (mc === 'soft' || mc === 'melty') sfx.squish();
  else if (mc === 'floaty') { /* しずか */ }
  else if (heavy && v > 0.45) { sfx.bigThud(); this.cam.shake(9 * v); }
  else sfx.thud(v);
  if (ground && v > 0.22 && this.fx.p.length < 500) this.fx.dust(x, 0, Math.max(this.uh * 0.22, 3 / this.cam.z), 2, { up: true });
  if (bigHit && this.bigU) {
    const B = this.bigU;
    if (B.qv < 2) B.qv += 0.5 * v;
    if (this.big.tr.bouncy && v > 0.2) sfx.boing();
    if (this.big.mat === 'living' && v > 0.3) { B.expr = 'squeeze'; this.bigHitT = this.t; }
  }
};

// まいフレーム（ぶつりの あと）
P.postStep = function (dt) {
  const ds = this.drops, ph = this.phys;
  if (ds.length) {
    let W = this.waterGround;
    const WC = this.waterCont;
    let w = 0, splashed = false;
    for (let i = 0; i < ds.length; i++) {
      const d = ds[i];
      d.t += dt;
      let gone = false;
      const OV = this.overflow;
      if (WC && d.x > WC.x0 && d.x < WC.x1 && d.y + d.r >= WC.y - WC.depth(d.x) && d.y < WC.y + d.r) { WC.add(d.x, d.area, 1); gone = true; }
      else if (OV && d.x > OV.x0 && d.x < OV.x1 && d.y + d.r >= OV.y) {
        // いれものの みずと まざって、ふちから あふれる
        gone = true;
        const B = this.bigU, sd = d.x < B.x ? -1 : 1;
        const ex = B.x + sd * (B.w / 2 + this.uw * (0.2 + Math.random() * 0.8));
        if (!W) W = this.groundWater();
        W.add(ex, d.area * this.waterK, 2);
        if (OV.n++ % 3 === 0) {
          this.fx.drops(d.x, OV.y, d.r * 0.7, 1, { speed: 0.5, col: d.col });
          this.fx.drops(sd < 0 ? OV.x0 : OV.x1, OV.y, d.r * 0.8, 1, { vx: sd * B.h * 0.6, speed: 0.3, floor: 0, col: d.col });
        }
        if (OV.n % 12 === 0) { B.qv += 0.5; B.expr = 'squeeze'; this.bigHitT = this.t; }
      } else {
        const dep = W ? W.depth(d.x) : 0;
        if (d.y + d.r * 1.1 >= -dep) {
          if (!W) W = this.groundWater();
          W.add(d.x, d.area * this.waterK, 2);
          gone = true;
          if (!splashed && Math.random() < 0.3) { this.fx.drops(d.x, -dep, d.r * 0.5, 2, { speed: 0.6, col: d.col }); splashed = true; }
        } else if (d.t > 3.2) {
          // ひっかかった しずくは しみこんで きえる
          if (!W) W = this.groundWater();
          W.add(d.x, d.area * this.waterK, 2);
          gone = true;
        } else if (d.t > 0.5 && d.body.speed < 0.6) {
          // うえに のこった しずくは そとがわへ すべり おちる
          const B = this.bigU, cx = B ? B.x : this.xT;
          const sd = d.x === cx ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(d.x - cx);
          ph.setVel(d.body, sd * Math.max(this.uw * 2.5, (B ? B.w : this.uw * 4) * 0.5), 0);
        }
      }
      if (gone) { ph.remove(d.body); if (Math.random() < 0.25) sfx.drip(); }
      else ds[w++] = d;
    }
    ds.length = w;
  }
  // がめんの ずっと そとに でた ものは けす
  const fa = this.frameWhole, span = (fa.x1 - fa.x0) * 2.2, cx = (fa.x0 + fa.x1) / 2, top = fa.y0 - this.frameH() * 1.5;
  for (const u of this.units) {
    if (u.mode !== 'phys') continue;
    if (Math.abs(u.x - cx) > span || u.y < top || u.y > this.frameH()) { ph.remove(u.body); u.mode = 'gone'; }
  }
  if (this.grab) {
    const gb = this.grab;
    if (gb.b.unit && gb.b.unit.mode === 'phys') {
      const vx = (gb.x - gb.b.position.x / ph.K) * 14, vy = (gb.y - gb.b.position.y / ph.K) * 14;
      ph.setVel(gb.b, vx, vy);
    }
  }
};

P.waitCalm = function* (mc) {
  const maxT = { liquid: 3.2, floaty: 3.5, round: 4.5, swarm: 2.2 }[mc] || 5;
  let t = 0, calm = 0;
  const H = this.frameH();
  // くずれる ようすを ひろく うつす
  const fa = this.frameWhole;
  this.frame({ x0: fa.x0 - (fa.x1 - fa.x0) * 0.1, x1: fa.x1 + (fa.x1 - fa.x0) * 0.1, y0: fa.y0, y1: fa.y1 }, { speed: this.mode === 'w' ? 3.2 : 2.5 });
  if (this.stable) { yield 0.6; return; }
  while (t < maxT) {
    yield;
    t += this.dt;
    if (mc === 'liquid') { if (!this.drops.length && t > 1.2) break; continue; }
    if (mc === 'swarm') continue;
    if (this.phys.energy() < 0.25) calm += this.dt; else calm = 0;
    if (t > 1.2 && calm > 0.5) break;
    if (this.grab) t = Math.min(t, maxT - 1);
  }
};

// ------------------------------------------------------------
// そのあと（おきあがる・おこる・にげる・はしりさる…）
// ------------------------------------------------------------
P.liveUnits = function () { return this.units.filter((u) => u.mode === 'phys' && u.shown > 0); };

// かたまりを 1こ ずつの すがたに もどす（ちかくで みる ため）
P.unchunk = function (list) {
  for (const u of list) {
    if (u.single) continue;
    u.orig = { kx: u.kx, ky: u.ky, n: u.n, shown: u.shown };
    u.kx = 1; u.ky = 1; u.n = 1; u.shown = 1;
    if (this.fx.p.length < 400) this.fx.dust(u.x, Math.min(0, u.y + u.h / 2), Math.max(this.uh * 0.3, 3 / this.cam.z), 1, { up: true });
  }
};

// まんなか あたりに いる なかま（さいだい max にん）
P.castOf = function (list, max) {
  if (list.length <= max) return list.slice();
  // いちばん かたまって いる ところを えらぶ
  const s = list.slice().sort((a, b) => a.x - b.x);
  let best = 0, bw = Infinity;
  for (let i = 0; i + max <= s.length; i++) {
    const w = s[i + max - 1].x - s[i].x;
    if (w < bw) { bw = w; best = i; }
  }
  return s.slice(best, best + max);
};

// ならんだ ときの はんいを さきに うつす
P.focusRow = function (cast, cx, gapK) {
  const n = cast.length, gap = this.uw * 0.74 * (gapK || 1);
  if (cx == null) cx = cast.reduce((a, u) => a + u.x, 0) / n;
  const w = Math.max(gap * (n + 1), this.uw * 5);
  const h = Math.max(this.uh * 2.3, w * 0.42);
  this.frame({ x0: cx - w * 0.56, x1: cx + w * 0.56, y0: -h, y1: h * 0.2 }, { speed: 2.4 });
};

// なかまに ちかよって うつす
P.focusOn = function (list, o) {
  o = o || {};
  list = list.filter((u) => u.mode !== 'gone');
  if (!list.length) return;
  let x0 = Infinity, x1 = -Infinity, y0 = 0;
  for (const u of list) { x0 = Math.min(x0, u.x - u.w / 2); x1 = Math.max(x1, u.x + u.w / 2); y0 = Math.min(y0, u.y - u.h * 0.6); }
  const B = this.bigU;
  // おおきい ほうも ちかければ いっしょに
  if (B && B.mode !== 'gone' && this.mode !== 'v' && !this.front && B.w < this.uw * 9 && B.h < this.uh * 9) {
    x0 = Math.min(x0, B.x - B.w / 2); x1 = Math.max(x1, B.x + B.w / 2); y0 = Math.min(y0, B.y - B.h / 2);
  }
  const minW = this.uw * (o.minW || 8);
  if (x1 - x0 < minW) { const c0 = (x0 + x1) / 2; x0 = c0 - minW / 2; x1 = c0 + minW / 2; }
  const w = x1 - x0;
  y0 = Math.min(y0, -this.uh * 2.6);
  this.frame({ x0: x0 - w * 0.1, x1: x1 + w * 0.1, y0: y0 * 1.2, y1: -y0 * 0.16 }, { speed: o.speed || 2.6 });
};

P.aftermath = function* (mc) {
  const S = this, rng = this.rng, fx = this.fx, B = this.bigU;
  const us = this.liveUnits();
  if (mc === 'person' || mc === 'animal' || mc === 'heavyAnimal' || mc === 'vehicle') this.unchunk(us);
  let singles = us.filter((u) => u.single);
  // みずの いれものの うえに おちたら → どぼん！ ぷかぷか
  if (this.mode === 'w' && B && this.big.tr.container && this.big.inner && (mc === 'person' || mc === 'animal')) {
    const sw = this.swimIn(singles);
    if (sw.length) {
      singles = singles.filter((u) => !u.swim);
      yield* this.poolParty(sw, singles);
      yield* this.bigAfter(mc);
      return;
    }
  }
  // ちかくに よって ようすを みる
  const focus = (max) => {
    if (this.mode === 'v' && this.chunked) { this.frame(this.frameWhole, { speed: 2.2 }); return; }   // やまは ひろく うつす
    this.focusOn(this.castOf(this.units.filter((u) => u.mode !== 'gone' && u.shown > 0), max || 24));
  };

  switch (mc) {
    case 'person': {
      if (!singles.length) { yield 1.2; break; }
      // まんなかの なかまを のこして、ほかの ひとは かえっていく
      const cast = this.castOf(singles, 11), inCast = new Set(cast);
      this.focusRow(cast);
      let i = 0;
      for (const u of singles) { this.standUp(u, Math.min(1.0, i * 0.04)); i++; }
      yield 0.5 + Math.min(1.0, singles.length * 0.04);
      for (const u of singles) { u.expr = 'dizzy'; }
      let bottom = cast[0], top = cast[0];
      for (const u of cast) { if (u.idx < bottom.idx) bottom = u; if (u.idx > top.idx) top = u; }
      this.focusRow(cast, this.spreadOut(cast, cast.length >= 2 ? [bottom, top] : null, true));
      for (const u of cast) fx.emote(u, 'stars', { life: 1.2 });
      if (singles.length > cast.length) {
        const mid = cast.reduce((a, u) => a + u.x, 0) / cast.length;
        let k = 0;
        for (const u of singles) {
          if (inCast.has(u)) continue;
          const dir = u.x < mid ? -1 : 1, delay = 0.25 + (k++ % 24) * 0.04;
          this.co.run(function* () { yield delay; if (u.mode !== 'actor') return; u.expr = 'happy'; yield* S.runOff(u, dir, 6); });
        }
      }
      yield 1.1;
      for (const u of cast) { u.expr = rng.chance(0.6) ? 'laugh' : 'happy'; }
      if (cast.length >= 2) {
        // したの ひとが うえの ひとに ぷんぷん
        bottom.expr = 'angry'; top.expr = 'worry';
        bottom.flip = top.x < bottom.x; top.flip = bottom.x < top.x;
        fx.emote(bottom, 'anger', { life: 2.2 }); fx.emote(bottom, 'steam', { life: 2.2 });
        fx.emote(top, 'sweat', { life: 2.2 });
        for (let k = 0; k < 3; k++) {
          sfx.angry(); bottom.qv += 2.4;
          this.tw.to(top, { rot: 0.3 * (top.flip ? -1 : 1) }, 0.16); this.tw.to(top, { rot: 0 }, 0.16, null, 0.2);
          if (k === 1) sfx.giggle();
          for (const u of cast) if (u !== bottom && u !== top && rng.chance(0.3)) u.qv += 1.6;
          yield 0.55;
        }
        // 「ごめんね」「いいよ」
        top.expr = 'happy'; fx.emote(top, 'heart', { life: 1.3 });
        this.tw.to(top, { rot: 0.35 * (top.flip ? -1 : 1) }, 0.2); this.tw.to(top, { rot: 0 }, 0.2, null, 0.45);
        yield 0.6;
        bottom.expr = 'happy';
        fx.emote(bottom, 'note', { life: 1.4 });
      }
      sfx.giggle();
      for (const u of cast) { u.expr = 'laugh'; u.qv += 1.5; }
      yield 0.9;
      for (const u of cast) u.expr = 'happy';
      break;
    }
    case 'animal': case 'heavyAnimal': {
      if (!singles.length) { yield 1; break; }
      const cast = this.castOf(singles, 9), inCast = new Set(cast);
      this.focusRow(cast);
      let i = 0;
      const heavy = mc === 'heavyAnimal';
      for (const u of singles) { this.standUp(u, Math.min(1.0, i * 0.04)); i++; }
      yield 0.5 + Math.min(1.0, singles.length * 0.04);
      for (const u of singles) u.expr = 'dizzy';
      for (const u of cast) fx.emote(u, 'stars', { life: 1 });
      this.focusRow(cast, this.spreadOut(cast, null, true, 1.1), 1.1);
      yield 0.9;
      sfx.voice(this.unit.tr.voice);
      i = 0;
      let stayed = 0;
      for (const u of singles) {
        const isCast = inCast.has(u);
        const stay = isCast && (rng.chance(heavy ? 0.6 : 0.4) || (!stayed && u === cast[cast.length - 1]));
        if (stay) stayed++;
        u.expr = 'happy';
        if (stay) { if (rng.chance(0.5)) { u.expr = 'sleep'; fx.emote(u, 'zzz', { life: 4 }); } else fx.emote(u, 'note', { life: 1.4 }); continue; }
        const dir = rng.sign(), delay = (i++ % 20) * 0.1;
        this.co.run(function* () { yield delay; if (u.mode !== 'actor') return; if (rng.chance(0.3)) sfx.voice(S.unit.tr.voice); yield* S.runOff(u, dir, heavy ? 2.5 : 5); });
      }
      if (heavy) { this.cam.shake(6); sfx.thud(0.8); }
      yield 2.2;
      break;
    }
    case 'vehicle': {
      focus(14);
      let i = 0;
      for (const u of singles) { this.standUp(u, Math.min(1, i * 0.07)); i++; }
      yield 0.6 + Math.min(1, singles.length * 0.07);
      for (const u of singles) u.expr = 'angry';
      sfx.honk();
      for (const u of singles.slice(0, 8)) fx.emote(u, 'anger', { life: 1 });
      yield 0.8;
      i = 0;
      for (const u of singles) {
        const dir = rng.sign(), delay = i++ * 0.16;
        this.co.run(function* () {
          yield delay;
          u.expr = 'happy';
          if (S.unit.tr.flies) yield* S.launch(u); else yield* S.drive(u, dir);
        });
      }
      yield 1.6 + Math.min(2, singles.length * 0.16);
      break;
    }
    case 'round': {
      for (const u of us) u.expr = 'laugh';
      focus(40);
      yield 1.0;
      for (const u of us) u.expr = 'happy';
      break;
    }
    case 'soft': {
      focus();
      for (const u of us) { u.expr = 'happy'; u.qv += 2.5; }
      sfx.boing();
      yield 0.6;
      for (const u of singles.slice(0, 8)) fx.emote(u, 'note', { life: 1.4 });
      yield 0.8;
      break;
    }
    case 'melty': {
      focus();
      yield* this.meltAll(us);
      break;
    }
    case 'liquid': {
      const W = this.waterGround;
      if (W && !(this.mode === 'v' && this.cont)) {
        // ひろがった みずたまり ぜんたいを うつす
        let i0 = -1, i1 = -1;
        for (let i = 0; i < W.n; i++) if (W.h[i] > W.S * 2e-3) { if (i0 < 0) i0 = i; i1 = i; }
        if (i0 >= 0) {
          let x0 = W.x0 + i0 * W.dx, x1 = W.x0 + (i1 + 1) * W.dx;
          const fw = this.frameWhole;
          if (B && B.mode !== 'gone' && !this.front) { x0 = Math.min(x0, fw.x0); x1 = Math.max(x1, fw.x1); }
          const w = x1 - x0;
          const top = B && B.mode !== 'gone' && !this.front ? Math.min(fw.y0, -w * 0.3) : -w * 0.36;
          this.frame({ x0: x0 - w * 0.06, x1: x1 + w * 0.06, y0: top, y1: w * 0.1 }, { speed: 1.8 });
        }
      }
      yield 0.9;
      break;
    }
    case 'building': case 'rigid': {
      if (this.stable) {
        focus();
        for (const u of us) u.expr = 'laugh';
        sfx.chime();
        for (const u of singles) fx.emote(u, 'happy', { life: 2 });
        yield 1.4;
        break;
      }
      focus(30);
      for (const u of us) u.expr = 'dizzy';
      for (const u of singles.slice(0, 10)) fx.emote(u, 'stars', { life: 1.4 });
      yield 1.4;
      for (const u of us) u.expr = mc === 'building' ? 'worry' : 'normal';
      // いちばん うえの こが 「えへへ」
      if (singles.length) {
        let topU = singles[0];
        for (const u of singles) if (u.y < topU.y) topU = u;
        topU.expr = 'laugh'; topU.qv += 2; fx.emote(topU, 'note', { life: 1.4 });
        sfx.giggle();
        yield 0.7;
      }
      break;
    }
    default: yield 0.6;
  }
  const z0 = this.cam.tz;
  yield* this.bigAfter(mc);
  const rest = this.units.filter((u) => u.mode !== 'gone' && u.shown > 0 && u.alpha > 0.3);
  if (!rest.length) { if (this.bigU && this.bigU.mode !== 'gone') this.frame(this.frameWhole, { speed: 2 }); }
  else if (this.cam.tz < z0 * 0.8) focus(24);     // とおくを うつした あとは、もどって くる
};

// いれものの みずに はいって ぷかぷか
P.swimIn = function (list) {
  const B = this.bigU, big = this.big, n = big.inner, S = this;
  const sx = B.w / big.aw, sy = B.h / big.ah;
  const ix = B.flip ? big.aw - n.x - n.w : n.x;
  const x0 = B.x - B.w / 2 + ix * sx, x1 = x0 + n.w * sx, wy = B.y - B.h / 2 + n.y * sy;
  const sw = [];
  for (const u of list) {
    if (u.x < x0 + u.w * 0.3 || u.x > x1 - u.w * 0.3 || u.y > wy + u.h) continue;
    this.toActor(u);
    u.swim = true; u.clipY = wy; u.expr = 'laugh';
    u.swimY = wy - u.h * 0.12;
    this.tw.to(u, { rot: 0, y: u.swimY }, 0.35, ease.out2);
    this.fx.drops(u.x, wy, Math.max(u.w * 0.2, 3 / this.cam.z), 7, { speed: 0.9, arc: 1.2, floor: 0 });
    sw.push(u);
  }
  if (sw.length) {
    sfx.splash(0.9); B.qv += 1.5; B.expr = 'laugh';
    let k = 0;
    for (const u of sw) if (k++ < 6) this.fx.emote(u, 'note', { life: 1.6 });
    const t0 = this.t;
    this.tick = () => {
      if (S.t - t0 < 0.4) return;
      for (const u of sw) if (u.swim && u.mode === 'actor') u.y = u.swimY + Math.sin(S.t * 2.6 + u.idx * 1.3) * u.h * 0.035;
    };
  }
  return sw;
};

// みずの なかで あそぶ（ねこは みずが にがて → にげだす）
P.poolParty = function* (sw, rest) {
  const S = this, B = this.bigU, fx = this.fx, rng = this.rng;
  const wy = sw[0].clipY;
  const cast = this.castOf(sw, 9);
  let x0 = Infinity, x1 = -Infinity;
  for (const u of cast) { x0 = Math.min(x0, u.x - u.w); x1 = Math.max(x1, u.x + u.w); }
  const w = Math.max(x1 - x0, this.uw * 6), cx = (x0 + x1) / 2;
  const hh = Math.max(this.uh * 2.2, w * 0.3);
  this.frame({ x0: cx - w * 0.6, x1: cx + w * 0.6, y0: wy - hh, y1: Math.min(wy + hh * 0.7, this.uh * 0.6) }, { speed: 2.4 });
  let i = 0;
  for (const u of rest) { this.standUp(u, Math.min(0.8, i++ * 0.05)); u.expr = 'happy'; }
  yield 0.9;
  if (this.unit.tr.voice === 'cat') {
    // ねこ：「みず やだー！」
    sfx.meow();
    for (const u of sw) { u.expr = 'scared'; u.qv += 3; }
    for (const u of cast) fx.emote(u, 'sweat', { life: 1 });
    yield 0.7;
    i = 0;
    for (const u of sw) {
      const dir = u.x < B.x ? -1 : 1, delay = (i++ % 14) * 0.06;
      this.co.run(function* () {
        yield delay;
        u.swim = false; u.clipY = null;
        fx.drops(u.x, wy, Math.max(u.w * 0.2, 3 / S.cam.z), 5, { speed: 0.8, floor: 0 });
        yield* hopTo(S, u, B.x + dir * (B.w / 2 + u.w * rng.range(0.8, 2)), -u.h / 2, 0.5, u.h * 2 + Math.abs(wy));
        // ぶるぶるっ
        for (let k = 0; k < 4; k++) { u.rot = (k % 2 ? 1 : -1) * 0.2; fx.drops(u.x, u.y, u.h * 0.12, 2, { speed: 0.6, floor: 0 }); yield 0.07; }
        u.rot = 0;
        yield* S.runOff(u, dir, 6);
      });
    }
    this.frame(this.frameWhole, { speed: 2 });
    yield 2.4;
    return;
  }
  // ばしゃ ばしゃ
  for (let k = 0; k < 5; k++) {
    const u = rng.pick(cast);
    u.qv += 2.5;
    fx.drops(u.x + rng.range(-1, 1) * u.w, wy, Math.max(u.w * 0.16, 3 / this.cam.z), 6, { speed: 0.9, arc: 1.4, floor: 0 });
    sfx.splash(0.35);
    if (k === 2) { sfx.giggle(); for (const q of cast) q.expr = 'laugh'; }
    yield 0.45;
  }
  for (const u of sw) u.expr = 'happy';
};

// ふうせんに つられて ふわっと うく
P.balloonRide = function* () {
  const B = this.bigU, fx = this.fx, rng = this.rng;
  const pool = this.units.filter((u) => u.single && u.shown > 0);
  pool.sort((a, b) => (a.mode === 'phys' ? 0 : 1) - (b.mode === 'phys' ? 0 : 1));
  const bs = pool.slice(0, Math.min(5, pool.length));
  if (bs.length < 2) return false;
  const v = this.cam.view();
  for (const u of bs) {
    if (u.mode === 'phys') this.toActor(u);
    else { u.mode = 'actor'; u.alpha = 1; u.x = B.x + rng.range(-1, 1) * B.w * 2; u.y = v.y0 - u.h; u.rot = 0; }
    u.expr = 'happy';
  }
  const topY = B.y - B.h / 2, n = bs.length;
  bs.forEach((u, i) => {
    const ox = (i - (n - 1) / 2) * u.w * 0.6;
    this.tw.to(u, { x: B.x + ox, y: topY - u.h * 0.38 - (i % 2) * u.h * 0.14, rot: (ox / u.w) * 0.35 }, 0.8, ease.io2, i * 0.08);
  });
  const lift = Math.max(B.h * 1.1, this.uh * 1.6);
  const f = this.frameWhole, cx = B.x, hw = Math.max((f.x1 - f.x0) / 2, B.w * 2.2);
  this.frame({ x0: cx - hw, x1: cx + hw, y0: Math.min(f.y0, topY - lift - this.uh * 1.6), y1: f.y1 }, { speed: 2 });
  yield 1.2;
  B.expr = 'wow'; sfx.whoosh();
  fx.emote(B, 'bang', { life: 0.8 });
  const y0 = B.y, ys = bs.map((u) => u.y);
  let t = 0;
  while (t < 4.2) {
    t += this.dt;
    const k = t < 1.3 ? ease.io2(t / 1.3) : t < 3.0 ? 1 : 1 - ease.io2(Math.min(1, (t - 3.0) / 1.2));
    const bob = Math.sin(t * 3) * B.h * 0.03 * k;
    B.y = y0 - lift * k + bob; B.rot = Math.sin(t * 2.2) * 0.09 * k;
    bs.forEach((u, i) => { u.y = ys[i] - lift * k + bob; });
    if (t > 1.1 && B.expr === 'wow') { B.expr = 'laugh'; sfx.giggle(); fx.emote(B, 'note', { life: 1.6 }); }
    yield;
  }
  B.y = y0; B.rot = 0; B.qv += 2.2; sfx.thud(0.3);
  fx.dust(B.x, 0, B.w * 0.2, 4, { up: true });
  B.expr = 'happy'; fx.emote(B, 'heart', { life: 1.5 });
  yield 0.7;
  return true;
};

// ありさんが たべものを はこんで いく
P.antsCarry = function* () {
  const B = this.bigU, rng = this.rng;
  const n = Math.min(7, this.units.length), crew = this.units.slice(0, n), dir = rng.sign();
  this.unchunk(crew.filter((u) => !u.single));
  const v = this.cam.view();
  crew.forEach((u, i) => {
    u.mode = 'actor'; u.alpha = 1; u.rot = 0; u.sx = 1; u.sy = 1; u.expr = 'happy'; u.flip = dir < 0;
    u.x = dir > 0 ? v.x0 - u.w * (1 + i * 1.2) : v.x1 + u.w * (1 + i * 1.2);
    u.y = -u.h / 2;
    this.tw.to(u, { x: B.x + (i - (n - 1) / 2) * (B.w * 0.75 / n) }, 1.1, ease.out2, i * 0.05);
  });
  yield 1.5;
  B.expr = 'wow'; sfx.pop();
  const base = B.y, lift = crew[0].h * 0.95;
  this.tw.to(B, { y: base - lift }, 0.3, ease.outBack);
  for (const u of crew) u.qv += 2;
  yield 0.6;
  B.expr = 'laugh'; sfx.giggle();
  this.fx.emote(B, 'note', { life: 1.6 });
  let guard = 0;
  const sp = Math.max(B.w * 0.8, (v.x1 - v.x0) * 0.22);
  while (guard++ < 700) {
    const dx = dir * sp * this.dt;
    B.x += dx; B.rot = Math.sin(this.t * 9) * 0.05;
    B.y = base - lift - Math.abs(Math.sin(this.t * 9)) * lift * 0.25;
    for (const u of crew) { u.x += dx; u.y = -u.h / 2 - Math.abs(Math.sin(this.t * 14 + u.idx * 2)) * u.h * 0.25; }
    const vw = this.cam.view();
    if (B.x - B.w > vw.x1 || B.x + B.w < vw.x0) break;
    yield;
  }
  B.mode = 'gone';
  for (const u of crew) u.mode = 'gone';
};

// かさなって たっている ものを よこに ひろげる
P.spreadOut = function (list, pair, gather, gapK) {
  const s = list.slice().sort((a, b) => a.x - b.x), n = s.length;
  if (n < 2) return n ? s[0].x : 0;
  const gap = this.uw * 0.74 * (gapK || 1);
  let xs = s.map((u) => u.x);
  const cx = xs.reduce((a, b) => a + b, 0) / n;
  if (gather) xs = xs.map((_, i) => cx + (i - (n - 1) / 2) * gap);   // まんなかに あつまって ならぶ
  if (pair) {
    // おこる ひとと おこられる ひとを となりどうしに
    const ib = s.indexOf(pair[0]);
    let it = s.indexOf(pair[1]);
    if (ib >= 0 && it >= 0 && Math.abs(ib - it) > 1) {
      const t = s.splice(it, 1)[0];
      const nb = s.indexOf(pair[0]);
      s.splice(it > ib ? nb + 1 : nb, 0, t);
    }
  }
  for (let it = 0; it < 30; it++) {
    for (let i = 1; i < n; i++) {
      const d = xs[i] - xs[i - 1];
      if (d < gap) { const m = (gap - d) / 2; xs[i - 1] -= m; xs[i] += m; }
    }
  }
  s.forEach((u, i) => {
    if (Math.abs(xs[i] - u.x) < 1e-9) return;
    if (gather && Math.abs(xs[i] - u.x) > this.uw * 0.4) u.flip = xs[i] < u.x;
    this.tw.to(u, { x: xs[i] }, 0.55, ease.io2 || ease.out2);
  });
  return cx;
};

// アイスが とける
P.meltAll = function* (us) {
  const S = this, fx = this.fx;
  this.waterCol = '#ffb3c7';
  this.waterTotal = us.length * this.uw * this.uh * 0.45;
  const W = this.groundWater();
  W.col = '#ffb3c7';
  let i = 0;
  for (const u of us) {
    const delay = Math.min(1.5, i++ * 0.05);
    this.co.run(function* () {
      yield delay;
      u.expr = 'squeeze';
      yield 0.25;
      fx.drops(u.x, u.y, S.uh * 0.14, 4, { col: '#ffb3c7', speed: 0.4, floor: 0 });
      W.add(u.x, u.w * u.h * 0.45 * S.waterK, 2);
      sfx.drip();
      if (u.single) { u.vk = 'cone'; u.expr = 'none'; } else { u.alpha = 0.6; }
    });
  }
  yield 1.2 + Math.min(1.5, us.length * 0.05);
};

// おおきい ものの はんのう
P.bigAfter = function* (mc) {
  const B = this.bigU, big = this.big, fx = this.fx, rng = this.rng, S = this;
  if (!B || B.mode === 'gone') return;
  if (this.mode === 'v') this.tw.to(B, { alpha: this.cont ? 0.62 : 1 }, 0.3);
  // ---- いたずらな くみあわせ ----
  const side = this.mode === 'h' || this.mode === 'w';
  const actors = this.units.filter((u) => u.mode === 'actor' && u.shown > 0 && !u.swim);
  if (side && mc === 'floaty' && big.h < 2.2 && big.mat !== 'liquid') {
    if (yield* this.balloonRide()) return;
  }
  if (side && mc === 'swarm' && big.kind === 'food') { yield* this.antsCarry(); return; }
  if (side && this.unit.id === 'cat' && big.id === 'dog') {
    // いぬが ねこを おいかける
    B.expr = 'laugh'; B.qv += 2.4; sfx.bark();
    fx.emote(B, 'bang', { life: 0.8 });
    yield 0.45;
    const mid = actors.length ? actors.reduce((a, u) => a + u.x, 0) / actors.length : B.x - this.dir;
    const dir = mid < B.x ? -1 : 1;
    let k = 0;
    for (const u of actors) {
      u.expr = 'scared'; u.qv += 2;
      const delay = (k++ % 12) * 0.05;
      this.co.run(function* () { yield delay; yield* S.runOff(u, dir, 7.5); });
    }
    sfx.meow();
    yield 0.5;
    sfx.bark();
    yield* this.runOff(B, dir, 3.2);
    return;
  }
  if (side && big.id === 'dino' && (mc === 'person' || mc === 'animal') && actors.length) {
    // 「がおー！」→ みんな にげちゃう → 「あれ…？」
    B.expr = 'laugh'; B.qv += 3; sfx.roar(); this.cam.shake(9);
    for (const u of actors) { u.expr = 'scared'; u.qv += 3; }
    for (const u of actors.slice(0, 8)) fx.emote(u, 'sweat', { life: 1 });
    yield 0.6;
    let k = 0;
    for (const u of actors) {
      const dir = u.x < B.x ? -1 : 1, delay = (k++ % 12) * 0.04;
      this.co.run(function* () { yield delay; yield* S.runOff(u, dir, 7.5); });
    }
    sfx.scared();
    yield 1.5;
    this.frame(this.frameWhole, { speed: 2 });
    B.expr = 'worry'; fx.emote(B, 'sweat', { life: 1.8 });
    yield 1.6;
    B.expr = 'happy';
    return;
  }
  if (side && big.id === 'futon' && (mc === 'person' || mc === 'animal') && actors.length) {
    // おふとんを みたら ねむく なっちゃった
    sfx.yawn();
    const crew = actors.slice().sort((a, b) => Math.abs(a.x - B.x) - Math.abs(b.x - B.x)).slice(0, 5);
    const top = B.y - B.h / 2;
    crew.forEach((u, i) => {
      const tx = B.x + (i - (crew.length - 1) / 2) * Math.min(B.w * 0.8 / crew.length, u.h * 0.9);
      u.expr = 'sleep';
      this.co.run(function* () {
        yield i * 0.18;
        yield* hopTo(S, u, tx, top - (mc === 'person' ? u.w * 0.2 : u.h * 0.3), 0.45, u.h * 0.8);
        if (mc === 'person') S.tw.to(u, { rot: (i % 2 ? 1 : -1) * 1.45 }, 0.25);   // ひとは ごろんと よこに なる
        B.qv += 1.2; sfx.squish();
        if (i < 3) fx.emote(u, 'zzz', { life: 5 });
      });
    });
    for (const u of actors) if (!crew.includes(u)) { u.expr = 'sleep'; }
    yield 0.6 + crew.length * 0.18;
    B.expr = 'sleep'; sfx.snore();
    this.focusOn([B], { minW: 3 });
    yield 1.6;
    return;
  }
  if (mc === 'liquid' || mc === 'melty') {
    if (this.mode === 'v' && this.cont) {
      B.expr = 'happy'; fx.emote(B, 'note', { life: 1.5 }); sfx.chime();
      yield 1;
      return;
    }
    // ぬれて ぶるぶる
    B.expr = 'squeeze';
    for (let k = 0; k < 6; k++) {
      this.tw.to(B, { rot: (k % 2 ? 1 : -1) * 0.07 }, 0.07);
      fx.drops(B.x + rng.range(-0.4, 0.4) * B.w, B.y - B.h * 0.3, Math.max(this.uh * 0.2, B.h * 0.02), 3, { speed: 0.7, floor: 0 });
      sfx.drip();
      yield 0.08;
    }
    this.tw.to(B, { rot: 0 }, 0.1);
    B.expr = mc === 'melty' && big.mat === 'living' ? 'yum' : 'laugh';
    if (B.expr === 'yum') { fx.emote(B, 'heart', { life: 1.5 }); sfx.munch(); } else sfx.giggle();
    yield 0.9;
    return;
  }
  // たべもの × いきもの → ぱくっ
  if (this.unit.kind === 'food' && big.mat === 'living') {
    const snack = this.units.find((u) => u.mode === 'phys' && u.single);
    if (snack) {
      B.expr = 'happy';
      this.phys.remove(snack.body); snack.mode = 'actor';
      const f = big.face || { x: big.aw / 2, y: big.ah / 2 };
      const fxp = B.flip ? big.aw - f.x : f.x;
      const mx = B.x - B.w / 2 + fxp * (B.w / big.aw), my = B.y - B.h / 2 + (f.y + (f.s || 0) * 0.4) * (B.h / big.ah);
      yield this.tw.to(snack, { x: mx, y: my, rot: snack.rot + 3, sx: 0.2, sy: 0.2 }, 0.5, ease.in2);
      snack.mode = 'gone';
      sfx.munch(); B.expr = 'yum'; B.qv += 1.5;
      fx.emote(B, 'heart', { life: 1.6 });
      yield 1.1;
      B.expr = 'happy';
      return;
    }
  }
  // ロケットは とんでいく
  if (big.tr.flies && (this.opts.demo || rng.chance(0.55))) {
    B.expr = 'laugh';
    yield 0.4;
    this.frame({ x0: this.frameAll.x0, x1: this.frameAll.x1, y0: this.frameAll.y0 - this.frameH() * 0.5, y1: this.frameAll.y1 }, { speed: 1.6 });
    if (this.bigStatic) { for (const b of this.bigStatic) this.phys.removeStatic(b); this.bigStatic = null; }
    yield* this.launch(B);
    return;
  }
  if (big.tr.spout && rng.chance(0.7)) {
    // くじらの しおふき
    B.expr = 'happy';
    const px = B.x + (B.flip ? -1 : 1) * B.w * 0.18, py = B.y - B.h / 2;
    sfx.splash(0.7);
    for (let k = 0; k < 16; k++) { fx.drops(px, py, B.h * 0.07, 4, { arc: 0.7, speed: 1.3, floor: 0, g: 14 }); yield 0.06; }
    yield 0.5;
    return;
  }
  const hit = this.bigHitT && this.t - this.bigHitT < 6;
  B.expr = hit && rng.chance(0.5) ? 'dizzy' : 'laugh';
  if (B.expr === 'laugh') { sfx.giggle(); for (let k = 0; k < 3; k++) { B.qv += 1.1; yield 0.25; } }
  else { fx.emote(B, 'stars', { life: 1.4 }); yield 1.2; B.expr = 'happy'; }
  if (big.tr.voice && rng.chance(0.6)) sfx.voice(big.tr.voice);
  yield 0.4;
  B.expr = 'happy';
};

// ------------------------------------------------------------
// うごきの ぶひん
// ------------------------------------------------------------
export function* hopTo(S, u, tx, ty, dur, height) {
  const x0 = u.x, y0 = u.y;
  let t = 0;
  while (t < 1) {
    t = Math.min(1, t + S.dt / dur);
    u.x = lerp(x0, tx, t);
    u.y = lerp(y0, ty, t) - Math.sin(t * Math.PI) * height;
    yield;
  }
}

P.toActor = function (u) {
  if (u.body && this.phys) this.phys.remove(u.body);
  u.body = null; u.mode = 'actor';
  u.rot = wrapAngle(u.rot);
};

// おきあがる
P.standUp = function (u, delay) {
  const S = this;
  this.co.run(function* () {
    if (delay) yield delay;
    if (u.mode !== 'phys') return;
    S.toActor(u);
    S.tw.to(u, { rot: 0 }, 0.3, ease.outBack);
    yield* hopTo(S, u, u.x, -u.h * u.sy / 2, 0.32, u.h * 0.35);
    u.qv += 2;
  });
};

// ぴょんぴょん はしって がめんの そとへ
P.runOff = function* (u, dir, speedK) {
  const S = this;
  u.flip = dir < 0;
  const step = u.cw * 0.7, sp = u.cw * (speedK || 4.5);
  const gy = -u.h * u.sy / 2;
  let guard = 0;
  while (guard++ < 400) {
    const v = S.cam.view();
    if ((dir > 0 && u.x > v.x1 + u.cw * 1.5) || (dir < 0 && u.x < v.x0 - u.cw * 1.5)) break;
    yield* hopTo(S, u, u.x + dir * step, gy, step / sp, u.ch * 0.16);
  }
  u.mode = 'gone';
};

// くるまが はしりさる
P.drive = function* (u, dir) {
  const S = this;
  u.flip = dir < 0;
  let v = 0;
  const acc = u.cw * (S.unit.tr.fast || (u.isBig && u.item.tr.fast) ? 14 : 5);
  if (u.item.tr.fast) sfx.zoom(); else sfx.vroom();
  let guard = 0;
  while (guard++ < 600) {
    v += acc * S.dt;
    u.x += dir * v * S.dt;
    u.rot = -dir * Math.min(0.07, v / (u.cw * 40));
    if (guard % 4 === 0) S.fx.dust(u.x - dir * u.w * 0.5, 0, u.ch * 0.14, 1, { up: true });
    const vw = S.cam.view();
    if ((dir > 0 && u.x - u.w > vw.x1) || (dir < 0 && u.x + u.w < vw.x0)) break;
    yield;
  }
  u.mode = 'gone';
};

// ロケットが とびたつ
P.launch = function* (u) {
  const S = this, fx = this.fx;
  sfx.rocket();
  u.expr = 'laugh';
  const w = u.w, bx = u.x;
  for (let k = 0; k < 14; k++) {
    S.cam.shake(5);
    fx.dust(bx, 0, w * 0.5, 2, { up: true, spread: 3, speed: 1.5 });
    u.x = bx + (Math.random() - 0.5) * w * 0.03;
    yield 0.04;
  }
  let v = 0, guard = 0;
  while (guard++ < 500) {
    v += u.h * 1.4 * S.dt;
    u.y -= v * S.dt;
    u.x = bx + Math.sin(guard * 0.5) * w * 0.012;
    const by = u.y + u.h / 2;
    for (let k = 0; k < 2; k++) fx.add({ type: 'puff', x: bx + (Math.random() - 0.5) * w * 0.4, y: by + Math.random() * w * 0.3, vx: (Math.random() - 0.5) * w, vy: w * (1.5 + Math.random() * 2),
      size: w * (0.25 + Math.random() * 0.25), life: 0.5, col: k ? '#ffd166' : '#ff9f43', layer: -1 });
    if (guard % 3 === 0) fx.add({ type: 'puff', x: bx, y: by + w, vx: (Math.random() - 0.5) * w * 2, vy: w, size: w * 0.5, life: 1.1, col: '#ffffff', drag: 1.5, layer: -1 });
    if (S.cam.sy(u.y + u.h / 2) < -40) break;
    yield;
  }
  u.mode = 'gone';
  const vw = S.cam.view();
  fx.sparkle(bx, vw.y0 + (vw.y1 - vw.y0) * 0.08, (vw.y1 - vw.y0) * 0.03, 10, { speed: 0.6 });
  sfx.sparkle();
};

// ------------------------------------------------------------
// もとに もどす（ほしを おこす）
// ------------------------------------------------------------
P.rewind = function* () {
  const S = this, fx = this.fx;
  this.state = 'rewind';
  sfx.magicOn();
  this.g.ui.star.spin = 1;
  this.tick = null; this.sway = null; this.grab = null; this.physPost = null;
  this.stable = false; this.pokeAt = null; this.bigHitT = 0;
  if (this.phys) { this.phys.dispose(); this.phys = null; }
  this.bigStatic = null;
  this.drops.length = 0;
  this.waters.length = 0; this.waterGround = null; this.waterCont = null;
  this.extras.length = 0;
  fx.emotes.length = 0;
  this.frame(this.frameAll, { speed: 4 });
  const v = this.cam.view();
  const us = this.units, n = us.length;
  this.tw.clear();
  if (this.mode === 'a') this.units.sort((a, b) => a.idx - b.idx);
  for (const u of us) {
    u.body = null;
    if (u.orig) { u.kx = u.orig.kx; u.ky = u.orig.ky; u.n = u.orig.n; u.shown = u.orig.shown; u.orig = null; }
    u.swim = false; u.clipY = null;
    if (u.mode === 'gone' || u.alpha < 0.5) {
      // そとから もどってくる
      u.x = u.home.x + (Math.random() - 0.5) * (v.x1 - v.x0);
      u.y = v.y0 - u.h - Math.random() * (v.y1 - v.y0) * 0.3;
      if (u.floor) { u.fz = u.home.fz; u.e = this.frameH() * 1.2; u.x = u.home.x; }
      u.alpha = 1;
    }
    u.mode = 'home'; u.vk = this.vk; u.expr = 'happy'; u.expr0 = null;
    u.rot = wrapAngle(u.rot);
    u.flip = this.unitFlip;
    u.q = 0; u.qv = 0; u.vx0 = 0; u.fmode = null;
    const d = (u.idx / n) * 0.35;
    if (u.floor) this.tw.to(u, { x: u.home.x, fz: u.home.fz, e: 0, rot: 0, sx: 1, sy: 1, alpha: 1 }, 0.55, ease.io3, d);
    else this.tw.to(u, { x: u.home.x, y: u.home.y, rot: 0, sx: 1, sy: 1, alpha: 1 }, 0.55, ease.io3, d);
  }
  const B = this.bigU;
  if (B) {
    if (B.mode === 'gone') { B.x = B.home.x; B.y = v.y0 - B.h; }
    B.mode = 'home'; B.rot = wrapAngle(B.rot); B.expr = 'happy';
    const a = this.mode === 'v' ? (this.cont ? 0.5 : 0.28) : (this.mode === 'a' ? 0.6 : 1);
    if (this.mode === 'a') this.tw.to(B, { x: B.home.x, fz: B.home.fz, e: this.hoverE, rot: 0, alpha: a, sx: 1, sy: 1 }, 0.6, ease.io3);
    else this.tw.to(B, { x: B.home.x, y: B.home.y, rot: 0, alpha: a, sx: 1, sy: 1 }, 0.6, ease.io3);
  }
  if (this.plank) this.tw.to(this.plank, { a: 1 }, 0.4);
  yield 0.5;
  this.magic = 1;
  yield 0.5;
  const fa = this.frameAll;
  fx.sparkle((fa.x0 + fa.x1) / 2, (fa.y0 + fa.y1) / 2, this.frameH() * 0.03, 24, { spreadX: (fa.x1 - fa.x0) * 0.8, spreadY: this.frameH() * 0.8, speed: 0.3 });
};

// ------------------------------------------------------------
// さわる
// ------------------------------------------------------------
P.kick = function (x, y) {
  // ちかくの ものを はじく
  const ph = this.phys;
  if (!ph) return;
  const R = Math.max(this.uh * 2.5, this.frameH() * 0.12);
  for (const b of ph.bodies) {
    const u = b.unit;
    if (!(u instanceof Unit)) continue;
    const dx = u.x - x, dy = u.y - y, d = Math.hypot(dx, dy);
    if (d > R) continue;
    const k = (1 - d / R);
    ph.addVel(b, (dx / (d || 1)) * R * 3 * k, (dy / (d || 1)) * R * 3 * k - R * 2 * k, (Math.random() - 0.5) * 6 * k);
  }
};

P.poke = function (x, y) {
  const st = this.state, fx = this.fx, B = this.bigU;
  if (st === 'hold' || st === 'build') {
    // ならんでいる ものを つつくと まほうが きれる
    const fa = this.frameAll;
    if (st === 'hold' && x > fa.x0 && x < fa.x1 && y > fa.y0 && y < fa.y1) {
      for (const u of this.units) {
        if (Math.abs(u.x - x) < u.w / 2 + this.uw && Math.abs(u.y - y) < u.h / 2 + this.uh) {
          this.pokeAt = { x, y }; this.wantReal = true; sfx.pop();
          return;
        }
      }
    }
    if (B && hitBig(this, B, x, y)) { B.qv += 2; sfx.voice(this.big.tr.voice); B.expr = 'laugh'; }
    return;
  }
  if (st !== 'real' && st !== 'settled') return;
  if (this.mode === 'a') { this.pokeFloor(x, y); return; }
  // みず
  for (const w of this.waters) {
    if (x > w.x0 && x < w.x1 && y > w.surface(x) - this.uh * 0.5 && y < w.y + this.uh) {
      w.slosh(x, w.S * w.S * 2.5); sfx.splash(0.4);
      fx.drops(x, w.surface(x), Math.max(w.S * 0.05, 2 / this.cam.z), 6, { speed: 0.8, floor: w.y });
      return;
    }
  }
  const ph = this.phys;
  if (ph) {
    const slop = Math.max(this.uh * 0.8, 26 / this.cam.z);
    const b = ph.bodyAt(x, y, slop);
    if (b && b.unit instanceof Unit) {
      const u = b.unit;
      if (this.mc === 'floaty' && u.single) {
        // ふうせんが われる
        ph.remove(b); u.mode = 'gone';
        sfx.balloonPop();
        fx.confetti(u.x, u.y, Math.max(u.ch * 0.25, 4 / this.cam.z), 14, { arc: 6.3 });
        return;
      }
      this.grab = { b, x, y };
      const R = Math.max(this.uh, this.frameH() * 0.05);
      ph.addVel(b, (Math.random() - 0.5) * R * 2, -R * 5, (Math.random() - 0.5) * 8);
      u.qv += 3;
      if (LIVING[this.mc]) { u.expr = 'wow'; sfx.voice(this.unit.tr.voice); } else sfx.pop();
      return;
    }
  }
  // たっている ものを つつく
  let best = null, bd = Math.max(this.uh * 1.2, 30 / this.cam.z);
  for (const u of this.units) {
    if (u.mode !== 'actor') continue;
    const d = Math.hypot(u.x - x, u.y - y);
    if (d < bd) { bd = d; best = u; }
  }
  if (best) {
    best.qv += 4; sfx.voice(this.unit.tr.voice);
    fx.emote(best, 'note', { life: 1 });
    return;
  }
  if (B && B.mode !== 'gone' && hitBig(this, B, x, y)) {
    B.qv += 2.2; sfx.voice(this.big.tr.voice); B.expr = 'laugh';
    fx.emote(B, 'note', { life: 1 });
    return;
  }
  if (ph) { this.kick(x, y); }
};

function hitBig(S, B, x, y) { return Math.abs(x - B.x) < B.w / 2 && Math.abs(y - B.y) < B.h / 2; }

P.drag = function (x, y) { if (this.grab) { this.grab.x = x; this.grab.y = y; } };
P.letGo = function () { this.grab = null; };
