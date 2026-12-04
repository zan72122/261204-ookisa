// くらべる ものの「せいしつ」と、びょうしゃの ことば（6つの じく）
// ここは データだけ（ツールと ゲームの りょうほうで つかう）

export const AXES = ['light', 'cam', 'tone', 'tex', 'move', 'real'];
export const AXIS_NAME = { light: '光', cam: 'カメラ', tone: '色調', tex: '質感', move: '動き・重さ', real: '写実の種類' };

export const VOCAB = {
  light: ['自然光', '拡散光', '逆光', '側光', '木漏れ日', '黄金時間帯', 'ブルーアワー', '体積光', '反射光・コースティクス', 'ハードライト', 'ソフトライト', '暖色の色温度', '寒色の色温度'],
  cam: ['一人称視点', '虫の視点', '俯瞰', '肩越し', '広角', '望遠圧縮', 'マクロ撮影', '被写界深度', '魚眼', '水中カメラ', '手持ち感', 'ドローン空撮'],
  tone: ['低彩度', '高彩度', '高コントラスト', '低コントラスト', 'アースカラー', 'パステル', '補色', '同系色', '空気遠近法', 'シネマティック', 'ドキュメンタリー調'],
  tex: ['透光性・サブサーフェススキャタリング', '濡れ感', '粗さ・ざらつき', '繊維感', '屈折', '粉っぽさ', '金属光沢', '経年変化'],
  move: ['二次運動', '慣性', '重み', '予備動作', 'フォロースルー', 'アイドルモーション'],
  real: ['フォトリアル', 'ハイパーリアル', 'シネマティックリアル', '図鑑的・博物画的', '顕微鏡的', 'ジオラマ・ミニチュア感', 'ストップモーション風'],
};

// もの ごとの せいしつ。 t: とくちょう（ことばを えらぶ てがかり） / hab: にあう ばしょ
export const NATURE = {
  ant: { t: 'tiny living bug hard gloss dust', hab: 'soil' },
  block: { t: 'small toy wood hard color aged indoor', hab: 'table' },
  pudding: { t: 'small food jelly trans soft gloss sweet wet indoor', hab: 'table' },
  apple: { t: 'small food trans gloss color round garden', hab: 'table' },
  cup: { t: 'small glass water clear indoor cold', hab: 'table' },
  icecream: { t: 'small food melty trans sweet cold soft wet', hab: 'table' },
  ball: { t: 'mid toy round gloss color bouncy garden', hab: 'garden' },
  cat: { t: 'mid living pet fur dangly garden warm', hab: 'garden' },
  bucket: { t: 'mid metal water aged garden', hab: 'garden' },
  teddy: { t: 'mid toy fur cloth soft aged indoor warm', hab: 'room' },
  balloon: { t: 'mid toy trans gloss color floaty round dangly', hab: 'garden' },
  dog: { t: 'mid living pet fur dangly garden', hab: 'garden' },
  futon: { t: 'mid cloth soft indoor sweet white warm', hab: 'room' },
  girl: { t: 'mid living person cloth skin dangly sweet', hab: 'garden' },
  bathtub: { t: 'mid water gloss ceramic indoor white wet', hab: 'bath' },
  man: { t: 'mid living person cloth skin', hab: 'garden' },
  car: { t: 'large vehicle metal gloss color road glassy', hab: 'road' },
  elephant: { t: 'large living wild hide heavy dust aged dangly savanna', hab: 'savanna' },
  bus: { t: 'large vehicle metal road heavy aged glassy', hab: 'road' },
  giraffe: { t: 'large living wild tall dangly savanna', hab: 'savanna' },
  dino: { t: 'large living wild hide heavy dust jungle', hab: 'jungle' },
  house: { t: 'large building rough city aged warm wood', hab: 'town' },
  whale: { t: 'large living sea wet heavy wild', hab: 'beach' },
  shinkansen: { t: 'large vehicle metal gloss rail fast cold white', hab: 'rail' },
  pool: { t: 'large water ceramic clear poolside cold', hab: 'poolside' },
  rocket: { t: 'huge vehicle metal tall cold launch white', hab: 'launch' },
  dome: { t: 'huge building round city white', hab: 'city' },
  tower: { t: 'huge building metal tall city aged color', hab: 'city' },
  fuji: { t: 'huge nature rough snow cold mountain', hab: 'mountain' },
};

// みずの うつわ（くっせつ・すいちゅうカメラが つかえる もの）
export const WATERY = { cup: 1, bucket: 1, bathtub: 1, pool: 1, whale: 1 };
export const GLASSY = { cup: 1, bucket: 1, bathtub: 1, pool: 1 };

export const MODES = ['h', 'w', 'a', 'v'];
export const MODE_NAME = { h: '高さ', w: '横幅', a: '面積', v: '体積' };
export const KEY = { h: 'h', w: 'w', a: 'area', v: 'vol' };

// ばめんの ばんごう（ids: カタログの じゅん）
export function sceneIndex(ids, a, b, mode) {
  let i = ids.indexOf(a), j = ids.indexOf(b);
  if (i > j) { const t = i; i = j; j = t; }
  const n = ids.length;
  const pair = i * n - (i * (i - 1)) / 2 + (j - i);
  return pair * 4 + MODES.indexOf(mode);
}
