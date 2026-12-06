// Renders the Clawlture hero art to images/clawlture/*.webp.
// Needs Playwright with Chromium.
//   node tools/clawlture-art/build.js
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

(async () => {
  const root = path.resolve(__dirname, '..', '..');
  const outDir = path.join(root, 'images', 'clawlture');
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent('<!doctype html><html><body></body></html>');
  await page.addScriptTag({ path: path.join(__dirname, 'art.js') });
  const out = await page.evaluate(() => window.renderAll());
  for (const [name, { url, w, h }] of Object.entries(out)) {
    const buf = Buffer.from(url.split(',')[1], 'base64');
    fs.writeFileSync(path.join(outDir, name + '.webp'), buf);
    console.log(name.padEnd(28), `${w}x${h}`.padEnd(10), (buf.length / 1024).toFixed(1) + ' KB');
  }
  await browser.close();
})();
