// アイテムの カタログ
// w,h,d: ほんとうの おおきさ（メートル） / vol: たいせき(m3) / area: ゆかの ひろさ(m2)
// aw,ah: モデルを おさめる はこ（デザインたんい）。 shape: あたりはんてい。 inner: いれものの なかみ。
// mat: living rigid round soft liquid floaty melty  /  kind: person animal vehicle building object food nature
import { BASE as base } from './catalog.js';
import { META } from './meta.js';

export const ITEMS = [];
export const ITEM = {};

for (const b of base) {
  const [id, name, counter, w, h, d, vol, mat, kind, tr] = b;
  const meta = META[id];
  if (!meta) continue;
  const it = Object.assign({
    id, name, counter, w, h, d, vol, mat, kind, tr: tr || {},
    area: w * d * ((tr && tr.round2) ? Math.PI / 4 : 1),
  }, meta);
  ITEMS.push(it);
  ITEM[id] = it;
}
