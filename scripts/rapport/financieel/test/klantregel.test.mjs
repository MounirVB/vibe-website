/* ============================================================================
   DE SCHEIDING ALS DATASTRUCTUUR — TOETSEN
   ----------------------------------------------------------------------------
   node --test "scripts/rapport/financieel/test/*.test.mjs"

   WAT HIER BEWEZEN MOET WORDEN is niet dat de code netjes weigert, maar dat de
   STRUCTUUR het verkeerde onmogelijk maakt. Daarom staan er drie soorten
   toetsen in dit bestand:

     1. bouwen weigert        — een onbekend veld bestaat niet
     2. achteraf aanhangen mislukt — het resultaat is diep bevroren
     3. opschrijven mislukt   — een interne opbouw heeft geen serialisatie

   En één toets die de GRENS meet: een spread-kopie van een interne opbouw is
   wel te serialiseren. Dat staat erin omdat het waar is, en omdat het de reden
   is dat `lekpoort.mjs` ernaast bestaat.

   ALLE PRIJZEN HIERONDER ZIJN VERZONNEN.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { inspect } from 'node:util';

import { PRIJSSTATUS, HERKOMSTKLASSE } from '../../contracten.mjs';
import {
  laadPrijzen, valideerRegister, internePosten, berekenIntern,
  MARKERING_VERTROUWELIJK,
} from '../../financieel.mjs';
import {
  maakKlantregel, maakInterneOpbouw, interneSamenvatting, isInterneOpbouw,
  KLANTVELDEN, STAPVELDEN, GOEDKEURINGSVELDEN_KLANT,
} from '../klantregel.mjs';
import { toetsLek } from '../lekpoort.mjs';

const ECHT = laadPrijzen();
const INTERN = internePosten(ECHT);

/* Een VERZONNEN goedkeuring; er is in deze sessie niets vastgesteld. */
const GOEDKEURING = {
  versie: 'test-1',
  staat: PRIJSSTATUS.GOEDGEKEURD,
  bruikbaar: true,
  waarom: 'vastgesteld in een toets',
  goedgekeurd_door: 'proefdirectie (SYNTHETISCH)',
  vastgesteld_op: '2026-01-01',
  geldig_tot: null,
};

/** Een geldige, toonbare klantregel met een VERZONNEN bedrag. */
const toonbaar = (over = {}) => ({
  toonbaar: true,
  status: PRIJSSTATUS.GOEDGEKEURD,
  prijsversie: 'test-1',
  goedkeuring: GOEDKEURING,
  herkomst: HERKOMSTKLASSE.BEREKEND,
  eenheid: 'euro',
  bedrag: 100000,
  ...over,
});

/** Een geldige weigering. */
const weigering = (over = {}) => ({
  toonbaar: false,
  status: PRIJSSTATUS.ONTBREEKT,
  prijsversie: 'test-1',
  waarom: 'voor deze post is geen prijs vastgesteld',
  ...over,
});

/* ====================================================================== 1 */
describe('de witte lijst laat alleen door wat erop staat', () => {
  test('een geldige klantregel komt erdoor', () => {
    const r = maakKlantregel(toonbaar(), { register: ECHT });
    assert.equal(r.bedrag, 100000);
    assert.equal(r.prijsversie, 'test-1');
  });

  test('een onbekend veld bestaat niet', () => {
    assert.throws(
      () => maakKlantregel(toonbaar({ opmerking: 'even snel' }), { register: ECHT }),
      /staat niet op de witte lijst/
    );
  });

  test('en de melding noemt de toegestane velden, zodat de fout te herstellen is', () => {
    try {
      maakKlantregel(toonbaar({ opmerking: 'x' }), { register: ECHT });
      assert.fail('kwam erdoor');
    } catch (e) {
      assert.ok(e.message.includes("'opmerking'"), 'de onschuldige veldnaam wordt niet genoemd');
      assert.ok(e.message.includes('toonbaar'), 'de witte lijst staat niet in de melding');
    }
  });

  test('een onbekend veld dat ZELF een lek is, wordt niet in de melding herhaald', () => {
    /* Een foutmelding die de interne veldnaam voluit noemt, publiceert hem in
       het bouwlogboek. Deze repository is publiek. */
    for (const naam of ['kostprijs', 'brutomarge_pct', INTERN[0]]) {
      try {
        maakKlantregel(toonbaar({ [naam]: 1 }), { register: ECHT });
        assert.fail(`${naam} kwam erdoor`);
      } catch (e) {
        assert.match(e.message, /witte lijst|interne of synthetische gegevens/);
        assert.ok(!e.message.includes(naam), `de melding noemt '${naam}' voluit`);
        assert.match(e.message, /geredigeerd/);
      }
    }
  });

  test('KLANTVELDEN is bevroren, zodat niemand hem onderweg uitbreidt', () => {
    assert.ok(Object.isFrozen(KLANTVELDEN));
    assert.ok(Object.isFrozen(STAPVELDEN));
    assert.ok(Object.isFrozen(GOEDKEURINGSVELDEN_KLANT));
  });

  test('de witte lijst bevat geen enkel veld dat naar de inkoopkant wijst', () => {
    for (const veld of KLANTVELDEN) {
      assert.equal(toetsLek({ json: JSON.stringify({ [veld]: 1 }) }).ok, true, `${veld} staat op de witte lijst én is een lek`);
    }
  });
});

/* ====================================================================== 2 */
describe('elke klantregel draagt zijn prijsversie', () => {
  test('een toonbaar bedrag zonder prijsversie bestaat niet', () => {
    const zonder = toonbaar();
    delete zonder.prijsversie;
    assert.throws(() => maakKlantregel(zonder, { register: ECHT }), /'prijsversie' ontbreekt/);
  });

  test('ook een WEIGERING draagt zijn prijsversie', () => {
    /* Zonder dat veld is niet te zien welke lijst niet toereikend was. */
    const zonder = weigering();
    delete zonder.prijsversie;
    assert.throws(() => maakKlantregel(zonder, { register: ECHT }), /'prijsversie' ontbreekt/);
  });

  test('een lege prijsversie is geen prijsversie', () => {
    assert.throws(() => maakKlantregel(toonbaar({ prijsversie: '  ' }), { register: ECHT }), /'prijsversie' ontbreekt/);
  });

  test('een toonbaar bedrag draagt wie de versie heeft vastgesteld en wanneer', () => {
    const zonder = toonbaar();
    delete zonder.goedkeuring;
    assert.throws(() => maakKlantregel(zonder, { register: ECHT }), /'goedkeuring'/);

    assert.throws(
      () => maakKlantregel(toonbaar({ goedkeuring: { ...GOEDKEURING, goedgekeurd_door: '' } }), { register: ECHT }),
      /goedkeuring zonder naam is geen goedkeuring/
    );
    assert.throws(
      () => maakKlantregel(toonbaar({ goedkeuring: { ...GOEDKEURING, vastgesteld_op: '' } }), { register: ECHT }),
      /wanneer de prijsversie is vastgesteld/
    );
  });

  test('een goedkeuring met een onbekend veld komt er niet in', () => {
    assert.throws(
      () => maakKlantregel(toonbaar({ goedkeuring: { ...GOEDKEURING, notitie: 'x' } }), { register: ECHT }),
      /staat niet op de witte lijst/
    );
  });
});

/* ====================================================================== 3 */
describe('alleen GOEDGEKEURD laat een bedrag naar een klantdocument', () => {
  for (const status of [PRIJSSTATUS.CONCEPT, PRIJSSTATUS.VERLOPEN, PRIJSSTATUS.ONTBREEKT]) {
    test(`status ${status} mag geen bedrag dragen`, () => {
      assert.throws(
        () => maakKlantregel(toonbaar({ status }), { register: ECHT }),
        /mag geen bedrag naar een klantdocument laten/
      );
    });
  }

  test('status SYNTHETISCH mag het alleen met een expliciete testcontext', () => {
    assert.throws(
      () => maakKlantregel(toonbaar({ status: PRIJSSTATUS.SYNTHETISCH }), { register: ECHT }),
      /uitsluitend met testcontext: true/
    );
    assert.doesNotThrow(
      () => maakKlantregel(toonbaar({ status: PRIJSSTATUS.SYNTHETISCH }), { register: ECHT, testcontext: true })
    );
  });
});

/* ====================================================================== 4 */
describe('een weigering draagt geen bedrag en een bedrag geen halve vorm', () => {
  for (const veld of ['bedrag', 'onder', 'boven']) {
    test(`toonbaar false met '${veld}' erin bestaat niet`, () => {
      assert.throws(() => maakKlantregel(weigering({ [veld]: 0 }), { register: ECHT }), /draagt geen bedrag/);
      assert.throws(() => maakKlantregel(weigering({ [veld]: null }), { register: ECHT }), /draagt geen bedrag/);
    });
  }

  test('een weigering zonder reden is een gat', () => {
    const zonder = weigering();
    delete zonder.waarom;
    assert.throws(() => maakKlantregel(zonder, { register: ECHT }), /zonder 'waarom'/);
  });

  test('toonbaar true zonder bedrag en zonder band', () => {
    const zonder = toonbaar();
    delete zonder.bedrag;
    assert.throws(() => maakKlantregel(zonder, { register: ECHT }), /geen bedrag en geen bandbreedte/);
  });

  test('bedrag EN band samen', () => {
    assert.throws(
      () => maakKlantregel(toonbaar({ onder: 90000, boven: 110000 }), { register: ECHT }),
      /zowel een bedrag als een bandbreedte/
    );
  });

  test('een band met maar één grens', () => {
    const half = toonbaar({ onder: 90000 });
    delete half.bedrag;
    assert.throws(() => maakKlantregel(half, { register: ECHT }), /maar één grens/);
  });

  test('een band waarvan de bovengrens onder de ondergrens ligt', () => {
    const r = toonbaar({ onder: 110000, boven: 90000 });
    delete r.bedrag;
    assert.throws(() => maakKlantregel(r, { register: ECHT }), /bovengrens ligt onder de ondergrens/);
  });

  test('een bedrag dat geen getal is', () => {
    for (const rommel of ['100000', null, NaN, Infinity]) {
      assert.throws(() => maakKlantregel(toonbaar({ bedrag: rommel }), { register: ECHT }), /geen bruikbaar getal|draagt geen bedrag/);
    }
  });

  test('toonbaar dat geen boolean is', () => {
    assert.throws(() => maakKlantregel(toonbaar({ toonbaar: 'ja' }), { register: ECHT }), /moet true of false zijn/);
  });

  test('een herkomst die niet in HERKOMSTKLASSE staat', () => {
    assert.throws(() => maakKlantregel(toonbaar({ herkomst: 'VERZONNEN' }), { register: ECHT }), /HERKOMSTKLASSE/);
  });
});

/* ====================================================================== 5 */
describe('de rekenstappen zijn de plek waar een interne stap meelift', () => {
  test('een stap met een onbekend veld komt er niet in', () => {
    assert.throws(
      () => maakKlantregel(toonbaar({ stappen: [{ wat: 'Zonnestroom', waarde: 1, eenheid: 'euro', inkoop: 420 }] }), { register: ECHT }),
      /stappen\[0\]/
    );
  });

  test('een stap waarvan de BRON een interne prijspost noemt', () => {
    /* De witte lijst laat `bron` toe — dat moet ook. Maar wat ERIN staat, is
       een tweede vraag, en daarvoor draait `controleerLek()` als laatste stap. */
    assert.throws(
      () => maakKlantregel(toonbaar({ stappen: [{ wat: 'Zonnestroom', bron: `berekend uit ${INTERN[0]}` }] }), { register: ECHT }),
      /interne of synthetische gegevens/
    );
  });

  test('en die melding herhaalt de sleutel niet', () => {
    try {
      maakKlantregel(toonbaar({ stappen: [{ wat: 'x', bron: `uit ${INTERN[0]}` }] }), { register: ECHT });
      assert.fail('kwam erdoor');
    } catch (e) {
      assert.ok(!e.message.includes(INTERN[0]), 'de melding noemt de sleutel voluit');
    }
  });

  test('een nette stap komt er wel in', () => {
    const r = maakKlantregel(toonbaar({
      stappen: [{ wat: 'Zonnestroom, 100 kWp', waarde: 100000, eenheid: 'euro', getal: '€ 100.000', bron: 'eigen berekening van Vibe Energy', nadruk: true }],
    }), { register: ECHT });
    assert.equal(r.stappen.length, 1);
  });

  test('stappen die geen lijst zijn', () => {
    assert.throws(() => maakKlantregel(toonbaar({ stappen: { wat: 'x' } }), { register: ECHT }), /geen lijst/);
  });
});

/* ====================================================================== 6 */
describe('het resultaat is diep bevroren', () => {
  test('een kostprijs er achteraf aan hangen mislukt', () => {
    const r = maakKlantregel(toonbaar(), { register: ECHT });
    assert.throws(() => { r.kostprijs = 77777; }, TypeError);
    assert.equal('kostprijs' in r, false);
  });

  test('een bedrag achteraf wijzigen mislukt', () => {
    const r = maakKlantregel(toonbaar(), { register: ECHT });
    assert.throws(() => { r.bedrag = 1; }, TypeError);
    assert.equal(r.bedrag, 100000);
  });

  test('ook een stap diep in de regel is bevroren', () => {
    const r = maakKlantregel(toonbaar({ stappen: [{ wat: 'x', waarde: 1 }] }), { register: ECHT });
    assert.ok(Object.isFrozen(r.stappen));
    assert.ok(Object.isFrozen(r.stappen[0]));
    assert.throws(() => { r.stappen[0].bron = `uit ${INTERN[0]}`; }, TypeError);
    assert.throws(() => { r.stappen.push({ wat: 'marge' }); }, TypeError);
  });

  test('de goedkeuring is ook bevroren', () => {
    const r = maakKlantregel(toonbaar(), { register: ECHT });
    assert.throws(() => { r.goedkeuring.goedgekeurd_door = 'iemand anders'; }, TypeError);
  });
});

/* ====================================================================== 7 */
describe('een interne opbouw is niet op te schrijven', () => {
  test('JSON.stringify() gooit', () => {
    const o = maakInterneOpbouw({ kostprijs: 77777, brutomarge: 0.23 });
    assert.throws(() => JSON.stringify(o), /niet te serialiseren/);
  });

  test('ook wanneer hij ergens diep in een document hangt', () => {
    /* DIT IS DE HELE BEDOELING. Een rapportobject waarin per ongeluk een
       interne opbouw is blijven hangen, is geen bestand te maken. */
    const document = { modules: [{ sleutel: 'financieel', blokken: [{ intern: maakInterneOpbouw({ kostprijs: 77777 }) }] }] };
    assert.throws(() => JSON.stringify(document), /niet te serialiseren/);
  });

  test('toString() geeft geen bedragen', () => {
    const o = maakInterneOpbouw({ kostprijs: 77777 });
    assert.equal(`${o}`, '[INTERNE OPBOUW — GEREDIGEERD]');
    assert.ok(!`${o}`.includes('77777'));
  });

  test('de inspectie van Node geeft geen bedragen', () => {
    /* De directiebrief noemt de LOGREGEL expliciet. `console.log(o)` gaat
       langs `util.inspect`, en die is hier overschreven. */
    const o = maakInterneOpbouw({ kostprijs: 77777, uurtarief_intern: 65 });
    const gezien = inspect(o);
    assert.equal(gezien, '[INTERNE OPBOUW — GEREDIGEERD]');
    assert.ok(!gezien.includes('77777'));
    assert.ok(!gezien.includes('65'));
  });

  test('de markering staat vast en is niet weg te halen', () => {
    const o = maakInterneOpbouw({ kostprijs: 1 });
    assert.equal(o.vertrouwelijk, true);
    assert.equal(o.markering, MARKERING_VERTROUWELIJK);
    assert.throws(() => { delete o.vertrouwelijk; }, TypeError);
    assert.throws(() => { o.markering = 'niets aan de hand'; }, TypeError);
  });

  test('interneSamenvatting() noemt de velden en niet de bedragen', () => {
    const s = interneSamenvatting(maakInterneOpbouw({ kostprijs: 77777, brutomarge: 0.23 }));
    assert.deepEqual(s.velden, ['brutomarge', 'kostprijs']);
    assert.equal(s.bedragen, 'GEREDIGEERD');
    assert.ok(!JSON.stringify(s).includes('77777'));
  });

  test('isInterneOpbouw() herkent hem zonder hem te serialiseren', () => {
    assert.equal(isInterneOpbouw(maakInterneOpbouw({ kostprijs: 1 })), true);
    assert.equal(isInterneOpbouw({ vertrouwelijk: true }), false);
    assert.equal(isInterneOpbouw(null), false);
    assert.equal(isInterneOpbouw(maakKlantregel(toonbaar(), { register: ECHT })), false);
  });
});

/* ====================================================================== 8
   DE GEMETEN GRENZEN, en het contrast waarom deze laag erbij moet. */
describe('de gemeten grenzen van deze laag', () => {
  test('het resultaat van berekenIntern() IS wel te serialiseren', () => {
    /* GEMETEN CONTRAST. `berekenIntern()` zet zijn markering met
       `enumerable: true`, dus `JSON.stringify()` lukt en levert de interne
       kant op. De enige bescherming daar is DAT IEMAND `controleerLek()`
       draait — en gemeten in deze sessie doet buiten financieel.mjs en zijn
       eigen toets niets in de repository dat. Daarom bestaat
       `maakInterneOpbouw()`, en daarom bestaat de lekpoort. */
    const reg = synthetischRegister();
    const intern = berekenIntern({ pv: { kwp: 100 } }, { register: reg, op: '2026-11-30', testcontext: true });
    const tekst = JSON.stringify(intern);
    assert.equal(typeof tekst, 'string');
    assert.ok(tekst.includes('vertrouwelijk'));
    /* En de lekpoort vindt hem daar wel. */
    assert.equal(toetsLek({ json: tekst }).ok, false);
  });

  test('een spread-kopie van een interne opbouw verliest de bescherming', () => {
    /* Dit is waar, het staat erin, en het is de reden dat de lekpoort ernaast
       bestaat in plaats van erin opgaat. */
    const o = maakInterneOpbouw({ kostprijs: 77777 });
    const kopie = { ...o };
    assert.equal(typeof JSON.stringify(kopie), 'string');
    /* De poort pakt hem alsnog, op de markering. */
    assert.equal(toetsLek({ json: JSON.stringify(kopie) }).ok, false);
  });

  test('een interne opbouw zonder markeerbare velden en zonder naam komt nergens langs', () => {
    /* De eerlijke grens: een kaal getal in een kopie zonder markering is niet
       te onderscheiden van een gewoon getal. Zie de koptekst van de lekpoort. */
    assert.equal(toetsLek({ json: JSON.stringify({ x: 77777 }) }).ok, true);
  });
});

/* ========================================================== hulpstukken ==== */

/* VERZONNEN PRIJZEN. */
function synthetischRegister() {
  const waarden = { pv_investering_per_kwp: 1000, pv_inkoop_per_kwp: 777.77 };
  const posten = ECHT.posten.map((p) => {
    if (!(p.sleutel in waarden)) return p;
    return {
      ...p, status: PRIJSSTATUS.SYNTHETISCH, versie: 'synthetisch-1',
      geldig_van: '2026-01-01', geldig_tot: null,
      waarde: waarden[p.sleutel], goedgekeurd_door: null,
    };
  });
  return valideerRegister({ ...ECHT, versie: 'test-synthetisch', posten }, 'synthetisch testregister');
}
