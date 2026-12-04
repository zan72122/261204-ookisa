// 「ひろさ」モードの げんじつ：うかんでいた おおきい ものが おちてくる
import { Show, FZ } from './show.js';
import { clamp, lerp, ease, TAU } from './util.js';
import { sfx } from './audio.js';

const P = Show.prototype;
const FLEE = { person: 1, animal: 1, heavyAnimal: 1, swarm: 1, vehicle: 1 };

// ゆかの うえの かんたんな ぶつり（はねる・ころがる）
P.tickFloor = function (dt) {
  const G = this.frameH() * 3.2, us = this.units;
  for (let i = 0; i < us.length; i++) {
    const u = us[i];
    if (u.fmode !== 'ball' || u.mode === 'gone') continue;
    u.ve -= G * dt;
    u.e += u.ve * dt;
    u.x += u.vx * dt; u.fz += u.vz * dt;
    if (u.e <= 0) {
      u.e = 0;
      if (u.ve < -G * 0.06) {
        u.ve = -u.ve * (u.rest || 0.45);
        u.qv += 1.6;
        if (this.unit.tr.bouncy) sfx.bounce(); else sfx.thud(0.25);
      } else u.ve = 0;
      const k = Math.exp(-(u.fric || 1.6) * dt);
      u.vx *= k; u.vz *= k;
    }
    if (u.roll) u.rot += (u.vx / (u.cw * 0.5)) * dt;
  }
  this.sortT = (this.sortT || 0) + dt;
  if (this.sortT > 0.1) { this.sortT = 0; us.sort((a, b) => a.fz - b.fz); }
};

function* hopFloor(S, u, tx, tz, dur, height) {
  const x0 = u.x, z0 = u.fz;
  let t = 0;
  while (t < 1) {
    t = Math.min(1, t + S.dt / dur);
    u.x = lerp(x0, tx, t); u.fz = lerp(z0, tz, t);
    u.e = Math.sin(t * Math.PI) * height;
    yield;
  }
  u.e = 0;
}

// あしもとの そとへ にげる さき
P.fleeTarget = function (u, k) {
  const W = this.bw, D = this.bd, cz = D / 2;
  let dx = u.x / (W / 2), dz = (u.fz - cz) / (D / 2);
  let d = Math.hypot(dx, dz);
  if (d < 0.05) { const a = this.rng.range(0, TAU); dx = Math.cos(a); dz = Math.sin(a); d = 1; }
  dx /= d; dz /= d;
  // てまえ か よこ に にげる（おくは みえにくい）
  if (dz < -0.2) { dz *= 0.35; const n = Math.hypot(dx, dz) || 1; dx = (dx || this.rng.sign() * 0.5) / n; dz /= n; }
  const r = k * (1 + this.rng.range(0, 0.35));
  return { x: dx * (W / 2) * r + Math.sign(dx || 1) * u.w * 0.5, z: cz + dz * (D / 2) * r + (dz > 0 ? u.cd : 0) };
};

P.realFloor = function* () {
  const B = this.bigU, mc = this.mc, us = this.units, fx = this.fx, rng = this.rng, S = this;
  this.tick = (dt) => this.tickFloor(dt);
  if (!B) { yield* this.floorFree(mc); return; }
  const W = this.bw, D = this.bd, cz = D / 2, uh = this.uh;
  const flee = !!FLEE[mc];
  // おおきい ものが「あっ」
  B.expr = 'scared';
  this.tw.to(B, { alpha: 1 }, 0.2);
  fx.emote(B, 'bang', { life: 0.9 });
  sfx.scared();
  for (let k = 0; k < 4; k++) this.tw.to(B, { rot: (k % 2 ? 1 : -1) * 0.05 }, 0.09, null, k * 0.09);
  this.tw.to(B, { rot: 0 }, 0.09, null, 0.36);
  yield 0.4;
  if (flee) {
    // にげろ〜！
    sfx.voice(this.unit.tr.voice);
    for (const u of us) {
      if (u.shown <= 0) continue;
      u.expr = 'scared';
      u.mode = 'actor';
      const tg = this.fleeTarget(u, 1.35);
      const delay = rng.range(0, 0.22);
      u.flip = tg.x < u.x;
      this.co.run(function* () {
        yield delay;
        const dist = Math.hypot(tg.x - u.x, (tg.z - u.fz) * FZ);
        const hops = clamp(Math.round(dist / (u.cw * 1.2)), 2, 5);
        const x0 = u.x, z0 = u.fz;
        for (let h = 1; h <= hops; h++) {
          yield* hopFloor(S, u, lerp(x0, tg.x, h / hops), lerp(z0, tg.z, h / hops), 0.55 / hops, uh * 0.3);
        }
        u.expr = 'worry';
      });
    }
    if (mc === 'vehicle') sfx.honk();
    yield 0.62;
  } else {
    for (const u of us) u.expr = mc === 'soft' ? 'happy' : 'scared';
    yield 0.2;
  }
  // どすーん
  sfx.slideDown();
  let landE = 0;
  if (mc === 'rigid' || mc === 'building') landE = uh * 0.92;
  if (mc === 'soft') landE = uh * 0.3;
  if (mc === 'floaty') {
    // ふうせんが ぱんぱん われる
    const list = us.filter((u) => u.shown > 0);
    this.co.run(function* () {
      let k = 0;
      for (const u of list) {
        u.mode = 'gone';
        if (k < 40) fx.confetti(u.x, u.fz * FZ - uh * 0.5, Math.max(uh * 0.2, 3 / S.cam.z), 6, { arc: 6.3 });
        sfx.balloonPop();
        if (++k % Math.ceil(list.length / 12) === 0) yield 0.03;
      }
    });
  }
  yield this.tw.to(B, { e: landE }, 0.4, ease.in2);
  this.cam.shake(14);
  sfx.bigThud();
  B.qv += 1.6;
  const dsz = Math.max(W * 0.05, 4 / this.cam.z);
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * TAU;
    fx.add({ type: 'puff', x: Math.cos(a) * W * 0.5, y: (cz + Math.sin(a) * D * 0.5) * FZ, vx: Math.cos(a) * W * 0.5, vy: Math.sin(a) * D * 0.25,
      drag: 2.5, size: dsz, life: 0.7, col: '#fff7e6' });
  }

  switch (mc) {
    case 'round': {
      // ストライク！ ぽーんと とびちる
      B.expr = 'wow';
      for (const u of us) {
        if (u.shown <= 0) continue;
        const tg = this.fleeTarget(u, 1);
        const dx = tg.x - u.x, dz = tg.z - u.fz, d = Math.hypot(dx, dz) || 1;
        const sp = W * rng.range(0.5, 1.3) + this.uw * 3;
        u.fmode = 'ball'; u.vx = dx / d * sp; u.vz = dz / d * sp * 0.8; u.ve = this.frameH() * rng.range(0.8, 1.6);
        u.rest = this.unit.tr.bouncy ? 0.7 : 0.4; u.roll = true; u.fric = 1.1; u.expr = 'laugh'; u.mode = 'actor';
        if (u.kx * u.kz > 1) u.roll = false;
      }
      yield 2.4;
      B.expr = 'laugh'; sfx.giggle();
      for (const u of us) u.expr = 'happy';
      yield 0.8;
      break;
    }
    case 'floaty': {
      B.expr = 'wow';
      yield 0.8;
      B.expr = 'laugh'; sfx.giggle(); B.qv += 1.5;
      yield 0.9;
      break;
    }
    case 'liquid': case 'melty': {
      // ばしゃーん
      const col = mc === 'melty' ? '#ffb3c7' : '#6ecbf5';
      for (const u of us) u.mode = 'gone';
      sfx.splash(1);
      const pud = { t: 0, grow: 0, behind: false, x0: 0, x1: 0, update(dt) { this.t += dt; this.grow = Math.min(1, this.grow + dt * 1.8); }, draw() {},
        gl() { const k = 1 + 0.3 * ease.out3(this.grow); return { x: 0, z: cz, rx: W / 2 * k, rz: D / 2 * k, col, t: this.t }; },
        drawFlat(c, cam) {
          const k = 1 + 0.3 * ease.out3(this.grow);
          const x = cam.sx(0), y = cam.sy(cz * FZ), rx = W / 2 * k * cam.z, ry = D / 2 * FZ * k * cam.z;
          c.save();
          c.globalAlpha = 0.78; c.fillStyle = col;
          c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill();
          c.strokeStyle = '#e8f9ff'; c.lineWidth = 2.5;
          for (let q = 0; q < 3; q++) {
            const kk = (this.t * 0.5 + q / 3) % 1;
            c.globalAlpha = (1 - kk) * 0.7;
            c.beginPath(); c.ellipse(x, y, rx * (0.35 + kk * 0.6), ry * (0.35 + kk * 0.6), 0, 0, TAU); c.stroke();
          }
          c.restore();
        } };
      this.waters.push(pud);
      for (let k = 0; k < 22; k++) {
        const a = (k / 22) * TAU;
        fx.drops(Math.cos(a) * W * 0.45, (cz + Math.sin(a) * D * 0.45) * FZ, Math.max(W * 0.03, 3 / this.cam.z), 4,
          { arc: 1.2, speed: 1.6, vx: Math.cos(a) * W * 0.6, col, g: 22, floor: (cz + Math.sin(a) * D * 0.6) * FZ });
      }
      B.expr = 'squeeze';
      yield 0.7;
      for (let k = 0; k < 6; k++) {
        this.tw.to(B, { rot: (k % 2 ? 1 : -1) * 0.06 }, 0.07);
        fx.drops(B.x + rng.range(-0.4, 0.4) * W, B.y - B.h * 0.2, Math.max(W * 0.02, 2 / this.cam.z), 3, { speed: 0.7, col, floor: cz * FZ });
        sfx.drip();
        yield 0.08;
      }
      this.tw.to(B, { rot: 0 }, 0.1);
      if (mc === 'melty' && this.big.mat === 'living') { B.expr = 'yum'; fx.emote(B, 'heart', { life: 1.6 }); sfx.munch(); }
      else { B.expr = 'laugh'; sfx.giggle(); }
      yield 1;
      break;
    }
    case 'soft': {
      // トランポリン
      B.expr = 'wow';
      let hgt = this.hoverE * 0.7;
      for (let k = 0; k < 3; k++) {
        for (const u of us) { u.sy = 0.4; u.sx = 1.25; this.tw.to(u, { sy: 1, sx: 1 }, 0.45, ease.outElastic); u.qv += 2; }
        sfx.boing(); sfx.squish();
        B.qv += 1.2; B.expr = 'laugh';
        yield this.tw.to(B, { e: hgt }, 0.33, ease.out2);
        yield this.tw.to(B, { e: landE }, 0.33, ease.in2);
        hgt *= 0.55;
      }
      for (const u of us) { u.sy = 0.5; u.sx = 1.2; this.tw.to(u, { sy: 0.8, sx: 1.08 }, 0.4, ease.outElastic); u.expr = 'happy'; }
      this.tw.to(B, { e: uh * 0.7 }, 0.2);
      sfx.squish();
      fx.emote(B, 'note', { life: 1.6 });
      yield 1.2;
      break;
    }
    case 'rigid': case 'building': {
      // うえに のっかっちゃった
      B.expr = 'worry'; fx.emote(B, 'sweat', { life: 2.4 });
      let k = 0;
      for (const u of us) { u.expr = 'squeeze'; u.qv += 1.5; if (u.single && k++ < 6) fx.emote(u, 'anger', { life: 2 }); }
      sfx.angry();
      for (let q = 0; q < 5; q++) { this.tw.to(B, { rot: (q % 2 ? 1 : -1) * 0.04 }, 0.14); if (q % 2) sfx.creak(); yield 0.15; }
      this.tw.to(B, { rot: 0 }, 0.1);
      sfx.angry();
      yield 0.5;
      // そろーっと よこへ おりる
      const tx = (W * 0.5 + B.w * 0.62) * (rng.sign());
      const x0 = B.x;
      for (let t = 0; t < 1; t += this.dt / 0.6) {
        const e = t * t * (3 - 2 * t);
        B.x = lerp(x0, tx, e); B.e = landE * (1 - e) + Math.sin(e * Math.PI) * uh * 2.5;
        yield;
      }
      B.x = tx; B.e = 0; B.qv += 1.5;
      sfx.thud(0.8); this.cam.shake(6);
      for (const u of us) { u.expr = 'happy'; u.qv += 1.2; }
      B.expr = 'happy';
      fx.emote(B, 'note', { life: 1.4 });
      sfx.chime();
      yield 1;
      // わくを ひろげる
      const fa = this.frameAll, ex = Math.abs(tx) + B.w * 0.6;
      this.frame({ x0: Math.min(fa.x0, -ex), x1: Math.max(fa.x1, ex), y0: fa.y0, y1: fa.y1 }, { speed: 2.5 });
      yield 0.6;
      break;
    }
    default: { // にげた あと
      B.expr = 'worry';
      yield 0.5;
      const singles = us.filter((u) => u.kx * u.kz === 1 && u.mode !== 'gone');
      if (mc === 'person') {
        for (const u of us) { u.expr = 'angry'; u.flip = u.x > 0; }
        for (const u of singles.slice(0, 10)) fx.emote(u, 'anger', { life: 2 });
        fx.emote(B, 'sweat', { life: 2.2 });
        for (let k = 0; k < 3; k++) {
          sfx.angry();
          for (const u of us) if (rng.chance(0.6)) u.qv += 2;
          this.tw.to(B, { rot: 0.07 }, 0.14); this.tw.to(B, { rot: 0 }, 0.14, null, 0.16);
          yield 0.5;
        }
        for (const u of us) u.expr = 'laugh';
        B.expr = 'happy'; sfx.giggle();
        yield 1;
        for (const u of us) u.expr = 'happy';
      } else if (mc === 'swarm') {
        // ありが あつまって くすぐる
        for (const u of us) {
          u.expr = 'happy';
          this.tw.to(u, { x: u.x * 0.55, fz: cz + (u.fz - cz) * 0.5 + D * 0.25 }, 0.9, ease.io2);
        }
        yield 0.9;
        B.expr = 'laugh';
        for (let k = 0; k < 5; k++) { sfx.giggle(); B.qv += 1.4; this.tw.to(B, { rot: (k % 2 ? 1 : -1) * 0.04 }, 0.2); yield 0.3; }
        this.tw.to(B, { rot: 0 }, 0.2);
        fx.emote(B, 'note', { life: 1.5 });
        yield 0.6;
      } else if (mc === 'vehicle') {
        sfx.honk();
        for (const u of us) { u.expr = 'angry'; }
        for (const u of singles.slice(0, 8)) fx.emote(u, 'anger', { life: 1.2 });
        yield 0.9;
        let i = 0;
        for (const u of us) {
          const dir = u.x >= 0 ? 1 : -1, delay = Math.min(1.5, i++ * 0.1);
          this.co.run(function* () { yield delay; u.expr = 'happy'; yield* S.floorOff(u, dir, S.unit.tr.fast ? 16 : 7, true); });
        }
        B.expr = 'laugh';
        yield 2;
      } else {
        // どうぶつ：いくつかは どこかへ、いくつかは のんびり
        sfx.voice(this.unit.tr.voice);
        let i = 0;
        for (const u of us) {
          u.expr = 'happy';
          if (rng.chance(0.5)) {
            const dir = u.x >= 0 ? 1 : -1, delay = Math.min(1.5, i++ * 0.12);
            this.co.run(function* () { yield delay; yield* S.floorOff(u, dir, mc === 'heavyAnimal' ? 2.5 : 5); });
          } else if (u.kx * u.kz === 1 && rng.chance(0.4)) { u.expr = 'sleep'; fx.emote(u, 'zzz', { life: 4 }); }
        }
        B.expr = 'laugh'; sfx.giggle();
        yield 2;
      }
      B.expr = 'happy';
    }
  }
};

// がめんの そとへ（ゆか モード）
P.floorOff = function* (u, dir, speedK, smooth) {
  const S = this;
  u.flip = dir < 0;
  const step = u.cw * 0.8, sp = u.cw * speedK;
  let guard = 0, v = 0;
  while (guard++ < 500) {
    const vw = S.cam.view();
    if ((dir > 0 && u.x - u.w > vw.x1) || (dir < 0 && u.x + u.w < vw.x0)) break;
    if (smooth) { v = Math.min(sp * 3, v + sp * 3 * S.dt); u.x += dir * v * S.dt; yield; }
    else yield* hopFloor(S, u, u.x + dir * step, u.fz, step / sp, u.ch * 0.16);
  }
  u.mode = 'gone';
};

// おなじ もの どうし（おおきい ものが ない）
P.floorFree = function* (mc) {
  const us = this.units, rng = this.rng, fx = this.fx, S = this;
  const uh = this.uh;
  switch (mc) {
    case 'round':
      sfx.slideDown();
      for (const u of us) {
        const a = rng.range(0, TAU), sp = this.uw * rng.range(2, 6);
        u.fmode = 'ball'; u.vx = Math.cos(a) * sp; u.vz = Math.sin(a) * sp; u.ve = uh * rng.range(1, 3); u.roll = true; u.fric = 0.8;
        u.rest = this.unit.tr.bouncy ? 0.7 : 0.4; u.expr = 'laugh'; u.mode = 'actor';
      }
      yield 2.5;
      break;
    case 'floaty':
      sfx.whoosh();
      for (const u of us) { u.expr = 'happy'; u.mode = 'actor'; this.tw.to(u, { e: this.frameH() * 2, x: u.x + rng.range(-2, 2) * this.uw }, rng.range(1.6, 2.8), ease.in2); }
      yield 2.6;
      for (const u of us) u.mode = 'gone';
      break;
    case 'liquid': case 'melty': {
      const col = mc === 'melty' ? '#ffb3c7' : '#6ecbf5';
      sfx.splash(1);
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const u of us) { x0 = Math.min(x0, u.x - u.w / 2); x1 = Math.max(x1, u.x + u.w / 2); z0 = Math.min(z0, u.fz - u.cd / 2); z1 = Math.max(z1, u.fz + u.cd / 2); u.mode = 'gone'; fx.drops(u.x, u.fz * FZ - uh * 0.4, uh * 0.15, 3, { col, speed: 0.6, floor: u.fz * FZ }); }
      const cx = (x0 + x1) / 2, czz = (z0 + z1) / 2, rx = (x1 - x0) / 2, rz = (z1 - z0) / 2;
      this.waters.push({ t: 0, grow: 0, update(dt) { this.t += dt; this.grow = Math.min(1, this.grow + dt * 1.5); }, draw() {},
        gl() { const k = 1 + 0.4 * ease.out3(this.grow); return { x: cx, z: czz, rx: rx * k * 1.1, rz: rz * k * 1.3, col, t: this.t }; },
        drawFlat(c, cam) {
          const k = 1 + 0.4 * ease.out3(this.grow);
          c.save(); c.globalAlpha = 0.78; c.fillStyle = col;
          c.beginPath(); c.ellipse(cam.sx(cx), cam.sy(czz * FZ), rx * k * cam.z * 1.1, rz * FZ * k * cam.z * 1.3, 0, 0, TAU); c.fill(); c.restore();
        } });
      yield 1.6;
      break;
    }
    case 'person': case 'animal': case 'heavyAnimal': case 'swarm': {
      sfx.voice(this.unit.tr.voice);
      for (const u of us) {
        u.mode = 'actor'; u.expr = 'happy';
        const dir = rng.sign(), delay = rng.range(0, 1);
        if (rng.chance(0.5)) this.co.run(function* () { yield delay; yield* S.floorOff(u, dir, 4.5); });
        else if (rng.chance(0.4)) fx.emote(u, 'note', { life: 1.6 });
        else { u.expr = 'laugh'; u.qv += 2; }
      }
      yield 2.4;
      break;
    }
    case 'vehicle': {
      sfx.honk();
      let i = 0;
      for (const u of us) { const dir = rng.sign(), delay = i++ * 0.15; u.mode = 'actor'; this.co.run(function* () { yield delay; yield* S.floorOff(u, dir, 7, true); }); }
      yield 2.4;
      break;
    }
    default:
      for (const u of us) { u.expr = 'happy'; u.qv += 1.5; }
      sfx.ding();
      for (const u of us.slice(0, 8)) fx.emote(u, 'happy', { life: 1.6 });
      yield 1.4;
  }
};

P.pokeFloor = function (x, y) {
  const B = this.bigU, fx = this.fx;
  let best = null, bd = Math.max(this.uh * 1.1, 34 / this.cam.z);
  for (const u of this.units) {
    if (u.mode === 'gone' || u.shown <= 0) continue;
    const d = Math.hypot(u.x - x, (u.fz * FZ - u.e - u.ch / 2) - y);
    if (d < bd) { bd = d; best = u; }
  }
  if (best) {
    best.fmode = 'ball'; best.mode = 'actor';
    best.ve = this.frameH() * 0.9; best.vx = (Math.random() - 0.5) * this.uw * 3; best.vz = (Math.random() - 0.5) * this.uw * 2;
    best.rest = 0.5; best.qv += 3;
    if (this.unit.mat === 'living') { sfx.voice(this.unit.tr.voice); best.expr = 'wow'; } else sfx.pop();
    return;
  }
  if (B && B.mode !== 'gone' && Math.abs(x - B.x) < B.w / 2 && Math.abs(y - B.y) < B.h / 2) {
    B.qv += 2.2; sfx.voice(this.big.tr.voice); B.expr = 'laugh';
    fx.emote(B, 'note', { life: 1 });
  }
};
