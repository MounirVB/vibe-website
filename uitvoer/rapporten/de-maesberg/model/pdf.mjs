// HTML → PDF met Playwright/Chromium, plus overloopcontrole per blad.
// node uitvoer/rapporten/de-maesberg/model/pdf.mjs [--naam bestandsnaam-zonder-extensie] [--beelden map]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdirSync } from 'node:fs';
const MAP = join(dirname(fileURLToPath(import.meta.url)), '..', 'rapport');
const k = process.argv.indexOf('--naam');
const naam = k > 0 ? process.argv[k + 1] : 'De-Maesberg_Vibe-Energy_rapportage';
const html = join(MAP, naam + '.html');
const pdf = join(MAP, naam + '.pdf');
const i = process.argv.indexOf('--beelden');
const beelden = i > 0 ? process.argv[i + 1] : null;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });
await page.goto('file://' + html);
await page.evaluate(() => document.fonts.ready);
const over = await page.$$eval('.blad', (bs) => bs.map((b, n) => {
  // hoogste onderkant van inhoud (excl. voet) t.o.v. voet-bovenkant
  const voet = b.querySelector('.voet');
  const vt = voet ? voet.getBoundingClientRect().top : b.getBoundingClientRect().bottom;
  let max = 0;
  for (const el of b.querySelectorAll(':scope > *:not(.voet):not(.loop)')) max = Math.max(max, el.getBoundingClientRect().bottom);
  return { blad: n + 1, ruimte_px: Math.round(vt - max) };
}));
const fout = over.filter((o) => o.ruimte_px < 4);
console.log('bladen', over.length, 'overloop:', JSON.stringify(fout));
console.log('ruimte per blad (px):', over.map((o) => o.ruimte_px).join(' '));
if (beelden) {
  mkdirSync(beelden, { recursive: true });
  const bl = await page.$$('.blad');
  for (let n = 0; n < bl.length; n++) await bl[n].screenshot({ path: join(beelden, `blad-${String(n + 1).padStart(2, '0')}.png`) });
}
await page.emulateMedia({ media: 'print' });
await page.pdf({ path: pdf, format: 'A4', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 }, preferCSSPageSize: true });
await browser.close();
console.log('pdf', pdf);
