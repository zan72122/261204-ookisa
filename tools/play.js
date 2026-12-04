// つかいかた: node tools/play.js "<query>" <outPrefix> <t1,t2,...>  [w] [h]
// じかんを すすめながら スクリーンショットを とる（paused=1 で じぶんで すすめる）
const { chromium } = require('playwright');
(async () => {
  const [, , query, out, times = '1', w = 1194, h = 834] = process.argv;
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
  let errs = 0;
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') { if (errs++ < 12) console.log('[console]', m.type(), m.text()); } });
  p.on('pageerror', e => { if (errs++ < 12) console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); });
  await p.goto('http://localhost:8765/index.html?paused=1&skip=1&mute=1&' + query);
  await p.waitForTimeout(400);
  let cur = 0;
  for (const ts of times.split(',')) {
    const t = +ts;
    const st = await p.evaluate((d) => { const t0 = performance.now(); __g.advance(d); const s = __g.show; return { ms: Math.round(performance.now() - t0), state: s && s.state, N: s && s.N, D: s && s.D, units: s && s.units.length, mode: s && s.mode, count: s && s.count, bodies: s && s.phys ? s.phys.bodies.length : 0 }; }, t - cur);
    cur = t;
    await p.screenshot({ path: `${out}_${ts}.png` });
    console.log(ts, JSON.stringify(st));
  }
  await b.close();
})();
