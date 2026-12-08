/* ============================================================================
   ZOEKINTENTIE — toetsen
   ----------------------------------------------------------------------------
   DE BELANGRIJKSTE TOETS STAAT ONDERAAN: 'de intentie verandert geen enkele
   beoordeling'. Zodra die faalt, is de intentielaag van een volgorde een
   oordeel geworden, en dan verkoopt de rapportage wat de bezoeker toevallig
   aanklikte in plaats van wat er is gemeten.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  INTENTIES, intentieVan, rangorde, sorteerNaarIntentie,
  antwoordOpDeVraag, keurIntenties,
} from '../intentie.mjs';
import { REGELS } from '../kansen/regels.mjs';
import { KLASSE } from '../kansen/assen.mjs';
import { INTENTIEVOORKEUR } from '../kwalificatie.mjs';

const kans = (sleutel, klasse, extra = {}) => ({
  sleutel,
  naam: REGELS.find((r) => r.sleutel === sleutel)?.naam || sleutel,
  klasse,
  uitsluitingen: [],
  waarom: null,
  ...extra,
});

/* ========================================================================== */
describe('het register klopt met de rest van de engine', () => {
  test('keurIntenties komt schoon door', () => {
    assert.equal(keurIntenties(), true);
  });

  test('elke genoemde oplossing bestaat in REGELS', () => {
    const bestaand = new Set(REGELS.map((r) => r.sleutel));
    for (const [sleutel, i] of Object.entries(INTENTIES)) {
      for (const s of [...i.kern, ...i.rand]) {
        assert.ok(bestaand.has(s), `${sleutel} → '${s}' bestaat niet`);
      }
    }
  });

  test('elke intentie uit INTENTIEVOORKEUR is hier bekend', () => {
    /* De vragenlijst en de rapportage moeten dezelfde intenties kennen,
       anders stelt het formulier vragen voor een intentie waar de rapportage
       niets mee doet. */
    for (const sleutel of Object.keys(INTENTIEVOORKEUR)) {
      assert.ok(INTENTIES[sleutel], `'${sleutel}' kent de rapportage niet`);
    }
  });

  test('elke intentie draagt een aanhef die in een zin past', () => {
    for (const [sleutel, i] of Object.entries(INTENTIES)) {
      assert.match(i.aanhef, /^een /, `'${sleutel}' heeft geen bruikbare aanhef`);
      assert.ok(i.vraag.length > 10, `'${sleutel}' heeft geen vraag`);
    }
  });

  test('een onbekende intentie is geen fout maar ook geen intentie', () => {
    for (const rommel of ['verzonnen', '', null, undefined, 42, {}]) {
      assert.equal(intentieVan(rommel), null, `${JSON.stringify(rommel)} werd geaccepteerd`);
    }
  });
});

/* ========================================================================== */
describe('de intentie verandert de volgorde', () => {
  test('de kernoplossing komt vooraan binnen zijn klasse', () => {
    const kansen = [
      kans('zon', KLASSE.CONCREET),
      kans('batterij', KLASSE.CONCREET),
      kans('laden', KLASSE.CONCREET),
    ];
    const uit = sorteerNaarIntentie(kansen, 'laadpleinanalyse');
    assert.equal(uit[0].sleutel, 'laden');
  });

  test('de rand komt na de kern en voor de rest', () => {
    const rang = rangorde('laadpleinanalyse');
    assert.equal(rang('laden'), 0);
    assert.equal(rang('peakshaving'), 1);
    assert.equal(rang('warmtepomp'), 2);
  });

  test('zonder intentie verandert er niets aan de volgorde', () => {
    const kansen = [kans('zon', KLASSE.CONCREET), kans('laden', KLASSE.CONCREET)];
    assert.deepEqual(sorteerNaarIntentie(kansen, null), kansen);
    assert.deepEqual(sorteerNaarIntentie(kansen, 'onbekend'), kansen);
  });

  test('DE KERNREGEL: een kernoplossing schuift NIET voor een hogere klasse', () => {
    /* Komt iemand voor laden terwijl laden hier niet speelt en zon wel, dan
       blijft zon bovenaan. De intentie sorteert BINNEN een klasse en niet
       eroverheen — anders zet de rapportage voorop wat de bezoeker toevallig
       aanklikte in plaats van wat er is gemeten. */
    const kansen = [
      kans('zon', KLASSE.CONCREET),
      kans('laden', KLASSE.AFHANKELIJK),
    ];
    const uit = sorteerNaarIntentie(kansen, 'laadpleinanalyse');
    assert.equal(uit[0].sleutel, 'zon', 'laden drong voor een concrete kans');
  });
});

/* ========================================================================== */
describe('het antwoord op de vraag waarmee iemand binnenkwam', () => {
  test('speelt de oplossing hier, dan staat dat er', () => {
    const b = antwoordOpDeVraag([kans('zon', KLASSE.CONCREET)], 'zonpotentieel');
    assert.match(b.kop, /speelt hier/);
    assert.match(b.tekst, /zonnepanelen/i);
  });

  test('speelt zij NIET, dan staat dat er ook — met de reden', () => {
    const b = antwoordOpDeVraag([
      kans('laden', KLASSE.NIET_RELEVANT, {
        uitsluitingen: [{ waarom: 'er is hier geen eigen terrein' }],
      }),
      kans('zon', KLASSE.CONCREET),
    ], 'laadpleinanalyse');
    assert.match(b.kop, /niet uw eerste stap/);
    assert.match(b.tekst, /geen eigen terrein/);
    assert.match(b.tekst, /zonnepanelen/i, 'er wordt niet gewezen op wat wél speelt');
  });

  test('het nee-antwoord zegt waarom wij het erbij zetten', () => {
    const b = antwoordOpDeVraag([kans('laden', KLASSE.ONVOLDOENDE)], 'laadpleinanalyse');
    assert.match(b.tekst, /altijd ja zegt, is geen advies/);
  });

  test('is de oplossing helemaal niet beoordeeld, dan zwijgen wij er niet over', () => {
    const b = antwoordOpDeVraag([kans('zon', KLASSE.CONCREET)], 'laadpleinanalyse');
    assert.match(b.kop, /U kwam voor/);
    assert.match(b.tekst, /niet beoordeeld/);
  });

  test('zonder intentie is er geen antwoordblok', () => {
    assert.equal(antwoordOpDeVraag([kans('zon', KLASSE.CONCREET)], null), null);
    assert.equal(antwoordOpDeVraag([], 'zonpotentieel'), null);
  });

  test('geen enkele tekst eindigt zonder leesteken of begint klein', () => {
    for (const sleutel of Object.keys(INTENTIES)) {
      for (const kansen of [
        [kans(INTENTIES[sleutel].kern[0], KLASSE.CONCREET)],
        [kans(INTENTIES[sleutel].kern[0], KLASSE.NIET_RELEVANT)],
        [kans('warmtepomp', KLASSE.CONCREET)],
      ]) {
        const b = antwoordOpDeVraag(kansen, sleutel);
        if (!b) continue;
        assert.match(b.tekst, /[.!?]$/, `${sleutel}: '${b.tekst.slice(-40)}'`);
        assert.match(b.tekst, /^[A-ZÀ-Þ]/, `${sleutel} begint met een kleine letter`);
        assert.ok(!/\bundefined\b|\bnull\b|\[object/.test(b.tekst),
          `${sleutel} draagt een onopgeloste waarde`);
      }
    }
  });
});

/* ========================================================================== */
describe('de intentie verandert geen enkele beoordeling', () => {
  test('dezelfde kansen, elke intentie: alle klassen blijven gelijk', () => {
    /* DE TOETS DIE ER HET MEEST TOE DOET. `sorteerNaarIntentie` mag schuiven
       en verder niets: geen klasse, geen bewijs, geen uitsluiting, en geen
       kans erbij of eraf. */
    const kansen = REGELS.map((r, i) => kans(
      r.sleutel,
      [KLASSE.CONCREET, KLASSE.KANSRIJK, KLASSE.AFHANKELIJK, KLASSE.NIET_RELEVANT][i % 4],
    ));
    const was = new Map(kansen.map((k) => [k.sleutel, k.klasse]));

    for (const sleutel of [...Object.keys(INTENTIES), null, 'onbekend']) {
      const uit = sorteerNaarIntentie(kansen, sleutel);
      assert.equal(uit.length, kansen.length, `${sleutel} veranderde het aantal kansen`);
      for (const k of uit) {
        assert.equal(k.klasse, was.get(k.sleutel), `${sleutel} veranderde de klasse van ${k.sleutel}`);
      }
      assert.deepEqual(
        [...uit].map((k) => k.sleutel).sort(),
        [...kansen].map((k) => k.sleutel).sort(),
        `${sleutel} liet een kans weg of voegde er een toe`,
      );
    }
  });

  test('de oorspronkelijke lijst wordt niet gewijzigd', () => {
    const kansen = [kans('zon', KLASSE.CONCREET), kans('laden', KLASSE.CONCREET)];
    const kopie = kansen.map((k) => k.sleutel);
    sorteerNaarIntentie(kansen, 'laadpleinanalyse');
    assert.deepEqual(kansen.map((k) => k.sleutel), kopie);
  });
});
