/* ============================================================================
   POORT — GEEN DUBBELE SLEUTEL IN DE EISENMATRIX
   ----------------------------------------------------------------------------
   DE BEVINDING, en zij is de belangrijkste van de hele reviewronde omdat zij
   het RAPPORTERENDE instrument raakt.

   De onafhankelijke schaalbaarheidsreview vond op 3 december 2026 dat 21 van
   de 63 requirementblokken TWEE `status:`-sleutels droegen:

       afhankelijk: ['NIV-03'], status: STATUS.NIET_AFGEROND,
       status: 'LOKAAL_OPERATIONEEL',

   In een objectliteral WINT DE LAATSTE SLEUTEL. De eerste — de enumvorm, die
   een typefout zou laten opvallen — deed dus niets. Nagemeten over alle 21:

       20 keer was de werkende waarde GUNSTIGER dan de geschreven waarde
        0 keer ongunstiger
        1 keer gelijk

   Zestien van die blokken stonden geschreven als `NIET_AFGEROND`, en de
   matrix meldde tegelijk `0 NIET_AFGEROND`. Dat is precies de vorm waarop
   voortgangsrapportage onbetrouwbaar wordt: niemand heeft gelogen, een
   bijwerking is naast de oude regel geschreven in plaats van eroverheen, en de
   taal koos stil de nieuwste.

   DEZE FOUT HEEFT DIT PROJECT AL EEN KEER GEMAAKT, en de les stond
   opgeschreven. Mutatie `M63-01` in `scripts/qa/mutatie-klassen-63.mjs`
   overleefde eerder een hele ronde omdat zij een TWEEDE
   `beperkt_teruglevering` vóór de originele zette; de toelichting daar luidt:
   *"in een objectliteral wint de LAATSTE sleutel"*. Dezelfde taalregel, één
   bestand verderop, in het register dat de voortgang rapporteert.

   WAAROM EEN BRONTOETS EN GEEN GEDRAGSTOETS. Na het inlezen is een dubbele
   sleutel VERDWENEN — het object heeft er één, en er is niets meer te zien.
   Alleen de brontekst draagt het bewijs. Dat is ook de reden dat geen enkele
   bestaande matrixtoets dit kon vinden: ze werken allemaal op `REQUIREMENTS`.

   WAT ER IS OPGERUIMD: elke dubbele sleutel is samengevoegd tot één
   enumvorm, met de WERKENDE waarde — dus de waarde waarop alle rapportage tot
   nu toe al rustte. De telling veranderde daardoor niet (37 / 21 / 3 / 1 / 1
   voor en na). Wat veranderde is dat het register nu zegt wat het doet.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { REQUIREMENTS, STATUS } from '../requirements.mjs';

const BRON = join(dirname(fileURLToPath(import.meta.url)), '..', 'requirements.mjs');

/**
 * De blokken uit de BRONTEKST, van `id:` tot het volgende `id:`.
 * Niet uit `REQUIREMENTS`: daar is een dubbele sleutel al weggevallen.
 */
function blokkenUitBron() {
  const s = readFileSync(BRON, 'utf8');
  const ids = [...s.matchAll(/id:\s*'([A-Z]+-\d+)'/g)].map((m) => ({ pos: m.index, naam: m[1] }));
  return ids.map((x, i) => ({
    naam: x.naam,
    tekst: s.slice(x.pos, i + 1 < ids.length ? ids[i + 1].pos : s.length),
  }));
}

/* De sleutels die elk requirement precies één keer hoort te dragen. */
const SLEUTELS = [
  'id', 'herkomst', 'prioriteit', 'beschrijving', 'acceptatie',
  'implementatie', 'test', 'review', 'afhankelijk', 'status', 'bewijs',
];

describe('elk requirement draagt elke sleutel precies één keer', () => {
  const blokken = blokkenUitBron();

  test('de brontekst levert evenveel blokken als REQUIREMENTS', () => {
    assert.equal(blokken.length, REQUIREMENTS.length,
      'het aantal blokken in de bron wijkt af van het aantal ingelezen requirements; dan meet deze\n'
      + 'poort iets anders dan de matrix die wordt gerapporteerd');
  });

  for (const sleutel of SLEUTELS) {
    test(`geen blok draagt \`${sleutel}:\` twee keer`, () => {
      /* Alleen op het begin van een regel of na een komma, zodat `status:` in
         een BEWIJSTEKST niet meetelt. De bewijsvelden zijn lange volzinnen en
         bevatten woorden als "status"; een scan die die meetelt, levert valse
         bevindingen op — en dat is in dit project al een keer 378 meldingen
         groot geweest. */
      const re = new RegExp(`(?:^|[,{]|\\n)\\s*${sleutel}:\\s`, 'g');
      const dubbel = [];
      for (const b of blokken) {
        const n = (b.tekst.match(re) || []).length;
        if (n > 1) dubbel.push(`${b.naam}: ${n}× ${sleutel}:`);
      }
      assert.deepEqual(
        dubbel, [],
        `er staat een dubbele \`${sleutel}:\`-sleutel in een requirementblok. In een objectliteral WINT\n`
        + 'DE LAATSTE SLEUTEL, dus de eerste doet niets en valt bij het inlezen stil weg. Dat is op\n'
        + '3 december 2026 bij `status:` gevonden in 21 van de 63 blokken, en in 20 daarvan was de\n'
        + 'werkende waarde GUNSTIGER dan de geschreven waarde. Voeg de twee samen tot één sleutel;\n'
        + 'een bijwerking hoort over de oude regel heen en niet ernaast.',
      );
    });
  }

  test('elke status is een waarde uit de STATUS-tabel en geen losse string', () => {
    /* De tekstvorm (`status: 'LOKAAL_OPERATIONEEL'`) was de helft van het
       probleem: zij omzeilt de enum, dus een typefout zou stil een nieuwe
       status aanmaken en in de telling als eigen categorie verschijnen. */
    const bron = readFileSync(BRON, 'utf8');
    const tekstvormen = [...bron.matchAll(/(?:^|[,{]|\n)\s*status:\s*'([A-Z_]+)'/g)].map((m) => m[1]);
    assert.deepEqual(tekstvormen, [],
      'een status staat als losse string in de bron in plaats van als STATUS.X. Dat omzeilt de\n'
      + 'enum: een typefout maakt dan stil een nieuwe statuscategorie aan in plaats van een fout.');

    const geldig = new Set(Object.values(STATUS));
    for (const r of REQUIREMENTS) {
      assert.ok(geldig.has(r.status),
        `${r.id} draagt status '${r.status}', die niet in de STATUS-tabel staat`);
    }
  });
});

describe('de matrix meldt NIET_AFGEROND als er NIET_AFGEROND is', () => {
  test('geen blok staat geschreven als NIET_AFGEROND terwijl de telling nul meldt', () => {
    /* HET SCHERPSTE GEVOLG van de dubbele sleutel: de matrix meldde
       `0 NIET_AFGEROND` terwijl ZESTIEN blokken dat letterlijk als eerste
       sleutel droegen. Een nul die geen nul is, is erger dan een hoog getal:
       zij sluit het gesprek af. */
    const bron = readFileSync(BRON, 'utf8');
    const geschreven = (bron.match(/(?:^|[,{]|\n)\s*status:\s*STATUS\.NIET_AFGEROND/g) || []).length;
    const ingelezen = REQUIREMENTS.filter((r) => r.status === STATUS.NIET_AFGEROND).length;
    assert.equal(geschreven, ingelezen,
      `de bron schrijft ${geschreven}× NIET_AFGEROND en de matrix leest er ${ingelezen}. Dat verschil\n`
      + 'betekent dat een tweede sleutel de eerste overschrijft, en dan rapporteert de matrix iets\n'
      + 'anders dan er staat.');
  });
});
