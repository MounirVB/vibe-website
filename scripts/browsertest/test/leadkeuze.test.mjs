/* ============================================================================
   TOETS — DE IDENTITEITSCONTROLE VAN HET BROWSERHARNAS
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAND BESTAAT. Een mutatietoets zette in het harnas de oude
   regel terug — `(t.crm || []).slice(-1)[0]` in plaats van "de id die er nog
   niet bij stond" — en GEEN ENKELE POORT WERD ROOD. Dat kon niet anders: het
   harnas was zijn eigen enige bewaking. Het draait niet in de centrale suite
   (het heeft een server en een browser nodig), het meldt zijn stappen als
   tekst, en de attributiestap werd met de mutatie juist GROEN — op de lead van
   een andere aanvraag.

   DAT IS DE ERGSTE SOORT DEFECT die deze ronde kent: een toets die het
   verkeerde goedkeurt. Het antwoord is niet een grotere toets maar een
   KLEINERE: de keuze is uit het harnas gehaald (scripts/browsertest/leadkeuze.mjs)
   en staat hier onder de centrale suite, mét een haak die controleert dat het
   harnas haar werkelijk gebruikt.

   DRIE EISEN:
     · de keuze kiest op IDENTITEIT en nooit op POSITIE;
     · geen nieuwe lead betekent `null` en nooit "dan maar de laatste";
     · het harnas draagt de regel niet zelf meer — anders is deze toets een
       toets op een bibliotheek die niemand gebruikt.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { nieuweLead, bekendeIds, geenNieuweReden } from '../leadkeuze.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const SCRIPTS = join(HIER, '..', '..');

/* DE POORT MAG HAAR EIGEN PATROON NIET DRAGEN. Gemeten: de haken onderaan dit
   bestand werden meteen rood, niet op code maar op de PROZA die het defect
   beschrijft — zowel in het harnas als in de kop van leadkeuze.mjs staat de
   oude vorm letterlijk uitgeschreven, en dat hoort zo, want dat is de reden.
   Daarom wordt commentaar eerst weggehaald. Een haak die prozá meet, meldt een
   defect waar een uitleg staat. */
function zonderCommentaar(bron) {
  return bron
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .split('\n').map((r) => r.replace(/(^|[^:])\/\/.*$/, '$1')).join('\n');
}

describe('de keuze kiest op identiteit', () => {
  test('de nieuwe lead wordt gevonden, waar hij ook staat', () => {
    const crm = [
      { rapport_id: 'oud-1', velden: {} },
      { rapport_id: 'nieuw', velden: {} },
      { rapport_id: 'oud-2', velden: {} },
    ];
    const uit = nieuweLead(crm, new Set(['oud-1', 'oud-2']));
    assert.equal(uit?.rapport_id, 'nieuw', 'de nieuwe id staat in het midden en hoort toch gevonden te worden');
  });

  test('DE GEMETEN VALSE PASS: de laatste registratie is niet de juiste', () => {
    /* Dit is de mutatie, letterlijk. Reis 2 draait tegen dezelfde server; de
       registratie van reis 1 komt ná die van deze reis binnen, dus de LAATSTE
       in de lijst is een oude. `slice(-1)[0]` geeft dan een lead van een
       andere aanvraag, met de herkomst van een andere pagina. */
    const crm = [
      { rapport_id: 'van-deze-reis', velden: { herkomst_url: '/systeem-energieopslag' } },
      { rapport_id: 'van-reis-1', velden: { herkomst_url: '/systeem-zonnepanelen' } },
    ];
    const alBekend = new Set(['van-reis-1']);

    const fout = crm.slice(-1)[0];
    const goed = nieuweLead(crm, alBekend);

    assert.equal(fout.rapport_id, 'van-reis-1', 'de opstelling klopt: de laatste is een oude');
    assert.equal(goed?.rapport_id, 'van-deze-reis');
    assert.notEqual(goed?.rapport_id, fout.rapport_id,
      'kiest de keuze op positie in plaats van op identiteit, dan keurt het harnas de attributie '
      + 'van een ANDERE aanvraag goed — en dat is erger dan geen toets');
    assert.equal(goed?.velden.herkomst_url, '/systeem-energieopslag');
  });

  test('zonder nieuwe id is het antwoord null en niet de laatste', () => {
    const crm = [{ rapport_id: 'oud-1' }, { rapport_id: 'oud-2' }];
    assert.equal(nieuweLead(crm, new Set(['oud-1', 'oud-2'])), null,
      '"dan maar de laatste" is precies het defect; geen nieuwe lead hoort de reis te laten falen');
  });

  test('een lege lijst, een leeg antwoord en een ontbrekend veld vallen niet om', () => {
    assert.equal(nieuweLead([], new Set()), null);
    assert.equal(nieuweLead(null, new Set()), null);
    assert.equal(nieuweLead(undefined, undefined), null);
    /* Een registratie zonder rapport_id is geen lead; hij mag nooit als "de
       nieuwe" worden aangewezen, want dan is er niets om op te volgen. */
    assert.equal(nieuweLead([{ velden: {} }, { rapport_id: 'nieuw' }], new Set()).rapport_id, 'nieuw');
  });

  test('een nieuwe id in een lege verzameling is gewoon de eerste', () => {
    assert.equal(nieuweLead([{ rapport_id: 'enige' }], new Set())?.rapport_id, 'enige');
  });

  test('bekendeIds leest de id\'s uit het antwoord van de testadapter', () => {
    const ids = bekendeIds({ crm: [{ rapport_id: 'a' }, { rapport_id: 'b' }, { velden: {} }] });
    assert.deepEqual([...ids].sort(), ['a', 'b'], 'een registratie zonder id hoort niet mee te tellen');
    assert.equal(bekendeIds({}).size, 0);
    assert.equal(bekendeIds(null).size, 0);
  });

  test('de reden bij geen nieuwe lead noemt de oorzaak die werkelijk voorkomt', () => {
    const reden = geenNieuweReden(7, 15);
    assert.match(reden, /15 s/);
    assert.match(reden, /er waren er al 7/);
    assert.match(reden, /--email/,
      'de meest voorkomende oorzaak is een hergebruikte e-mail; die hoort in de melding te staan');
  });
});

describe('het harnas gebruikt deze regel werkelijk', () => {
  /* ZONDER DEZE HAAK is alles hierboven een toets op een bibliotheek die
     niemand aanroept. Precies dat is deze ronde twee keer gemeten: een laag
     met eigen toetsen en nul importeurs. */
  const HARNASSEN = ['browsertest-paginareis.mjs'];

  for (const naam of HARNASSEN) {
    test(`${naam} importeert nieuweLead en draagt de regel niet zelf`, () => {
      const bron = readFileSync(join(SCRIPTS, naam), 'utf8');
      const code = zonderCommentaar(bron);

      assert.match(code, /from '\.\/browsertest\/leadkeuze\.mjs'/,
        `${naam} hoort de keuze te importeren; doet hij dat niet, dan bewaakt hij zichzelf weer`);
      assert.match(code, /nieuweLead\(/, `${naam} hoort nieuweLead() aan te roepen`);

      /* En de twee vormen die het defect WAREN, mogen niet terugkomen. */
      assert.ok(!/crm\s*\|\|\s*\[\]\)\.slice\(-1\)/.test(code),
        `${naam} kiest de LAATSTE registratie; dat is de gemeten valse pass`);
      assert.ok(!/\.crm\s*\)\.pop\(\)/.test(code),
        `${naam} kiest de laatste registratie met pop(); dat is dezelfde fout in een andere vorm`);
    });
  }

  test('en de keuze zelf kijkt nergens naar een positie', () => {
    const code = zonderCommentaar(readFileSync(join(SCRIPTS, 'browsertest', 'leadkeuze.mjs'), 'utf8'));
    for (const vorm of ['slice(-1)', '.pop()', '.at(-1)']) {
      assert.ok(!code.includes(vorm),
        `leadkeuze.mjs gebruikt ${vorm}; de keuze hoort op identiteit te gaan en nooit op positie`);
    }
  });
});
