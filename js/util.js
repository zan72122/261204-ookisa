// べんりな かんすう
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => t * t * (3 - 2 * t);
export const sign = (v) => (v < 0 ? -1 : 1);

export const ease = {
  lin: (t) => t,
  in2: (t) => t * t,
  out2: (t) => 1 - (1 - t) * (1 - t),
  io2: (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)),
  in3: (t) => t * t * t,
  out3: (t) => 1 - Math.pow(1 - t, 3),
  io3: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outBack: (t) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  outElastic: (t) => (t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1),
  outBounce: (t) => {
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  },
};

// らんすう（たねつき）
export class Rng {
  constructor(seed) { this.s = (seed >>> 0) || 1; }
  f() {
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a, b) { return a + (b - a) * this.f(); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  pick(arr) { return arr[Math.floor(this.f() * arr.length)]; }
  chance(p) { return this.f() < p; }
  sign() { return this.f() < 0.5 ? -1 : 1; }
  // おもみつき えらび: [[値, おもみ], ...]
  weighted(list) {
    let sum = 0;
    for (const [, w] of list) sum += w;
    let r = this.f() * sum;
    for (const [v, w] of list) { r -= w; if (r <= 0) return v; }
    return list[list.length - 1][0];
  }
}

export function hash(n) {
  let t = (n * 374761393 + 668265263) | 0;
  t = Math.imul(t ^ (t >>> 13), 1274126177);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}

// ---------------------------------------------------------------
// コルーチン： function* の なかで
//   yield 0.5        … 0.5びょう まつ
//   yield () => ok   … ok に なるまで まつ
//   yield tween      … トゥイーンが おわるまで まつ
//   yield            … 1フレーム まつ
// ---------------------------------------------------------------
export class Co {
  constructor() { this.list = []; }
  run(gen) {
    if (typeof gen === 'function') gen = gen();
    const t = { g: gen, wait: 0, cond: null, done: false };
    this.list.push(t);
    this._step(t);
    return t;
  }
  _step(t) {
    let r;
    try { r = t.g.next(); } catch (e) { console.error(e); t.done = true; return; }
    if (r.done) { t.done = true; return; }
    const v = r.value;
    t.wait = 0; t.cond = null;
    if (typeof v === 'number') t.wait = v;
    else if (typeof v === 'function') t.cond = v;
    else if (v && typeof v === 'object') t.cond = () => v.done;
  }
  update(dt) {
    const l = this.list;
    for (let i = 0; i < l.length; i++) {
      const t = l[i];
      if (t.done) continue;
      if (t.wait > 0) { t.wait -= dt; if (t.wait > 0) continue; }
      if (t.cond && !t.cond()) continue;
      this._step(t);
    }
    if (l.length > 64 || (l.length && l[0].done)) this.list = l.filter((t) => !t.done);
  }
  stop(t) { if (t) t.done = true; }
  clear() { for (const t of this.list) t.done = true; this.list = []; }
}

// トゥイーン
export class Tweens {
  constructor() { this.list = []; }
  to(obj, props, dur, fn, delay) {
    const tw = { obj, props, from: null, dur: Math.max(dur, 1e-4), fn: fn || ease.io2, t: -(delay || 0), done: false };
    this.list.push(tw);
    return tw;
  }
  update(dt) {
    const l = this.list;
    let anyDone = false;
    for (let i = 0; i < l.length; i++) {
      const tw = l[i];
      if (tw.done) { anyDone = true; continue; }
      tw.t += dt;
      if (tw.t < 0) continue;
      if (!tw.from) { tw.from = {}; for (const k in tw.props) tw.from[k] = tw.obj[k]; }
      const u = clamp(tw.t / tw.dur, 0, 1), e = tw.fn(u);
      for (const k in tw.props) tw.obj[k] = tw.from[k] + (tw.props[k] - tw.from[k]) * e;
      if (u >= 1) { tw.done = true; anyDone = true; }
    }
    if (anyDone && l.length > 32) this.list = l.filter((t) => !t.done);
  }
  kill(obj) { for (const tw of this.list) if (tw.obj === obj) tw.done = true; }
  clear() { for (const tw of this.list) tw.done = true; this.list = []; }
}

// かくどを -PI..PI に
export function wrapAngle(a) {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
}

// おおきな かずを 3けたくぎりに
export function fmtNum(n) {
  if (!isFinite(n)) return '∞';
  n = Math.round(n);
  if (n < 1e15) return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  // とても おおきい かず
  let s = BigInt(Math.round(n)).toString();
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
