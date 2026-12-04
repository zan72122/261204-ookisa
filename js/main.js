// おおきさ くらべ — メイン
import { ITEMS, ITEM } from './items.js';
import { setGL, pumpIcons } from './sprites.js';
import { Fx } from './fx.js';
import { UI, FONT } from './ui.js';
import { Show, roundRect } from './show.js';
import './real.js';
import { unlock, sfx, say, setMuted, isMuted } from './audio.js';
import { Co, clamp, lerp, TAU } from './util.js';
import { Renderer } from './gl/renderer.js';
import { ICON_LOOK, ICON_LOOK_DEEP, TITLE_LOOK, lookForShow, motionForShow, tickLook } from './style.js';
import './show_gl.js';
import { spr, put } from './fx_sprites.js';

const Q = new URLSearchParams(location.search);

class Camera {
  constructor() {
    this.x = 0; this.y = -0.6; this.z = 220; this.tx = 0; this.ty = -0.6; this.tz = 220;
    this.speed = 4; this.vw = 1; this.vh = 1;
    this.shk = 0; this.ox = 0; this.oy = 0; this.ax = 0; this.ay = 0;
    this.safe = { l: 112, r: 26, t: 100, b: 58 };
  }
  sx(wx) { return (wx - this.x) * this.z + this.vw / 2 + this.ox; }
  sy(wy) { return (wy - this.y) * this.z + this.vh / 2 + this.oy; }
  wx(sx) { return (sx - this.vw / 2 - this.ox) / this.z + this.x; }
  wy(sy) { return (sy - this.vh / 2 - this.oy) / this.z + this.y; }
  frame(r, o) {
    o = o || {};
    const s = this.safe;
    const aw = this.vw - s.l - s.r, ah = this.vh - s.t - s.b;
    const z = Math.min(aw / (r.x1 - r.x0), ah / (r.y1 - r.y0));
    this.tz = z;
    this.tx = (r.x0 + r.x1) / 2 - ((s.l - s.r) / 2) / z;
    this.ty = (r.y0 + r.y1) / 2 - ((s.t - s.b) / 2) / z;
    if (o.speed) this.speed = o.speed;
    if (o.snap) { this.x = this.tx; this.y = this.ty; this.z = this.tz; }
  }
  // いま うつっている はんい（ワールド）
  view() { return { x0: this.wx(0), x1: this.wx(this.vw), y0: this.wy(0), y1: this.wy(this.vh) }; }
  shake(a) { this.shk = Math.max(this.shk, a); }
  update(dt) {
    const k = 1 - Math.exp(-this.speed * dt);
    const lz = Math.log(this.z), ltz = Math.log(this.tz);
    const w0 = 1 / this.z;
    const nz = Math.exp(lz + (ltz - lz) * k);
    let a = k;
    if (Math.abs(ltz - lz) > 0.03) {
      const w1 = 1 / nz, wt = 1 / this.tz;
      a = clamp((w1 - w0) / (wt - w0), 0, 1);
      a = Math.max(a, k * 0.25);
    }
    this.x += (this.tx - this.x) * a; this.y += (this.ty - this.y) * a;
    this.z = nz;
    this.shk *= Math.exp(-dt * 8);
    if (this.shk > 0.3) { this.ox = (Math.random() - 0.5) * 2 * this.shk; this.oy = (Math.random() - 0.5) * 2 * this.shk; }
    else { this.ox = 0; this.oy = 0; }
    this.ox += this.ax; this.oy += this.ay;     // てもち カメラの ゆれ
  }
}

const cv = document.getElementById('cv');
const c = cv.getContext('2d');

const g = {
  cv, c, vw: 1, vh: 1, dpr: 1, t: 0,
  cam: new Camera(), fx: new Fx(), ui: null, show: null,
  picks: [], state: 'title', co: new Co(),
  speed: +(Q.get('speed') || 1), paused: !!Q.get('paused'),
  lastInput: 0, pickLock: false, demoOn: false, pickFlash: 0,
  _scratch: null,
  scratch() {
    if (!this._scratch) this._scratch = document.createElement('canvas');
    if (this._scratch.width !== cv.width || this._scratch.height !== cv.height) { this._scratch.width = cv.width; this._scratch.height = cv.height; }
    return this._scratch;
  },
};
window.__g = g;

function resize() {
  const vw = window.innerWidth, vh = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  g.vw = vw; g.vh = vh; g.dpr = dpr;
  cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
  g.cam.vw = vw; g.cam.vh = vh;
  if (g.ui) g.ui.layout();
}
// ---- 3D（WebGL2）----
try {
  g.R = new Renderer(document.getElementById('gl'));
  g.rscale = +(Q.get('rs') || 0) || ((window.devicePixelRatio || 1) >= 2 ? 0.8 : 1);
  g.R.load(Q.get('assets') || 'assets/').then(() => {
    setGL(g.R, ICON_LOOK, ICON_LOOK_DEEP);
    g.glReady = true;
    if (g.wantBegin) { g.wantBegin = false; begin(); }
  }).catch((e) => { g.glError = String(e); console.error(e); });
} catch (e) { g.glError = String(e); console.error(e); }
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));
resize();
g.ui = new UI(g);
g.items = ITEMS;

// ------------------------------------------------------------
// ながれ
// ------------------------------------------------------------
function autoMode(a, b) {
  if (a.id === b.id) return 'h';
  if (a.mat === 'liquid' && b.mat === 'liquid') return 'v';
  return a.tr.pref || 'h';
}

g.startShow = function (a, b, mode, opts) {
  if (g.show) g.show.dispose();
  g.fx.clear();
  const seed = Q.get('seed') ? +Q.get('seed') : (Math.random() * 1e9) | 0;
  g.lastPair = [a, b];
  g.show = new Show(g, a, b, mode || autoMode(a, b), seed, opts);
  g.look = lookForShow(g.show); g.look.cam.zf = g.show.nearDepth(g.R); g.show.motion = motionForShow(g.show); g.R.lookId++;
  g.ui.shelfT = 0;
};

g.pick = function (item, auto) {
  if (!auto) g.stopDemo();
  if (g.pickLock) return;
  if (g.picks.length >= 2) g.picks = [];
  if (!g.picks.length) g.autoPicks = 0;
  if (auto) g.autoPicks++;
  g.picks.push(item);
  g.ui.slotPop[g.picks.length - 1] = 1;
  sfx.pick();
  say(item.name);
  if (g.picks.length === 2) {
    g.pickLock = true;
    g.pickFlash = 1;
    const [a, b] = g.picks;
    const opts = g.autoPicks === 2 ? { demo: true } : undefined;
    g.co.run(function* () {
      yield 0.8;
      g.startShow(a, b, undefined, opts);
      yield 0.25;
      g.picks = []; g.pickLock = false; g.pickFlash = 0;
    });
  }
};

g.stopDemo = function () {
  if (g.demoOn) { g.demoOn = false; g.ui.hand.on = false; g.co.stop(g.demoTask); }
  if (g.hintOn) { g.hintOn = false; g.ui.hand.on = false; g.co.stop(g.hintTask); }
};

// みほん（だれも さわらない ときに、かわりに えらんで みせる）
const DEMOS = [['man', 'rocket'], ['cat', 'giraffe'], ['cup', 'bathtub'], ['girl', 'dino'], ['ball', 'house'],
  ['pudding', 'teddy'], ['car', 'shinkansen'], ['apple', 'elephant'], ['dog', 'bus'], ['icecream', 'girl'], ['balloon', 'house']];
let demoIdx = 0;

function* demo(pair) {
  const ui = g.ui, h = ui.hand;
  g.demoOn = true;
  yield 0.7;
  const ids = pair || (Q.get('demo') || 'man,rocket').split(',');
  h.x = g.vw * 0.5; h.y = g.vh * 0.45;
  for (const id of ids) {
    const p = ui.itemCenter(id);
    h.on = true;
    const sx = h.x, sy = h.y;
    for (let t = 0; t < 1; t += g.dt / 0.7) {
      const e = t * t * (3 - 2 * t);
      h.x = lerp(sx, p.x + 8, e); h.y = lerp(sy, p.y + 10, e) - Math.sin(e * Math.PI) * 40;
      yield;
    }
    h.x = p.x + 8; h.y = p.y + 10;
    h.press = 1;
    yield 0.12;
    ui.pressed('i' + ui.items.findIndex((q) => q.id === id));
    g.pick(ITEM[id], true);
    yield 0.55;
  }
  h.on = false;
  g.demoOn = false;
}

// 「ここを おして みて」の ゆび
function* hint() {
  const ui = g.ui, h = ui.hand;
  g.hintOn = true;
  const pool = ITEMS.filter((it) => !g.picks.includes(it));
  const it = pool[Math.floor(Math.random() * pool.length)];
  const p = ui.itemCenter(it.id);
  if (!h.on) { h.x = p.x + 90; h.y = p.y + 120; }
  h.on = true;
  const sx = h.x, sy = h.y;
  for (let t = 0; t < 1; t += g.dt / 0.6) {
    const e = t * t * (3 - 2 * t);
    h.x = lerp(sx, p.x + 8, e); h.y = lerp(sy, p.y + 10, e) - Math.sin(e * Math.PI) * 30;
    yield;
  }
  for (let k = 0; k < 2; k++) { h.press = 1; yield 0.45; }
  yield 0.5;
  h.on = false;
  g.hintOn = false;
}

function begin() {
  if (!g.glReady) { g.wantBegin = true; return; }
  unlock();
  g.state = 'play';
  g.ui.shelfT = 1; g.ui.shelf = 0;
  sfx.fanfare();
  if (Q.get('a') && Q.get('b') && ITEM[Q.get('a')] && ITEM[Q.get('b')]) {
    g.startShow(ITEM[Q.get('a')], ITEM[Q.get('b')], Q.get('m') || undefined, { quiet: !!Q.get('quiet') });
  } else if (!Q.get('nodemo')) {
    g.demoTask = g.co.run(demo());
  }
}

// ------------------------------------------------------------
// にゅうりょく
// ------------------------------------------------------------
const ptr = { down: false, id: null, x: 0, y: 0 };
function pos(e) { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }

cv.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  const p = pos(e);
  g.lastInput = g.t;
  unlock();
  if (g.hintOn) { g.hintOn = false; g.ui.hand.on = false; g.co.stop(g.hintTask); }
  if (g.state === 'title') { begin(); return; }
  const ui = g.ui, hit = ui.hit(p.x, p.y);
  if (hit) {
    switch (hit.type) {
      case 'item': ui.pressed('i' + hit.i); g.pick(hit.item); break;
      case 'random': {
        ui.pressed('i' + hit.i);
        const pool = ITEMS.filter((it) => !g.picks.includes(it));
        g.pick(pool[Math.floor(Math.random() * pool.length)]);
        break;
      }
      case 'star': ui.pressed('star'); sfx.tap(); g.stopDemo(); if (g.show) g.show.toggleMagic(); break;
      case 'aspect':
        ui.pressed('a' + 'hwav'.indexOf(hit.mode)); sfx.pick(); g.stopDemo();
        if (g.show && g.show.mode !== hit.mode) g.startShow(g.show.a, g.show.b, hit.mode, { soft: true });
        break;
      case 'tab':
        ui.pressed('tab'); sfx.tap(); g.stopDemo();
        ui.shelfT = ui.shelfT > 0.5 ? 0 : 1;
        if (!g.pickLock) g.picks = [];
        break;
      case 'sound': setMuted(!isMuted()); break;
    }
    return;
  }
  if (g.show) {
    if (ui.shelf > 0.5 && !g.pickLock) { ui.shelfT = 0; g.picks = []; sfx.tap(); return; }
    ptr.down = true; ptr.id = e.pointerId; ptr.x = p.x; ptr.y = p.y;
    const wx = g.cam.wx(p.x), wy = g.cam.wy(p.y);
    g.fx.sparkle(wx, wy, 7 / g.cam.z, 4, { speed: 0.5 });   // どこを さわっても きらっと こたえる
    g.show.poke(wx, wy);
  }
}, { passive: false });
cv.addEventListener('pointermove', (e) => {
  if (!ptr.down || e.pointerId !== ptr.id) return;
  const p = pos(e);
  ptr.x = p.x; ptr.y = p.y;
  if (g.show) g.show.drag(g.cam.wx(p.x), g.cam.wy(p.y));
}, { passive: false });
function up(e) {
  if (e.pointerId !== ptr.id) return;
  ptr.down = false;
  if (g.show) g.show.letGo();
}
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
for (const ev of ['touchstart', 'touchmove', 'gesturestart', 'contextmenu', 'dblclick'])
  document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });

// ------------------------------------------------------------
// まいフレーム
// ------------------------------------------------------------
function update(dt) {
  g.dt = dt;
  g.t += dt;
  g.co.update(dt);
  if (g.show) g.show.update(dt);
  g.fx.update(dt);
  if (g.show && g.look) tickLook(g.look, g.cam, g.t); else { g.cam.ax = 0; g.cam.ay = 0; }
  g.cam.update(dt);
  g.ui.update(dt);
  // おわったら たなを だす
  const s = g.show;
  if (s && s.state === 'settled' && g.ui.shelfT === 0 && g.t - s.settledAt > 8 && g.t - g.lastInput > 6) g.ui.shelfT = 1;
  // だれも さわらない とき：ゆびで さそう → それでも なければ みほんを みせる
  if (g.state === 'play' && !g.demoOn && !g.hintOn && !g.pickLock && g.ui.shelf > 0.95 && !Q.get('nodemo')) {
    const idle = g.t - g.lastInput;
    if (idle > 20 && !g.picks.length && (!s || s.state === 'settled')) {
      g.lastInput = g.t;
      g.demoTask = g.co.run(demo(DEMOS[++demoIdx % DEMOS.length]));
    } else if (idle > 6 && g.t - (g.hintAt || 0) > 6) {
      g.hintAt = g.t;
      g.hintTask = g.co.run(hint());
    }
  }
}

function drawRotate() {
  // たてむきの ときは「よこに してね」の え（かたむく タブレット）
  const { vw, vh, t } = g;
  c.fillStyle = 'rgba(24,30,44,0.94)'; c.fillRect(0, 0, vw, vh);
  c.save();
  c.translate(vw / 2, vh / 2);
  const k = (Math.sin(t * 2) + 1) / 2;
  c.rotate(-Math.PI / 2 * (k * k * (3 - 2 * k)));
  c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = 26; c.shadowOffsetY = 10;
  let gr = c.createLinearGradient(-60, -85, 60, 85);
  gr.addColorStop(0, '#f4f5f7'); gr.addColorStop(1, '#aeb4bf');
  c.fillStyle = gr; roundRect(c, -60, -85, 120, 170, 18); c.fill();
  c.shadowColor = 'transparent';
  gr = c.createLinearGradient(-50, -74, 50, 74);
  gr.addColorStop(0, '#5fb7ff'); gr.addColorStop(1, '#1f4f9c');
  c.fillStyle = gr; roundRect(c, -51, -75, 102, 150, 9); c.fill();
  gr = c.createLinearGradient(-51, -75, 30, 20);
  gr.addColorStop(0, 'rgba(255,255,255,0.45)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)');
  c.fillStyle = gr; roundRect(c, -51, -75, 102, 150, 9); c.fill();
  c.restore();
}

// ---- 3D の ばめん ----
const TITLE_IDS = ['cat', 'girl', 'elephant', 'giraffe', 'tower'];
const TITLE_H = [0.42, 0.92, 1.5, 2.25, 3.25];
function drawTitleGL(R) {
  const t = g.t;
  let x = -2.6;
  TITLE_IDS.forEach((id, i) => {
    const it = ITEM[id];
    if (!it || !R.has(id)) return;
    const h = TITLE_H[i], w = h * it.aw / it.ah;
    const k = Math.abs(Math.sin(t * 2.2 + i * 0.9));
    const hop = g.state === 'title' ? k * k * h * 0.05 : 0;
    R.item(id, x + w / 2, -h / 2 - hop, w, h * (1 + (g.state === 'title' ? (k - 0.5) * 0.02 : 0)), Math.sin(t * 2.2 + i) * 0.02, false, 1, { seed: i * 0.3, wob: 0.01 });
    x += w + 0.32;
  });
}
function drawTitleOver() {
  const { vw, vh, t } = g;
  c.save();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `900 ${Math.round(vh * 0.085)}px ${FONT}`;
  c.shadowColor = 'rgba(30,20,10,0.45)'; c.shadowBlur = 18; c.shadowOffsetY = 5;
  c.fillStyle = '#fffaf0';
  c.fillText('おおきさ くらべ', vw * 0.36, vh * 0.16);
  // スタート ボタン（ガラスの たま）
  const s = 1 + Math.sin(t * 4) * 0.05, r = vh * 0.12;
  c.translate(vw * 0.36, vh * 0.42); c.scale(s, s);
  let gr = c.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
  gr.addColorStop(0, '#fff3c4'); gr.addColorStop(0.45, '#ffc93a'); gr.addColorStop(1, '#d98a00');
  c.fillStyle = gr;
  c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
  c.shadowColor = 'transparent';
  gr = c.createLinearGradient(0, -r, 0, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = gr;
  c.beginPath(); c.ellipse(0, -r * 0.42, r * 0.62, r * 0.4, 0, 0, TAU); c.fill();
  c.fillStyle = '#fffdf5';
  c.shadowColor = 'rgba(120,60,0,0.5)'; c.shadowBlur = 6; c.shadowOffsetY = 2;
  c.beginPath(); c.moveTo(-r * 0.26, -r * 0.4); c.lineTo(r * 0.48, 0); c.lineTo(-r * 0.26, r * 0.4); c.closePath(); c.fill();
  c.restore();
}
function drawLoading() {
  const { vw, vh, t } = g;
  c.save();
  c.fillStyle = '#1c2230'; c.fillRect(0, 0, vw, vh);
  for (let i = 0; i < 3; i++) {
    const k = Math.abs(Math.sin(t * 3 - i * 0.5));
    c.fillStyle = `rgba(255,236,190,${0.35 + k * 0.6})`;
    c.beginPath(); c.arc(vw / 2 + (i - 1) * 46, vh / 2 - k * 18, 13, 0, TAU); c.fill();
  }
  c.restore();
}
// 3D が つかえない たんまつ（おとなの ひと むけの おしらせ）
function drawNoGL() {
  const { vw, vh } = g;
  c.save();
  c.fillStyle = '#1c2230'; c.fillRect(0, 0, vw, vh);
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffe9be';
  c.font = `700 ${Math.round(vh * 0.04)}px ${FONT}`;
  c.fillText('このたんまつ／ブラウザでは ひょうじ できません', vw / 2, vh * 0.46);
  c.font = `400 ${Math.round(vh * 0.026)}px ${FONT}`;
  c.fillStyle = 'rgba(255,233,190,0.7)';
  c.fillText('WebGL2 に たいおうした ブラウザ（iPadOS 15 いこうの Safari など）で ひらいて ください', vw / 2, vh * 0.54);
  c.restore();
}
// くうきの つぶ（ただよう こな・ひかりの すじの なかの ほこり・みずの あわ）
function drawAir() {
  const L = g.look, a = L && L.air;
  if (!a || !g.show) return;
  const { vw, vh } = g, fps = L.dyn && L.dyn.fps;
  const t = fps ? Math.floor(g.t * fps) / fps : g.t;
  const bub = a.kind === 'bubble', s = spr(bub ? 'bubble' : 'bokeh');
  const fr = (v) => v - Math.floor(v);
  c.save();
  if (!bub) c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < a.n; i++) {
    const h1 = fr(i * 0.6180339 + a.seed), h2 = fr(i * 0.7548776 + a.seed * 1.7), h3 = fr(i * 0.5698403 + 0.3);
    const dep = 0.3 + h3 * 0.7;                       // てまえの つぶ ほど おおきく、はやい
    const vy = (bub ? -34 : 5) * dep * (0.6 + h2);
    const x = fr((h1 * vw + Math.sin(t * (0.3 + h2 * 0.5) + i) * 16 * dep + t * a.wind * dep) / vw) * vw;
    const y = fr((h2 * vh + t * vy) / vh) * vh;
    c.globalAlpha = a.alpha * (bub ? 0.5 + 0.5 * dep : 0.35 + 0.65 * Math.abs(Math.sin(t * (0.5 + h1) + i * 2.1)));
    put(c, s, x, y, a.size * dep * (0.6 + h3 * 0.8), 0);
  }
  c.restore();
}
const STAGE = { x0: -3.3, x1: 3.3, y0: -3.55, y1: 0.42 };
function drawGLFrame() {
  const R = g.R;
  c.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);
  c.clearRect(0, 0, g.vw, g.vh);
  if (g.glError) { drawNoGL(); return; }
  if (!g.glReady) { drawLoading(); return; }
  R.resize(g.vw, g.vh, g.dpr, g.rscale);
  g.iconsLeft = pumpIcons(g.state === 'title' ? 4 : 2);
  const stage = !g.show;
  if (stage) g.cam.frame(STAGE, { snap: g.state === 'title' || !g.stageSet, speed: 3 });
  g.stageSet = stage;
  // コマどり（ストップモーション）の ばめんは、1びょうに 12まい だけ かく
  const fps = !stage && g.look.dyn ? g.look.dyn.fps : 0, now = performance.now();
  if (!fps || now - (g.glAt || 0) >= 1000 / fps - 4 || g.glFor !== g.show) {
    g.glAt = now; g.glFor = g.show;
    R.begin(g.cam, stage ? TITLE_LOOK : g.look, g.t);
    if (stage) drawTitleGL(R);
    else g.show.drawGL(R);
    g.fx.drawGL(R, g.cam);
    R.end();
  }
  if (g.state === 'title') drawTitleOver();
  else {
    if (g.show) {
      drawAir();
      g.fx.draw(c, g.cam, -1);
      g.fx.draw(c, g.cam, 0);
      g.fx.drawEmotes(c, g.cam);
      g.fx.draw(c, g.cam, 1);
      g.show.drawLensRing(c);
    }
    g.ui.draw(c);
  }
  if (g.vh > g.vw * 1.1) drawRotate();
}

function draw() { drawGLFrame(); }

// えを かく こまかさを、たんまつの はやさに あわせる（おそければ あらく、よゆうが あれば こまかく）
const RS = [0.45, 0.52, 0.6, 0.7, 0.8, 0.9, 1];
const perf = { sum: 0, n: 0, good: 0, top: RS.length - 1, downAt: -99, upAt: -99, t: 0 };
function tunePerf(ms) {
  if (Q.get('rs') || !g.glReady || g.paused || ms > 1500) return;     // かくれていた あと などは かぞえない
  ms = Math.min(ms, 250);
  perf.t += ms / 1000;
  if (perf.t < 2.5) return;                                            // よみこみ ちょくごは はかならない
  perf.sum += ms; perf.n++;
  if (perf.n < 40 && perf.sum < 1600) return;
  const avg = perf.sum / perf.n;
  perf.sum = 0; perf.n = 0;
  let i = RS.indexOf(g.rscale); if (i < 0) i = RS.findIndex((v) => v >= g.rscale);
  if (avg > 34 && i === 0 && (g.geoK || 1) > 0.3) { g.geoK = (g.geoK || 1) * 0.6; g.R.hiBudget = 900000 * g.geoK; }   // いちばん あらくても おそい → かたちも へらす
  if (avg > 27 && i > 0) {
    if (perf.t - perf.upAt < 8) perf.top = i - 1;                      // あげた すぐ あとに おそく なった → もう あげない
    g.rscale = RS[avg > 45 && i > 1 ? i - 2 : i - 1]; perf.downAt = perf.t; perf.good = 0;
  } else if (avg < 18.2) {
    if (++perf.good >= 6 && i < perf.top && perf.t - perf.downAt > 12) { g.rscale = RS[i + 1]; perf.upAt = perf.t; perf.good = 0; }
  } else perf.good = 0;
}

let last = performance.now();
function loop(now) {
  tunePerf(now - last);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!g.paused) {
    dt *= g.speed;
    const n = Math.max(1, Math.ceil(dt / 0.034));
    for (let i = 0; i < n; i++) update(dt / n);
  }
  draw();
  requestAnimationFrame(loop);
}
// テストよう：じかんを すすめる
g.advance = function (sec) {
  const n = Math.ceil(sec * 60);
  for (let i = 0; i < n; i++) update(1 / 60);
  draw();
};
g.begin = begin;
g.update = update; g.drawFrame = draw;   // けいそく用
if (Q.get('mute')) setMuted(true);
if (Q.get('skip')) begin();
requestAnimationFrame(loop);
