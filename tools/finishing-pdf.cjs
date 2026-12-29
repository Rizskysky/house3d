// Regenerates docs/panduan-finishing-kontraktor.pdf from finishing.html.
// Usage: python3 -m http.server 8000 &   then   node tools/finishing-pdf.cjs   (needs Playwright)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto(process.argv[2] || 'http://localhost:8000/finishing.html');
  await p.waitForSelector('html[data-ready]');
  await p.evaluate(async () => {
    document.querySelectorAll('#list details').forEach((d) => { d.open = true; });
    const imgs = [...document.querySelectorAll('#list img')]; imgs.forEach((i) => { i.loading = 'eager'; });
    await Promise.all(imgs.map((i) => i.decode())); await document.fonts.ready;
  });
  await p.pdf({ path: 'docs/panduan-finishing-kontraktor.pdf', preferCSSPageSize: true, printBackground: true });
  await b.close();
})();
