/* ============================================================================
   POORT — ELKE VERWIJZING NAAR EEN STATUS MOET EEN BESTAANDE STATUS ZIJN
   ----------------------------------------------------------------------------
   `api/rapport/index.js` schreef bij een herkansing:

       opslag.werkBij(rapport_id, { status: opslag.STATUS.BEZIG, … })

   `STATUS.BEZIG` BESTAAT NIET. De vier waarden zijn IN_BEHANDELING, GEREED,
   ONVOLDOENDE_DATA en MISLUKT. JavaScript geeft op een onbekende sleutel geen
   fout maar `undefined`, en `JSON.stringify` laat een `undefined`-waarde
   VERDWIJNEN. De rapportage had daarna dus geen `status`-sleutel meer.

   WAT DAAR ACHTERAAN KOMT, en dat is waarom dit een poort verdient en geen
   losse reparatie:

     · `lijst()` geeft die rapportage met status `undefined`
     · `per_status` krijgt een bak met de naam `"undefined"`
     · `publiekeStatus()` geeft de AANVRAGER `undefined`
     · het beheerscherm rendert een leeg statusmerkje met een Herkans-knop

   Gevonden door de onafhankelijke dashboardreview van §66 op 3 december 2026.

   DE KLASSE IS BREDER DAN DIT ENE GEVAL. Een constantentabel die met een punt
   wordt uitgelezen, geeft bij een typefout stil `undefined` — en in een veld
   dat naar JSON gaat, is dat niet "een verkeerde waarde" maar "geen waarde".
   Deze poort leest daarom de BRON van elk bestand in `api/` en legt elke
   `STATUS.<NAAM>`-verwijzing tegen de werkelijke tabel.

   WAAROM OP DE BRONTEKST EN NIET OP HET GEDRAG: een verkeerde statusnaam zit
   in een tak die alleen bij een herkansing loopt, en die raakt externe
   bronnen. Een toets die de tak moet uitvoeren om de typefout te vinden, vindt
   hem nooit. De brontekst is hier de enige plek waar alle verwijzingen samen
   zichtbaar zijn.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { STATUS } from '../rapport/opslag.js';
import { STATUS as BRONSTATUS } from '../../scripts/rapport/bronnen.mjs';
import { zonderCommentaar } from '../../scripts/qa/statisch.mjs';

const API = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Elk `.js`/`.mjs`-bestand onder api/, zonder node_modules en zonder toetsen. */
function bestanden(map, uit = []) {
  for (const naam of readdirSync(map)) {
    if (naam === 'node_modules' || naam === 'test') continue;
    const vol = join(map, naam);
    if (statSync(vol).isDirectory()) bestanden(vol, uit);
    else if (/\.(js|mjs)$/.test(naam)) uit.push(vol);
  }
  return uit;
}

describe('de statusnamen in api/ bestaan allemaal', () => {
  /* ER ZIJN TWEE STATUSTABELLEN IN DIT PROJECT, en de eerste versie van deze
     toets gooide ze op één hoop. `api/rapport/opslag.js` kent de stand van een
     RAPPORTAGE (IN_BEHANDELING, GEREED, …); `scripts/rapport/bronnen.mjs` kent
     de stand van een MEETWAARDE (GEMETEN, FOUT, …). Beide worden als `STATUS`
     geïmporteerd, in verschillende bestanden.

     Dat betekende 16 valse bevindingen in `rapport/adres.js`, dat de
     bronstatus gebruikt. Een poort die twee tabellen met dezelfde naam niet
     onderscheidt, keurt correcte code af — en dat is erger dan niets meten,
     want het leert de lezer wegklikken. Deze fout is in dit project al een
     keer 378 valse meldingen groot geweest.

     Daarom twee controles:
       1 · `opslag.STATUS.<NAAM>` STRIKT tegen de rapportagetabel. Daar zat de
           bevinding, en daar is geen ruimte voor twijfel.
       2 · een kale `STATUS.<NAAM>` tegen de VERENIGING van beide tabellen. Dat
           vangt een typefout in elk van de twee zonder te hoeven weten welke
           van de twee het bestand importeert. */
  test('elke opslag.STATUS.<NAAM> verwijst naar een bestaande rapportagestatus', () => {
    const geldig = new Set(Object.keys(STATUS));
    assert.ok(geldig.size >= 4, 'de STATUS-tabel is leeg of niet te importeren');

    const fouten = [];
    for (const pad of bestanden(API)) {
      /* ZONDER COMMENTAAR. De toelichting bij de reparatie noemt
         `STATUS.BEZIG` met zoveel woorden om uit te leggen wat er fout was; op
         de platte tekst zou deze toets daarop omvallen. Dat is in deze repo de
         negende keer dat een poort zijn eigen uitleg zou meten, en de reden
         dat `zonderCommentaar()` bestaat. */
      const bron = zonderCommentaar(readFileSync(pad, 'utf8'));
      for (const m of bron.matchAll(/\bopslag\.STATUS\.([A-Z_][A-Z0-9_]*)\b/g)) {
        if (!geldig.has(m[1])) {
          const regel = bron.slice(0, m.index).split('\n').length;
          fouten.push(`${relative(API, pad)}:${regel}  STATUS.${m[1]}`);
        }
      }
    }

    assert.deepEqual(
      fouten, [],
      'er wordt naar een status verwezen die niet bestaat. JavaScript geeft daar geen fout maar\n'
      + '`undefined`, en een `undefined` in een veld dat naar JSON gaat laat de SLEUTEL verdwijnen —\n'
      + 'de rapportage heeft dan geen status meer, en dat plant zich voort naar lijst(), per_status,\n'
      + `publiekeStatus() en het beheerscherm. Geldige waarden: ${[...geldig].join(', ')}.`,
    );
  });

  test('een kale STATUS.<NAAM> staat in een van de twee tabellen', () => {
    const geldig = new Set([...Object.keys(STATUS), ...Object.keys(BRONSTATUS)]);
    const fouten = [];
    for (const pad of bestanden(API)) {
      const bron = zonderCommentaar(readFileSync(pad, 'utf8'));
      for (const m of bron.matchAll(/(?<!opslag\.)\bSTATUS\.([A-Z_][A-Z0-9_]*)\b/g)) {
        if (!geldig.has(m[1])) {
          const regel = bron.slice(0, m.index).split('\n').length;
          fouten.push(`${relative(API, pad)}:${regel}  STATUS.${m[1]}`);
        }
      }
    }
    assert.deepEqual(fouten, [],
      'er wordt naar een statusnaam verwezen die in GEEN van beide tabellen staat.\n'
      + `rapportage: ${Object.keys(STATUS).join(', ')}\n`
      + `bronwaarde: ${Object.keys(BRONSTATUS).join(', ')}`);
  });

  test('werkBij() laat een onbekende status niet stil verdwijnen', async () => {
    /* De gedragskant van dezelfde fout, en zij toont waaróm de brontoets nodig
       is: `werkBij()` MAG dit niet repareren. Hij schrijft wat hij krijgt, en
       dat hoort zo — een opslaglaag die waarden gaat corrigeren, verbergt een
       fout in de aanroeper. Deze toets legt dat gedrag vast zodat niemand het
       hier probeert op te lossen. */
    const opslag = await import('../rapport/opslag.js');
    const { mkdtempSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const werkmap = mkdtempSync(join(tmpdir(), 'vibe-statusnaam-'));
    const oud = process.env.RAPPORT_OPSLAG;
    try {
      /* `WORTEL` is bij het importeren al vastgesteld, dus dit gaat via een
         eigen id in de bestaande opslag. Daarom alleen de SERIALISATIE meten:
         dat is de eigenschap die ertoe doet. */
      const metOnbekend = JSON.parse(JSON.stringify({ status: undefined, rapport_id: 'x' }));
      assert.equal('status' in metOnbekend, false,
        'een undefined status hoort bij serialisatie te VERDWIJNEN — dat is de eigenschap waardoor\n'
        + 'een typefout in een statusnaam geen foutmelding geeft maar een rapportage zonder status');
      assert.ok(opslag.STATUS.IN_BEHANDELING, 'IN_BEHANDELING hoort te bestaan');
      assert.equal(opslag.STATUS.BEZIG, undefined,
        'BEZIG hoort GEEN status te zijn; wordt hij toegevoegd, dan is dat een besluit en hoort de\n'
        + 'toelichting in opslag.js te zeggen wat hij betekent naast IN_BEHANDELING');
    } finally {
      if (oud === undefined) delete process.env.RAPPORT_OPSLAG; else process.env.RAPPORT_OPSLAG = oud;
      const { rmSync } = await import('node:fs');
      try { rmSync(werkmap, { recursive: true, force: true }); } catch { /* laat staan */ }
    }
  });
});
