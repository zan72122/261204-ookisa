// WebGL2 の レンダラ：3D モデルを ひかり・かげ・ぼけ つきで かく
import { compile, tex2d, fbo, hexLin, clamp } from './glu.js';
import { ITEM_VS, ITEM_FS, SHADOW_FS, FULL_VS, ENV_FS, POST_FS, BLUR_FS, COPY_FS } from './shaders.js';

const SH = 2048;        // かげの ちずの おおきさ
const INST = 16;        // 1つ あたりの すうじの かず
const HUGE = 1e9;

// ばめんの「みため」の きほんち（style.js が うわがき する）
export const LOOK0 = {
  sun: { az: 55, el: 48, col: [1.0, 0.95, 0.86], int: 3.2, soft: 1.6 },
  sky: { zen: [0.22, 0.42, 0.85], hor: [0.62, 0.74, 0.9], int: 1.0, cloud: 0.4, stars: 0 },
  gnd: { kind: 1, a: '#5d8a3a', b: '#79a548', c: '#8a8f4a', scale: 1 },
  back: { kind: 1, a: '#3f6a45', b: '#7f9c8a', wall: 3 },
  fog: { col: null, den: 0.02, start: 0 },
  cam: { fov: 38, kx: -0.25, ky: 0.55, ap: 0.25, tilt: 0, hand: 0, fish: 0, eye: 'rel' },
  fx: { wet: 0, gobo: 0, goboScale: 1, caust: 0, rim: 0, mat: 0, room: 0 },
  grade: { exp: 0.7, con: 1.04, sat: 1.05, temp: 0, vig: 0.22, grain: 0.035, ca: 0.0, lift: 0, bloom: 0.25, sh: [0.5, 0.5, 0.5, 0], hi: [0.5, 0.5, 0.5, 0], round: 0, style: 0, paper: 0, wobble: 0 },
};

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
    this.shTex = tex2d(gl, SH, SH, { ifmt: gl.DEPTH_COMPONENT24, fmt: gl.DEPTH_COMPONENT, type: gl.UNSIGNED_INT, compare: true });
    this.shFbo = fbo(gl, null, this.shTex);
    this.instBuf = gl.createBuffer();
    this.emptyVao = gl.createVertexArray();
    this.models = {};
    this.queues = new Map();
    this.order = [];
    this.w = 0; this.h = 0;
    this.scale = 1;
    this.time = 0;
    this.lens = null;
    this.ready = false;
    this.stats = { tris: 0, inst: 0 };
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
    this.ready = true;
    return man;
  }
  matArrays(mats) {
    const A = new Float32Array(64), B = new Float32Array(64), C = new Float32Array(64), D = new Float32Array(64);
    mats.forEach((m, i) => {
      A.set([m.col2[0], m.col2[1], m.col2[2], m.pat], i * 4);
      B.set([m.ps, m.pk, m.rough, m.metal], i * 4);
      C.set([m.sheen, m.sss, m.coat, m.emit], i * 4);
      D.set([m.bump, m.bs, m.bk, m.glass], i * 4);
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
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(5 + i);
      gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, INST * 4, i * 16);
      gl.vertexAttribDivisor(5 + i, 1);
    }
    gl.bindVertexArray(null);
    return { vao, ni: info.ni, type: info.big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, q: info.q, nv: info.nv };
  }
  // こまかい メッシュを あとから よみこむ
  wantHi(id) {
    const M = this.models[id];
    if (!M || M.hiState) return;
    M.hiState = 1;
    fetch(this.base + 'm/' + id + '.hi.bin').then((r) => r.arrayBuffer()).then((buf) => {
      M.hi = this.mkMesh(buf, M.j.hi); M.hiState = 2;
    }).catch(() => { M.hiState = 0; });
  }

  // ---------- がめん ----------
  resize(vw, vh, dpr, scale) {
    const gl = this.gl;
    this.vw = vw; this.vh = vh; this.dpr = dpr;
    this.scale = scale || this.scale;
    const w = Math.max(2, Math.round(vw * dpr * this.scale)), h = Math.max(2, Math.round(vh * dpr * this.scale));
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    this.cv.width = w; this.cv.height = h;
    const mk = (w, h) => {
      const color = this.floatRT ? tex2d(gl, w, h, { ifmt: gl.RGBA16F, fmt: gl.RGBA, type: gl.HALF_FLOAT }) : tex2d(gl, w, h);
      const depth = tex2d(gl, w, h, { ifmt: gl.DEPTH_COMPONENT24, fmt: gl.DEPTH_COMPONENT, type: gl.UNSIGNED_INT, filter: gl.NEAREST });
      return fbo(gl, color, depth);
    };
    const del = (f) => { if (!f) return; gl.deleteFramebuffer(f.f); if (f.color) gl.deleteTexture(f.color.t); if (f.depth) gl.deleteTexture(f.depth.t); };
    del(this.fScene); del(this.fCopy); del(this.fBlur);
    this.fScene = mk(w, h);
    if (!this.fScene.ok) { this.floatRT = false; del(this.fScene); this.fScene = mk(w, h); }
    this.fCopy = fbo(gl, this.floatRT ? tex2d(gl, w, h, { ifmt: gl.RGBA16F, fmt: gl.RGBA, type: gl.HALF_FLOAT }) : tex2d(gl, w, h), null);
    const bw = Math.max(2, w >> 1), bh = Math.max(2, h >> 1);
    this.fBlur = fbo(gl, this.floatRT ? tex2d(gl, bw, bh, { ifmt: gl.RGBA16F, fmt: gl.RGBA, type: gl.HALF_FLOAT }) : tex2d(gl, bw, bh), null);
    if (!this.fLens) {
      const L = 512;
      this.fLens = mk(L, L);
      this.fLensOut = fbo(gl, tex2d(gl, L, L), null);
      this.fLensCopy = fbo(gl, this.floatRT ? tex2d(gl, L, L, { ifmt: gl.RGBA16F, fmt: gl.RGBA, type: gl.HALF_FLOAT }) : tex2d(gl, L, L), null);
      this.fLensBlur = fbo(gl, this.floatRT ? tex2d(gl, L / 2, L / 2, { ifmt: gl.RGBA16F, fmt: gl.RGBA, type: gl.HALF_FLOAT }) : tex2d(gl, L / 2, L / 2), null);
    }
  }

  // ---------- 1フレーム ----------
  begin(cam, look, time) {
    this.cam = cam; this.look = look; this.time = time;
    for (const q of this.queues.values()) { q.n = 0; q.nT = 0; }
    this.order.length = 0;
    this.lens = null;
    this.focus = null;
  }
  queue(key, model, mesh) {
    let q = this.queues.get(key);
    if (!q) { q = { model, mesh, data: new Float32Array(INST * 32), n: 0, dataT: new Float32Array(INST * 8), nT: 0 }; this.queues.set(key, q); }
    q.mesh = mesh;
    if (q.n === 0 && q.nT === 0) this.order.push(q);
    return q;
  }
  // もの を ひとつ おく。(x,y) は まんなか（ゲームの ざひょう）、w,h は ワールドの おおきさ
  // o: { z, sz, clipY, seed, bend, wob, flush, wet, glow, lod }
  item(id, x, y, w, h, rot, flip, alpha, o) {
    const M = this.models[id];
    if (!M) return;
    o = o || {};
    const px = Math.max(w, h) * this.cam.z * (this.dpr || 1);
    let mesh = M.lo, key = id;
    if ((px > 150 || o.lod === 'hi') && o.lod !== 'lo') {
      if (M.hi) { mesh = M.hi; key = id + '^'; } else this.wantHi(id);
    }
    const q = this.queue(key, M, mesh);
    const j = M.j;
    const sx = w / j.aw * (flip ? -1 : 1), sy = h / j.ah;
    const sz = o.sz != null ? o.sz : Math.sqrt(Math.abs(sx * sy));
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
    d[k + 8] = o.clipY != null ? o.clipY : HUGE * 10; d[k + 9] = o.seed || 0; d[k + 10] = o.bend || 0; d[k + 11] = o.wob || 0;
    d[k + 12] = o.flush || 0; d[k + 13] = o.wet || 0; d[k + 14] = o.glow || 0; d[k + 15] = 0;
  }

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
    // れつ ゆうせん
    m[0] = sxk; m[4] = 0; m[8] = -kx * sxk - ox * iD; m[12] = -cam.x * sxk + ox;
    m[1] = 0; m[5] = -syk; m[9] = ky * syk + oy * iD; m[13] = cam.y * syk - oy;
    m[2] = 0; m[6] = 0; m[10] = za; m[14] = zb;
    m[3] = 0; m[7] = 0; m[11] = -iD; m[15] = 1;
    return { m, za, zb, iD, kx, ky };
  }

  shadowMatrix(cam, C, L, vw, vh) {
    const Hv = vh / cam.z, Wv = vw / cam.z;
    const zr = clamp(C.depth || Hv * 0.5, Hv * 0.35, Hv * 1.6);
    const x0 = cam.x - Wv * 0.62, x1 = cam.x + Wv * 0.62;
    let y0 = cam.y - Hv * 0.7, y1 = Math.min(cam.y + Hv * 0.62, Hv * 0.02);
    if (y0 > y1 - Hv * 0.2) y0 = y1 - Hv * 0.2;
    // ひかりの じく
    const zl = L;
    let up = Math.abs(L[1]) > 0.95 ? [0, 0, 1] : [0, -1, 0];
    let xl = cross(up, zl); xl = norm(xl);
    const yl = cross(zl, xl);
    let b = [1e30, 1e30, 1e30, -1e30, -1e30, -1e30];
    for (let i = 0; i < 8; i++) {
      const p = [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? zr : -zr];
      const u = dot(p, xl), v = dot(p, yl), w = dot(p, zl);
      b[0] = Math.min(b[0], u); b[1] = Math.min(b[1], v); b[2] = Math.min(b[2], w);
      b[3] = Math.max(b[3], u); b[4] = Math.max(b[4], v); b[5] = Math.max(b[5], w);
    }
    const ext = Math.hypot(b[3] - b[0], b[4] - b[1]) * 3;
    const near = b[5] + ext, far = b[2] - (b[5] - b[2]) * 0.05;
    const cu = (b[0] + b[3]) / 2, cv = (b[1] + b[4]) / 2, hu = (b[3] - b[0]) / 2, hv = (b[4] - b[1]) / 2;
    const m = new Float32Array(16);
    // clip.x = (dot(P,xl) - cu)/hu ; clip.z = ((near - dot(P,zl)) / (near - far)) * 2 - 1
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
    if (o.oblique || lc.oblique) {
      const Hv = vh / cam.z;
      return { oblique: true, shx: lc.shx || 0, shy: lc.shy != null ? lc.shy : -0.5, zn: Hv * 6, zf: -Hv * 40, depth: o.depth };
    }
    const Hv = vh / cam.z, Wv = vw / cam.z;
    const D = Hv / (2 * Math.tan(lc.fov * Math.PI / 360));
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
    gl.uniform4f(u.u_shP, look.sun.soft * 1.5 / SH * (1 + (S.softK || 0)), S.sm.texel * 2.2, S.shStr, 1 / SH);
    gl.uniform4f(u.u_fog, S.fog[0], S.fog[1], S.fog[2], look.fog.den);
    const fx = look.fx;
    gl.uniform4f(u.u_fx, this.time, fx.wet, fx.gobo, fx.caust);
    gl.uniform4f(u.u_fx2, (fx.goboScale || 1) * S.Hv * 0.22, fx.mat, fx.rim, S.Hv);
    gl.uniform4f(u.u_fx3, look.fog.start || 0, look.sky.cloud, look.sky.stars || 0, fx.room || 0);
    if (u.u_shTex) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.shTex.t); gl.uniform1i(u.u_shTex, 0); }
  }

  drawQueues(p, pass) {
    const gl = this.gl, u = p.u;
    for (const q of this.order) {
      const tr = pass === 'trans', cl = pass === 'clear';
      if (cl && !q.model.clear) continue;
      const n = tr ? q.nT + (q.model.glass ? q.n : 0) : cl ? q.n + q.nT : q.n;
      if (!n) continue;
      const M = q.model, mesh = q.mesh;
      gl.bindVertexArray(mesh.vao);
      gl.uniform3f(u.u_qc, mesh.q[0], mesh.q[1], mesh.q[2]);
      gl.uniform3f(u.u_qh, mesh.q[3], mesh.q[4], mesh.q[5]);
      gl.uniform1f(u.u_ah, M.j.ah);
      gl.uniform4fv(u.u_mA, M.mat.A); gl.uniform4fv(u.u_mB, M.mat.B); gl.uniform4fv(u.u_mC, M.mat.C); gl.uniform4fv(u.u_mD, M.mat.D);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
      const draw = (data, cnt) => {
        if (!cnt) return;
        gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, cnt * INST), gl.DYNAMIC_DRAW);
        gl.drawElementsInstanced(gl.TRIANGLES, mesh.ni, mesh.type, 0, cnt);
        this.stats.tris += mesh.ni / 3 * cnt; this.stats.inst += cnt;
      };
      if (cl) { draw(q.data, q.n); draw(q.dataT, q.nT); }
      else if (tr) {
        if (q.model.glass) draw(q.data, q.n);
        if (q.nT) {
          // すけた もの：うらがわ → おもてがわ の じゅんに
          gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          gl.depthMask(false);
          draw(q.dataT, q.nT);
          gl.depthMask(true);
          gl.disable(gl.BLEND);
        }
      } else draw(q.data, q.n);
    }
    gl.bindVertexArray(null);
  }

  // ばめん ぜんたいを target に かく
  renderScene(target, cam, vw, vh, copyF, opt) {
    const gl = this.gl, look = this.look;
    const C = this.camParams(cam, look, vw, vh, opt);
    const cm = this.camMatrix(cam, C, vw, vh);
    const s = look.sun, az = s.az * Math.PI / 180, el = s.el * Math.PI / 180;
    const L = [Math.sin(az) * Math.cos(el), -Math.sin(el), Math.cos(az) * Math.cos(el)];
    const sm = this.shadowMatrix(cam, C, L, vw, vh);
    const sunCol = s.col.map((v) => v * s.int);
    const zen = look.sky.zen.map((v) => v * look.sky.int), hor = look.sky.hor.map((v) => v * look.sky.int);
    const gA = hexLin(look.gnd.a), gB = hexLin(look.gnd.b), gC = hexLin(look.gnd.c);
    // じめんからの てりかえし
    const up = Math.max(0.05, Math.sin(el));
    const gndB = [0, 1, 2].map((i) => (gA[i] + gB[i]) * 0.5 * (sunCol[i] * up * 0.32 + (zen[i] + hor[i]) * 0.25));
    const fog = look.fog.col ? look.fog.col : [0, 1, 2].map((i) => hor[i] * 0.9 + sunCol[i] * 0.04);
    const S = { C, cm, L, sm, sunCol, zen, hor, gndB, fog, Hv: vh / cam.z, shStr: s.shadow != null ? s.shadow : 1 };
    this.S = S;
    // 1) かげ
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFbo.f);
    gl.viewport(0, 0, SH, SH);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2.5, 6);
    gl.useProgram(this.pShadow.p);
    this.setScene(this.pShadow, S);
    gl.uniform1f(this.pShadow.u.u_shadowPass, 1);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
    this.drawQueues(this.pShadow, 'shadow');
    gl.disable(gl.POLYGON_OFFSET_FILL);
    // 2) もの
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.f);
    gl.viewport(0, 0, target.w, target.h);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.pItem.p);
    this.setScene(this.pItem, S);
    gl.uniform1f(this.pItem.u.u_shadowPass, 0);
    gl.uniform1f(this.pItem.u.u_pass, 0);
    gl.uniform2f(this.pItem.u.u_res, target.w, target.h);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, copyF.color.t); gl.uniform1i(this.pItem.u.u_scene, 1);
    gl.activeTexture(gl.TEXTURE0);
    this.drawQueues(this.pItem, 'opaque');
    // 3) じめんと そら
    gl.useProgram(this.pEnv.p);
    this.setScene(this.pEnv, S);
    const eu = this.pEnv.u;
    gl.uniform4f(eu.u_cam, cam.x, cam.y, 1 / cam.z, C.oblique ? 0 : C.D);
    gl.uniform4f(eu.u_view, vw, vh, cam.ox || 0, cam.oy || 0);
    gl.uniform4f(eu.u_shear, C.oblique ? C.shx : 0, C.oblique ? C.shy : 0, 0, 0);
    gl.uniform4f(eu.u_env, look.gnd.kind, look.back.kind, look.seed || 0, look.back.wall || 3);
    gl.uniform3fv(eu.u_gA, gA); gl.uniform3fv(eu.u_gB, gB); gl.uniform3fv(eu.u_gC, gC);
    gl.uniform3fv(eu.u_bA, hexLin(look.back.a)); gl.uniform3fv(eu.u_bB, hexLin(look.back.b));
    gl.uniform4f(eu.u_zr, cm.za, cm.zb, look.gnd.scale || 1, 0);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // 4) すける もの（ガラス・みず・まほうで すけた もの）
    let anyT = false;
    for (const q of this.order) if (q.nT || (q.model.glass && q.n)) { anyT = true; break; }
    if (anyT) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, target.f);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, copyF.f);
      gl.blitFramebuffer(0, 0, target.w, target.h, 0, 0, target.w, target.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.f);
      gl.useProgram(this.pItem.p);
      gl.uniform1f(this.pItem.u.u_pass, 1);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, copyF.color.t); gl.uniform1i(this.pItem.u.u_scene, 1);
      gl.activeTexture(gl.TEXTURE0);
      this.drawQueues(this.pItem, 'trans');
      // うすい ガラス（たしざん）
      let anyC = false;
      for (const q of this.order) if (q.model.clear && (q.n || q.nT)) { anyC = true; break; }
      if (anyC) {
        gl.uniform1f(this.pItem.u.u_pass, 2);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
        this.drawQueues(this.pItem, 'clear');
        gl.depthMask(true); gl.disable(gl.BLEND);
      }
    }
    gl.disable(gl.DEPTH_TEST);
    return S;
  }

  post(src, blurF, dst, S, vw, vh, lensOn) {
    const gl = this.gl, look = this.look, g = look.grade, lc = look.cam;
    const dofU = (p) => {
      const ap = lc.ap || 0;
      // ひらき: ピントの めんから がめん 1まいぶん はなれた ものの ぼけ
      gl.uniform4f(p.u.u_dof, S.C.oblique ? ap / S.Hv : ap, lc.tilt || 0, lc.tiltY != null ? lc.tiltY : 0.5, S.C.oblique ? 1 : S.C.D);
      gl.uniform4f(p.u.u_zr, S.cm.za, S.cm.zb, S.C.oblique ? 1 : 0, 0);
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
    // しあげ
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null);
    const dw = dst ? dst.w : this.w, dh = dst ? dst.h : this.h;
    gl.viewport(0, 0, dw, dh);
    const p = this.pPost; gl.useProgram(p.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.color.t); gl.uniform1i(p.u.u_tex, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, blurF.color.t); gl.uniform1i(p.u.u_blur, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, src.depth.t); gl.uniform1i(p.u.u_depth, 2);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.fLensOut.color.t); gl.uniform1i(p.u.u_lens, 3);
    gl.uniform4f(p.u.u_res, dw, dh, 1 / dw, 1 / dh);
    gl.uniform4f(p.u.u_g1, g.exp, g.con, g.sat, g.temp);
    gl.uniform4f(p.u.u_g2, lensOn === 2 ? 0 : g.vig, g.grain, g.ca, lensOn === 2 ? 0 : (lc.fish || 0));
    gl.uniform4fv(p.u.u_g3, g.sh); gl.uniform4fv(p.u.u_g4, g.hi);
    gl.uniform4f(p.u.u_g5, g.lift, g.bloom, lensOn === 2 ? 0 : (g.round || 0), this.time);
    gl.uniform4f(p.u.u_g6, g.style || 0, g.paper || 0, lensOn === 2 ? 0 : (g.wobble || 0), 0);
    dofU(p);
    const ln = this.lens, k = dh / vh;
    if (lensOn === 1 && ln) gl.uniform4f(p.u.u_lensP, ln.x * k, ln.y * k, ln.r * k, ln.a);
    else gl.uniform4f(p.u.u_lensP, 0, 0, 1, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
  }

  // むしめがね: {x,y,r（がめん px）, a, cam: {x,y,z}}
  setLens(l) { this.lens = l; }

  end() {
    const gl = this.gl;
    this.stats.tris = 0; this.stats.inst = 0;
    const cam = this.cam;
    if (this.lens && this.lens.a > 0.02) {
      const R2 = this.lens.r * 2;     // この おおきさ（CSS px）の しかくを 512px に うつす
      const cam2 = { x: this.lens.cam.x, y: this.lens.cam.y, z: this.lens.cam.z, ox: 0, oy: 0 };
      const S2 = this.renderScene(this.fLens, cam2, R2, R2, this.fLensCopy, { oblique: this.lens.oblique });
      this.post(this.fLens, this.fLensBlur, this.fLensOut, S2, R2, R2, 2);
    }
    const S = this.renderScene(this.fScene, cam, this.vw, this.vh, this.fCopy);
    this.post(this.fScene, this.fBlur, null, S, this.vw, this.vh, 1);
  }
}

function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
