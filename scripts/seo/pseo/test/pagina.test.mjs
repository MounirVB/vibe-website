/* ============================================================================
   TOETSEN — DE PILOTPAGINA EN DE OMVANG VAN HET GEDEELDE CONVERSIEBLOK
   ----------------------------------------------------------------------------
   `CONVERSIEBLOK` in pagina.mjs draagt zeven gemeten getallen over het blok dat
   `scripts/seo/conversie.mjs` op elke kandidaat zet. Die getallen stonden eerst
   als prozaregel in een commentaar in besluit.mjs en verjaarden stil: "46 tot 50
   vijfwoordreeksen … 22,5 % / 15,6 % / 12,4 %" terwijl de werkelijkheid op
   2026-11-30 46 tot 53 was en twee van de drie percentages anders.

   Daarom rekent deze toets elk getal opnieuw na uit de code zelf. Verandert een
   gedeelde laag — conversie.mjs, kandidaten.mjs of een bron — dan wordt deze
   toets rood en moet `CONVERSIEBLOK` worden bijgewerkt. Dat is het hele punt:
   een getal dat een lezer kan nameten en mis vindt, is schadelijker dan geen
   getal.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { CONVERSIEBLOK, hoofdtekstVan, paginaHtml } from '../pagina.mjs';
import { shingles } from '../overlap.mjs';
import { alleKandidaten } from '../kandidaten.mjs';
import { beslis } from '../besluit.mjs';
import { conversieVoor } from '../../conversie.mjs';

/** Per kandidaat: de hoofdtekst mét en zonder conversieblok, in vijfwoordreeksen. */
function meting() {
  const rijen = [];
  for (const k of alleKandidaten()) {
    const met = shingles(hoofdtekstVan(k, conversieVoor(k)));
    const zonder = shingles(hoofdtekstVan(k, null));
    let blok = 0;
    for (const s of met) if (!zonder.has(s)) blok += 1;
    rijen.push({ url: k.url, shingles: met.size, blok, aandeel: blok / met.size });
  }
  return rijen;
}

test('CONVERSIEBLOK noemt het werkelijke aantal kandidaten', () => {
  assert.equal(meting().length, CONVERSIEBLOK.kandidaten);
});

test('de omvang van het gedeelde blok ligt tussen de opgeslagen grenzen, en raakt ze beide', () => {
  const blokken = meting().map((r) => r.blok);
  assert.equal(Math.min(...blokken), CONVERSIEBLOK.shingles_min);
  assert.equal(Math.max(...blokken), CONVERSIEBLOK.shingles_max);
});

test('het kleinste en het grootste aandeel reproduceren exact, met hun twee getallen', () => {
  const rijen = meting();
  for (const [naam, opgeslagen] of [
    ['kleinste_aandeel', CONVERSIEBLOK.kleinste_aandeel],
    ['grootste_aandeel', CONVERSIEBLOK.grootste_aandeel],
  ]) {
    for (const url of opgeslagen.urls) {
      const r = rijen.find((x) => x.url === url);
      assert.ok(r, `${naam}: ${url} bestaat niet meer als kandidaat`);
      assert.equal(r.shingles, opgeslagen.shingles, `${naam} ${url}: andere hoofdtekstmaat`);
      assert.equal(r.blok, opgeslagen.blok, `${naam} ${url}: ander blok`);
    }
  }
  /* En het zijn werkelijk de uiterste waarden over alle kandidaten. */
  const aandelen = rijen.map((r) => r.aandeel);
  const klein = CONVERSIEBLOK.kleinste_aandeel;
  const groot = CONVERSIEBLOK.grootste_aandeel;
  assert.ok(
    Math.abs(Math.min(...aandelen) - klein.blok / klein.shingles) < 1e-12,
    'kleinste_aandeel is niet het kleinste aandeel'
  );
  assert.ok(
    Math.abs(Math.max(...aandelen) - groot.blok / groot.shingles) < 1e-12,
    'grootste_aandeel is niet het grootste aandeel'
  );
});

test('de drie voorbeelden uit CONVERSIEBLOK reproduceren tot op de shingle', () => {
  const rijen = meting();
  assert.equal(CONVERSIEBLOK.voorbeelden.length, 3);
  for (const v of CONVERSIEBLOK.voorbeelden) {
    const r = rijen.find((x) => x.url === v.url);
    assert.ok(r, `${v.url} bestaat niet meer als kandidaat`);
    assert.equal(r.shingles, v.shingles, `${v.url}: hoofdtekst is ${r.shingles} en niet ${v.shingles}`);
    assert.equal(r.blok, v.blok, `${v.url}: blok is ${r.blok} en niet ${v.blok}`);
  }
  /* Drie verschillende families, zodat één gedeelde laag niet alle drie
     gelijktijdig in dezelfde richting kan verschuiven zonder op te vallen. */
  const families = new Set(CONVERSIEBLOK.voorbeelden.map((v) => v.url.split('/')[1]));
  assert.equal(families.size, 3, 'de drie voorbeelden komen niet uit drie families');
});

test('besluit.mjs schrijft die getallen niet nóg een keer op, maar wijst hierheen', () => {
  /* De reparatie van 2026-11-30: de getallen staan op ÉÉN plek, met een toets
     eronder. Een tweede commentaar dat ze herhaalt, verjaart stil — precies wat
     er met "46 tot 50 … 22,5 %" is gebeurd. */
  const bron = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'besluit.mjs'), 'utf8');
  const kop = bron.slice(0, bron.indexOf('export function p6Uniciteit'));
  assert.match(kop, /CONVERSIEBLOK/, 'besluit.mjs wijst niet naar de constante met de meting');
  assert.doesNotMatch(kop, /46\s*tot\s*5\d/, 'de blokomvang staat weer als proza in besluit.mjs');
  assert.doesNotMatch(kop, /\d{1,2},\d\s*%/, 'er staan weer percentages als proza in besluit.mjs');
  assert.ok(CONVERSIEBLOK.gemeten_met.includes('pagina.test.mjs'),
    'CONVERSIEBLOK wijst niet naar de toets die hem narekent');
});

/* ------------------------------------------------- de pagina zelf, kort */

test('een pilotpagina draagt noindex en GEEN canonical', () => {
  /* Dit is de reden dat poort 5 van audit.mjs op een pilotbestand in de
     werkboom faalt, en dus de helft van de grendel in pilot.mjs. */
  const k = alleKandidaten()[0];
  const b = beslis(k);
  const html = paginaHtml(k, b, b.conversie);
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  assert.doesNotMatch(html, /rel="canonical"/);
  assert.match(html, /NIET GEPUBLICEERD/);
});

test('hoofdtekstVan laat het besluitblok buiten de meting', () => {
  const k = alleKandidaten()[0];
  const tekst = hoofdtekstVan(k, null);
  assert.ok(!tekst.includes('Het publicatiebesluit'),
    'de verantwoording zit in de overlapmeting en vervuilt haar');
});
