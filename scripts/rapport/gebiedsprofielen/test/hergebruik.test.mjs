/* ============================================================================
   TOETSEN · GEEN TWEEDE IMPLEMENTATIE
   ----------------------------------------------------------------------------
   §6 zegt: lenen, niet nabouwen. Een controleur vond in deze laag drie helpers
   die regel voor regel een GEËXPORTEERDE functie uit
   `adapters/bag-aggregatie.mjs` nabouwden — in bestanden die uit datzelfde
   bestand al wél importeerden:

     bouw.mjs  leesHits()            tegen leesNumberMatched()
     meet.mjs  ringOpp(), vlakOpp()  tegen ringOppervlakte(), vlakOppervlakte()

   Dat is niet erg omdat het dubbel is, maar omdat het UITEEN GAAT LOPEN: de ene
   kopie krijgt een correctie en de andere niet, en geen enkele toets wordt dan
   rood.

   WAAROM DEZE TOETS DE BRONTEKST LEEST EN NIET HET GEDRAG. Voor `leesHits()`
   staat de gedragstoets in bouw.test.mjs → 'leesHits leent de regel en bouwt
   hem niet na'; die vergelijkt de twee functies op negen antwoorden. Voor
   `meet.mjs` kan dat niet: dat bestand is een SCRIPT dat bij het importeren
   `process.exit(2)` doet wanneer `--uit` ontbreekt, dus zijn functies zijn niet
   te importeren. Wat dan overblijft is de tekst, en die zegt precies genoeg:
   staat er weer een eigen schoenveterformule in, dan valt deze toets om.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const LAAG = join(dirname(fileURLToPath(import.meta.url)), '..');
const lees = (naam) => readFileSync(join(LAAG, naam), 'utf8');

/* De schoenveterformule is te herkennen aan zijn kruisproduct: twee
   coördinaatparen waarvan het ene x met het andere y wordt vermenigvuldigd en
   er daarna wordt afgetrokken. Deze patronen vangen de vorm die hier werkelijk
   stond (`s += a * d - c * b;`) en de vorm uit de adapter
   (`som += x1 * y2 - x2 * y1;`), zonder op variabelenamen te rusten. */
const SCHOENVETER = /\w+\s*\+=\s*\w+\s*\*\s*\w+\s*-\s*\w+\s*\*\s*\w+\s*;/;

test('meet.mjs bouwt de oppervlakteformule niet na', () => {
  const bron = lees('meet.mjs');
  assert.match(
    bron, /import \{[\s\S]*?vlakOppervlakte[\s\S]*?\} from '\.\.\/adapters\/bag-aggregatie\.mjs'/,
    'meet.mjs hoort vlakOppervlakte() uit de adapter te importeren'
  );
  assert.doesNotMatch(
    bron, SCHOENVETER,
    'in meet.mjs staat weer een eigen schoenveterformule; gebruik vlakOppervlakte() uit ' +
    'adapters/bag-aggregatie.mjs — die is daar al getoetst'
  );
  /* De enige eigen regel die mag blijven staan, is de omzetting van `null` naar
     nul. Zonder die regel zou een meetverslag met `null` gaan rekenen. */
  assert.match(bron, /const vlakOpp = \(geo\) => vlakOppervlakte\(geo\) \|\| 0;/);
});

test('bouw.mjs bouwt de hits-telling niet na', () => {
  const bron = lees('bouw.mjs');
  assert.match(
    bron, /import \{[\s\S]*?leesNumberMatched[\s\S]*?\} from '\.\.\/adapters\/bag-aggregatie\.mjs'/,
    'bouw.mjs hoort leesNumberMatched() uit de adapter te importeren'
  );
  assert.doesNotMatch(
    bron, /match\(\s*\/numberMatched=/,
    'in bouw.mjs staat weer een eigen numberMatched-regexp; die regel hoort één keer te bestaan'
  );
  assert.doesNotMatch(
    bron, /\/FeatureCollection\/\.test\(/,
    'de FeatureCollection-wacht hoort in leesNumberMatched() te staan en niet hier'
  );
});

/* En de omgekeerde kant: de functies die wij lenen, moeten er ook werkelijk
   zijn. Zonder deze toets zou een hernoeming in de adapter deze laag pas bij
   het eerste echte verzoek laten struikelen. */
test('de geleende functies bestaan in de adapter', async () => {
  const adapter = await import('../../adapters/bag-aggregatie.mjs');
  for (const naam of ['leesNumberMatched', 'ringOppervlakte', 'vlakOppervlakte', 'gebiedsaggregatie']) {
    assert.equal(typeof adapter[naam], 'function', `adapters/bag-aggregatie.mjs exporteert geen ${naam}()`);
  }
});
