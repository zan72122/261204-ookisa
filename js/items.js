// アイテムの カタログ
// w,h,d: ほんとうの おおきさ（メートル） / vol: たいせき(m3) / area: ゆかの ひろさ(m2)
// aw,ah: えの デザインたんい の はこ。 face: かおの いち。
// mat: living rigid round soft liquid floaty melty  /  kind: person animal vehicle building object food nature
import { C } from './draw.js';
import { BASE as base } from './catalog.js';
import { ART_A } from './art_a.js';
import { ART_B } from './art_b.js';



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
