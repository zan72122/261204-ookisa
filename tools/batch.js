// つかいかた: node tools/batch.js <outPrefix> "a,b,m[,seed]" "a,b,m" ...
// それぞれ：ならび おわり／げんじつの とちゅう×2／おちついた あと の 4まいを とる
const { chromium } = require('playwright');
(async () => {
  const [, , out, ...specs] = process.argv;
  const b = await chromium.launch();
  const files = [];
  for (const sp of specs) {
    const [a, bb, m, seed = 7] = sp.split(',');
    const p = await b.newPage({ viewport: { width: 1194, height: 834 }, deviceScaleFactor: 1 });
    let errs = 0;
    p.on('console', (msg) => { if (msg.type() === 'error') { if (errs++ < 5) console.log('  [console]', msg.text()); } });
    p.on('pageerror', (e) => { if (errs++ < 5) console.log('  [pageerror]', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
    await p.goto(`http://localhost:8765/index.html?paused=1&skip=1&mute=1&quiet=1&a=${a}&b=${bb}&m=${m}&seed=${seed}`);
    await p.waitForTimeout(250);
    const adv = (cond, max) => p.evaluate(([cond, max]) => {
      const g = __g; let t = 0, worst = 0;
      const f = new Function('s', 'return ' + cond);
      while (t < max && !f(g.show)) { const t0 = performance.now(); g.advance(0.1); worst = Math.max(worst, performance.now() - t0); t += 0.1; }
      const s = g.show;
      return { t: +t.toFixed(1), worstMs: Math.round(worst), state: s.state, N: s.N, D: s.D, units: s.units.length, bodies: s.phys ? s.phys.bodies.length : 0, mc: s.mc };
    }, [cond, max]);
    const shot = async (tag) => { const f = `${out}_${a}_${bb}_${m}_${tag}.png`; await p.screenshot({ path: f }); files.push(f); };
    let r = await adv("s.state==='hold' && s.holdT>0.6", 30); await shot('1hold');
    const info = r;
    r = await adv("s.state==='real' && (s.phys || s.mode==='a')", 20); r = await adv("false", m === 'a' ? 1.3 : 0.7); await shot('2real');
    r = await adv("false", 1.6); await shot('3real');
    r = await adv("s.state==='settled'", 40); const r2 = await adv("false", 0.4); await shot('4end');
    console.log(sp, JSON.stringify(info), '→ end', JSON.stringify(r));
    await p.close();
  }
  await b.close();
  console.log('FILES ' + files.join(' '));
})();
