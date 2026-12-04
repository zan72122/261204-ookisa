// つかいかた: node tools/shot.js <url-path> <out.png> [width] [height] [waitMs] [dpr]
const { chromium } = require('playwright');
(async () => {
  const [, , path, out, w = 1194, h = 834, wait = 500, dpr = 1] = process.argv;
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr });
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('[console]', m.type(), m.text()); });
  p.on('pageerror', e => console.log('[pageerror]', e.message));
  await p.goto('http://localhost:8765/' + path);
  await p.waitForTimeout(+wait);
  await p.screenshot({ path: out, fullPage: true });
  await b.close();
})();
