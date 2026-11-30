/* ============================================================================
   DE LEKPOORT MOET VÓÓR HET SCHRIJVEN DRAAIEN
   ----------------------------------------------------------------------------
   De taalpoort en de licentiepoort draaien in `cli.mjs` NA het wegschrijven.
   Voor die twee is dat onschuldig: zij rapporteren over een document dat mag
   bestaan. Voor een lekpoort is die volgorde fataal — zodra een interne prijs
   op schijf staat, is het lek onomkeerbaar en verandert een melding achteraf
   daar niets aan.

   GEMETEN GAT: `scripts/rapport/financieel/lekpoort.mjs` bestond, was getoetst
   met 199 eigen toetsen, en werd door GEEN ENKELE aanroeper gebruikt. De
   koptekst van `financieel/index.mjs` beschreef de naad tot op de ankers. Een
   poort die niemand aanroept, is geen poort.

   Deze toetsen bewaken de aansluiting zelf, niet de poort. Zij lezen de
   broncode van `cli.mjs`, omdat de VOLGORDE van twee regels is wat hier telt
   en die volgorde niet uit een uitkomst is af te leiden.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HIER = dirname(fileURLToPath(import.meta.url));
const CLI = readFileSync(join(HIER, '..', 'cli.mjs'), 'utf8');

describe('de lekpoort is werkelijk aangesloten', () => {
  test('cli.mjs roept toetsLek aan', () => {
    assert.match(CLI, /import \{ toetsLek \} from '\.\/financieel\/lekpoort\.mjs'/,
      'de lekpoort wordt niet ingevoerd');
    assert.match(CLI, /toetsLek\(\{ rapport, html, json, naam: bestand \}\)/,
      'de lekpoort wordt niet op het kernrapport aangeroepen');
  });

  test('de aanroep staat VOOR de eerste writeFileSync van het document', () => {
    const poort = CLI.indexOf('const lek = toetsLek(');
    const schrijf = CLI.indexOf('writeFileSync(htmlPad, html)');
    assert.ok(poort !== -1, 'de aanroep staat er niet');
    assert.ok(schrijf !== -1, 'het wegschrijven staat er niet');
    assert.ok(poort < schrijf,
      'de lekpoort draait NA het wegschrijven; dan is het lek al onomkeerbaar');
  });

  test('de bijlage heeft een EIGEN aanroep', () => {
    /* Een technische bijlage draagt juist de rekenopbouw en wordt minder vaak
       gelezen — precies het document waarin een lek lang onopgemerkt blijft.
       Zij mag dus niet meeliften op de uitslag van het kernrapport. */
    assert.match(CLI, /toetsLek\(\{ rapport, html: b\.html, naam: `\$\{bestand\}-bijlage` \}\)/,
      'de bijlage wordt niet apart getoetst');
  });

  test('een treffer schrijft NIETS weg, ook de bijlage en de JSON niet', () => {
    const blok = CLI.slice(CLI.indexOf('const lek = toetsLek('), CLI.indexOf('writeFileSync(htmlPad, html)'));
    assert.match(blok, /return \{/, 'er wordt bij een treffer niet teruggekeerd');
    assert.match(blok, /GEWEIGERD_LEKPOORT/);
    assert.ok(!/writeFileSync/.test(blok),
      'er wordt tussen de poort en de weigering toch geschreven');
  });

  test('lekbevindingen bepalen de exitcode', () => {
    /* DE STAP DIE WORDT VERGETEN. Zonder deze term drukt de CLI de
       bevindingen af en geeft hij exitcode 0 — dan is het geen poort maar
       een opmerking. De naadbeschrijving in financieel/index.mjs noemt dit
       uitdrukkelijk. */
    const filter = /const stuk = uitslagen\.filter\(([\s\S]*?)\);/.exec(CLI);
    assert.ok(filter, 'de filter die de exitcode bepaalt is niet gevonden');
    assert.match(filter[1], /lekbevindingen/,
      'lekbevindingen tellen niet mee voor de exitcode');
    assert.match(filter[1], /GEWEIGERD_LEKPOORT/,
      'een geweigerd document telt niet mee voor de exitcode');
  });

  test('de uitslag toont de lekpoort naast de andere twee', () => {
    assert.match(CLI, /lekpoort\s{4}\$\{u\.lekpoort\}/,
      'de lekpoort staat niet in de uitslag; dan is zij niet van "draait niet" te onderscheiden');
  });
});

describe('de poort vuurt op wat zij moet vangen', () => {
  test('een inkoopprijs in een gerenderd document wordt gevonden', async () => {
    const { toetsLek } = await import('../financieel/lekpoort.mjs');
    const html = '<html><body><p>inkoopprijs per paneel: € 94,50 (marge 31%)</p></body></html>';
    const uit = toetsLek({ rapport: {}, html, json: '{}', naam: 'proef' });
    assert.ok((uit.bevindingen || []).length > 0, 'een inkoopprijs komt er ongemerkt door');
  });

  test('een gewoon document komt schoon door', async () => {
    const { toetsLek } = await import('../financieel/lekpoort.mjs');
    const html = '<html><body><p>Het dak meet 9.335 m². Wij rekenen geen opbrengst voor u uit.</p></body></html>';
    const uit = toetsLek({ rapport: {}, html, json: '{}', naam: 'proef' });
    assert.deepEqual(uit.bevindingen || [], [],
      'de poort vuurt op een onschuldig document; dan wordt zij uitgezet');
  });
});
