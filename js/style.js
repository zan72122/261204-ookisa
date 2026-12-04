// ばめんごとの「みため」を きめる（ひかり・カメラ・いろ・しつかん・うごき・しゃじつの しゅるい）
// どの ことばを えらぶかは tools/build_styles.mjs が きめて js/styles_data.js に かいてある。
// ここでは、その ことばを じっさいの え（ひかりの むき・レンズ・いろ・そざい・うごき）に なおす。
import { LOOK0 } from './gl/renderer.js';
import { BASE } from './catalog.js';
import { AXES, VOCAB, NATURE, sceneIndex } from './nature.js';
import { STYLE_CODES } from './styles_data.js';
import { avgColor } from './sprites.js';
import { ease, clamp } from './util.js';

const FZ = 0.5;
const IDS = BASE.map((b) => b[0]);
const FORCE = typeof location !== 'undefined' && new URLSearchParams(location.search).get('st') ? new URLSearchParams(location.search).get('st').split(',') : null;
const clone = (o) => JSON.parse(JSON.stringify(o));
export function baseLook() { return clone(LOOK0); }

// ---- いろの どうぐ ----
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }
function rgbHex(c) { return '#' + c.map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join(''); }
function rgbHsl([r, g, b]) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d < 1e-6) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}
function hslRgb([h, s, l]) {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r + m, g + m, b + m];
}
const mixHex = (a, b, t) => { const A = hexRgb(a), B = hexRgb(b); return rgbHex(A.map((v, i) => v + (B[i] - v) * t)); };
const mapHsl = (hex, f) => rgbHex(hslRgb(f(rgbHsl(hexRgb(hex)))));
const mix3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296; }

// ---- ばしょ（じめん と はいけい）----
// gnd: [しゅるい, いろ3つ, もようの おおきさ] / back: [しゅるい, いろ2つ] / in: へやの なか
const ENV = {
  soil: [{ gnd: [3, '#5b4330', '#7d5d42', '#a3875f', 0.05], back: [6, '#2f4a2b', '#7f9a66'] }, { gnd: [1, '#3f6a2c', '#5f8a3a', '#8a8a44', 0.06], back: [6, '#35512f', '#86a06a'] }],
  table: [{ gnd: [2, '#b98a5a', '#a57645', '#7c5430', 0.55], back: [4, '#e9dfcf', '#c9bfae'], in: 1 }, { gnd: [5, '#ece6da', '#ddd5c6', '#c9584c', 0.6], back: [4, '#dfe6e2', '#b9c6c2'], in: 1 }, { gnd: [2, '#d8c3a0', '#cdb48c', '#a88a62', 0.5], back: [4, '#f0e8dc', '#d6cbbb'], in: 1 }],
  room: [{ gnd: [2, '#c9a373', '#b98d5c', '#8f6a42', 1], back: [4, '#efe6d6', '#cdbfa8'], in: 1 }, { gnd: [5, '#b9c6b0', '#a9b8a2', '#93a58c', 2.2], back: [4, '#f1ead9', '#cfc4ae'], in: 1 }],
  bath: [{ gnd: [6, '#86a9ba', '#7399ad', '#4a6c7e', 1], back: [4, '#cfe2e9', '#a9c6d2'], in: 1 }, { gnd: [6, '#b9a788', '#a89474', '#6f6049', 0.7], back: [4, '#e6dccb', '#c3b59c'], in: 1 }],
  garden: [{ gnd: [1, '#4a7a30', '#70a040', '#9aa24d', 1], back: [1, '#4c7448', '#9db59a'] }, { gnd: [1, '#3f7036', '#5f9446', '#86a058', 1], back: [6, '#2f5332', '#7fa07a'] }],
  road: [{ gnd: [4, '#3b3e42', '#4b4e52', '#6a6c6c', 1], back: [2, '#7d8894', '#b9c2cc'] }, { gnd: [4, '#4c4a46', '#5d5a55', '#7b776f', 1], back: [1, '#5d7a58', '#a8bba6'] }],
  savanna: [{ gnd: [3, '#b08a52', '#c9a66a', '#8f9a4a', 1], back: [1, '#8a8a5a', '#cfc6a0'] }, { gnd: [1, '#9a9648', '#b8a955', '#c9b26a', 1], back: [3, '#8f8a72', '#cfc8b0'] }],
  jungle: [{ gnd: [3, '#4d4030', '#5f5a38', '#3f5a2c', 1], back: [6, '#24402a', '#5d7d55'] }, { gnd: [1, '#31562a', '#4a7032', '#6f7a3a', 1], back: [3, '#3f5a4a', '#8fa596'] }],
  town: [{ gnd: [1, '#4f7d35', '#74a045', '#a0a050', 1], back: [1, '#557a52', '#a9c0aa'] }, { gnd: [4, '#5a5650', '#6b6760', '#88837a', 1], back: [2, '#8a8f98', '#c2c8cf'] }],
  beach: [{ gnd: [3, '#d9c59a', '#e6d6b0', '#bfae88', 1], back: [1, '#5f93ad', '#b5d3df'] }, { gnd: [3, '#c9b48a', '#dccaa2', '#a99a7a', 1], back: [3, '#6f8fa6', '#bcd0dc'] }],
  rail: [{ gnd: [4, '#4d4943', '#5f5a52', '#7f786c', 1], back: [3, '#6f8296', '#b9c6d2'] }, { gnd: [1, '#557f3a', '#7a9e4a', '#a3a558', 1], back: [1, '#5f7f5a', '#adc2ab'] }],
  poolside: [{ gnd: [6, '#6f95a6', '#5f889b', '#3f6577', 2.2], back: [6, '#2f5a3a', '#86a88a'] }, { gnd: [6, '#b08f6c', '#a07e5c', '#6a523a', 2.6], back: [2, '#8a96a2', '#c6ced6'] }],
  launch: [{ gnd: [4, '#6d6a64', '#7f7b73', '#9a958a', 3], back: [1, '#8f9480', '#cdd0c0'] }, { gnd: [3, '#b8a888', '#c9ba9a', '#a39a80', 3], back: [3, '#8a93a0', '#c9d0d8'] }],
  city: [{ gnd: [4, '#44474b', '#56595d', '#77797a', 4], back: [2, '#77828f', '#b6c0cb'] }, { gnd: [0, '#6f8f4a', '#8a9a5a', '#a8a888', 1.2], back: [2, '#808a94', '#bcc5cd'] }],
  mountain: [{ gnd: [0, '#6f8f4a', '#8fa85a', '#b9b06a', 14], back: [3, '#6a7f96', '#b4c3d2'] }, { gnd: [0, '#5f8050', '#7f9a62', '#a9aa7a', 18], back: [3, '#7a879a', '#c0c9d4'] }],
};

// ---- ばめんの ことば ----
export function wordsFor(aId, bId, mode) {
  const i = sceneIndex(IDS, aId, bId, mode) * 6;
  const o = {};
  AXES.forEach((ax, k) => { o[ax] = parseInt(STYLE_CODES[i + k], 36) || 0; });
  if (FORCE) AXES.forEach((ax, k) => { if (FORCE[k] != null && FORCE[k] !== '' && FORCE[k] !== '-') o[ax] = +FORCE[k]; });   // しけん用（?st=）
  return o;
}
export function wordNames(w) { return AXES.map((ax) => VOCAB[ax][w[ax]]); }

// たな の アイコン（しろい スタジオで とった しゃしん）
export const ICON_LOOK = (() => {
  const L = baseLook();
  L.sun = { az: 35, el: 52, col: [1, 0.97, 0.92], int: 2.6, soft: 3.2, shadow: 0.85 };
  L.sky = { zen: [0.95, 0.95, 0.98], hor: [0.95, 0.94, 0.92], int: 0.95, cloud: 0, stars: 0 };
  L.gnd = { kind: 8, a: '#f1ece2', b: '#e7e0d2', c: '#d8d0c0', scale: 1 };
  L.back = { kind: 5, a: '#efe9dc', b: '#e2dccf', wall: 3 };
  L.fog.den = 0;
  L.cam = { fov: 30, kx: -0.75, ky: -0.55, ap: 0, tilt: 0, tiltY: 0.5, fish: 0, eye: 'rel', focusZ: 0 };
  L.grade = Object.assign(L.grade, { exp: 0.78, con: 1.05, sat: 1.08, vig: 0, grain: 0, bloom: 0.1 });
  return L;
})();

// ガラスや しろい ものは、しろい はいけいだと みえにくい ので すこし こい いろの うえで とる
export const ICON_LOOK_DEEP = (() => {
  const L = clone(ICON_LOOK);
  L.gnd = { kind: 8, a: '#8db6c4', b: '#7da8b8', c: '#6c98a8', scale: 1 };
  L.back = { kind: 5, a: '#8db6c4', b: '#6c98a8', wall: 3 };
  L.sky.int = 0.8;
  return L;
})();

// さいしょの がめん
export const TITLE_LOOK = (() => {
  const L = baseLook();
  L.sun = { az: 62, el: 24, col: [1, 0.84, 0.62], int: 3.6, soft: 1.8, shadow: 1 };
  L.sky = { zen: [0.2, 0.36, 0.72], hor: [0.95, 0.72, 0.52], int: 0.9, cloud: 0.45, stars: 0 };
  L.gnd = { kind: 1, a: '#5a7f35', b: '#7c9c45', c: '#9a9450', scale: 1 };
  L.back = { kind: 1, a: '#4a6a50', b: '#a39a86', wall: 3 };
  L.fog.den = 0.035;
  L.cam = { fov: 34, kx: -0.35, ky: 0.72, ap: 0.3, tilt: 0, tiltY: 0.5, fish: 0, eye: 'rel', focusZ: 0 };
  L.fx.rim = 0.35;
  L.grade = Object.assign(L.grade, { exp: 0.74, con: 1.06, sat: 1.1, temp: 0.25, vig: 0.28, bloom: 0.35 });
  return L;
})();

const DAY = { zen: [0.22, 0.42, 0.82], hor: [0.72, 0.83, 0.95] };
const ROOM = { zen: [0.8, 0.78, 0.74], hor: [0.86, 0.83, 0.78] };

// ---- くらべっこ の ばめん ----
export function lookForShow(show) {
  const L = baseLook();
  const unit = show.unit, big = show.big, m = show.mode;
  const W = wordsFor(show.a.id, show.b.id, m);
  const key = `${show.a.id < show.b.id ? show.a.id + '|' + show.b.id : show.b.id + '|' + show.a.id}|${m}`;
  const r = (s) => hash(key + s);
  const sgn = r('side') < 0.5 ? -1 : 1;
  const oblique = m === 'a';
  // ばめんの おおきさ（メートル）
  const F = Math.max(show.twin ? show.N * show.uh * 0.5 : show.bh, show.twin ? show.uw * 3 : show.bw * 0.5, show.uh);
  L.words = W; L.names = wordNames(W); L.F = F;
  L.seed = Math.floor(r('seed') * 90) + 1;
  const dyn = L.dyn = { kx: 0, ky: 0, bobX: 0, bobY: 0, bobF: 1, shake: 0, drift: 0, fps: 0 };

  // ---- ばしょ ----
  const env0 = ENV[NATURE[big.id].hab], env = env0[Math.floor(r('env') * env0.length) % env0.length];
  const indoor = !!env.in;
  let g = env.gnd.slice(), bk = env.back.slice();
  L.gnd = { kind: g[0], a: g[1], b: g[2], c: g[3], scale: g[4] };
  L.back = { kind: bk[0], a: bk[1], b: bk[2], wall: Math.max(F * 1.5, 0.6) };
  const sky = indoor ? ROOM : DAY;
  L.sky = { zen: sky.zen.slice(), hor: sky.hor.slice(), int: indoor ? 0.62 : 1, cloud: indoor ? 0 : 0.25 + 0.3 * r('cloud'), stars: 0 };
  L.fog = { col: null, den: indoor ? 0 : clamp(0.012 + Math.log10(Math.max(F, 1)) * 0.012, 0, 0.06), start: 0 };
  L.cam = { fov: 36, kx: -0.3 * sgn, ky: 0.3, ap: 0.12, tilt: 0, tiltY: 0.5, fish: 0, eye: 'rel', focusZ: 0 };
  L.fx = { wet: 0, gobo: 0, goboScale: 1, caust: 0, rim: 0.12, mat: 0, room: indoor ? 1 : 0, tx: W.tex + 1, txAmt: 1, bounce: 1, shaft: 0 };
  const G = L.grade = Object.assign(L.grade, { exp: 0.74, con: 1.04, sat: 1.04, temp: 0, vig: 0.2, grain: 0.02, ca: 0, lift: 0, bloom: 0.2, sh: [0.5, 0.5, 0.5, 0], hi: [0.5, 0.5, 0.5, 0], round: 0, style: 0, paper: 0, wobble: 0 });
  const S = L.sun = { az: sgn * (28 + 24 * r('az')), el: 46, col: [1, 0.96, 0.9], int: 3.2, soft: 1.6, shadow: 1 };

  // ---- 1. ひかり ----
  switch (W.light) {
    case 0: /* 自然光 */ S.el = 44 + 10 * r('el'); L.sky.cloud = Math.max(L.sky.cloud, 0.3); if (indoor) { L.sky.int = 0.8; } G.exp = 0.72; break;
    case 1: /* 拡散光 */ S.int = 0.85; S.soft = 6; S.shadow = 0.5; S.el = 62; L.sky.zen = [0.82, 0.84, 0.88]; L.sky.hor = [0.88, 0.89, 0.9]; L.sky.int = indoor ? 1.05 : 1.3; L.sky.cloud = indoor ? 0 : 0.95; G.exp = 0.82; G.bloom = 0.12; break;
    case 2: /* 逆光 */ S.az = 180 + sgn * (18 + 20 * r('az')); S.el = 20 + 8 * r('el'); S.int = 4.4; S.col = [1, 0.93, 0.8]; S.soft = 1.3; L.fx.rim = 1; L.sky.int *= 0.8; G.exp = 0.8; G.bloom = 0.5; L.fx.bounce = 1.35; break;
    case 3: /* 側光 */ S.az = sgn * (84 + 8 * r('az')); S.el = 15 + 6 * r('el'); S.int = 3.9; S.soft = 0.9; S.col = [1, 0.94, 0.84]; L.sky.int *= 0.55; G.exp = 0.8; G.con += 0.04; break;
    case 4: /* 木漏れ日 */ S.el = 60; S.az = sgn * (20 + 25 * r('az')); S.int = 4.3; S.soft = 1.2; L.fx.gobo = 1; L.fx.goboScale = 0.8 + 0.6 * r('gobo'); L.sky.zen = mix3(L.sky.zen, [0.35, 0.55, 0.42], 0.6); L.sky.hor = mix3(L.sky.hor, [0.7, 0.86, 0.6], 0.6); L.sky.int *= 0.72; G.exp = 0.8; G.bloom = 0.3; break;
    case 5: /* 黄金時間帯 */ S.el = 8 + 4 * r('el'); S.az = sgn * (52 + 24 * r('az')); S.col = [1, 0.62, 0.3]; S.int = 4.4; S.soft = 1.1; L.sky.zen = indoor ? [0.6, 0.48, 0.36] : [0.25, 0.36, 0.62]; L.sky.hor = indoor ? [0.95, 0.7, 0.45] : [1, 0.66, 0.38]; L.sky.int *= 0.8; L.fog.den += indoor ? 0 : 0.03; L.fx.rim = 0.45; G.exp = 0.8; G.bloom = 0.4; break;
    case 6: /* ブルーアワー */ S.el = 5; S.az = 180 + sgn * 40; S.col = [0.55, 0.62, 1]; S.int = 0.75; S.soft = 6; S.shadow = 0.55; L.sky.zen = [0.05, 0.09, 0.26]; L.sky.hor = indoor ? [0.2, 0.26, 0.5] : [0.36, 0.33, 0.58]; L.sky.int = 1; L.sky.stars = indoor ? 0 : 0.6; L.sky.cloud *= 0.5; G.exp = 1.35; G.bloom = 0.45; G.temp = -0.25; L.fx.rim = 0.3; break;
    case 7: /* 体積光 */ S.az = sgn * (112 + 22 * r('az')); S.el = 36 + 10 * r('el'); S.int = 4.6; S.col = [1, 0.92, 0.78]; L.fx.shaft = 1; L.fx.shaftScale = 0.42 + 0.3 * r('beam'); L.fog.den += 0.02; L.sky.int *= 0.62; L.fx.rim = 0.6; G.exp = 0.74; G.bloom = 0.4; if (oblique) { S.az = sgn * 62; S.el = 40; } L.air = { kind: 'dust', n: 34, size: 6, alpha: 0.3, wind: 3 }; break;
    case 8: /* 反射光・コースティクス */ S.el = 56; S.int = 3.1; S.soft = 1; L.fx.caust = 1; L.fx.bounce = 2.2; L.fx.wet = 0.2; G.exp = 0.68; G.bloom = 0.35; break;
    case 9: /* ハードライト */ S.el = 50; S.az = sgn * (35 + 15 * r('az')); S.soft = 0.3; S.int = 4.4; S.col = [1, 0.98, 0.95]; L.sky.int *= 0.42; G.exp = 0.7; G.con += 0.05; break;
    case 10: /* ソフトライト */ S.soft = 4.6; S.int = 2.3; S.el = 54; S.az = sgn * (18 + 14 * r('az')); S.shadow = 0.7; L.sky.zen = mix3(L.sky.zen, [0.9, 0.9, 0.92], 0.6); L.sky.hor = mix3(L.sky.hor, [0.92, 0.92, 0.92], 0.6); L.sky.int *= 1.05; G.exp = 0.8; G.bloom = 0.28; break;
    case 11: /* 暖色の色温度 */ S.col = [1, 0.72, 0.42]; S.int = 3.1; S.el = 38; S.soft = 2.4; L.sky.zen = [0.42, 0.3, 0.2]; L.sky.hor = [0.78, 0.56, 0.36]; L.sky.int = 0.62; L.sky.cloud *= 0.6; G.temp = 0.5; G.exp = 0.8; break;
    case 12: /* 寒色の色温度 */ S.col = [0.72, 0.85, 1]; S.int = 3.1; S.el = 42; L.sky.zen = [0.3, 0.5, 0.86]; L.sky.hor = [0.74, 0.86, 0.98]; L.sky.int = 1; G.temp = -0.5; G.exp = 0.78; break;
  }
  if (oblique) { if (Math.cos(S.az * Math.PI / 180) < 0) S.az = sgn * 70; S.el = Math.max(S.el, W.light === 5 || W.light === 3 ? 20 : 34); }

  // ---- 2. カメラ ----
  const C = L.cam;
  switch (W.cam) {
    case 0: /* 一人称視点（こどもの めの たかさ）*/ C.fov = 50; C.eye = 'world'; C.eyeY = -1.0; C.kx = -0.2 * sgn; C.ap = 0.1; dyn.bobX = 0.03; dyn.bobY = 0.025; dyn.bobF = 0.9; break;
    case 1: /* 虫の視点 */ C.fov = 64; C.eye = 'ground'; C.kx = -0.45 * sgn; C.ap = 0.3; G.vig += 0.08; break;
    case 2: /* 俯瞰 */ C.fov = 38; C.ky = -0.86; C.kx = -0.15 * sgn; C.ap = 0.04; break;
    case 3: /* 肩越し */ C.fov = 40; C.ky = -0.1; C.kx = 0.55 * sgn; C.ap = 0.5; C.shoulder = { side: -sgn }; dyn.bobX = 0.012; dyn.bobY = 0.01; break;
    case 4: /* 広角 */ C.fov = 78; C.ky = 0.5; C.kx = -0.4 * sgn; C.fish = 0.12; C.ap = 0.03; break;
    case 5: /* 望遠圧縮 */ C.fov = 8; C.ky = 0.12; C.kx = -0.2 * sgn; C.ap = 0.22; L.fog.den = L.fog.den * 1.6 + 0.015; G.con -= 0.03; break;
    case 6: /* マクロ撮影 */ C.fov = 30; C.ky = 0.34; C.kx = -0.42 * sgn; C.ap = 0.95; G.vig += 0.1; G.ca += 0.004; break;
    case 7: /* 被写界深度 */ C.fov = 26; C.ky = 0.16; C.kx = -0.3 * sgn; C.ap = 0.6; G.bloom += 0.08; break;
    case 8: /* 魚眼 */ C.fov = 72; C.fish = 0.6; C.ky = 0.32; C.kx = -0.25 * sgn; G.vig += 0.14; G.ca += 0.006; break;
    case 9: /* 水中カメラ */ C.fov = 54; C.ky = 0.36; C.kx = -0.3 * sgn; C.ap = 0.2; G.wobble = 1; L.water = 1; break;
    case 10: /* 手持ち感 */ C.fov = 44; C.ky = 0.26; C.kx = -0.3 * sgn; C.ap = 0.14; dyn.shake = 1; dyn.bobX = 0.03; dyn.bobY = 0.02; dyn.bobF = 1.7; G.grain += 0.03; break;
    case 11: /* ドローン空撮 */ C.fov = 50; C.ky = -0.92; C.kx = -0.2 * sgn; C.ap = 0.03; dyn.drift = 1; L.fog.den += 0.012; break;
  }
  if (oblique) {
    C.oblique = true; C.shx = 0; C.shy = -FZ; C.focusZ = (show.bd || 0) / 2; C.shoulder = null;
    C.ap = [0, 0, 0, 0, 0, 0.18, 0.9, 0.5, 0, 0.2, 0.1, 0.06][W.cam];
  } else if (m === 'h' && show.front) {
    // てまえの タワーと おくの おおきい もの の「てっぺん」が そろって みえる たかさに めを おく
    C.eye = 'world'; C.eyeY = -Math.max(show.N * show.uh, show.bh);
  }

  // ---- 3. いろ ----
  const cu = avgColor(unit, show.vk), cb = avgColor(big, '');
  const hu = rgbHsl([cu.r / 255, cu.g / 255, cu.b / 255]), hb = rgbHsl([cb.r / 255, cb.g / 255, cb.b / 255]);
  const subj = hu[1] >= hb[1] ? hu : hb;
  const pal = (f) => { for (const k of ['a', 'b', 'c']) L.gnd[k] = mapHsl(L.gnd[k], f); L.back.a = mapHsl(L.back.a, f); L.back.b = mapHsl(L.back.b, f); };
  switch (W.tone) {
    case 0: /* 低彩度 */ G.sat *= 0.5; G.con += 0.02; break;
    case 1: /* 高彩度 */ G.sat *= 1.38; pal(([h, s, l]) => [h, Math.min(1, s * 1.2), l]); break;
    case 2: /* 高コントラスト */ G.con += 0.26; G.lift = 0; G.vig += 0.06; break;
    case 3: /* 低コントラスト */ G.con -= 0.22; G.lift += 0.07; G.bloom += 0.1; break;
    case 4: /* アースカラー */ G.sat *= 0.86; G.sh = [0.56, 0.49, 0.4, 0.6]; G.hi = [0.56, 0.53, 0.43, 0.5];
      pal(([h, s, l]) => { const d = ((h - 45 + 540) % 360) - 180; return [(45 + d * 0.35 + 360) % 360, Math.min(s, 0.5) * 0.9 + 0.08, l * 0.96]; }); break;
    case 5: /* パステル */ G.lift += 0.1; G.con -= 0.16; G.sat *= 0.86; G.exp *= 1.05;
      pal(([h, s, l]) => [h, s * 0.75, l + (0.86 - l) * 0.5]); L.sky.zen = mix3(L.sky.zen, [0.86, 0.84, 0.95], 0.5); L.sky.hor = mix3(L.sky.hor, [1, 0.92, 0.9], 0.5); break;
    case 6: /* 補色 */ { const hc = (subj[0] + 180) % 360; pal(([h, s, l]) => [hc + (r('hc') - 0.5) * 16, clamp(s * 0.8 + 0.22, 0.25, 0.7), l]); G.sat *= 1.1; if (!indoor) { const sk = hslRgb([hc, 0.45, 0.55]); L.sky.zen = mix3(L.sky.zen, sk, 0.35); } } break;
    case 7: /* 同系色 */ { const h0 = subj[0]; pal(([h, s, l]) => [(h0 + (h - h0 > 0 ? 10 : -10) + 360) % 360, clamp(s * 0.7 + 0.15, 0.2, 0.6), l]); const sk = hslRgb([h0, 0.4, 0.6]); L.sky.zen = mix3(L.sky.zen, sk, 0.45); L.sky.hor = mix3(L.sky.hor, hslRgb([h0, 0.3, 0.8]), 0.45); G.sh = [...hslRgb([h0, 0.5, 0.5]), 0.3]; } break;
    case 8: /* 空気遠近法 */ L.fog.den = L.fog.den * 2.2 + 0.07; L.fog.col = mix3(L.sky.hor, [0.62, 0.74, 0.95], 0.5).map((v) => v * L.sky.int); G.con -= 0.04; break;
    case 9: /* シネマティック */ G.sh = [0.38, 0.52, 0.6, 0.75]; G.hi = [0.62, 0.53, 0.42, 0.6]; G.con += 0.1; G.sat *= 0.94; G.vig += 0.1; break;
    case 10: /* ドキュメンタリー調 */ G.sat *= 0.86; G.con -= 0.05; G.grain += 0.045; G.bloom *= 0.4; G.temp *= 0.6; G.vig *= 0.5; break;
  }

  // ---- 4. しつかん（そざいの みせかた）----
  switch (W.tex) {
    case 0: /* 透光性 */ L.fx.rim = Math.max(L.fx.rim, 0.35); break;
    case 1: /* 濡れ感 */ L.fx.wet = Math.max(L.fx.wet, 0.75); break;
    case 2: /* 粗さ */ S.soft *= 0.75; break;
    case 5: /* 粉っぽさ */ L.fog.den += indoor ? 0.012 : 0.02; L.air = { kind: 'dust', n: 46, size: 7, alpha: 0.34, wind: 6 }; break;
    default: break;
  }

  // ---- 6. しゃじつの しゅるい ----
  switch (W.real) {
    case 0: /* フォトリアル */ break;
    case 1: /* ハイパーリアル */ L.fx.mat = 4; G.con += 0.06; G.grain = 0; G.ca = 0; C.ap *= 0.55; S.int *= 1.06; G.sat *= 1.05; break;
    case 2: /* シネマティックリアル */ G.bloom += 0.3; G.vig += 0.16; G.grain += 0.035; G.ca += 0.005; C.ap = Math.max(C.ap, oblique ? 0.25 : 0.32); L.fog.den += indoor ? 0 : 0.012; break;
    case 3: /* 図鑑的・博物画的 */ L.gnd = { kind: 8, a: '#efe6d2', b: '#e6dcc4', c: '#d9cdb0', scale: 1 }; L.back = { kind: 5, a: '#efe6d2', b: '#e2d8c0', wall: 3 };
      L.fx.mat = 3; G.style = 1; G.paper = 0.7; L.sky.zen = [0.9, 0.88, 0.84]; L.sky.hor = [0.93, 0.9, 0.84]; L.sky.int = Math.max(0.75, Math.min(L.sky.int, 1.1)); L.sky.cloud = 0; L.sky.stars = 0; L.fog.den = 0; L.fog.col = null; S.int = Math.min(S.int, 3.2); C.ap = Math.min(C.ap, 0.12); G.vig *= 0.5; L.fx.shaft *= 0.6;
      if (W.light === 6) { L.sky.zen = [0.3, 0.36, 0.6]; L.sky.hor = [0.45, 0.48, 0.7]; }
      break;
    case 4: /* 顕微鏡的 */ L.gnd = { kind: 8, a: '#eef3f4', b: '#e0eaee', c: '#cddbe0', scale: 0.3 }; L.back = { kind: 5, a: '#eef3f4', b: '#dfe9ec', wall: 3 };
      G.style = 2; G.round = 1.5; G.ca += 0.012; G.con += 0.08; L.fog.den = 0; L.fog.col = null; L.sky.cloud = 0; L.sky.stars = 0; C.ap = clamp(C.ap, 0.34, 0.45); L.fx.rim = Math.max(L.fx.rim, 0.5); L.sky.int = Math.max(L.sky.int, 0.9); L.fx.bounce = 1.8;
      break;
    case 5: /* ジオラマ・ミニチュア感 */ L.fx.mat = 2; C.tilt = 0.5; C.tiltY = 0.56; G.sat *= 1.22; G.con += 0.05; if (!oblique && !(m === 'h' && show.front) && C.eye === 'rel') C.ky = Math.min(C.ky, -0.55); L.fog.den *= 0.5; break;
    case 6: /* ストップモーション風 */ L.fx.mat = 1; dyn.fps = 12;
      L.gnd = { kind: 5, a: mapHsl(L.gnd.a, ([h, s, l]) => [h, s * 0.8, l * 0.9 + 0.08]), b: mapHsl(L.gnd.b, ([h, s, l]) => [h, s * 0.8, l * 0.9 + 0.08]), c: mapHsl(L.gnd.a, ([h, s, l]) => [h, s * 0.8, l * 0.8 + 0.05]), scale: F * 1.4 };
      L.back = { kind: 5, a: L.back.a, b: L.back.b, wall: 3 }; L.sky.cloud = 0; L.sky.stars = 0; L.fog.den = 0; L.fog.col = null; S.soft = Math.max(S.soft, 1.2); G.vig += 0.08; if (!oblique) C.ap = Math.max(C.ap, 0.2);
      break;
  }
  // みずの なか
  if (L.water) {
    L.air = { kind: 'bubble', n: 24, size: 15, alpha: 0.55, wind: 0 };
    L.fx.caust = Math.max(L.fx.caust, 0.85); L.fog.col = [0.1, 0.42, 0.55].map((v) => v * (0.5 + 0.5 * Math.min(1.4, L.sky.int))); L.fog.den = Math.max(L.fog.den, 0) + 0.11;
    L.sky.zen = mix3(L.sky.zen, [0.3, 0.75, 0.85], 0.75); L.sky.hor = mix3(L.sky.hor, [0.1, 0.45, 0.6], 0.75); L.sky.cloud = 0; L.sky.stars = 0;
    G.temp -= 0.25; G.ca += 0.004; if (L.back.kind !== 5) L.back.kind = 0; L.fx.wet = Math.max(L.fx.wet, 0.3);
  }
  // ぬれ・こな は じめんの しゅるいで つよさを かえる
  if (L.gnd.kind === 5 || L.gnd.kind === 8) L.fx.wet *= 0.55;
  // あかるい じめん（しろい タイル・かみ・ゆき）では しろとび しない ように しぼる
  const lum = ['a', 'b'].reduce((a, k) => { const c = hexRgb(L.gnd[k]).map((v) => Math.pow(v, 2.2)); return a + (c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15) / 2; }, 0);
  G.exp *= clamp(1 / (0.8 + 1.5 * lum), 0.56, 1.05);
  if (L.air) L.air.seed = r('air');
  dyn.kx = C.kx; dyn.ky = C.ky;
  return L;
}

// ---- 5. うごき・おもさ ----
const el = (p) => 1 + Math.sin(p * Math.PI * 3.4) * (1 - p) * (1 - p) * 0.3;
export function motionForShow(show) {
  const W = wordsFor(show.a.id, show.b.id, show.mode);
  const mo = { lag: 0.035, k: 0.16, d: 0.42, idle: 1, word: W.move };
  switch (W.move) {
    case 0: /* 二次運動：あとから ついてくる ゆれ */ mo.lag = 0.11; mo.k = 0.07; mo.d = 0.1; mo.idle = 1.6; mo.dangle = 1; break;
    case 1: /* 慣性：とまりきれずに ゆきすぎる */ mo.lag = 0.075; mo.k = 0.035; mo.d = 0.2; mo.pop = (p) => ease.outBack(Math.min(1, p * 1.05)) * (1 + 0.06 * Math.sin(p * 9) * (1 - p)); mo.slide = 1; break;
    case 2: /* 重み：ずしんと おちて つぶれる */ mo.lag = 0.012; mo.k = 0.3; mo.d = 0.6; mo.idle = 0.5;
      mo.pop = (p) => Math.min(1, p * 5); mo.drop = (p) => (p < 0.7 ? Math.pow(1 - p / 0.7, 2) * 0.85 : 0);
      mo.popSquash = (p) => (p < 0.7 ? 1.05 : 1 - 0.2 * Math.sin((p - 0.7) / 0.3 * Math.PI) * (1 - (p - 0.7) / 0.3 * 0.5)); mo.thud = 1; break;
    case 3: /* 予備動作：ちぢんでから のびる */ mo.pop = (p) => Math.min(1, p * 4);
      mo.popSquash = (p) => (p < 0.4 ? 1 - 0.3 * Math.sin(p / 0.4 * Math.PI * 0.5) : p < 0.7 ? 0.7 + 0.5 * ((p - 0.4) / 0.3) : 1.2 - 0.2 * ((p - 0.7) / 0.3));
      mo.hopK = 1.6; mo.antic = 1; break;
    case 4: /* フォロースルー：とまった あとも ぷるぷる */ mo.pop = (p) => ease.out3(Math.min(1, p * 2.2)); mo.popSquash = el; mo.lag = 0.06; mo.k = 0.1; mo.d = 0.06; mo.jelly = 1; break;
    case 5: /* アイドルモーション：じっと していても いきている */ mo.pop = (p) => ease.out3(p); mo.idle = 2.6; mo.breath = 1; break;
  }
  return mo;
}

// ---- まいフレーム：カメラの いきづかい ----
export function tickLook(L, cam, t) {
  const d = L && L.dyn;
  if (!d) return;
  const C = L.cam;
  let kx = d.kx, ky = d.ky, ax = 0, ay = 0;
  if (d.bobX) { kx += Math.sin(t * 0.83 * d.bobF) * d.bobX + Math.sin(t * 0.37 * d.bobF + 2) * d.bobX * 0.6; ky += Math.sin(t * 1.07 * d.bobF + 1) * d.bobY; }
  if (d.drift) { kx += Math.sin(t * 0.21) * 0.38; ky += Math.sin(t * 0.13 + 1) * 0.05; }
  if (d.shake) {
    const n = (f, p) => Math.sin(t * f + p) * 0.6 + Math.sin(t * f * 2.3 + p * 1.7) * 0.3 + Math.sin(t * f * 5.1 + p * 0.3) * 0.1;
    ax = n(1.9, 0) * cam.vh * 0.0045; ay = n(2.3, 4) * cam.vh * 0.004;
  }
  C.kx = kx; C.ky = ky; cam.ax = ax; cam.ay = ay;
}
