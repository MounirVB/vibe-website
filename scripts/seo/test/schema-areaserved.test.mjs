/* ============================================================================
   POORT — `areaServed` NOEMT ALLEEN EEN GEMEENTE WAAR BEWEZEN WERK IS
   ----------------------------------------------------------------------------
   `scripts/seo/lib/schema.mjs` draagt in zijn kop een REGEL, geen voorkeur:

     "geen areaServed met 342 gemeenten — Vibe bedient niet aantoonbaar elke
      gemeente. areaServed staat op Nederland, en alleen een regionale pagina
      met bewezen lokaal werk noemt het gebied."

   `genereer.mjs` gaf `gebied` onvoorwaardelijk mee aan `dienst()`. Gemeten
   door de onafhankelijke GEO-review op 3 december 2026: 11 van de 342
   gemeenten heeft een opgeleverd project, en 326 van de 337 gemeentepagina's
   droegen `Service.areaServed` met hun eigen gemeentenaam — terwijl de
   ZICHTBARE tekst op diezelfde pagina zegt dat Vibe daar nog geen project
   heeft opgeleverd.

   DAT IS DE ERNSTIGSTE VORM VAN GESTRUCTUREERDE DATA: zij spreekt de pagina
   tegen. Een generatief systeem dat de JSON-LD leest en de tekst niet, zegt
   "Vibe levert in Stadskanaal" op een pagina die het ontkent. 326 keer
   hetzelfde patroon is bovendien waar een doorway-sanctie op staat.

   DIT IS DE NEGENDE KEER in deze ronde dat een document het goede zegt en de
   code iets anders doet. Daarom staat de regel nu niet alleen in een kop maar
   ook in een toets: een regel zonder meting is een voornemen.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { dienst } from '../lib/schema.mjs';
import { zonderCommentaar } from '../../qa/statisch.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const GENEREER = join(HIER, '..', 'genereer.mjs');

describe('dienst() valt zonder gebied terug op Nederland', () => {
  const basis = { naam: 'Energie-infrastructuur achter de meter', beschrijving: 'x' };

  test('zonder gebied staat areaServed op Nederland', () => {
    for (const leeg of [undefined, null]) {
      const d = dienst('https://x/y', { ...basis, gebied: leeg });
      assert.deepEqual(d.areaServed, { '@type': 'Country', name: 'Nederland' },
        'zonder bewezen lokaal werk is "Nederland" de enige uitspraak die waar is');
    }
  });

  test('met een gebied staat areaServed op dat gebied', () => {
    const d = dienst('https://x/y', { ...basis, gebied: { '@type': 'AdministrativeArea', name: 'Arnhem' } });
    assert.equal(d.areaServed.name, 'Arnhem',
      'een gemeente MET bewezen werk hoort wel genoemd te worden; anders is de poort onbruikbaar streng');
  });
});

describe('de generator koppelt areaServed aan bewezen werk', () => {
  /* De bron ZONDER commentaar: de toelichting bij deze reparatie legt de oude
     onvoorwaardelijke regel uit, en op platte tekst zou deze toets daarop
     omvallen. Dat is in deze ronde negen keer de valkuil geweest. */
  const bron = zonderCommentaar(readFileSync(GENEREER, 'utf8'));

  test('de gemeentepagina geeft `gebied` alleen mee bij heeftWerk', () => {
    /* De aanroep van `dienst()` in het gemeenteblok. Er is er één met een
       `AdministrativeArea`; die moet achter `heeftWerk` hangen. */
    const treffers = [...bron.matchAll(/gebied:\s*([^\n]*AdministrativeArea[^\n]*)/g)];
    assert.ok(treffers.length > 0, 'de AdministrativeArea-regel is niet meer te vinden; is de generator verbouwd?');
    assert.equal(treffers.length, 4,
      'het aantal Service-knopen met een AdministrativeArea is veranderd. Er zijn er vier: de\n'
      + 'provinciepagina, de provincie-familiepagina, de gemeentepagina en de gemeente-familiepagina.\n'
      + 'Komt er een bij, dan moet die ook achter een werkvoorwaarde hangen.');
    for (const m of treffers) {
      assert.match(
        /* Twee vormen zijn geldig en dat is met opzet: `heeftWerk` op een
           gebiedspagina, en `dragend.length > 0` op een familiepagina — daar
           is de Service de FAMILIE, dus moet er werk zijn dat DIE dienst
           draagt. De tweede is strikter dan de eerste. */
        m[1], /(heeftWerk|dragend\.length > 0)\s*\?/,
        'de generator geeft een gemeente als `areaServed` mee ZONDER te toetsen of daar bewezen werk\n'
        + 'is. Dat levert een Service-knoop die de zichtbare tekst van de pagina tegenspreekt: 326 van\n'
        + 'de 337 gemeentepagina\'s deden dat op 3 december 2026. Hang hem achter `heeftWerk`; zonder\n'
        + 'werk valt dienst() terug op Country: Nederland, en dat is waar.',
      );
    }
  });

  test('de regel staat nog in de kop van schema.mjs', () => {
    /* Als de REGEL uit de kop verdwijnt, verdwijnt de grond onder deze toets.
       Dan hoort dat een besluit te zijn en geen bijvangst. */
    const schema = readFileSync(join(HIER, '..', 'lib', 'schema.mjs'), 'utf8');
    assert.match(schema, /areaServed/,
      'schema.mjs noemt de areaServed-regel niet meer in zijn kop');
    assert.match(schema, /bewezen lokaal werk/,
      'de voorwaarde "bewezen lokaal werk" staat niet meer in schema.mjs; dat is de grond van deze poort');
  });
});
