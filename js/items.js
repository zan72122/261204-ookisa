// アイテムの カタログ
// w,h,d: ほんとうの おおきさ（メートル） / vol: たいせき(m3) / area: ゆかの ひろさ(m2)
// aw,ah: えの デザインたんい の はこ。 face: かおの いち。
// mat: living rigid round soft liquid floaty melty  /  kind: person animal vehicle building object food nature
import { C } from './draw.js';
import { ART_A } from './art_a.js';
import { ART_B } from './art_b.js';

const base = [
  // id, なまえ, かぞえかた, w, h, d, vol, mat, kind, とくちょう
  ['ant', 'あり', '匹', 0.008, 0.0045, 0.004, 5e-8, 'living', 'animal', { swarm: 1, light: 1, pref: 'w' }],
  ['block', 'つみき', '個', 0.05, 0.05, 0.05, 1.25e-4, 'rigid', 'object', { stable: 1, pref: 'h' }],
  ['pudding', 'プリン', '個', 0.09, 0.07, 0.09, 1.5e-4, 'soft', 'food', { jelly: 1, pref: 'h' }],
  ['apple', 'りんご', '個', 0.085, 0.09, 0.085, 2.5e-4, 'round', 'food', { pref: 'v' }],
  ['cup', 'コップの みず', '杯', 0.07, 0.1, 0.07, 2e-4, 'liquid', 'object', { container: 1, pref: 'v' }],
  ['icecream', 'アイス', '個', 0.07, 0.16, 0.07, 1.5e-4, 'melty', 'food', { pref: 'h' }],
  ['ball', 'ボール', '個', 0.25, 0.25, 0.25, 8e-3, 'round', 'object', { bouncy: 1, pref: 'w' }],
  ['cat', 'ねこ', '匹', 0.45, 0.32, 0.18, 4e-3, 'living', 'animal', { voice: 'cat', pref: 'w' }],
  ['bucket', 'バケツの みず', '杯', 0.32, 0.3, 0.3, 0.01, 'liquid', 'object', { container: 1, pref: 'v' }],
  ['teddy', 'くまの ぬいぐるみ', '個', 0.3, 0.4, 0.2, 0.01, 'soft', 'object', { pref: 'h' }],
  ['balloon', 'ふうせん', '個', 0.26, 0.5, 0.26, 0.012, 'floaty', 'object', { pref: 'v' }],
  ['dog', 'いぬ', '匹', 0.65, 0.5, 0.25, 0.012, 'living', 'animal', { voice: 'dog', pref: 'w' }],
  ['futon', 'おふとん', '枚', 2.0, 0.45, 1.0, 0.3, 'soft', 'object', { pref: 'a' }],
  ['girl', 'おんなのこ', '人', 0.38, 1.1, 0.2, 0.019, 'living', 'person', { voice: 'girl', pref: 'h' }],
  ['bathtub', 'おふろ', '杯', 1.5, 0.6, 0.75, 0.25, 'liquid', 'object', { container: 1, pref: 'v' }],
  ['man', 'おとこのひと', '人', 0.5, 1.7, 0.3, 0.068, 'living', 'person', { voice: 'man', pref: 'h' }],
  ['car', 'くるま', '台', 4.4, 1.6, 1.8, 8, 'rigid', 'vehicle', { heavy: 1, drives: 1, voice: 'car', pref: 'w' }],
  ['elephant', 'ぞう', '頭', 5.5, 3.2, 2.5, 5.5, 'living', 'animal', { heavy: 1, voice: 'elephant', pref: 'h' }],
  ['bus', 'バス', '台', 11, 3.1, 2.5, 70, 'rigid', 'vehicle', { heavy: 1, drives: 1, voice: 'bus', flatTop: 1, pref: 'w' }],
  ['giraffe', 'きりん', '頭', 3.0, 5.0, 1.2, 1.2, 'living', 'animal', { heavy: 1, pref: 'h' }],
  ['dino', 'きょうりゅう', '頭', 10, 5.0, 2.5, 8, 'living', 'animal', { heavy: 1, voice: 'dino', pref: 'w' }],
  ['house', 'おうち', '軒', 9, 7.5, 8, 400, 'rigid', 'building', { heavy: 1, pref: 'a' }],
  ['whale', 'くじら', '頭', 24, 6, 5, 150, 'living', 'animal', { heavy: 1, spout: 1, pref: 'w' }],
  ['shinkansen', 'しんかんせん', '台', 25, 3.7, 3.4, 280, 'rigid', 'vehicle', { heavy: 1, drives: 1, fast: 1, voice: 'train', flatTop: 1, pref: 'w' }],
  ['pool', 'プール', '杯', 25, 1.5, 13, 420, 'liquid', 'object', { container: 1, flatTop: 1, pref: 'a' }],
  ['rocket', 'ロケット', '機', 10, 53, 10, 550, 'rigid', 'vehicle', { heavy: 1, flies: 1, voice: 'rocket', pref: 'h' }],
  ['dome', 'とうきょうドーム', '個', 216, 56, 216, 1.24e6, 'rigid', 'building', { heavy: 1, bouncy: 1, round2: 1, pref: 'a' }],
  ['tower', 'とうきょうタワー', '本', 95, 333, 95, 1.0e6, 'rigid', 'building', { heavy: 1, pref: 'h' }],
  ['fuji', 'ふじさん', '個', 38000, 3776, 38000, 1.4e12, 'rigid', 'nature', { heavy: 1, round2: 1, pref: 'h' }],
];

const ART = Object.assign({}, ART_A, ART_B);

export const ITEMS = [];
export const ITEM = {};

for (const b of base) {
  const [id, name, counter, w, h, d, vol, mat, kind, tr] = b;
  const art = ART[id];
  if (!art) continue; // えが まだ ない ものは とばす
  const it = Object.assign({
    id, name, counter, w, h, d, vol, mat, kind, tr: tr || {},
    area: w * d * ((tr && tr.round2) ? Math.PI / 4 : 1),
  }, art);
  ITEMS.push(it);
  ITEM[id] = it;
}

export { C };
