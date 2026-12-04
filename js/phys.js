// ぶつり（Matter.js を つつむ）＋ みず（たかさの ならび）
import { clamp } from './util.js';

const M = window.Matter;
export const CAT = { UNIT: 1, STATIC: 2, DROP: 4, L2: 8, L3: 16 };

export class Phys {
  // K: 1メートルが なん ぶつりたんい か
  constructor(K, o) {
    o = o || {};
    this.K = K;
    this.engine = M.Engine.create({ enableSleeping: false, positionIterations: 8, velocityIterations: 6 });
    this.g = o.g || 0.0016;
    this.engine.gravity.y = 1;
    this.engine.gravity.scale = this.g;
    this.world = this.engine.world;
    this.acc = 0;
    this.timeScale = 1;
    this.wind = 0;
    this.bodies = [];     // うごく もの
    this.statics = [];
    this.onHit = null;
    const T = 6000, W = 3e7;
    this.ground = M.Bodies.rectangle(0, T / 2, W, T, { isStatic: true, friction: 0.9, restitution: 0.1, label: 'ground',
      collisionFilter: { category: CAT.STATIC, mask: 0xffff } });
    M.Composite.add(this.world, this.ground);
    M.Events.on(this.engine, 'collisionStart', (ev) => {
      if (!this.onHit) return;
      for (const pr of ev.pairs) {
        const a = pr.bodyA, b = pr.bodyB;
        const rvx = a.velocity.x - b.velocity.x, rvy = a.velocity.y - b.velocity.y;
        const sp = Math.sqrt(rvx * rvx + rvy * rvy);
        const sup = pr.collision.supports && pr.collision.supports[0];
        this.onHit(a, b, sp, sup ? sup.x / this.K : a.position.x / this.K, sup ? sup.y / this.K : a.position.y / this.K);
      }
    });
    M.Events.on(this.engine, 'beforeUpdate', () => {
      const gs = this.g;
      for (const b of this.bodies) {
        if (b.lift) b.force.y -= b.mass * gs * b.lift;
        if (b.lift || b.windy) b.force.x += b.mass * gs * this.wind * (b.windy || 1);
      }
    });
  }

  // u: {x,y,rot,w,h}（メートル）
  addBox(u, o) {
    o = o || {};
    const K = this.K;
    const pw = Math.max(u.w * K * (o.shrink || 0.96), o.minPu || 5), ph = Math.max(u.h * K * (o.shrink || 0.96), o.minPu || 5);
    let b;
    const opts = {
      friction: o.friction == null ? 0.6 : o.friction, restitution: o.restitution == null ? 0.1 : o.restitution,
      density: o.density || 0.001, frictionAir: o.frictionAir == null ? 0.006 : o.frictionAir, angle: u.rot || 0,
      frictionStatic: o.frictionStatic == null ? 0.6 : o.frictionStatic,
      collisionFilter: { category: o.cat || CAT.UNIT, mask: o.mask == null ? (CAT.UNIT | CAT.STATIC) : o.mask },
      label: o.label || 'unit',
    };
    if (o.circle) b = M.Bodies.circle(u.x * K, u.y * K, Math.min(pw, ph) / 2, opts);
    else {
      const ch = o.chamfer ? Math.min(pw, ph) * o.chamfer : 0;
      if (ch > 1) opts.chamfer = { radius: ch };
      b = M.Bodies.rectangle(u.x * K, u.y * K, pw, ph, opts);
    }
    b.unit = u;
    if (o.lift) b.lift = o.lift;
    if (o.windy) b.windy = o.windy;
    if (o.vx || o.vy) M.Body.setVelocity(b, { x: (o.vx || 0) * K / 60, y: (o.vy || 0) * K / 60 });
    if (o.va) M.Body.setAngularVelocity(b, o.va / 60);
    M.Composite.add(this.world, b);
    this.bodies.push(b);
    return b;
  }

  // おおきい ものの かたち（うごかない）。item.shape を つかう
  addStaticItem(item, x0, y0, sx, sy, o) {
    o = o || {};
    const K = this.K, out = [];
    const opts = () => ({ isStatic: true, friction: o.friction == null ? 0.5 : o.friction, restitution: o.restitution || 0.1,
      label: o.label || 'big', collisionFilter: { category: CAT.STATIC, mask: 0xffff } });
    let parts = o.parts || item.shape;
    if (o.container && item.inner) {
      const n = item.inner, t = 40;
      parts = [['box', n.x - t, n.y, t, n.h + t], ['box', n.x + n.w, n.y, t, n.h + t], ['box', n.x - t, n.y + n.h, n.w + t * 2, t]];
      // かべは そとがわに ぶあつく
    }
    if (!parts) parts = [['box', item.aw * 0.05, item.ah * 0.06, item.aw * 0.9, item.ah * 0.94]];
    for (const p of parts) {
      let b = null;
      if (p[0] === 'box') {
        const w = p[3] * sx * K, h = p[4] * sy * K;
        b = M.Bodies.rectangle((x0 + (p[1] + p[3] / 2) * sx) * K, (y0 + (p[2] + p[4] / 2) * sy) * K, Math.max(w, 2), Math.max(h, 2), opts());
      } else if (p[0] === 'circ') {
        b = M.Bodies.circle((x0 + p[1] * sx) * K, (y0 + p[2] * sy) * K, p[3] * Math.min(sx, sy) * K, opts());
      } else if (p[0] === 'poly') {
        const vs = [];
        for (let i = 0; i < p[1].length; i += 2) vs.push({ x: (x0 + p[1][i] * sx) * K, y: (y0 + p[1][i + 1] * sy) * K });
        const c = M.Vertices.centre(vs);
        b = M.Bodies.fromVertices(c.x, c.y, [vs], opts());
      }
      if (b) { M.Composite.add(this.world, b); this.statics.push(b); out.push(b); }
    }
    return out;
  }
  addStaticBox(x, y, w, h, o) {
    o = o || {};
    const K = this.K;
    const b = M.Bodies.rectangle(x * K, y * K, w * K, h * K, { isStatic: true, friction: o.friction == null ? 0.6 : o.friction,
      restitution: o.restitution || 0.1, label: o.label || 'wall', angle: o.angle || 0, collisionFilter: { category: CAT.STATIC, mask: 0xffff } });
    M.Composite.add(this.world, b); this.statics.push(b);
    return b;
  }
  removeStatic(b) { M.Composite.remove(this.world, b); const i = this.statics.indexOf(b); if (i >= 0) this.statics.splice(i, 1); }
  moveStatic(b, dx, dy) { M.Body.setPosition(b, { x: b.position.x + dx * this.K, y: b.position.y + dy * this.K }); }

  remove(b) {
    if (!b) return;
    M.Composite.remove(this.world, b);
    const i = this.bodies.indexOf(b);
    if (i >= 0) this.bodies.splice(i, 1);
    if (b.unit && b.unit.body === b) b.unit.body = null;
  }
  setVel(b, vx, vy, va) {
    M.Sleeping && M.Sleeping.set(b, false);
    M.Body.setVelocity(b, { x: vx * this.K / 60, y: vy * this.K / 60 });
    if (va != null) M.Body.setAngularVelocity(b, va / 60);
  }
  addVel(b, vx, vy, va) {
    M.Body.setVelocity(b, { x: b.velocity.x + vx * this.K / 60, y: b.velocity.y + vy * this.K / 60 });
    if (va) M.Body.setAngularVelocity(b, b.angularVelocity + va / 60);
  }
  vel(b) { return { x: b.velocity.x * 60 / this.K, y: b.velocity.y * 60 / this.K }; }
  bodyAt(x, y, slop) {
    const K = this.K;
    let hit = M.Query.point(this.bodies, { x: x * K, y: y * K });
    if (hit.length) return hit[0];
    if (slop) {
      let best = null, bd = slop * K;
      for (const b of this.bodies) {
        const d = Math.hypot(b.position.x - x * K, b.position.y - y * K);
        if (d < bd) { bd = d; best = b; }
      }
      return best;
    }
    return null;
  }
  step(dt) {
    this.acc += dt * 1000 * this.timeScale;
    let n = 0;
    const h = 1000 / 60;
    while (this.acc >= h && n < 3) {
      M.Engine.update(this.engine, h);
      this.acc -= h; n++;
    }
    if (this.acc > h * 3) this.acc = 0;
    for (const b of this.bodies) {
      const u = b.unit;
      if (!u) continue;
      u.x = b.position.x / this.K; u.y = b.position.y / this.K; u.rot = b.angle;
    }
  }
  // うごきが おさまった?
  energy() {
    let e = 0;
    for (const b of this.bodies) e += b.speed + Math.abs(b.angularSpeed) * 20;
    return this.bodies.length ? e / this.bodies.length : 0;
  }
  dispose() {
    M.Events.off(this.engine);
    M.Composite.clear(this.world, false);
    M.Engine.clear(this.engine);
    this.bodies.length = 0; this.statics.length = 0;
  }
}

// ---------------------------------------------------------------
// みず：よこに ならんだ マスの たかさ で あらわす（よこから みた ず）
// ---------------------------------------------------------------
export class Water {
  // x0..x1: はんい（m） / y: そこの たかさ（ワールドy） / S: ばめんの スケール（m）
  constructor(o) {
    this.x0 = o.x0; this.x1 = o.x1; this.y = o.y || 0;
    this.n = o.n || 160;
    this.dx = (this.x1 - this.x0) / this.n;
    this.h = new Float32Array(this.n);
    this.f = new Float32Array(this.n + 1);
    this.S = o.S || 1;
    this.G = this.S * (o.g || 40);
    this.hmin = o.hmin == null ? this.S * 0.04 : o.hmin;
    this.walls = !!o.walls;       // かべ あり（いれもの）
    this.rim = o.rim || Infinity; // これより たかいと あふれる
    this.col = o.col || '#6ecbf5';
    this.onSpill = o.onSpill || null;
    this.front = o.front == null ? 1 : o.front;
    this.t = 0;
    this.area = 0;
  }
  cell(x) { return clamp(Math.floor((x - this.x0) / this.dx), 0, this.n - 1); }
  add(x, area, spread) {
    const c = this.cell(x), r = spread || 1;
    let n = 0;
    for (let i = c - r; i <= c + r; i++) if (i >= 0 && i < this.n) n++;
    for (let i = c - r; i <= c + r; i++) if (i >= 0 && i < this.n) this.h[i] += area / this.dx / n;
    this.area += area;
  }
  surface(x) { return this.y - this.h[this.cell(x)]; }
  depth(x) { return this.h[this.cell(x)]; }
  update(dt) {
    const sub = 3, n = this.n, h = this.h, f = this.f, dx = this.dx;
    const d = dt / sub, damp = Math.exp(-1.6 * d);
    this.t += dt;
    for (let s = 0; s < sub; s++) {
      for (let i = 1; i < n; i++) {
        const a = h[i - 1], b = h[i];
        const dep = Math.max(a, b);
        let q = f[i] + d * this.G * (a - b) * dep / dx;
        q *= damp;
        // かわいた じめんへは うすすぎると ひろがらない
        if (q > 0 && a < this.hmin && b < a) q = 0;
        if (q < 0 && b < this.hmin && a < b) q = 0;
        // ながれすぎ ぼうし
        const lim = 0.24 * dx / d;
        if (q > a * lim) q = a * lim;
        if (q < -b * lim) q = -b * lim;
        f[i] = q;
      }
      f[0] = 0; f[n] = 0;
      for (let i = 0; i < n; i++) {
        h[i] += d * (f[i] - f[i + 1]) / dx;
        if (h[i] < 0) h[i] = 0;
      }
      // すこし ならす（ぎざぎざ ぼうし）
      let prev = h[0];
      for (let i = 1; i < n - 1; i++) {
        const cur = h[i];
        if (cur > 0 && prev > 0 && h[i + 1] > 0) h[i] = cur + 0.12 * (prev - 2 * cur + h[i + 1]);
        prev = cur;
      }
      if (this.rim < Infinity) {
        for (const i of [0, n - 1]) {
          if (h[i] > this.rim) {
            const ex = (h[i] - this.rim) * 0.5;
            h[i] -= ex;
            this.area -= ex * dx;
            if (this.onSpill) this.onSpill(i === 0 ? this.x0 : this.x1, this.y - this.rim, ex * dx, i === 0 ? -1 : 1);
          }
        }
      }
    }
  }
  // なみを おこす
  slosh(x, amt) {
    const c = this.cell(x);
    for (let i = 1; i < this.n; i++) this.f[i] += amt * (i > c ? 1 : -1) * Math.exp(-Math.abs(i - c) * 0.08);
  }
  draw(c, cam) {
    const n = this.n, h = this.h, dx = this.dx;
    let i0 = -1, i1 = -1;
    const eps = this.S * 1e-4;
    for (let i = 0; i < n; i++) if (h[i] > eps) { if (i0 < 0) i0 = i; i1 = i; }
    if (i0 < 0) return;
    const yb = cam.sy(this.y), z = cam.z;
    const fr = this.front, walls = this.walls;
    c.save();
    c.lineJoin = 'round'; c.lineCap = 'round';
    let s = i0;
    while (s <= i1) {
      while (s <= i1 && h[s] <= eps) s++;
      if (s > i1) break;
      let e = s;
      while (e + 1 <= i1 && h[e + 1] > eps) e++;
      const m = e - s + 1;
      // はしっこを まるく
      const hh = (i) => {
        let v = h[i];
        if (!walls) { const k = Math.min(i - s, e - i) + 0.5; if (k < 3) v *= Math.sqrt(k / 3); }
        return v * z + Math.sin(this.t * 3 + i * 0.5) * Math.min(v, this.S * 0.01) * z;
      };
      const X = (i) => cam.sx(this.x0 + (i + 0.5) * dx);
      const xa = cam.sx(this.x0 + s * dx), xb = cam.sx(this.x0 + (e + 1) * dx);
      const top = () => {
        c.lineTo(xa, yb - (walls ? hh(s) : 0));
        for (let i = s; i < e; i++) c.quadraticCurveTo(X(i), yb - hh(i), (X(i) + X(i + 1)) / 2, yb - (hh(i) + hh(i + 1)) / 2);
        c.lineTo(X(e), yb - hh(e));
        c.lineTo(xb, yb - (walls ? hh(e) : 0));
      };
      c.beginPath();
      c.moveTo(xa, yb);
      top();
      c.lineTo(xb, yb);
      if (fr > 0) {
        // てまえがわ（ゆかに ひろがる ぶぶん）
        for (let i = e; i >= s; i--) {
          const k = Math.min(1, (Math.min(i - s, e - i) + 0.5) / Math.max(2, m * 0.2));
          c.lineTo(X(i), yb + Math.min(h[i] * 0.6 + this.S * 0.04, this.S * 0.3) * z * fr * Math.sqrt(k));
        }
      }
      c.closePath();
      c.globalAlpha = 0.8;
      c.fillStyle = this.col;
      c.fill();
      c.globalAlpha = 0.9;
      c.strokeStyle = '#e8f9ff';
      c.lineWidth = Math.max(1.5, Math.min(4, this.S * 0.02 * z));
      c.beginPath();
      c.moveTo(xa, yb - (walls ? hh(s) : 0));
      top();
      c.stroke();
      s = e + 1;
    }
    c.restore();
  }
}
