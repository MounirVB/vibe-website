/* ============================================================================
   POORT — ELKE OPZOEKTABEL DIE ALS WITTE LIJST DIENT, HEEFT GEEN PROTOTYPE
   ----------------------------------------------------------------------------
   DE FOUT, EN WAAROM ZIJ TWEE KEER IS GEVONDEN.

   Op 3 december 2026 vonden twee onafhankelijke reviewers los van elkaar
   hetzelfde: `TABEL[sleutel] ? … : …` op een gewoon objectliteraal laat de
   PROTOTYPEKETEN meedoen.

       VASTGOEDTYPEN['appartement']  → undefined  (terecht geweigerd)
       VASTGOEDTYPEN['constructor']  → een FUNCTIE → waarheidswaar → TOEGELATEN
       VASTGOEDTYPEN['__proto__']    → een OBJECT  → waarheidswaar → TOEGELATEN

   Gemeten gevolg, vanaf de PUBLIEKE aanvraagroute en zonder sleutel:
   `valideer({vastgoedtype:'constructor'})` gaf `ok:true`, en
   `bepaalToerekening()` kwam daarmee uit op `magToerekenen:true, aan:'pand'`
   voor een pand met 69 verblijfsobjecten — het dak van een complex toerekenen
   aan één appartement, precies het incident dat `scripts/rapport/engine.mjs`
   als GEMETEN FOUT vastlegt. Security vond langs dezelfde weg
   `BROCHURES['__proto__']`: twee mails de deur uit, één naar een
   aanvallersadres.

   DE REPARATIE ZAT BIJ DE TABELDEFINITIE en niet bij de opzoekingen — er zijn
   meer dan twintig opzoekingen en er komt er morgen een bij.

   EN TOEN BLEEK ÉÉN TABEL OVERGESLAGEN. De Authority-review mat ná die
   reparatie opnieuw, en vond `BUITEN_RECHTEN` als enige rechtentabel met
   `getPrototypeOf === Object.prototype`. Acht prototypesleutels kwamen daar
   door de licentiepoort heen, met `stand: INTERN, ok: true` en nul
   weigeringen. Een reparatie per tabel is dus zelf de zwakke schakel: wie een
   lijst met de hand afloopt, slaat er een over.

   DAAROM DEZE POORT. Hij somt de tabellen op die als witte lijst dienen en
   eist van elke dat hij geen prototype heeft. De lijst is met de hand — dat
   kan niet anders, want of een tabel een witte lijst IS, is een semantische
   vraag — maar hij staat op één plek en de faalboodschap zegt wat er moet
   gebeuren. Komt er een tabel bij die hier niet staat, dan is dat een
   openstaande taak en geen stille PASS.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { witteLijst, uitWitteLijst } from '../witte-lijst.mjs';

/* De tabellen die als witte lijst dienen: er wordt een sleutel uit een VERZOEK
   of uit DATA tegen opgezocht, en het antwoord bepaalt of iets mag. */
const TABELLEN = [
  ['VASTGOEDTYPEN', () => import('../rapport/contracten.mjs').then((m) => m.VASTGOEDTYPEN)],
  ['ROLLEN', () => import('../rapport/contracten.mjs').then((m) => m.ROLLEN)],
  ['RECHTEN', () => import('../rapport/bronnen.mjs').then((m) => m.RECHTEN)],
  ['RAPPORTAGETYPEN', () => import('../seo/classificeer.mjs').then((m) => m.RAPPORTAGETYPEN)],
  ['BUITEN_RECHTEN', () => import('../authority/producten/licentiepoort.mjs').then((m) => m.BUITEN_RECHTEN)],
  ['STATUSLABEL', () => import('../authority/producten/transportmonitor.mjs').then((m) => m.STATUSLABEL)],
  ['REGELINGSTANDLABEL', () => import('../authority/producten/wetgevingsmonitor.mjs').then((m) => m.REGELINGSTANDLABEL)],
];

/* De sleutels die op `Object.prototype` staan en dus "gratis" meekomen. De
   eerste twee zijn de gevaarlijke; de rest staat erbij omdat een poort die
   alleen op `__proto__` controleert, de andere zes doorlaat. */
const PROTOTYPESLEUTELS = [
  '__proto__', 'constructor', 'toString', 'valueOf',
  'hasOwnProperty', 'isPrototypeOf', 'propertyIsEnumerable', 'toLocaleString',
];

describe('de opzoektabellen hebben geen prototypeketen', () => {
  for (const [naam, laad] of TABELLEN) {
    test(`${naam} laat geen prototypesleutel door`, async () => {
      const tabel = await laad();
      assert.ok(tabel, `${naam} is niet meer te importeren; is hij verplaatst of omgenoemd?`);
      assert.equal(
        Object.getPrototypeOf(tabel), null,
        `${naam} heeft een prototype. Wikkel hem in witteLijst() uit scripts/witte-lijst.mjs.\n`
        + `Zonder dat is \`${naam}[sleutel] ? … : …\` waar voor constructor en __proto__, en dan laat\n`
        + 'een witte lijst waarden door die er niet in staan. Dat is op 3 december 2026 twee keer\n'
        + 'gevonden, één keer vanaf de publieke route.',
      );
      for (const s of PROTOTYPESLEUTELS) {
        assert.equal(tabel[s], undefined, `${naam}['${s}'] geeft een waarde terug`);
      }
    });
  }

  test('elke tabel houdt zijn eigen sleutels wél', async () => {
    /* De spiegelfout: een tabel zonder prototype die ook zijn eigen inhoud
       kwijt is, zou elke witte lijst dichtzetten en dat valt op als "alles
       geweigerd". Deze toets zorgt dat de reparatie niets heeft weggegooid. */
    for (const [naam, laad] of TABELLEN) {
      const tabel = await laad();
      assert.ok(Object.keys(tabel).length > 0, `${naam} is leeg; dan weigert hij alles`);
    }
  });
});

describe('witteLijst() gedraagt zich als een gewoon object, behalve op de prototypeketen', () => {
  const T = witteLijst({ a: 1, b: { c: 2 } });

  test('de eigen sleutels blijven leesbaar, opsombaar en serialiseerbaar', () => {
    assert.equal(T.a, 1);
    assert.deepEqual(Object.keys(T), ['a', 'b']);
    assert.deepEqual({ ...T }, { a: 1, b: { c: 2 } });
    assert.equal(JSON.stringify(T), '{"a":1,"b":{"c":2}}');
  });

  test('de prototypesleutels geven undefined', () => {
    for (const s of PROTOTYPESLEUTELS) assert.equal(T[s], undefined);
  });

  test('de tabel is bevroren', () => {
    assert.ok(Object.isFrozen(T), 'een witte lijst die te wijzigen is, is geen witte lijst');
  });

  test('uitWitteLijst() gebruikt Object.hasOwn en niet `in`', () => {
    /* `in` volgt de prototypeketen WEL. Zou deze functie `in` gebruiken, dan
       had zij hetzelfde gat als wat zij dicht — op een gewone tabel. */
    const gewoon = { a: 1 };
    assert.equal(uitWitteLijst(gewoon, 'a'), 'a');
    assert.equal(uitWitteLijst(gewoon, 'constructor'), null,
      'uitWitteLijst() laat een prototypesleutel door; gebruik Object.hasOwn in plaats van `in`');
    assert.equal(uitWitteLijst(gewoon, '__proto__'), null);
  });

  test('uitWitteLijst() weigert wat geen string is', () => {
    for (const v of [null, undefined, 0, 1, true, {}, [], Symbol.iterator]) {
      assert.equal(uitWitteLijst({ a: 1 }, v), null, `${String(v)} is geen sleutel en hoort geweigerd`);
    }
  });
});
