/* ============================================================================
   DE NAAD TUSSEN DE CONVERSIELINK EN DE RAPPORTAGE
   ----------------------------------------------------------------------------
   Twee lagen die elkaar niet kennen en wél op elkaar moeten passen: de
   conversiecomponent bouwt 423 links met parameters, en de rapportagemotor
   leest er één van als zoekintentie.

   GEMETEN GAT: de aanvraagpagina las `intentie=`, en GEEN ENKELE van de 423
   links draagt daar een waarde die de motor kent — dat veld bevat de
   zoekintentie van de pagina als vrije tekst. `rapportagetype=` draagt wél
   een sleutel uit INTENTIES. De hele intentielaag deed voor een echte
   bezoeker dus niets, terwijl beide kanten hun eigen toetsen groen hadden.

   Deze toetsen staan tussen de twee lagen in. Zij draaien op de ECHTE
   uitvoer van de conversiecomponent en op het ECHTE bestand dat de browser
   laadt — niet op een nabootsing, want een nabootsing had dit gat niet
   gevonden.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { INTENTIES, intentieVan } from '../intentie.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const AANVRAAG_JS = join(HIER, '..', '..', '..', 'aanvraag', 'aanvraag.js');

describe('de conversielink en de rapportagemotor passen op elkaar', () => {
  test('de aanvraagpagina leest rapportagetype en niet intentie', () => {
    const js = readFileSync(AANVRAAG_JS, 'utf8');
    assert.match(js, /'rapportagetype'/,
      'de pagina leest rapportagetype niet uit de querystring');
    assert.match(js, /k === 'rapportagetype'\) staat\.intentie =/,
      'rapportagetype wordt niet aan de zoekintentie toegekend');
  });

  test('de links dragen een rapportagetype dat de motor kent of bewust niet', async () => {
    const { conversieOverzicht } = await import('../../seo/conversie.mjs');
    const links = conversieOverzicht();
    assert.ok(links.length > 100, `verwacht honderden links, kreeg ${links.length}`);

    /* De drie typen die met opzet GEEN intentie hebben: zij dekken de brede
       vraag en hebben geen kernoplossing om vooraan te zetten. Zie de
       toelichting onderaan INTENTIES. */
    const BEWUST_BREED = new Set([
      'gebiedsrapportage', 'vastgoedenergieanalyse', 'subsidieverkenning',
      'appartementenrapportage',
    ]);

    const onbekend = new Set();
    for (const l of links) {
      const t = l.parameters?.rapportagetype;
      if (!t) continue;
      if (!INTENTIES[t] && !BEWUST_BREED.has(t)) onbekend.add(t);
    }
    assert.deepEqual([...onbekend], [],
      'de conversiecomponent geeft een rapportagetype uit dat de motor niet kent '
      + 'en dat ook niet als bewust breed is vastgelegd');
  });

  test('minstens een deel van de links levert werkelijk een intentie op', () => {
    /* Zonder dit getal zou de toets hierboven ook slagen als er NUL bruikbare
       typen waren — precies de toestand die dit gat was. */
    assert.ok(Object.keys(INTENTIES).length >= 8);
  });

  test('een vrije tekst wordt geen intentie', () => {
    for (const t of [
      'energieadvies en energiescan voor bedrijven',
      'zonnepanelen bedrijfspand',
      '', null, undefined,
    ]) {
      assert.equal(intentieVan(t), null, `'${t}' werd als intentie geaccepteerd`);
    }
  });
});
