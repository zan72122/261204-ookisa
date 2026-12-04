// WebGL2 の レンダラ：3D モデルを ひかり・かげ・ぼけ つきで かく
import { compile, tex2d, fbo, hexLin, clamp } from './glu.js';
import { ITEM_VS, ITEM_FS, SHADOW_FS, FULL_VS, ENV_FS, POST_FS, BLUR_FS, COPY_FS, TILE_VS, TILE_FS, SHAFT_FS } from './shaders.js';

const SH = 2048;        // かげの ちずの おおきさ
const INST = 16;        // 1つ あたりの すうじの かず
const HUGE = 1e10;
const DV = 12;          // うごく メッシュの 1ちょうてん の すうじの かず
const TV = 11;          // タイルの 1ちょうてん

// ばめんの「みため」の きほんち（style.js が うわがき する）
export const LOOK0 = {
  seed: 1,
  sun: { az: 55, el: 48, col: [1.0, 0.95, 0.86], int: 3.2, soft: 1.6, shadow: 1 },
  sky: { zen: [0.22, 0.42, 0.85], hor: [0.62, 0.74, 0.9], int: 1.0, cloud: 0.4, stars: 0 },
  gnd: { kind: 1, a: '#5d8a3a', b: '#79a548', c: '#8a8f4a', scale: 1 },
  back: { kind: 1, a: '#3f6a45', b: '#7f9c8a', wall: 3 },
  fog: { col: null, den: 0.02, start: 0 },
  cam: { fov: 38, kx: -0.25, ky: 0.55, ap: 0.25, tilt: 0, tiltY: 0.5, fish: 0, eye: 'rel', focusZ: 0 },
  fx: { wet: 0, gobo: 0, goboScale: 1, caust: 0, rim: 0, mat: 0, room: 0, tx: 0, txAmt: 1, bounce: 1, shaft: 0 },
  grade: { exp: 0.7, con: 1.04, sat: 1.05, temp: 0, vig: 0.22, grain: 0.035, ca: 0.0, lift: 0, bloom: 0.25, sh: [0.5, 0.5, 0.5, 0], hi: [0.5, 0.5, 0.5, 0], round: 0, style: 0, paper: 0, wobble: 0 },
};

const IDENT = new Float32Array([0, 0, 0, 0, 1, -1, 1, 1, HUGE, 0, 0, 0, 0, 0, 0, 0]);

function mkLayer() { return { queues: new Map(), order: [], dyn: new Map(), tiles: new Map(), decal: null }; }

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 not available');
    this.floatRT = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    gl.getExtension('OES_texture_float_linear');
    this.pItem = compile(gl, ITEM_VS, ITEM_FS, 'item');
    this.pShadow = compile(gl, ITEM_VS, SHADOW_FS, 'shadow');
    this.pEnv = compile(gl, FULL_VS, ENV_FS, 'env');
    this.pPost = compile(gl, FULL_VS, POST_FS, 'post');
    this.pBlur = compile(gl, FULL_VS, BLUR_FS, 'blur');
    this.pCopy = compile(gl, FULL_VS, COPY_FS, 'copy');
    this.pTile = compile(gl, TILE_VS, TILE_FS, 'tile');
    this.pShaft = compile(gl, FULL_VS, SHAFT_FS, 'shaft');
    this.shTex = tex2d(gl, SH, SH, { ifmt: gl.DEPTH_COMPONENT24, fmt: gl.DEPTH_COMPONENT, type: gl.UNSIGNED_INT, compare: true });
    this.shFbo = fbo(gl, null, this.shTex);
    this.instBuf = gl.createBuffer();
    this.emptyVao = gl.createVertexArray();
    // うごく メッシュ よう
    this.dynVao = gl.createVertexArray(); this.dynBuf = gl.createBuffer();
    gl.bindVertexArray(this.dynVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dynBuf);
    this.floatAttribs();
    this.instAttribs();
    // タイル よう
    this.tileVao = gl.createVertexArray(); this.tileBuf = gl.createBuffer();
    gl.bindVertexArray(this.tileVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.tileBuf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, TV * 4, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, TV * 4, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, TV * 4, 28);
    gl.bindVertexArray(null);
    this.white = tex2d(gl, 1, 1, { data: new Uint8Array([255, 255, 255, 255]) });
    this.models = {};
    this.layers = { main: mkLayer(), lens: mkLayer(), tmp: mkLayer() };
    this.L = this.layers.main;
    this.imps = new Map();     // インポスター（かたまり用の え）
    this.masks = new Map();
    this.w = 0; this.h = 0;
    this.scale = 1;
    this.time = 0;
    this.lens = null;
    this.ready = false;
    this.stats = { tris: 0, inst: 0 };
    this.lookId = 0;
    this.builtin();
  }
  floatAttribs() {
    const gl = this.gl, st = DV * 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, st, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, st, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, st, 24);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, st, 28);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 1, gl.FLOAT, false, st, 44);
  }
  instAttribs() {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(5 + i);
      gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, INST * 4, i * 16);
      gl.vertexAttribDivisor(5 + i, 1);
    }
  }

  // ---------- モデル ----------
  async load(base) {
    base = base || 'assets/';
    this.base = base;
    const [man, lo] = await Promise.all([
      fetch(base + 'models.json').then((r) => r.json()),
      fetch(base + 'lo.bin').then((r) => r.arrayBuffer()),
    ]);
    for (const id in man) {
      const j = man[id];
      const bytes = j.lo.nv * 16 + j.lo.ni * (j.lo.big ? 4 : 2);
      const M = this.models[id] = { id, j, hi: null, hiState: 0 };
      M.lo = this.mkMesh(lo.slice(j.lo.off, j.lo.off + bytes), j.lo);
      M.mat = this.matArrays(j.mats);
      M.glass = j.mats.some((m) => m.glass > 0.5);
      M.clear = j.mats.some((m) => m.glass > 1.5);
    }
    this.manifest = man;
    this.ready = true;
    return man;
  }
  matArrays(mats) {
    const A = new Float32Array(64), B = new Float32Array(64), C = new Float32Array(64), D = new Float32Array(64);
    mats.forEach((m, i) => {
      const c2 = m.col2 || [0.5, 0.5, 0.5];
      A.set([c2[0], c2[1], c2[2], m.pat || 0], i * 4);
      B.set([m.ps || 10, m.pk == null ? 0.5 : m.pk, m.rough == null ? 0.6 : m.rough, m.metal || 0], i * 4);
      C.set([m.sheen || 0, m.sss || 0, m.coat || 0, m.emit || 0], i * 4);
      D.set([m.bump || 0, m.bs || 4, m.bk == null ? 0.5 : m.bk, m.glass || 0], i * 4);
    });
    return { A, B, C, D };
  }
  mkMesh(buf, info) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(buf, 0, info.nv * 16), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.SHORT, true, 16, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 16, 6);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.UNSIGNED_BYTE, false, 16, 9);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 16, 10);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 1, gl.UNSIGNED_BYTE, true, 16, 14);
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(buf, info.nv * 16), gl.STATIC_DRAW);
    this.instAttribs();
    gl.bindVertexArray(null);
    return { vao, ni: info.ni, type: info.big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, q: info.q, nv: info.nv, two: 0 };
  }
  // その場で つくる かんたんな モデル（たま・はこ など）。verts: [x,y,z, nx,ny,nz, mat, r,g,b,ao, thin]…（y うえむき、あしもと 0）
  addModel(id, aw, ah, mats, verts, idx) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    this.floatAttribs();
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    this.instAttribs();
    gl.bindVertexArray(null);
    let zm = 1e-6;
    for (let i = 2; i < verts.length; i += DV) zm = Math.max(zm, Math.abs(verts[i]));
    const mesh = { vao, ni: idx.length, type: gl.UNSIGNED_SHORT, q: [0, 0, 0, 1, 1, 1], nv: verts.length / DV, two: 1 };
    const j = { id, aw, ah, mats, avg: mats[0].avg || [0.6, 0.6, 0.6], lo: { q: [0, ah / 2, 0, aw / 2, ah / 2, zm] } };
    this.models[id] = { id, j, lo: mesh, hi: mesh, hiState: 2, mat: this.matArrays(mats), glass: mats.some((m) => m.glass > 0.5), clear: mats.some((m) => m.glass > 1.5) };
  }
  builtin() {
    // たま（しずく）
    const sv = [], si = [], NU = 14, NV = 9;
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
      const th = j / NV * Math.PI, ph = i / NU * Math.PI * 2;
      const nx = Math.sin(th) * Math.cos(ph), ny = Math.cos(th), nz = Math.sin(th) * Math.sin(ph);
      sv.push(nx * 50, 50 + ny * 50, nz * 50, nx, ny, nz, 0, 0.62, 0.86, 0.98, 1, 0.5);
    }
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
      const a = j * (NU + 1) + i, b = a + 1, c = a + NU + 1, d = c + 1;
      si.push(a, b, d, a, d, c);
    }
    this.addModel('drop', 100, 100, [{ glass: 1, rough: 0.05, avg: [0.55, 0.8, 0.95] }], sv, si);
    this.addModel('orb', 100, 100, [{ rough: 0.35, sss: 0.3, coat: 0.3 }], sv.map((v, i) => (i % DV >= 7 && i % DV <= 9 ? 1 : v)), si);
    // はこ
    const bv = [], bi = [];
    const face = (n, u, v) => {
      const b = bv.length / DV;
      for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const p = [n[0] + u[0] * s + v[0] * t, n[1] + u[1] * s + v[1] * t, n[2] + u[2] * s + v[2] * t];
        bv.push(p[0] * 50, 50 + p[1] * 50, p[2] * 50, n[0], n[1], n[2], 0, 1, 1, 1, 1, 0.6);
      }
      bi.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    face([0, 0, 1], [1, 0, 0], [0, 1, 0]); face([0, 0, -1], [-1, 0, 0], [0, 1, 0]);
    face([1, 0, 0], [0, 0, -1], [0, 1, 0]); face([-1, 0, 0], [0, 0, 1], [0, 1, 0]);
    face([0, 1, 0], [1, 0, 0], [0, 0, -1]); face([0, -1, 0], [1, 0, 0], [0, 0, 1]);
    this.addModel('plank', 100, 100, [{ rough: 0.15, coat: 1, emit: 0.9, sss: 0.6, pat: 2, ps: 18, pk: 1, col2: [1, 0.75, 0.9] }], bv, bi);
    this.addModel('cube', 100, 100, [{ rough: 0.7 }], bv, bi);
  }
  // こまかい メッシュを あとから よみこむ
  wantHi(id) {
    const M = this.models[id];
    if (!M || M.hiState) return;
    M.hiState = 1;
    fetch(this.base + 'm/' + id + '.hi.bin').then((r) => r.arrayBuffer()).then((buf) => {
      M.hi = this.mkMesh(buf, M.j.hi); M.hiState = 2; this.lookId++;
    }).catch(() => { M.hiState = 0; });
  }
  has(id) { return !!this.models[id]; }
  depthOf(id) { const M = this.models[id]; return M ? M.j.lo.q[5] * 2 : 1; }   // モデルの おくゆき（えの たんい）

  // ---------- がめん ----------
  mkTarget(w, h, depthTex) {
    const gl = this.gl;
    const color = this.floatRT ? tex2d(gl, w, h, { ifmt: gl.RGBA16F, fmt: gl.RGBA, type: gl.HALF_FLOAT }) : tex2d(gl, w, h);
    const depth = depthTex === false ? null : tex2d(gl, w, h, { ifmt: gl.DEPTH_COMPONENT24, fmt: gl.DEPTH_COMPONENT, type: gl.UNSIGNED_INT, filter: gl.NEAREST });
    return fbo(gl, color, depth);
  }
  resize(vw, vh, dpr, scale) {
    const gl = this.gl;
    this.vw = vw; this.vh = vh; this.dpr = dpr;
    this.scale = scale || this.scale;
    const w = Math.max(2, Math.round(vw * dpr * this.scale)), h = Math.max(2, Math.round(vh * dpr * this.scale));
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    this.cv.width = w; this.cv.height = h;
    const del = (f) => { if (!f) return; gl.deleteFramebuffer(f.f); if (f.color) gl.deleteTexture(f.color.t); if (f.depth) gl.deleteTexture(f.depth.t); };
    del(this.fScene); del(this.fCopy); del(this.fBlur); del(this.fShaft);
    this.fScene = this.mkTarget(w, h);
    if (!this.fScene.ok) { this.floatRT = false; del(this.fScene); this.fScene = this.mkTarget(w, h); }
    this.fCopy = this.mkTarget(w, h, false);
    this.fBlur = this.mkTarget(Math.max(2, w >> 1), Math.max(2, h >> 1), false);
    this.fShaft = fbo(gl, tex2d(gl, Math.max(2, w >> 2), Math.max(2, h >> 2)), null);
    if (!this.fLens) {
      const L = 512;
      this.fLens = this.mkTarget(L, L);
      this.fLensOut = fbo(gl, tex2d(gl, L, L), null);
      this.fLensCopy = this.mkTarget(L, L, false);
      this.fLensBlur = this.mkTarget(L / 2, L / 2, false);
    }
  }

  // ---------- 1フレーム ----------
  begin(cam, look, time) {
    this.cam = cam; this.look = look; this.time = time;
    for (const k in this.layers) this.clearLayer(this.layers[k]);
    this.L = this.layers.main;
    this.lens = null;
    this.box = null;
    this.hiTris = 0; if (!this.hiBudget) this.hiBudget = 900000;
  }
  clearLayer(L) {
    for (const q of L.queues.values()) { q.n = 0; q.nT = 0; }
    L.order.length = 0;
    for (const d of L.dyn.values()) d.n = 0;
    for (const t of L.tiles.values()) { t.n = 0; t.mask = null; }
    L.decal = null;
  }
  layer(name) { this.L = this.layers[name]; }
  queue(key, model, mesh) {
    const L = this.L;
    let q = L.queues.get(key);
    if (!q) { q = { model, mesh, data: new Float32Array(INST * 32), n: 0, dataT: new Float32Array(INST * 8), nT: 0 }; L.queues.set(key, q); }
    q.mesh = mesh;
    if (q.n === 0 && q.nT === 0) L.order.push(q);
    return q;
  }
  // もの を ひとつ おく。(x,y) は まんなか（ゲームの ざひょう）、w,h は ワールドの おおきさ
  // o: { z, sz, depth（ワールドの おくゆき）, clipY, seed, bend, wob, flush, wet, glow, lod, px }
  item(id, x, y, w, h, rot, flip, alpha, o) {
    const M = this.models[id];
    if (!M) return;
    o = o || {};
    const px = o.px != null ? o.px : Math.max(w, h) * this.cam.z * (this.dpr || 1);
    let mesh = M.lo, key = id;
    if ((px > 150 || o.lod === 'hi') && o.lod !== 'lo') {
      // こまかい メッシュは 1まいの えに つかえる さんかくの かずを きめて おく（おおきく うつる ものから）
      if (M.hi) { const t = M.hi.ni / 3; if (this.hiTris + t <= this.hiBudget || o.lod === 'hi') { mesh = M.hi; key = id + '^'; this.hiTris += t; } }
      else this.wantHi(id);
    }
    const q = this.queue(key, M, mesh);
    const j = M.j;
    const sx = w / j.aw * (flip ? -1 : 1), sy = h / j.ah;
    let sz = o.sz != null ? o.sz : Math.sqrt(Math.abs(sx * sy));
    if (o.depth != null) sz = o.depth / (j.lo.q[5] * 2);
    const transparent = alpha < 0.999;
    let d, k;
    if (transparent) {
      if ((q.nT + 1) * INST > q.dataT.length) { const nd = new Float32Array(q.dataT.length * 2); nd.set(q.dataT); q.dataT = nd; }
      d = q.dataT; k = q.nT++ * INST;
    } else {
      if ((q.n + 1) * INST > q.data.length) { const nd = new Float32Array(q.data.length * 2); nd.set(q.data); q.data = nd; }
      d = q.data; k = q.n++ * INST;
    }
    d[k] = x; d[k + 1] = y; d[k + 2] = o.z || 0; d[k + 3] = rot || 0;
    d[k + 4] = sx; d[k + 5] = sy; d[k + 6] = sz; d[k + 7] = alpha;
    d[k + 8] = o.clipY != null ? o.clipY : HUGE; d[k + 9] = o.seed || 0; d[k + 10] = o.bend || 0; d[k + 11] = o.wob || 0;
    d[k + 12] = o.flush || 0; d[k + 13] = o.wet || 0; d[k + 14] = o.glow || 0; d[k + 15] = o.tint ? packTint(o.tint) : 0;
  }

  // ---- うごく メッシュ（みず・ひらたい いた など）。kind: 'matte' 'water' 'glow' ----
  dynBatch(kind) {
    const L = this.L;
    let d = L.dyn.get(kind);
    if (!d) {
      const mats = kind === 'water' ? [{ glass: 1, rough: 0.04 }] : kind === 'glow' ? [{ rough: 0.3, emit: 1.6, coat: 0.6 }] : kind === 'gloss' ? [{ rough: 0.25, coat: 0.8 }] : [{ rough: 0.85 }];
      d = { kind, data: new Float32Array(DV * 600), n: 0, mat: this.matArrays(mats), glass: kind === 'water' };
      L.dyn.set(kind, d);
    }
    return d;
  }
  // さんかく 1まい。p*: [x,y,z]（ゲームの ざひょう）, n*: ほうせん, col: [r,g,b]（sRGB 0..1）
  tri(kind, p0, p1, p2, n0, n1, n2, col, thin) {
    const d = this.dynBatch(kind);
    if ((d.n + 3) * DV > d.data.length) { const nd = new Float32Array(d.data.length * 2); nd.set(d.data); d.data = nd; }
    const a = d.data;
    let k = d.n * DV;
    for (let i = 0; i < 3; i++) {
      const p = i === 0 ? p0 : i === 1 ? p1 : p2, n = i === 0 ? n0 : i === 1 ? n1 : n2;
      a[k] = p[0]; a[k + 1] = p[1]; a[k + 2] = p[2]; a[k + 3] = n[0]; a[k + 4] = n[1]; a[k + 5] = n[2];
      a[k + 6] = 0; a[k + 7] = col[0]; a[k + 8] = col[1]; a[k + 9] = col[2]; a[k + 10] = 1; a[k + 11] = thin == null ? 0.5 : thin;
      k += DV;
    }
    d.n += 3;
  }
  quad(kind, p0, p1, p2, p3, n, col, thin) { this.tri(kind, p0, p1, p2, n, n, n, col, thin); this.tri(kind, p0, p2, p3, n, n, n, col, thin); }

  // ---- かたまり（タイル）----
  // (x0,y0)-(x1,y1): ワールドの しかく（y0 が うえ）。cols×rows こ ぶん。 mask: {tex, x0,y0,w,h}
  tiles(id, x0, y0, x1, y1, z, cols, rows, flipU, alpha, mask, rot, cx, cy) {
    const L = this.L;
    let t = L.tiles.get(id);
    if (!t) { t = { id, data: new Float32Array(TV * 6 * 64), n: 0, mask: null }; L.tiles.set(id, t); }
    if ((t.n + 6) * TV > t.data.length) { const nd = new Float32Array(t.data.length * 2); nd.set(t.data); t.data = nd; }
    const a = t.data;
    const c = rot ? Math.cos(rot) : 1, s = rot ? Math.sin(rot) : 0;
    const put = (x, y, u, v) => {
      let X = x, Y = y;
      if (rot) { const dx = x - cx, dy = y - cy; X = cx + dx * c - dy * s; Y = cy + dx * s + dy * c; }
      const k = t.n * TV;
      a[k] = X; a[k + 1] = Y; a[k + 2] = z;
      a[k + 3] = flipU ? -u : u; a[k + 4] = v;
      a[k + 5] = mask ? (x - mask.x0) / mask.w : 0; a[k + 6] = mask ? (y - mask.y0) / mask.h : 0;
      a[k + 7] = alpha == null ? 1 : alpha; a[k + 8] = mask ? 1 : 0; a[k + 9] = 0; a[k + 10] = 0;
      t.n++;
    };
    // え の した（あしもと）が v=0。したから つむ
    put(x0, y0, 0, rows); put(x1, y0, cols, rows); put(x1, y1, cols, 0);
    put(x0, y0, 0, rows); put(x1, y1, cols, 0); put(x0, y1, 0, 0);
    if (mask) t.mask = mask;
  }

  setDecal(d) { this.L.decal = d; }
  setLens(l) { this.lens = l; }
  setBox(b) { this.box = b; }

  // カメラの ぎょうれつ（z=0 の めんは 2D カメラと ぴったり おなじ に うつる）
  camMatrix(cam, C, vw, vh) {
    const z = cam.z, sxk = 2 * z / vw, syk = 2 * z / vh;
    const ox = (cam.ox || 0) * 2 / vw, oy = (cam.oy || 0) * 2 / vh;
    const m = new Float32Array(16);
    let iD, kx, ky, za, zb;
    if (C.oblique) {
      iD = 0; kx = C.shx; ky = C.shy;
      const Zn = C.zn, Zf = C.zf;
      za = -2 / (Zn - Zf); zb = -1 + 2 * Zn / (Zn - Zf);
    } else {
      const D = C.D;
      iD = 1 / D; kx = (C.ex - cam.x) / D; ky = (C.ey - cam.y) / D;
      const tn = D * 0.04, tf = D * 2e5;
      const A = (tf + tn) / (tf - tn), Bz = -2 * tf * tn / (tf - tn);
      za = -A / D; zb = A + Bz / D;
    }
    m[0] = sxk; m[4] = 0; m[8] = -kx * sxk - ox * iD; m[12] = -cam.x * sxk + ox;
    m[1] = 0; m[5] = -syk; m[9] = ky * syk + oy * iD; m[13] = cam.y * syk - oy;
    m[2] = 0; m[6] = 0; m[10] = za; m[14] = zb;
    m[3] = 0; m[7] = 0; m[11] = -iD; m[15] = 1;
    return { m, za, zb, iD, kx, ky };
  }
  // ワールドの てん → がめん（CSS px）。うえに かさねる 2D の え（きもちの マーク など）の いち あわせ
  project(X, Y, Z) {
    const S = this.S;
    if (!S) return null;
    const m = S.cm.m;
    const w = m[11] * Z + 1;
    if (w <= 1e-4) return null;
    const cx = (m[0] * X + m[8] * Z + m[12]) / w, cy = (m[5] * Y + m[9] * Z + m[13]) / w;
    return { x: (cx * 0.5 + 0.5) * this.vw, y: (0.5 - cy * 0.5) * this.vh, k: 1 / w };
  }

  shadowMatrix(cam, C, L, vw, vh, box) {
    const Hv = vh / cam.z, Wv = vw / cam.z;
    let x0, x1, y0, y1, z0, z1;
    if (box) { ({ x0, x1, y0, y1, z0, z1 } = box); }
    else {
      const zr = clamp(C.depth || Hv * 0.5, Hv * 0.35, Hv * 1.6);
      x0 = cam.x - Wv * 0.62; x1 = cam.x + Wv * 0.62;
      y0 = cam.y - Hv * 0.7; y1 = Math.min(cam.y + Hv * 0.62, Hv * 0.02);
      if (y0 > y1 - Hv * 0.2) y0 = y1 - Hv * 0.2;
      z0 = -zr; z1 = zr;
    }
    const zl = L;
    const up = Math.abs(L[1]) > 0.95 ? [0, 0, 1] : [0, -1, 0];
    const xl = norm(cross(up, zl));
    const yl = cross(zl, xl);
    const b = [1e30, 1e30, 1e30, -1e30, -1e30, -1e30];
    for (let i = 0; i < 8; i++) {
      const p = [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
      const u = dot(p, xl), v = dot(p, yl), w = dot(p, zl);
      b[0] = Math.min(b[0], u); b[1] = Math.min(b[1], v); b[2] = Math.min(b[2], w);
      b[3] = Math.max(b[3], u); b[4] = Math.max(b[4], v); b[5] = Math.max(b[5], w);
    }
    const ext = Math.hypot(b[3] - b[0], b[4] - b[1]) * 3;
    const near = b[5] + ext, far = b[2] - (b[5] - b[2]) * 0.05;
    const cu = (b[0] + b[3]) / 2, cv = (b[1] + b[4]) / 2, hu = (b[3] - b[0]) / 2, hv = (b[4] - b[1]) / 2;
    const m = new Float32Array(16);
    const kz = -2 / (near - far);
    m[0] = xl[0] / hu; m[4] = xl[1] / hu; m[8] = xl[2] / hu; m[12] = -cu / hu;
    m[1] = yl[0] / hv; m[5] = yl[1] / hv; m[9] = yl[2] / hv; m[13] = -cv / hv;
    m[2] = zl[0] * kz; m[6] = zl[1] * kz; m[10] = zl[2] * kz; m[14] = near * -kz - 1;
    m[3] = 0; m[7] = 0; m[11] = 0; m[15] = 1;
    return { m, texel: Math.max(hu, hv) * 2 / SH, range: near - far };
  }

  // カメラの くわしい きまり（め の いち など）
  camParams(cam, look, vw, vh, o) {
    o = o || {};
    const lc = look.cam;
    const Hv = vh / cam.z, Wv = vw / cam.z;
    if (o.oblique != null ? o.oblique : lc.oblique) {
      // おくゆきの はんい：はこ（box）が わかって いれば それに あわせる（むしめがねの なかでも きれない ように）
      const bx = o.box;
      return { oblique: true, shx: lc.shx || 0, shy: lc.shy != null ? lc.shy : -0.5, zn: bx ? Math.max(Hv * 8, bx.z1 + Hv * 4) : Hv * 8, zf: bx ? Math.min(-Hv * 40, bx.z0 - Hv * 8) : -Hv * 40, depth: o.depth };
    }
    if (o.tele) { const D = Hv * 30; return { D, ex: cam.x - D * 0.12, ey: Math.min(cam.y - D * 0.1, -Hv * 0.006), depth: o.depth }; }
    let D = Hv / (2 * Math.tan(lc.fov * Math.PI / 360));
    if (lc.zf) D = Math.max(D, lc.zf / 0.14);     // てまえに とびだす ぶぶんが おおきく みえすぎない ように
    const ex = cam.x + (lc.kx || 0) * Wv / 2;
    let ey;
    if (lc.eye === 'world' && lc.eyeY != null) ey = clamp(lc.eyeY, cam.y - Hv * 0.85, cam.y + Hv * 0.75);
    else if (lc.eye === 'ground') ey = Math.min(-Hv * 0.012, cam.y + Hv * 0.7);
    else ey = cam.y + (lc.ky || 0) * Hv / 2;
    ey = Math.min(ey, -Hv * 0.006);    // じめんより うえ
    return { D, ex, ey, depth: o.depth };
  }

  setScene(p, S) {
    const gl = this.gl, u = p.u, look = this.look;
    gl.uniformMatrix4fv(u.u_proj, false, S.cm.m);
    if (S.C.oblique) { const v = norm([S.C.shx, S.C.shy, 1]); gl.uniform4f(u.u_eye, v[0], v[1], v[2], 0); }
    else gl.uniform4f(u.u_eye, S.C.ex, S.C.ey, S.C.D, 1);
    gl.uniform3fv(u.u_sunDir, S.L);
    gl.uniform3fv(u.u_sunCol, S.sunCol);
    gl.uniform3fv(u.u_zen, S.zen); gl.uniform3fv(u.u_hor, S.hor); gl.uniform3fv(u.u_gnd, S.gndB);
    gl.uniformMatrix4fv(u.u_shMat, false, S.sm.m);
    gl.uniform4f(u.u_shP, look.sun.soft * 1.5 / SH, S.sm.texel * 2.2, S.shStr, 1 / SH);
    gl.uniform4f(u.u_fog, S.fog[0], S.fog[1], S.fog[2], look.fog.den);
    const fx = look.fx;
    gl.uniform4f(u.u_fx, this.time, fx.wet, fx.gobo, fx.caust);
    gl.uniform4f(u.u_fx2, (fx.goboScale || 1) * S.Hv * 0.22, fx.mat, fx.rim, S.Hv);
    gl.uniform4f(u.u_fx3, look.fog.start || 0, look.sky.cloud, look.sky.stars || 0, fx.room || 0);
    gl.uniform4f(u.u_tx, fx.tx || 0, fx.txAmt == null ? 1 : fx.txAmt, 0, 0);
    if (u.u_shTex) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.shTex.t); gl.uniform1i(u.u_shTex, 0); }
  }

  // pass: 'shadow' 'opaque' 'glass'（くっせつ する もの）'blend'（まほうで すけた もの）'clear'（うすい ガラスの てり）
  drawQueues(p, pass, L) {
    const gl = this.gl, u = p.u;
    const gp = pass === 'glass', bp = pass === 'blend', cl = pass === 'clear';
    const setMat = (mat) => { gl.uniform4fv(u.u_mA, mat.A); gl.uniform4fv(u.u_mB, mat.B); gl.uniform4fv(u.u_mC, mat.C); gl.uniform4fv(u.u_mD, mat.D); };
    for (const q of L.order) {
      if (cl && !q.model.clear) continue;
      if (gp && !q.model.glass) continue;
      const n = bp ? q.nT : cl ? q.n + q.nT : q.n;
      if (!n) continue;
      const M = q.model, mesh = q.mesh;
      gl.bindVertexArray(mesh.vao);
      gl.uniform3f(u.u_qc, mesh.q[0], mesh.q[1], mesh.q[2]);
      gl.uniform3f(u.u_qh, mesh.q[3], mesh.q[4], mesh.q[5]);
      gl.uniform1f(u.u_ah, M.j.ah);
      if (u.u_two) gl.uniform1f(u.u_two, mesh.two);
      setMat(M.mat);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
      const draw = (data, cnt) => {
        if (!cnt) return;
        gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, cnt * INST), gl.DYNAMIC_DRAW);
        gl.drawElementsInstanced(gl.TRIANGLES, mesh.ni, mesh.type, 0, cnt);
        this.stats.tris += mesh.ni / 3 * cnt; this.stats.inst += cnt;
      };
      if (cl) { draw(q.data, q.n); draw(q.dataT, q.nT); }
      else if (bp) draw(q.dataT, q.nT);
      else draw(q.data, q.n);
    }
    // うごく メッシュ
    if (!cl && !bp) for (const d of L.dyn.values()) {
      if (!d.n) continue;
      if (gp !== d.glass) continue;
      gl.bindVertexArray(this.dynVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dynBuf);
      gl.bufferData(gl.ARRAY_BUFFER, d.data.subarray(0, d.n * DV), gl.DYNAMIC_DRAW);
      gl.uniform3f(u.u_qc, 0, 0, 0); gl.uniform3f(u.u_qh, 1, 1, 1); gl.uniform1f(u.u_ah, 0);
      if (u.u_two) gl.uniform1f(u.u_two, 1);
      setMat(d.mat);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
      gl.bufferData(gl.ARRAY_BUFFER, IDENT, gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, d.n, 1);
      this.stats.tris += d.n / 3;
    }
    gl.bindVertexArray(null);
  }

  drawTiles(S, L, shadow) {
    const gl = this.gl, p = this.pTile;
    let any = false;
    for (const t of L.tiles.values()) if (t.n) any = true;
    if (!any) return false;
    gl.useProgram(p.p);
    this.setScene(p, S);
    gl.uniform1f(p.u.u_shadowPass, shadow ? 1 : 0);
    gl.bindVertexArray(this.tileVao);
    for (const t of L.tiles.values()) {
      if (!t.n) continue;
      const imp = this.imps.get(t.id);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, imp ? imp.tex.t : this.white.t); gl.uniform1i(p.u.u_tile, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t.mask ? t.mask.tex.t : this.white.t); gl.uniform1i(p.u.u_mask, 2);
      const avg = imp ? imp.avg : [0.5, 0.5, 0.5];
      gl.uniform3f(p.u.u_avg, avg[0], avg[1], avg[2]);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.tileBuf);
      gl.bufferData(gl.ARRAY_BUFFER, t.data.subarray(0, t.n * TV), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, t.n);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(null);
    return true;
  }

  sceneParams(cam, vw, vh, opt) {
    const look = this.look;
    const C = this.camParams(cam, look, vw, vh, opt);
    const cm = this.camMatrix(cam, C, vw, vh);
    const s = look.sun, az = s.az * Math.PI / 180, el = s.el * Math.PI / 180;
    const L = [Math.sin(az) * Math.cos(el), -Math.sin(el), Math.cos(az) * Math.cos(el)];
    const sm = this.shadowMatrix(cam, C, L, vw, vh, opt && opt.box);
    const sunCol = s.col.map((v) => v * s.int);
    const zen = look.sky.zen.map((v) => v * look.sky.int), hor = look.sky.hor.map((v) => v * look.sky.int);
    const gA = hexLin(look.gnd.a), gB = hexLin(look.gnd.b), gC = hexLin(look.gnd.c);
    // じめんからの てりかえし
    const up = Math.max(0.05, Math.sin(el));
    const bnc = look.fx.bounce == null ? 1 : look.fx.bounce;
    const gndB = [0, 1, 2].map((i) => (gA[i] + gB[i]) * 0.5 * (sunCol[i] * up * 0.32 + (zen[i] + hor[i]) * 0.25) * bnc);
    const fog = look.fog.col ? look.fog.col : [0, 1, 2].map((i) => hor[i] * 0.9 + sunCol[i] * 0.04);
    return { C, cm, L, sm, sunCol, zen, hor, gndB, fog, gA, gB, gC, Hv: vh / cam.z, shStr: (opt && opt.noShadow) ? 0 : (s.shadow != null ? s.shadow : 1) };
  }

  // ばめん ぜんたいを target に かく
  renderScene(target, cam, vw, vh, copyF, opt, L) {
    const gl = this.gl, look = this.look;
    opt = opt || {};
    L = L || this.layers.main;
    const S = this.sceneParams(cam, vw, vh, opt);
    const C = S.C, cm = S.cm;
    // 1) かげ
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFbo.f);
    gl.viewport(0, 0, SH, SH);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    if (S.shStr > 0) {
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2.5, 6);
      gl.useProgram(this.pShadow.p);
      this.setScene(this.pShadow, S);
      gl.uniform1f(this.pShadow.u.u_shadowPass, 1);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
      this.drawQueues(this.pShadow, 'shadow', L);
      // タイルの かげ（かげの ちずを よみながら かきこまない ように テクスチャを はずす）
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
      this.drawTilesShadow(S, L);
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    // 2) もの
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.f);
    gl.viewport(0, 0, target.w, target.h);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.pItem.p);
    this.setScene(this.pItem, S);
    gl.uniform1f(this.pItem.u.u_shadowPass, 0);
    gl.uniform1f(this.pItem.u.u_pass, 0);
    gl.uniform2f(this.pItem.u.u_res, target.w, target.h);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, copyF ? copyF.color.t : this.white.t); gl.uniform1i(this.pItem.u.u_scene, 1);
    gl.activeTexture(gl.TEXTURE0);
    this.drawQueues(this.pItem, 'opaque', L);
    this.drawTiles(S, L, false);
    // 3) じめんと そら
    if (!opt.noEnv) {
      gl.useProgram(this.pEnv.p);
      this.setScene(this.pEnv, S);
      const eu = this.pEnv.u;
      gl.uniform4f(eu.u_cam, cam.x, cam.y, 1 / cam.z, C.oblique ? 0 : C.D);
      gl.uniform4f(eu.u_view, vw, vh, cam.ox || 0, cam.oy || 0);
      gl.uniform4f(eu.u_shear, C.oblique ? C.shx : 0, C.oblique ? C.shy : 0, 0, 0);
      gl.uniform4f(eu.u_env, look.gnd.kind, look.back.kind, look.seed || 0, look.back.wall || 3);
      gl.uniform3fv(eu.u_gA, S.gA); gl.uniform3fv(eu.u_gB, S.gB); gl.uniform3fv(eu.u_gC, S.gC);
      gl.uniform3fv(eu.u_bA, hexLin(look.back.a)); gl.uniform3fv(eu.u_bB, hexLin(look.back.b));
      gl.uniform4f(eu.u_zr, cm.za, cm.zb, look.gnd.scale || 1, 0);
      const dc = L.decal;
      if (dc) { gl.uniform4f(eu.u_decal, dc.x, dc.z, dc.hw, dc.hd); gl.uniform4f(eu.u_decal2, dc.ell ? 1 : 0, dc.a, dc.edge || 0, dc.r || 0); }
      else { gl.uniform4f(eu.u_decal, 0, 0, 1, 1); gl.uniform4f(eu.u_decal2, 0, 0, 0, 0); }
      gl.bindVertexArray(this.emptyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    // 4) すける もの（ガラス・みず・まほうで すけた もの）
    let anyT = false, anyC = false;
    for (const q of L.order) { if (q.nT || (q.model.glass && q.n)) anyT = true; if (q.model.clear && (q.n || q.nT)) anyC = true; }
    for (const d of L.dyn.values()) if (d.n && d.glass) anyT = true;
    if ((anyT || anyC) && copyF) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, target.f);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, copyF.f);
      gl.blitFramebuffer(0, 0, target.w, target.h, 0, 0, copyF.w, copyF.h, gl.COLOR_BUFFER_BIT, target.w === copyF.w && target.h === copyF.h ? gl.NEAREST : gl.LINEAR);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.f);
      gl.useProgram(this.pItem.p);
      this.setScene(this.pItem, S);
      gl.uniform1f(this.pItem.u.u_pass, 1);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, copyF.color.t); gl.uniform1i(this.pItem.u.u_scene, 1);
      gl.activeTexture(gl.TEXTURE0);
      this.drawQueues(this.pItem, 'glass', L);
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      this.drawQueues(this.pItem, 'blend', L);
      gl.depthMask(true); gl.disable(gl.BLEND);
      if (anyC) {
        gl.uniform1f(this.pItem.u.u_pass, 2);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
        this.drawQueues(this.pItem, 'clear', L);
        gl.depthMask(true); gl.disable(gl.BLEND);
      }
    }
    gl.disable(gl.DEPTH_TEST);
    return S;
  }
  drawTilesShadow(S, L) {
    if (this.drawTiles(S, L, true)) this.gl.useProgram(this.pShadow.p);
  }

  post(src, blurF, dst, S, vw, vh, mode) {
    const gl = this.gl, look = this.look, g = look.grade, lc = look.cam;
    const plain = mode === 2 || mode === 3;   // むしめがねの なか・アイコン
    const dofU = (p) => {
      const ap = mode === 3 ? 0 : (lc.ap || 0);
      // ひらき: ピントの めんから がめん 1まいぶん はなれた ものの ぼけ
      gl.uniform4f(p.u.u_dof, S.C.oblique ? ap / S.Hv : ap, plain ? 0 : (lc.tilt || 0), lc.tiltY != null ? lc.tiltY : 0.5, S.C.oblique ? 1 : S.C.D);
      gl.uniform4f(p.u.u_zr, S.cm.za, S.cm.zb, S.C.oblique ? 1 : 0, plain ? 0 : (lc.focusZ || 0));
    };
    // ぼかし
    gl.bindFramebuffer(gl.FRAMEBUFFER, blurF.f);
    gl.viewport(0, 0, blurF.w, blurF.h);
    gl.useProgram(this.pBlur.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.color.t); gl.uniform1i(this.pBlur.u.u_tex, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, src.depth.t); gl.uniform1i(this.pBlur.u.u_depth, 1);
    gl.uniform4f(this.pBlur.u.u_res, src.w, src.h, 1 / src.w, 1 / src.h);
    dofU(this.pBlur);
    gl.uniform1f(this.pBlur.u.u_maxR, src.h * 0.028);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // ひかりの すじ
    let shaft = 0;
    if (mode === 1 && look.fx.shaft > 0) {
      const ps = this.pShaft, u = ps.u, cam = this.cam, C = S.C;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fShaft.f);
      gl.viewport(0, 0, this.fShaft.w, this.fShaft.h);
      gl.useProgram(ps.p);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.shTex.t); gl.uniform1i(u.u_shTex, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, src.depth.t); gl.uniform1i(u.u_depth, 1);
      gl.uniformMatrix4fv(u.u_shMat, false, S.sm.m);
      gl.uniform3fv(u.u_sunDir, S.L);
      if (C.oblique) { const v = norm([C.shx, C.shy, 1]); gl.uniform4f(u.u_eye, v[0], v[1], v[2], 0); }
      else gl.uniform4f(u.u_eye, C.ex, C.ey, C.D, 1);
      gl.uniform4f(u.u_cam, cam.x, cam.y, 1 / cam.z, C.oblique ? 0 : C.D);
      gl.uniform4f(u.u_view, vw, vh, cam.ox || 0, cam.oy || 0);
      gl.uniform4f(u.u_zr, S.cm.za, S.cm.zb, S.Hv, this.time);
      gl.uniform4f(u.u_p, look.fx.shaftScale || 0.5, look.seed || 1, S.sm.texel * 3, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.activeTexture(gl.TEXTURE0);
      shaft = look.fx.shaft;
    }
    // しあげ
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null);
    const dw = dst ? dst.w : this.w, dh = dst ? dst.h : this.h;
    gl.viewport(0, 0, dw, dh);
    const p = this.pPost; gl.useProgram(p.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.color.t); gl.uniform1i(p.u.u_tex, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, blurF.color.t); gl.uniform1i(p.u.u_blur, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, src.depth.t); gl.uniform1i(p.u.u_depth, 2);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, mode === 1 ? this.fLensOut.color.t : this.white.t); gl.uniform1i(p.u.u_lens, 3);   // じぶんへ かく ときは つながない
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.fShaft ? this.fShaft.color.t : this.white.t); gl.uniform1i(p.u.u_shaft, 4);
    gl.uniform4f(p.u.u_shaftC, S.sunCol[0] * shaft * 0.085, S.sunCol[1] * shaft * 0.085, S.sunCol[2] * shaft * 0.085, shaft);
    gl.uniform4f(p.u.u_res, dw, dh, 1 / dw, 1 / dh);
    gl.uniform4f(p.u.u_g1, g.exp, g.con, g.sat, g.temp);
    gl.uniform4f(p.u.u_g2, plain ? 0 : g.vig, mode === 3 ? 0 : g.grain, plain ? 0 : g.ca, plain ? 0 : (lc.fish || 0));
    gl.uniform4fv(p.u.u_g3, g.sh); gl.uniform4fv(p.u.u_g4, g.hi);
    gl.uniform4f(p.u.u_g5, g.lift, g.bloom, plain ? 0 : (g.round || 0), this.time);
    gl.uniform4f(p.u.u_g6, mode === 3 ? 0 : (g.style || 0), g.paper || 0, plain ? 0 : (g.wobble || 0), 0);
    dofU(p);
    const ln = this.lens, k = dh / vh;
    if (mode === 1 && ln && ln.a > 0.02) gl.uniform4f(p.u.u_lensP, ln.x * k, ln.y * k, ln.r * k, ln.a);
    else gl.uniform4f(p.u.u_lensP, 0, 0, 1, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
  }

  // むしめがね: {x,y,r（がめん px）, a, cam: {x,y,z}, layer, oblique, box}
  end() {
    this.stats.tris = 0; this.stats.inst = 0;
    const cam = this.cam;
    if (this.lens && this.lens.a > 0.02) {
      const ln = this.lens;
      const R2 = ln.r * 2;     // この おおきさ（CSS px）の しかくを 512px に うつす
      const cam2 = { x: ln.cam.x, y: ln.cam.y, z: ln.cam.z, ox: 0, oy: 0 };
      const L = ln.layer ? this.layers[ln.layer] : this.layers.main;
      const S2 = this.renderScene(this.fLens, cam2, R2, R2, this.fLensCopy, { oblique: ln.oblique, box: ln.box }, L);
      this.post(this.fLens, this.fLensBlur, this.fLensOut, S2, R2, R2, 2);
    }
    const S = this.renderScene(this.fScene, cam, this.vw, this.vh, this.fCopy, { box: this.box });
    this.S = S;
    this.post(this.fScene, this.fBlur, null, S, this.vw, this.vh, 1);
  }

  // ---------- インポスター（かたまりを しきつめる ための 1こぶんの え）----------
  // いまの ばめんの ひかりで 1こ を かいて おく。w,h: ワールドの おおきさ
  impostor(key, id, w, h) {
    const gl = this.gl;
    const M = this.models[id];
    if (!M) return null;
    let imp = this.imps.get(key);
    const stamp = this.lookId + '|' + id + '|' + M.hiState;
    if (imp && imp.stamp === stamp) return imp;
    const asp = w / h;
    const TH = asp > 1 ? Math.max(32, Math.round(256 / asp)) : 256, TW = asp > 1 ? 256 : Math.max(32, Math.round(256 * asp));
    if (!imp || imp.w !== TW || imp.h !== TH) {
      if (imp) { gl.deleteFramebuffer(imp.f.f); gl.deleteTexture(imp.tex.t); gl.deleteTexture(imp.f.depth.t); }
      const tex = this.floatRT ? tex2d(gl, TW, TH, { ifmt: gl.RGBA16F, fmt: gl.RGBA, type: gl.HALF_FLOAT, wrap: gl.REPEAT, min: gl.LINEAR_MIPMAP_LINEAR }) : tex2d(gl, TW, TH, { wrap: gl.REPEAT, min: gl.LINEAR_MIPMAP_LINEAR });
      const depth = tex2d(gl, TW, TH, { ifmt: gl.DEPTH_COMPONENT24, fmt: gl.DEPTH_COMPONENT, type: gl.UNSIGNED_INT, filter: gl.NEAREST });
      imp = { tex, f: fbo(gl, tex, depth), w: TW, h: TH };
      this.imps.set(key, imp);
    }
    imp.stamp = stamp;
    const keep = this.L, cam0 = this.cam;
    const L = this.layers.tmp;
    this.clearLayer(L);
    this.L = L;
    const cam = { x: 0, y: -h / 2, z: TH / h, ox: 0, oy: 0 };
    this.cam = cam;
    this.item(id, 0, -h / 2, w, h, 0, false, 1, { lod: M.hi ? 'hi' : 'lo', px: 999 });
    const m = Math.max(w, h);
    const box = { x0: -m, x1: m, y0: -m * 1.3, y1: 0.02 * m, z0: -m, z1: m };
    const S = this.renderScene(imp.f, cam, TW, TH, this.fLensCopy, { noEnv: true, box, tele: true }, L);
    gl.bindTexture(gl.TEXTURE_2D, imp.tex.t);
    gl.generateMipmap(gl.TEXTURE_2D);
    // へいきんの いろ（ひかりを ざっくり かけた もの）
    const a = M.j.avg || [0.5, 0.5, 0.5];
    imp.avg = [0, 1, 2].map((i) => Math.pow(a[i], 2.2) * (S.sunCol[i] * 0.3 + (S.zen[i] + S.hor[i]) * 0.3));
    this.L = keep; this.cam = cam0;
    return imp;
  }
  // かたちの マスク（シルエット）の テクスチャ
  maskTex(id) {
    let m = this.masks.get(id);
    if (m) return m;
    const M = this.models[id];
    if (!M || !M.j.mask) return null;
    const { w, h, b64 } = M.j.mask;
    const bin = atob(b64), px = new Uint8Array(w * h);
    for (let k = 0; k < w * h; k++) px[k] = (bin.charCodeAt(k >> 3) >> (k & 7)) & 1 ? 255 : 0;
    const gl = this.gl;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    const tex = tex2d(gl, w, h, { ifmt: gl.R8, fmt: gl.RED, type: gl.UNSIGNED_BYTE, data: px });
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    m = { tex, w, h, px };
    this.masks.set(id, m);
    return m;
  }

  // ---------- アイコン（たな に ならべる ちいさな しゃしん）----------
  icon(id, px, look, o) {
    const gl = this.gl, M = this.models[id];
    if (!M) return null;
    o = o || {};
    if (!this.fIcon || this.fIcon.w !== px) {
      this.fIcon = this.mkTarget(px, px); this.fIconCopy = this.mkTarget(px, px, false); this.fIconBlur = this.mkTarget(px / 2, px / 2, false);
      this.fIconOut = fbo(gl, tex2d(gl, px, px), null);
    }
    const keepL = this.L, keepCam = this.cam, keepLook = this.look, keepLens = this.lens;
    this.look = look; this.lens = null;
    const L = this.layers.tmp;
    this.clearLayer(L); this.L = L;
    const j = M.j;
    const w = o.w || j.aw, h = o.h || j.ah;
    const m = Math.max(w, h);
    const cam = { x: 0, y: -h / 2 - m * 0.02, z: px / (m * (o.pad || 1.22)), ox: 0, oy: 0 };
    this.cam = cam;
    this.item(id, 0, -h / 2, w, h, 0, false, 1, { lod: M.hi ? 'hi' : 'lo', px: 999 });
    const box = { x0: -m, x1: m, y0: -m * 1.3, y1: m * 0.05, z0: -m, z1: m };
    const S = this.renderScene(this.fIcon, cam, px, px, this.fIconCopy, { box }, L);
    this.post(this.fIcon, this.fIconBlur, this.fIconOut, S, px, px, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fIconOut.f);
    const buf = new Uint8Array(px * px * 4);
    gl.readPixels(0, 0, px, px, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const cv = document.createElement('canvas');
    cv.width = px; cv.height = px;
    const c = cv.getContext('2d');
    const im = c.createImageData(px, px);
    for (let y = 0; y < px; y++) im.data.set(buf.subarray((px - 1 - y) * px * 4, (px - y) * px * 4), y * px * 4);
    c.putImageData(im, 0, 0);
    this.L = keepL; this.cam = keepCam; this.look = keepLook; this.lens = keepLens;
    return cv;
  }
}

function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }

// いろ（'#rrggbb' か [r,g,b] 0..1）→ 1つの すうじ
export function packTint(c) {
  if (typeof c === 'number') return c;
  let r, g, b;
  if (typeof c === 'string') { const n = parseInt(c.slice(1), 16); r = n >> 16 & 255; g = n >> 8 & 255; b = n & 255; }
  else { r = Math.round(c[0] * 255); g = Math.round(c[1] * 255); b = Math.round(c[2] * 255); }
  return Math.max(1, r + g * 256 + b * 65536);
}
