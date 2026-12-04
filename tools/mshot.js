// モデルの しゃしんを とる:  node tools/mshot.js <out.png> "<view.html の クエリ>" [w] [h]
const { chromium } = require('playwright');
(async () => {
  const [out, query, w, h] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: +(w || 900), height: +(h || 640) } });
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
  await p.goto('http://localhost:8765/tools/view.html?' + (query || ''));
  try { await p.waitForFunction('window.__done === true', null, { timeout: 60000 }); } catch (e) { errs.push('timeout'); }
  await p.waitForTimeout(200);
  await p.screenshot({ path: out });
  if (errs.length) console.log(errs.join('\n').slice(0, 3000));
  await b.close();
})();
