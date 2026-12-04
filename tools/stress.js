// つかいかた: node tools/stress.js [かず] [seed] [--draw]   （--draw: とちゅうで えも かいて たしかめる。おそい）
// ランダムな くみあわせ × かんてん を さいごまで すすめて、エラーや とまりを さがす
const { chromium } = require('playwright');
(async () => {
  const DRAW = process.argv.includes('--draw');
  const av = process.argv.slice(2).filter((a) => a[0] !== '-');
  const n = +(av[0] || 30); let seed = +(av[1] || 1);
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1194, height: 834 }, deviceScaleFactor: 1 });
  let errs = [];
  p.on('console', (m) => { if (m.type() === 'error' && !/GPU stall/.test(m.text())) errs.push(m.text().slice(0, 400)); });
  p.on('pageerror', (e) => errs.push(e.message + ' @ ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
  await p.goto('http://localhost:8765/index.html?paused=1&skip=1&mute=1&quiet=1&nodemo=1&rs=0.35');
  await p.waitForFunction('window.__g && __g.glReady && __g.state === "play"', null, { timeout: 60000 });
  const ids = await p.evaluate(() => __g.items.map((i) => i.id));
  let bad = 0;
  for (let k = 0; k < n; k++) {
    const a = ids[Math.floor(rnd() * ids.length)], bb = ids[Math.floor(rnd() * ids.length)], m = 'hwav'[Math.floor(rnd() * 4)];
    errs = [];
    const r = await p.evaluate(([a, bb, m, sd, DRAW]) => {
      const g = __g, it = (id) => g.items.find((i) => i.id === id);
      g.startShow(it(a), it(bb), m, { quiet: true });
      const s = g.show; let worst = 0, t = 0, pokes = 0;
      let r = sd;
      const rr = () => { r = (r * 1103515245 + 12345) >>> 0; return r / 4294967296; };
      const run = (cond, max) => { let tt = 0; while (tt < max && !cond()) { const t0 = performance.now(); for (let i = 0; i < 6; i++) g.update(1 / 60); worst = Math.max(worst, performance.now() - t0); tt += 0.1; t += 0.1;
        if (DRAW && Math.round(tt * 10) % 25 === 0) g.drawFrame();
        if (rr() < 0.08) { const v = g.cam.view(); g.show.poke(v.x0 + rr() * (v.x1 - v.x0), v.y0 + rr() * (v.y1 - v.y0)); g.show.letGo(); pokes++; } } return tt; };
      const t1 = run(() => s.state === 'settled', 70);
      const st1 = s.state;
      g.drawFrame();
      s.toggleMagic();
      const t2 = run(() => s.state === 'settled' && s.realN >= 2, 70);
      g.drawFrame();
      const nan = s.units.some((u) => !isFinite(u.x) || !isFinite(u.y)) || !isFinite(g.cam.z) || !isFinite(g.cam.x);
      return { N: s.N, units: s.units.length, mc: s.mc, t1: +t1.toFixed(1), st1, t2: +t2.toFixed(1), st2: s.state, worst: Math.round(worst), nan, pokes };
    }, [a, bb, m, k + 1, DRAW]);
    const ok = r.st1 === 'settled' && r.st2 === 'settled' && !r.nan && !errs.length;
    if (!ok) bad++;
    console.log((ok ? 'ok  ' : 'BAD ') + `${a},${bb},${m}`.padEnd(28) + JSON.stringify(r) + (errs.length ? '\n     ' + errs.slice(0, 3).join('\n     ') : ''));
  }
  console.log(bad ? `NG: ${bad}/${n}` : `ALL OK (${n})`);
  await b.close();
})();
