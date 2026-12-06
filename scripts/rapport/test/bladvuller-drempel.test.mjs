/* ============================================================================
   TOETS — DE SNIPPERDREMPEL VAN DE BLADVULLER, ALS EIGENSCHAP
   ----------------------------------------------------------------------------
     node --test scripts/rapport/test/bladvuller-drempel.test.mjs

   WAAROM DEZE BUNDEL BESTAAT. De RPT-02-grond schreef dat de snipperdrempel
   "geen knop" was: over de hele reeks 70 tot 0 mm bleef de voorbeeldenset op
   205 of 206 bladen staan. Die meting is gedaan op de inhoud van vóór de
   §8-ronde. Op de inhoud van NA die ronde zakt de set bij 50 en 45 mm naar 186
   bladen en komt er één document extra binnen zijn band. De drempel is dus wel
   een knop, en zij staat sindsdien op 50.

   WAT HIER NIET WORDT GETOETST: het getal 50. Een haak op dat getal zou de
   volgende ronde tegenhouden die de drempel opnieuw moet verzetten zodra de
   inhoud verandert — en dat is precies de val waarop elf toetsen in deze
   repository de reparatie hebben tegengehouden die zij moesten bewaken.

   WAT WEL WORDT GETOETST, en het zijn drie eigenschappen van de vuller:

     1. EEN LAGERE DREMPEL MAAKT EEN DOCUMENT NOOIT LANGER. Dat is de hele
        belofte van breken: wie een gat vult, voegt geen blad toe. Een vuller
        die bij een lagere drempel méér bladen oplevert, kost twee keer — een
        extra blad én een gesplitste module.
     2. ER LANDT ALTIJD MINSTENS DE DREMPEL AAN INHOUD. Dat is wat de drempel
        BETEKENT: zij staat op de ruimte NA de modulekop, dus een gebroken deel
        draagt minstens dat aantal millimeter en is geen snipper.
     3. DE DREMPEL IS BINDEND. Zet haar hoog genoeg en de vuller breekt niet
        meer; zet haar op nul en hij breekt waar hij kan. Levert dat dezelfde
        indeling op, dan doet de drempel niets en meet deze bundel niets.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { bladenVoor, BLADVULLER_BUDGET_MM } from '../render.mjs';

/* Een modulelijst met gemeten hoogtes, zo gevormd dat er gaten vallen: een
   module van 150 mm op een blad van 239 laat 89 mm open, en de module erna is
   groter dan dat gat maar splitsbaar. */
function opstelling() {
  const modules = [
    {
      sleutel: 'a', naam: 'A', status: 'GEREED',
      blokken: [{ soort: 'voorbehoud', tekst: 'a' }],
    },
    {
      sleutel: 'b', naam: 'B', status: 'GEREED',
      blokken: [{
        soort: 'tabel', kop: 'B', kolommen: ['x', 'y'],
        rijen: Array.from({ length: 12 }, (_, i) => [`rij ${i}`, `waarde ${i}`]),
      }],
    },
    {
      sleutel: 'c', naam: 'C', status: 'GEREED',
      blokken: [{
        soort: 'stappen',
        stappen: Array.from({ length: 8 }, (_, i) => ({ wie: 'u', wat: `stap ${i}`, waarom: 'omdat' })),
      }],
    },
  ];
  /* De gemeten tabel: modulehoogte, blokhoogte en itemhoogte per rij. Zonder de
     itemhoogtes valt `splitsBlok()` terug op een schatting, en dan meet deze
     bundel de schatting in plaats van de vuller. */
  const gemeten = { a: 150, 'a#0': 137, b: 213, 'b#0': 200, c: 173, 'c#0': 160 };
  for (let i = 0; i < 12; i += 1) gemeten[`b#0@${i}`] = 200 / 12;
  for (let i = 0; i < 8; i += 1) gemeten[`c#0@${i}`] = 160 / 8;
  return { modules, gemeten };
}

/** De bezetting per blad, uit de plaatsingen die de vuller zelf teruggeeft. */
function bezetting(bladen, voorschot) {
  return bladen.map((groep, i) => (i === 0 ? voorschot : 0)
    + groep.reduce((n, x) => n + (Number(x.hoogteMm) || 0), 0));
}

describe('de snipperdrempel van de bladvuller', () => {
  test('de drempel is bindend: hoog en laag geven een ANDERE indeling', () => {
    /* Zonder dit zou de rest van deze bundel groen staan op een vuller die de
       drempel helemaal niet leest. */
    const { modules, gemeten } = opstelling();
    const los = bladenVoor(modules, 50, gemeten, { gatDrempelMm: 0 });
    const strak = bladenVoor(modules, 50, gemeten, { gatDrempelMm: BLADVULLER_BUDGET_MM });
    assert.notDeepEqual(
      los.map((g) => g.map((x) => `${x.module.sleutel}:${Array.isArray(x.blokken) ? x.blokken.length : 'heel'}`)),
      strak.map((g) => g.map((x) => `${x.module.sleutel}:${Array.isArray(x.blokken) ? x.blokken.length : 'heel'}`)),
      'de indeling verandert niet tussen drempel 0 en het hele bladbudget; dan leest de vuller de drempel niet',
    );
  });

  test('een lagere drempel maakt het document nooit LANGER', () => {
    const { modules, gemeten } = opstelling();
    let vorige = null;
    for (const drempel of [BLADVULLER_BUDGET_MM, 120, 90, 70, 50, 40, 30, 20, 10, 0]) {
      const n = bladenVoor(modules, 50, gemeten, { gatDrempelMm: drempel }).length;
      if (vorige !== null) {
        assert.ok(n <= vorige,
          `drempel ${drempel} levert ${n} bladen op en de hogere drempel ervoor ${vorige}; `
          + 'een lagere drempel hoort nooit een blad toe te voegen');
      }
      vorige = n;
    }
  });

  test('een gebroken deel draagt minstens de drempel aan inhoud', () => {
    /* DIT IS WAT DE DREMPEL BETEKENT. Zij staat op de ruimte NA de modulekop,
       dus elk VERVOLGloos eerste deel van een gebroken module draagt minstens
       dat aantal millimeter. Een deel daaronder is de snipper die de drempel
       moet weren. */
    const { modules, gemeten } = opstelling();
    for (const drempel of [70, 50, 30]) {
      const bladen = bladenVoor(modules, 50, gemeten, { gatDrempelMm: drempel });
      for (const groep of bladen) {
        for (const x of groep) {
          if (!Array.isArray(x.blokken)) continue;   // een hele module, geen deel
          if (groep.length === 1) continue;          // een deel op een eigen blad vult geen gat
          const kop = 12;
          assert.ok(x.hoogteMm - kop >= drempel - 1,
            `drempel ${drempel}: een deel van '${x.module.sleutel}' draagt ${Math.round(x.hoogteMm - kop)} mm `
            + 'inhoud en vult daarmee een gat met minder dan de drempel');
        }
      }
    }
  });

  test('geen blad overschrijdt het bladbudget, bij welke drempel ook', () => {
    /* De faalmodus van deze vuller is een blad dat overloopt: dan krijgt de PDF
       een pagina zonder voetregel en klopt de bladnummering niet meer. Dat mag
       bij geen enkele drempel gebeuren. */
    const { modules, gemeten } = opstelling();
    for (const drempel of [BLADVULLER_BUDGET_MM, 70, 50, 30, 0]) {
      const bladen = bladenVoor(modules, 50, gemeten, { gatDrempelMm: drempel });
      for (const [i, bezet] of bezetting(bladen, 50).entries()) {
        assert.ok(bezet <= BLADVULLER_BUDGET_MM + 0.5,
          `drempel ${drempel}: blad ${i + 1} is ${Math.round(bezet)} mm en het budget is ${BLADVULLER_BUDGET_MM}`);
      }
    }
  });

  test('zonder opgave rekent de vuller met zijn eigen drempel', () => {
    /* De parameter is er voor de MEETPAS en niet om de vuller elders anders te
       laten rekenen. Zonder opgaaf hoort de uitkomst gelijk te zijn aan de
       uitkomst met de waarde die in de module staat — anders zou een aanroeper
       die niets opgeeft een andere indeling krijgen dan het document. */
    const { modules, gemeten } = opstelling();
    const zonder = bladenVoor(modules, 50, gemeten);
    const met = bladenVoor(modules, 50, gemeten, {});
    assert.equal(zonder.length, met.length);
  });
});
