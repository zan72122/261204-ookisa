# 3D モデルの つくりかた（SDF → メッシュ）

ゲームに でてくる「もの」は、ここに ある せっけいず（`*.mjs`）から つくる。
画像は つかわない。かたちは SDF（きょり かんすう）、いろ・しつかんは マテリアルで きめる。

## めざす みため

- **目の前に 実物が あるような 存在感**。太い りんかく線・ベタぬり・スマイル顔の「絵本イラスト」は 禁止。
- 実物の 形・比率・質感（木、毛、布、金属、ガラス、肌、ゴム、陶器…）を ていねいに。
- 人・動物の 顔は 写実的に ひかえめに：小さな 黒い 目（つやの ある 玉）、鼻。**笑った口・まんが的な 表情は つけない**。
- 文字・ロゴ・実在ブランドは 入れない。こわい・グロテスクな 表現は しない（きょうりゅうも おだやかに）。
- 5さいの 子が 小さな 表示（高さ 40px くらい）でも「あ、ねこだ」と 分かる シルエットに。
- 見られる 向きは **正面（横から見た図）と、そこから 上下左右 ±35° くらい**。真後ろは 見えない。左右反転（flip）で 使われる ことも ある。

## 座標

- 作図は **絵の 座標**：`x` 右（0〜aw）、`y` **下**（0 が 上端、ah が 足もと＝地面）、`z` 手前（0 が 中心、±）。
- 箱 `aw × ah` は `js/meta.js` の `META[id]` に ある。**モデルは 箱いっぱいに 作る**（ビルド時に x,y は 箱に ぴったり 合うよう 自動で のびちぢみ する。`fit [sx,sy]` が 0.93〜1.07 に 収まるように 作る）。
- 向き：動物・のりものは **右向き（+x が 前）**。人・ぬいぐるみは **正面（+z）向き**。
- 奥行き（z の 厚み）は 実物の 比率に 合わせ、`depth` に 全体の 厚みを 書く。z=0 に 対して 対称に（`mirrorZ` が 便利）。
- `META[id].shape`（当たり判定）が ある ものは、その 形に だいたい 沿うこと。`inner`（いれものの 中）が ある ものは、その 四角が 空洞に なるように。

## ファイルと コマンド

自分の 担当ファイル（例 `tools/models/animals.mjs`）**だけ** を 編集する。ほかの ファイルは さわらない。git の コミットは しない。

```bash
# ビルド（自分用の 出力先へ。ほかの 人と ぶつからない ように 必ず --out と --files を つける）
node tools/build_models.mjs --out tmp_assets/animals --files animals.mjs cat dog

# みほんシート（4つの 見え方を 1まいに）。ローカルサーバ http://localhost:8765 は 起動済み
tools/mprev.sh cat /tmp/claude-0/s/044587094011/scratchpad/prev_cat.png ../tmp_assets/animals/

# 1まいだけ 条件を かえて 撮る（クエリは tools/view.html の 冒頭を 参照）
node tools/mshot.js /tmp/claude-0/s/044587094011/scratchpad/a.png "base=../tmp_assets/animals/&ids=cat&lod=hi&az=50&el=45&kx=-0.3&ky=0.4" 900 640
#   kx,ky: 目の 位置（-1.3〜1.3。kx<0 で 左から、ky<0 で 上から 見る）  az,el: 太陽の 方位と 高さ（az=0 正面から, 90 右から, 180 逆光）
#   lod=hi|lo, flip=1, zoom=2（拡大）, cy=1.6（上の方を 見る）, gnd=1..9（地面）, back=1..6, mat=1（クレイ風）2（ミニチュア風）
```

できた 画像は Read ツールで 必ず 自分の目で 確認し、納得いくまで 直す（最低 3 回は 見直す）。
`lo`（あらい メッシュ、小さく 表示される とき用）でも 形が くずれて いないか 確認する。

ビルドの 出力 `hi 30136v/60186t lo 3818v/7628t` を 見て、**hi は 6万頂点 以下（めやす 2〜4.5万）、lo は 7千頂点 以下** に。
多すぎる ときは モデルに `res: { hi: 70, lo: 26 }` などを 書いて 調整（数字は 最長辺の 分割数。既定は hi 84 / lo 30）。

## せっけいずの 書き方

```js
import * as S from '../sdf/sdf.mjs';

const cat = (() => {
  const body = S.blend(8, S.ellipsoid(70, 70, 0, 45, 22, 20), S.sphere(110, 45, 0, 22));   // なめらかに つなぐ
  return {
    id: 'cat', depth: 60,                       // depth: z の 全体の 厚み
    // res: { hi: 84, lo: 30 }, aoR: 1, aoK: 1  // 任意：細かさ、かげ（AO）の 広がり・強さ
    mats: {
      fur: { col: '#d9a066', rough: 0.85, sheen: 0.6, bump: 'fur', bs: 2.5, bk: 0.8 },
      eye: { col: '#111111', rough: 0.08, coat: 1 },
    },
    parts: [
      { name: 'body', mat: 'fur', sdf: body,
        // 任意：頂点ごとの 色（もよう・グラデーション）。hex 文字列か [r,g,b]（0..1, sRGB）を 返す
        color: (x, y, z, nx, ny, nz) => S.mix('#d9a066', '#fff4e0', S.sstep(80, 95, y)) },
      { name: 'eye', mat: 'eye', sdf: S.mirrorZ(S.sphere(122, 40, 9, 2.6)), res: 2.5 },      // res: この部品だけ 細かく
      { name: 'whisker', mat: 'eye', tube: { pts: [[128, 50, 6], [140, 48, 14]], rad: 0.3, sides: 5 }, hiOnly: true },  // 細い ものは tube
    ],
  };
})();
export default [cat /*, dog, ... */];
```

- 部品（part）ごとに メッシュに なり、重なった 部分は そのまま 重なって 見える（目玉を 頭に 埋める、など）。
  **同じ 素材で なめらかに つなぎたい ものは 1つの sdf に `blend` で まとめる**。色の 境目を くっきり させたい ものは 別の part に。
- 色の ぼんやりした 変化（しま、ぶち、おなかの 白、日焼け）は `color` 関数で。メッシュの 細かさで ぼける ので、細い 線は 別 part か マテリアルの `pat` で。
- 細い もの（ひげ、あしの 細い 虫、ひも、アンテナ、鉄骨）は `tube`（`pts` 折れ線、`rad` 太さ（配列で 先細りも 可）、`sides` 角数）。
  SDF の 細い 部品は あらい メッシュで 消える ので、太さが 箱の 長辺の 1/40 未満なら tube に する。`hiOnly: true` で 細かい メッシュ だけに 出す。
- `noAO: true`：その 部品を かげ（AO）計算に 入れない（水・ガラスなど）。

### SDF の 道具（`tools/sdf/sdf.mjs`）

形: `sphere(cx,cy,cz,r)` `ellipsoid(cx,cy,cz,rx,ry,rz)` `box(cx,cy,cz,hx,hy,hz,r)` `box2(x0,y0,z0,x1,y1,z1,r)`
`capsule(ax,ay,az,bx,by,bz,ra,rb)`（先細り 可）`cyl(a..,b..,r,rd)` `cone(a..,b..,ra,rb)` `torus(cx,cy,cz,R,r,axis)` `plane(nx,ny,nz,off)`
2D 断面: `poly2([x0,y0,x1,y1,..])` `circle2` `rect2` → `lathe(cx,cz,prof)`（(半径,y) の 断面を 縦軸まわりに 回す）`extrude(shape,hz,r)`（(x,y) 断面を z に 押し出す）`extrudeX(shape,hx,r,cx)`（(z,y) 断面を x に）
組み合わせ: `union(...)` `blend(k, ...)`（k: なじむ 幅）`sub(a, ...b)` `ssub(k,a,b)` `inter(a,b)` `sinter(k,a,b)` `round(f,r)` `shell(f,t)`（うすい 殻）`displace(f,g)`
動かす: `move(f,dx,dy,dz)` `rot(f,'x'|'y'|'z',deg,px,py,pz)`（'z' の 正は 画面上で 時計まわり）`scale(f,k,px,py,pz)` `stretch(f,sx,sy,sz,px,py,pz)` `mirrorZ(f)` `mirrorX(f,cx)`
その他: `noise(x,y,z)` `fbm(x,y,z,oct)`（0..1）`mix(colA,colB,t)` `sstep(a,b,x)` `hex('#rrggbb')`

### マテリアル

| 項目 | 意味 |
|---|---|
| `col` | 基本の 色（hex）。`color` 関数が あれば そちらが 優先 |
| `rough` | あらさ 0（鏡）〜1（つや消し）。塗装 0.3、プラスチック 0.4、木 0.6、布・毛 0.85 |
| `metal` | 金属 0/1 |
| `sheen` | 布・毛・桃の ような ふちの 白っぽい 光 0〜1 |
| `sss` | 光の 透け 0〜1（肌 0.4、ろう・ゼリー 0.8、葉 0.6、ゴム風船 0.9）。肌には 必ず 0.35 以上（怒ると 赤くなる 演出に 使う） |
| `coat` | 透明な つや層 0〜1（車の 塗装、陶器、あめ、ぬれた もの、目玉） |
| `emit` | 自分で 光る 0〜（窓あかり など。`pat:'windows'` と 組で） |
| `pat`,`col2`,`ps`,`pk` | もよう。基本色に `col2` を まぜる。`ps` は 大きさ（絵の 単位）、`pk` は 下の表 |
| `bump`,`bs`,`bk` | こまかい 凹凸。`bs` 大きさ（絵の 単位）、`bk` 強さ 0〜1.5 |
| `glass` | 1 = 水・厚い ガラス・ゼリー（うしろが ゆがんで 透ける。頂点色が うすい 色みに なる）。2 = うすい 透明な かべ（コップの ガラスなど。映りこみ だけ 足される） |

`pat`: `noise`（むら。pk=まぜる 量）/ `stripe`（横しま。ps=しまの 高さ）/ `voronoi`（**col2 が ぶち、基本色が すきまの 線**。きりん 等。pk=線の 太さ 0.1〜0.4）/ `wood`（木目。pk=強さ）/
`grid`（れんが・タイルの 目地が col2。pk=目地の 太さ）/ `spots`（col2 の 水玉。pk=半径 0〜0.5）/ `gradY`（高さ ps より 上が col2。ps は **足もとから 上向き** の 高さ。pk=ぼかし）/
`waffle`（ななめ格子）/ `panel`（細い つぎ目。pk=太さ）/ `weave`（市松）/ `rings`（縦軸まわりの くさび。ps=分割数）/ `windows`（col2 の 窓が ならぶ。pk=窓の 大きさ 0〜1）/ `speckle`（こまかい 点。pk=強さ）

`bump`: `fine`（毛穴・梨地）`fur`（毛なみ）`weave`（布目）`wrinkle`（しわ・ひび）`scale`（うろこ・つぶつぶ）`brush`（ヘアライン）`stone`（石・コンクリート）`wood`（木目）`dimple`（へこみ）

※ もよう・凹凸は **x が 箱の 中心で 0、y が 足もと 0 で 上向き** の 座標で 計算される（作図の 座標とは y が 逆）。`gradY` と `rings` 以外は 気にしなくて よい。

## チェックリスト

- [ ] 箱 `aw×ah` いっぱい（fit が 0.93〜1.07）。足もとは y=ah に 接地（浮かない・めりこまない）
- [ ] `META.shape` / `inner` に 沿う
- [ ] 4面シートの どれでも 何か 分かる。逆光の 小さい 3つ（lo）でも シルエットで 分かる
- [ ] 質感が 素材らしい（つや・あらさ・毛・布・透け）。色は 実物に 近い（彩度を 上げすぎない）
- [ ] 顔は 写実的・ひかえめ。スマイル なし
- [ ] hi ≤ 6万頂点、lo ≤ 7千頂点。ビルドが 1モデル 5秒 以内
