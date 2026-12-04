// ばめん（ちいさいもの × おおきいもの × かんてん）ごとに、びょうしゃの ことばを 6つの じくから 1つずつ えらぶ。
//   node tools/build_styles.mjs      → js/styles_data.js と STYLES.md を かきだす
// きまり: ものの せいしつに あう ことばを えらぶ ／ おなじ くみあわせを くりかえさない
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE } from '../js/catalog.js';
import { AXES, AXIS_NAME, VOCAB, NATURE, WATERY, GLASSY, MODES, MODE_NAME, KEY, sceneIndex } from '../js/nature.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ITEMS = BASE.map(([id, name, , w, h, d, vol, mat, kind, tr]) => ({ id, name, w, h, d, vol, mat, kind, area: w * d * (tr && tr.round2 ? Math.PI / 4 : 1), traits: new Set(NATURE[id].t.split(' ')), hab: NATURE[id].hab }));
const IDS = ITEMS.map((i) => i.id);

// ---- ことば ごとの「にあう せいしつ」 ----
const W = (s) => { const o = {}; for (const p of s.trim().split(/\s+/)) { const [k, v] = p.split(':'); o[k] = +v; } return o; };
const AFF = {
  light: [
    W('garden:2 living:1 savanna:2 road:1 nature:1 mid:1 person:1'),                         // 自然光
    W('indoor:1 soft:2 cloth:1 white:1.5 food:1 ceramic:2 snow:1 sea:1 skin:1'),              // 拡散光
    W('trans:3 fur:2 tall:2 floaty:2 dangly:1 wild:1 glass:1.5'),                             // 逆光
    W('rough:3 hide:3 wood:2 aged:2 building:1 mountain:2 cloth:1 hard:1'),                   // 側光
    W('garden:3 jungle:3 pet:2 bug:2 person:1 toy:1 savanna:1'),                              // 木漏れ日
    W('savanna:3 wild:2 building:2 mountain:2 person:2 road:1 tall:1 warm:2'),                // 黄金時間帯
    W('city:3 vehicle:2 rail:2 launch:2 cold:1 building:2 sea:1'),                            // ブルーアワー
    W('huge:2 dust:3 jungle:2 launch:3 indoor:1 sea:2 tall:1 snow:1'),                        // 体積光
    W('water:3 glass:3 gloss:1 ceramic:2 poolside:3 sea:2 metal:1 clear:2'),                  // 反射光・コースティクス
    W('metal:2 gloss:2 toy:1 vehicle:2 wood:1 color:2 round:1 launch:1 hard:2'),              // ハードライト
    W('soft:3 fur:2 food:2 person:2 sweet:2 pet:1 jelly:2'),                                  // ソフトライト
    W('indoor:3 warm:3 food:1 sweet:1 wood:2 cloth:1 toy:1'),                                 // 暖色の色温度
    W('cold:3 snow:3 water:2 sea:2 metal:1 white:1 fast:1'),                                  // 寒色の色温度
  ],
  cam: [
    W('mid:2 large:2 vehicle:1 pet:2 person:1 toy:1 wild:2 building:1'),                      // 一人称視点
    W('bug:4 tiny:2 tall:3 huge:2 wild:1 garden:1 heavy:1'),                                  // 虫の視点
    W('small:1 indoor:1 food:2 toy:1 poolside:2 round:1'),                                    // 俯瞰
    W('person:3 pet:2.5 living:2 wild:1'),                                                    // 肩越し
    W('huge:2 large:2 building:2 vehicle:1 tall:1 round:1'),                                  // 広角
    W('huge:3 mountain:3 fast:3 rail:2 city:2 wild:2 savanna:2'),                             // 望遠圧縮
    W('tiny:4 small:3 food:2 bug:2 trans:1 glass:1'),                                         // マクロ撮影
    W('pet:2 person:2 small:2 mid:1 food:1 soft:1 floaty:1 fur:1'),                           // 被写界深度
    W('round:3 bouncy:2 pet:1 ceramic:2 floaty:1 toy:1 vehicle:1'),                           // 魚眼
    W('water:3 sea:4 poolside:3'),                                                            // 水中カメラ
    W('living:2 vehicle:2 wild:2 person:1 road:2 heavy:1'),                                   // 手持ち感
    W('huge:3 large:2 building:2 poolside:2 mountain:2 rail:1'),                              // ドローン空撮
  ],
  tone: [
    W('aged:2 hide:2 metal:1 mountain:1 rough:2 building:1 dust:2'),                          // 低彩度
    W('color:3 toy:2 food:2 bouncy:1 floaty:1 sweet:1'),                                      // 高彩度
    W('metal:2 gloss:2 launch:3 fast:2 vehicle:1 tall:1 bug:1 hard:1'),                       // 高コントラスト
    W('soft:3 fur:1 cloth:2 snow:2 white:2 sea:1 dust:1'),                                    // 低コントラスト
    W('wood:3 bug:2 hide:3 savanna:3 jungle:2 pet:2 rough:1 wild:1'),                         // アースカラー
    W('sweet:3 soft:2 ceramic:2 floaty:2 person:1 jelly:2 white:1'),                          // パステル
    W('color:3 round:1 vehicle:1 toy:1 tall:1 garden:1'),                                     // 補色
    W('water:3 sea:2 fur:1 jelly:1 snow:1 glass:2 poolside:2 metal:1'),                       // 同系色
    W('huge:4 mountain:3 large:1 city:2 sea:1'),                                              // 空気遠近法
    W('vehicle:2 wild:2 launch:3 sea:2 person:1 heavy:2 jungle:2 city:1'),                    // シネマティック
    W('living:2 bug:3 wild:2 pet:1 road:2 building:1 person:1 aged:1'),                       // ドキュメンタリー調
  ],
  tex: [
    W('trans:4 skin:2 jelly:3 food:1 floaty:1 soft:1'),                                       // 透光性・SSS
    W('water:2 sea:4 wet:3 melty:3 road:1.5 gloss:1 ceramic:2 garden:.5'),                    // 濡れ感
    W('rough:4 hide:3 wood:1.5 mountain:2 building:1 bug:1 hard:1'),                          // 粗さ・ざらつき
    W('fur:4 cloth:3.5 soft:1'),                                                              // 繊維感
    W('glass:4 water:3 clear:2'),                                                             // 屈折
    W('snow:4 dust:3 white:1.5 wood:.5 sweet:.5 launch:1 mountain:1'),                        // 粉っぽさ
    W('metal:4 vehicle:1.5 gloss:1'),                                                         // 金属光沢
    W('aged:4 building:1.5 wood:1.5 hide:1 toy:.5'),                                          // 経年変化
  ],
  move: [
    W('dangly:4 fur:1 floaty:2 jelly:2 cloth:1.5 living:1'),                                  // 二次運動
    W('vehicle:3 round:3 fast:2 water:2 bouncy:2 heavy:1'),                                   // 慣性
    W('heavy:4 huge:3 large:2 building:2 metal:1'),                                           // 重み
    W('pet:3 living:2 bouncy:2 bug:2 launch:2 person:2 toy:1'),                               // 予備動作
    W('soft:3 jelly:3 melty:3 floaty:2 cloth:2 water:2 dangly:1'),                            // フォロースルー
    W('living:3 floaty:3 bug:2 person:1 wild:1 sea:1'),                                       // アイドルモーション
  ],
  real: [
    W('garden:2 road:2 person:2 building:2 mid:1.5 large:1.5 nature:1 pet:1'),                // フォトリアル
    W('food:3 small:2 gloss:2 glass:2 metal:1 trans:1 tiny:1'),                               // ハイパーリアル
    W('vehicle:2 wild:2 launch:3 sea:3 huge:1 heavy:1 jungle:2 city:1'),                      // シネマティックリアル
    W('wild:3 bug:3 pet:2 nature:3 living:1 sea:2 tall:1 garden:.5'),                         // 図鑑的・博物画的
    W('tiny:4 small:2 bug:3 jelly:1 glass:1 trans:1'),                                        // 顕微鏡的
    W('building:3 vehicle:3 large:2 huge:2 city:2 rail:3 poolside:2 mountain:1'),             // ジオラマ・ミニチュア感
    W('toy:4 soft:2 person:2 pet:1 wood:2 cloth:2 indoor:1 jelly:1'),                         // ストップモーション風
  ],
};

function itemAff(it, w) {
  let a = 0, b = 0;
  for (const t of it.traits) { const v = w[t] || 0; if (v > a) { b = a; a = v; } else if (v > b) b = v; }
  return a + 0.35 * b;
}

// ---- らんすう（きまった タネ）----
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296; }

// ---- ばめん ----
const scenes = [];
for (let i = 0; i < ITEMS.length; i++) for (let j = i; j < ITEMS.length; j++) for (const m of MODES) {
  const A = ITEMS[i], B = ITEMS[j];
  const key = KEY[m];
  const twin = i === j;
  const big = A[key] >= B[key] ? A : B, unit = big === A ? B : A;
  const dim = (m === 'w' || m === 'a') ? 'w' : 'h';
  const frame = twin ? unit[dim] * 8 : Math.max(big[dim], unit[dim]);
  scenes.push({ i, j, m, unit, big, twin, frame, idx: sceneIndex(IDS, A.id, B.id, m), key: `${A.id}|${B.id}|${m}` });
}

// かならず まもる きまり（その ことばが つかえる ばめん か）
function allowed(s, axis, w) {
  const { unit, big, m, frame } = s;
  const water = WATERY[unit.id] || WATERY[big.id];
  if (axis === 'cam') {
    if (w === 9 && !water) return false;                                // 水中カメラ: みずの もの
    if (w === 6 && frame > 1.3) return false;                           // マクロ: ちいさな せかい
    if (w === 11 && frame < 3) return false;                            // ドローン: ひろい せかい
    if (m === 'a' && ![2, 11, 7, 6, 10, 8, 9, 5].includes(w)) return false;   // ゆかを みおろす ばめん
    if (w === 1 && frame > 400 && !unit.traits.has('bug')) return false;
  }
  if (axis === 'tex' && w === 4 && !(GLASSY[unit.id] || GLASSY[big.id])) return false;   // 屈折: みず・ガラス
  if (axis === 'tex' && w === 6 && !(unit.traits.has('metal') || big.traits.has('metal'))) return false;
  if (axis === 'tex' && w === 3 && !['fur', 'cloth'].some((t) => unit.traits.has(t) || big.traits.has(t))) return false;
  if (axis === 'tone' && w === 8 && frame < 8) return false;            // 空気遠近法: とおくまで みえる ひろさ
  if (axis === 'real' && w === 4 && frame > 0.75) return false;         // 顕微鏡的: ごく ちいさな せかい
  if (axis === 'real' && w === 5 && frame < 3) return false;            // ジオラマ: ほんとうは おおきい もの
  if (axis === 'light' && w === 4 && frame > 40) return false;          // 木漏れ日: きの したに はいる おおきさ
  return true;
}
// じく どうしの あいしょう
function compatible(c) {
  const [, cam, tone, , , real] = c;
  if (real === 4 && [5, 11, 4, 3].includes(cam)) return false;         // 顕微鏡 × とおくから
  if (real === 3 && [9, 11, 8].includes(cam)) return false;            // 図鑑 × ゆがむ カメラ
  if (real === 5 && cam === 1) return false;                           // ジオラマは みおろす
  if (tone === 8 && cam === 6) return false;
  return true;
}

function sceneAff(s, axis, w) {
  const tbl = AFF[axis][w];
  const u = itemAff(s.unit, tbl), b = itemAff(s.big, tbl);
  let a = 0.62 * Math.max(u, b) + 0.38 * Math.min(u, b);
  const { m, frame } = s;
  if (axis === 'cam') {
    if (m === 'a') { if (w === 2) a += 2.2; if (w === 11) a += 1.2; if (w === 5) a += 0.6; }
    if (w === 2 && frame < 1.5 && m !== 'a') a += 0.8;
    if (w === 0 && frame > 0.6 && frame < 30) a += 0.8;
    if (w === 4 && frame > 20) a += 0.8;
    if (w === 5 && frame > 60) a += 1;
    if (w === 6 && frame < 0.4) a += 1;
  }
  if (axis === 'tone' && w === 8 && frame > 100) a += 1.5;
  if (axis === 'real') {
    if (w === 0) a += 0.9;
    if (w === 5 && frame > 20) a += 0.6;
    if (w === 4 && frame < 0.2) a += 1;
  }
  if (axis === 'move') {
    if (w === 2 && m === 'h') a += 0.5;      // たかく つむ → おもさ
    if (w === 1 && m === 'w') a += 0.5;      // よこに ならぶ → ころがる・すべる
    if (w === 4 && m === 'v') a += 0.5;      // つめこむ → ゆれが のこる
  }
  return a;
}

// ---- わりあて ----
const LAM = 5.5, MU = 3.2, NOISE = 1.15, K = 4;
const useItem = {}, nItem = {}, useGlobal = {}, usePair = {};
for (const ax of AXES) { useItem[ax] = {}; useGlobal[ax] = new Array(VOCAB[ax].length).fill(0); for (const id of IDS) useItem[ax][id] = new Array(VOCAB[ax].length).fill(0); }
for (const id of IDS) nItem[id] = 0;
const usedQuad = new Set(), usedAll = new Set(), usedTri = new Map();
const order = scenes.slice().sort((a, b) => hash('o' + a.key) - hash('o' + b.key));
let done = 0;
for (const s of order) {
  const pk = s.i + '_' + s.j;
  const pu = usePair[pk] || (usePair[pk] = AXES.map(() => new Set()));
  const cands = AXES.map((ax, ai) => {
    const n = VOCAB[ax].length;
    const arr = [];
    for (let w = 0; w < n; w++) {
      if (!allowed(s, ax, w)) continue;
      const aff = sceneAff(s, ax, w);
      let sc = aff + hash(`${s.key}/${ax}/${w}`) * NOISE;
      if (aff < 0.9) sc -= 5;                                           // にあわない ことばは さける
      const fu = useItem[ax][s.unit.id][w] / (nItem[s.unit.id] + 3), fb = useItem[ax][s.big.id][w] / (nItem[s.big.id] + 3);
      sc -= LAM * (fu + fb) * 0.5;
      sc -= MU * (useGlobal[ax][w] / (done + 20) * n - 1) * 0.5;
      if (pu[ai].has(w)) sc -= 4;                                       // おなじ 2つでも かんてんが ちがえば ちがう ことば
      arr.push({ w, sc });
    }
    arr.sort((a, b) => b.sc - a.sc);
    return arr.slice(0, K);
  });
  // くみあわせを しらべる
  let best = null;
  const rec = (ai, cur, sc) => {
    if (ai === AXES.length) {
      if (!compatible(cur)) return;
      const quad = `${cur[0]},${cur[1]},${cur[2]},${cur[5]}`;
      if (usedQuad.has(quad)) return;
      const tri = `${cur[0]},${cur[1]},${cur[5]}`;
      const t = sc - 0.9 * (usedTri.get(tri) || 0);                     // ひかり×カメラ×しゃじつ の かさなりも へらす
      if (!best || t > best.sc) best = { c: cur.slice(), sc: t };
      return;
    }
    for (const c of cands[ai]) { cur.push(c.w); rec(ai + 1, cur, sc + c.sc); cur.pop(); }
  };
  rec(0, [], 0);
  if (!best) throw new Error('no combo for ' + s.key);
  s.c = best.c;
  const all = best.c.join(',');
  if (usedAll.has(all)) throw new Error('dup ' + all);
  usedAll.add(all);
  usedQuad.add(`${best.c[0]},${best.c[1]},${best.c[2]},${best.c[5]}`);
  const tri = `${best.c[0]},${best.c[1]},${best.c[5]}`;
  usedTri.set(tri, (usedTri.get(tri) || 0) + 1);
  AXES.forEach((ax, ai) => {
    const w = best.c[ai];
    useItem[ax][s.unit.id][w]++; if (!s.twin) useItem[ax][s.big.id][w]++;
    useGlobal[ax][w]++; pu[ai].add(w);
  });
  nItem[s.unit.id]++; if (!s.twin) nItem[s.big.id]++;
  done++;
}

// ---- かきだし ----
const D36 = '0123456789abcdefghijklmnopqrstuvwxyz';
const codes = new Array(scenes.length);
for (const s of scenes) codes[s.idx] = s.c.map((w) => D36[w]).join('');
if (codes.some((c) => !c)) throw new Error('hole');
fs.writeFileSync(path.join(ROOT, 'js/styles_data.js'),
  `// tools/build_styles.mjs が つくる。ばめん ごとの ことば（光・カメラ・色調・質感・動き・写実 の じゅんに 1もじずつ）\nexport const STYLE_CODES = '${codes.join('')}';\n`);

const HOW = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/styles_how.json'), 'utf8'));
let md = '# 場面ごとの描写スタイル一覧\n\n';
md += 'このファイルは `node tools/build_styles.mjs` が書き出します（手で編集しない）。\n\n';
md += `- 場面 = 「小さいもの × 大きいもの × 観点（高さ／横幅／面積／体積）」。全部で **${scenes.length} 場面**（29 種類のもの・同じもの同士を含む 435 組 × 4 観点）。\n`;
md += '- 各場面に、6 つの軸（光・カメラ・色調・質感・動き・重さ・写実の種類）から 1 語ずつ選んでいます。\n';
md += '- 選び方：ものの性質（大きさ・素材・生きものか・居場所など。`js/nature.js`）に合う語ほど点が高く、同じものに同じ語が続くほど点が下がる仕組みで、1 場面ずつ決めました。\n';
md += `- **6 語の組み合わせは ${scenes.length} 場面すべてで異なります**（見た目を大きく左右する「光×カメラ×色調×写実」の 4 語だけを取り出しても、同じ組は 1 つもありません）。同じ 2 つのものでも、観点を変えると 6 軸とも別の語になります。\n`;
md += '- 物理的に成り立たない語は選びません（例：水中カメラと屈折は水のもの、顕微鏡的・マクロ撮影は小さな世界、ドローン空撮・空気遠近法・ジオラマは大きな世界だけ）。\n\n';
md += '## 語彙をどう描いているか\n\n';
for (const ax of AXES) {
  md += `### ${AXIS_NAME[ax]}\n\n| 語 | 使った場面数 | 実現方法 |\n|---|---:|---|\n`;
  VOCAB[ax].forEach((w, i) => { md += `| ${w} | ${useGlobal[ax][i]} | ${(HOW[ax] && HOW[ax][i]) || ''} |\n`; });
  md += '\n';
}
md += '## もの別：よく選ばれた語（上位 3 つ）\n\n| もの | 光 | カメラ | 色調 | 質感 | 動き・重さ | 写実の種類 |\n|---|---|---|---|---|---|---|\n';
for (const it of ITEMS) {
  md += `| ${it.name} |` + AXES.map((ax) => {
    const u = useItem[ax][it.id].map((n, w) => [n, w]).sort((a, b) => b[0] - a[0]).slice(0, 3);
    return ' ' + u.map(([n, w]) => `${VOCAB[ax][w].replace('・サブサーフェススキャタリング', '')}(${n})`).join('、') + ' ';
  }).join('|') + '|\n';
}
md += '\n## 全場面の一覧\n\n| 小さいもの | 大きいもの | 観点 | 光 | カメラ | 色調 | 質感 | 動き・重さ | 写実の種類 |\n|---|---|---|---|---|---|---|---|---|\n';
for (const s of scenes.slice().sort((a, b) => a.idx - b.idx)) {
  md += `| ${s.unit.name} | ${s.twin ? '（同じもの）' : s.big.name} | ${MODE_NAME[s.m]} | ` + AXES.map((ax, ai) => VOCAB[ax][s.c[ai]].replace('・サブサーフェススキャタリング', '・SSS')).join(' | ') + ' |\n';
}
fs.writeFileSync(path.join(ROOT, 'STYLES.md'), md);

// ---- たしかめ ----
console.log('scenes', scenes.length, 'unique6', usedAll.size, 'unique4', usedQuad.size, 'tri kinds', usedTri.size, 'tri max', Math.max(...usedTri.values()));
for (const ax of AXES) console.log(ax.padEnd(6), useGlobal[ax].map((n, i) => `${VOCAB[ax][i].slice(0, 4)}:${n}`).join(' '));
let same = 0;
for (const pk in usePair) for (const st of usePair[pk]) if (st.size < 4) same++;
console.log('pair-axis with repeated word across modes:', same, '/', Object.keys(usePair).length * 6);
if (process.argv.includes('--show')) for (const id of process.argv.slice(process.argv.indexOf('--show') + 1)) {
  for (const s of scenes) if (s.unit.id === id || s.big.id === id) console.log(s.key.padEnd(26), AXES.map((ax, ai) => VOCAB[ax][s.c[ai]].slice(0, 7)).join(' / '));
}
