// ばめんごとの「みため」を きめる（ひかり・カメラ・いろ・しつかん・うごき・しゃじつの しゅるい）
import { LOOK0 } from './gl/renderer.js';
import { FZ } from './show.js';

const clone = (o) => JSON.parse(JSON.stringify(o));

export function baseLook() { return clone(LOOK0); }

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

// くらべっこ の ばめん
export function lookForShow(show) {
  const L = baseLook();
  if (show.mode === 'a') {
    L.cam.oblique = true; L.cam.shx = 0; L.cam.shy = -FZ;
    L.cam.ap = 0.05; L.cam.focusZ = (show.bd || 0) / 2;
    L.sun.el = 58; L.sun.az = 40;
  }
  L.seed = (show.seed % 97) + 1;
  return L;
}

// うごきの くせ
export function motionForShow() {
  return { lag: 0.03, lagK: 0.18, idle: 1 };
}
