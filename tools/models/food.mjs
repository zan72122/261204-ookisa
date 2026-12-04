// たべもの
import * as S from '../sdf/sdf.mjs';

// りんご（はこ 85×90）
const apple = (() => {
  const cx = 42.5, cy = 52;
  // うえと したが くぼんだ まる
  let body = S.blend(6,
    S.ellipsoid(cx, cy - 1, 0, 41, 37, 40),
    S.ellipsoid(cx, cy + 12, 0, 33, 26.5, 32));
  body = S.ssub(9, body, S.ellipsoid(cx, cy - 41, 0, 13, 9, 13));
  body = S.ssub(6, body, S.sphere(cx, cy + 41.5, 0, 5));
  return {
    id: 'apple', depth: 84,
    mats: {
      skin: { col: '#b8151f', col2: '#e8c356', pat: 'speckle', ps: 2.2, pk: 0.35, rough: 0.32, sss: 0.35, coat: 0.35, bump: 'fine', bs: 1.2, bk: 0.25 },
      stem: { col: '#5b3a1e', rough: 0.8, bump: 'wood', bs: 1.5, bk: 0.6 },
      leaf: { col: '#3f8a2e', col2: '#2c6a20', pat: 'noise', ps: 5, rough: 0.5, sss: 0.6 },
    },
    parts: [
      {
        name: 'body', mat: 'skin', sdf: body,
        // あかい かわに、きいろい すじと かげり
        color: (x, y, z) => {
          const a = Math.atan2(z, x - cx);
          const streak = S.fbm(a * 7, y * 0.05, 1.3, 3);
          const top = S.sstep(cy + 6, cy - 36, y);
          const patch = S.sstep(0.52, 0.75, S.fbm(x * 0.035 + 3, y * 0.035, z * 0.035 + 7, 3));
          let c = S.mix('#a80f1c', '#d63a2a', streak);
          c = S.mix(c, '#e3b84a', patch * 0.75 + top * 0.12 * streak);
          return S.mix(c, '#c9a550', S.sstep(cy - 30, cy - 40, y) * S.sstep(15, 4, Math.hypot(x - cx, z)));
        },
      },
      { name: 'stem', mat: 'stem', sdf: S.capsule(cx, cy - 33, 0, cx + 3, 3, 1, 1.5, 2.1), res: 2 },
      {
        name: 'leaf', mat: 'leaf', res: 2,
        sdf: S.rot(S.ellipsoid(cx + 15, 12, 0, 13, 1.6, 7), 'z', -24, cx + 3, 14, 0),
      },
    ],
  };
})();

export default [apple];
