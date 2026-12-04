// 3D ばん の しゃしんを とる
// つかいかた: node tools/gshot.js <outPrefix> [--assets=../tmp_assets/all/] [--tags=intro,build,hold,real,real2,end] [--q=extra=1] "a,b,m[,seed]" ... | title | shelf
const { chromium } = require('playwright');
(async () => {
  let [, , out, ...specs] = process.argv;
  const opt = { assets: '', tags: 'hold,real,end', q: '', w: 1194, h: 834, dpr: 1 };
  specs = specs.filter((s) => { const m = /^--(\w+)=(.*)$/.exec(s); if (m) { opt[m[1]] = m[2]; return false; } return true; });
  const tags = opt.tags.split(',');
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const files = [];
  for (const sp of specs) {
    const [sp0, spq = ''] = sp.split('@');
    const [a, bb, m, seed = 7] = sp0.split(',');
    const p = await b.newPage({ viewport: { width: +opt.w, height: +opt.h }, deviceScaleFactor: +opt.dpr });
    let errs = 0;
    p.on('console', (msg) => { if (msg.type() === 'error' && !/GPU stall/.test(msg.text())) { if (errs++ < 6) console.log('  [console]', msg.text().slice(0, 1500)); } });
    p.on('pageerror', (e) => { if (errs++ < 6) console.log('  [pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
    const base = `http://localhost:8765/index.html?paused=1&mute=1&quiet=1&nodemo=1${opt.assets ? '&assets=' + opt.assets : ''}${opt.q ? '&' + opt.q : ''}${spq ? '&' + spq : ''}`;
    const scene = a !== 'title' && a !== 'shelf';
    await p.goto(base + (scene ? `&skip=1&a=${a}&b=${bb}&m=${m}&seed=${seed}` : a === 'shelf' ? '&skip=1' : ''));
    try { await p.waitForFunction('window.__g && __g.glReady && (__g.state === "title" || __g.state === "play")', null, { timeout: 30000 }); } catch (e) { console.log('  not ready'); }
    // じかんを すすめる（えは かかない）
    const adv = (cond, max) => p.evaluate(([cond, max]) => {
      const g = __g; let t = 0;
      const f = new Function('s', 'g', 'return ' + cond);
      while (t < max && !f(g.show, g)) { for (let i = 0; i < 6; i++) g.update(1 / 60); t += 0.1; }
      const s = g.show;
      return s ? { t: +t.toFixed(1), state: s.state, N: s.N, D: s.D, units: s.units.length, mc: s.mc } : { t };
    }, [cond, max]);
    const shot = async (tag) => {
      // こまかい メッシュ と アイコンが そろうまで なんどか かく
      for (let k = 0; k < 4; k++) { await p.evaluate(() => { __g.drawFrame(); }); await p.waitForTimeout(160); }
      for (let k = 0; k < 12; k++) { const left = await p.evaluate(() => { __g.drawFrame(); return __g.iconsLeft || 0; }); if (!left || !/shelf|title/.test(a)) break; }
      const f = `${out}_${scene ? `${a}_${bb}_${m}` : a}${spq ? '_' + spq.replace(/[^0-9a-z]+/gi, '-') : ''}_${tag}.png`;
      await p.screenshot({ path: f }); files.push(f);
    };
    if (!scene) {
      await adv('false', 1.2);
      await shot('0');
    } else {
      let info = null;
      for (const tag of tags) {
        let r;
        if (tag === 'intro') r = await adv("s.state==='build'", 6);
        else if (tag === 'build') r = await adv("s.state==='build' && s.shownD > Math.min(4, s.D * 0.5)", 10);
        else if (tag === 'hold') { r = await adv("s.state==='hold' && s.holdT>0.6", 30); info = r; }
        else if (tag === 'real') { r = await adv("s.state==='real' && (s.phys || s.mode==='a')", 20); r = await adv('false', m === 'a' ? 1.3 : 0.7); }
        else if (tag === 'real2') r = await adv('false', 1.6);
        else if (tag === 'end') { r = await adv("s.state==='settled'", 40); await adv('false', 0.4); }
        await shot(tag);
        if (tag === tags[tags.length - 1]) console.log(sp, JSON.stringify(info || r), '→', JSON.stringify(r));
      }
    }
    const st = await p.evaluate(() => (__g.R ? JSON.stringify(__g.R.stats) : '') + (__g.look && __g.look.names ? ' ' + __g.look.names.join('/') : ''));
    console.log('  stats', st);
    await p.close();
  }
  await b.close();
  console.log('FILES ' + files.join(' '));
})();
