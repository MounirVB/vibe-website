/* ============================================================================
   TOETS · GEBIEDEN/ENTITEITEN — DE OUDERKETEN EN DE OVERLAPWEIGERING
   ----------------------------------------------------------------------------
   De kenmerken in deze toets zijn LETTERLIJK gemeten op 30 november 2026:

     {"einddatum":"2026-12-31T23:59:59Z","id":45,"jaarcode":2026,
      "jrstatcode":"2026GM0202","rubriek":"gemeente",
      "startdatum":"2026-01-01T00:00:00Z","statcode":"GM0202",
      "statnaam":"Arnhem"}

   en op hetzelfde punt in jaargang 2025: WK020216 en BU02021682, beide
   'Malburgen-West'.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { HERKOMST } from '../../bronnen.mjs';
import {
  maakGebied, uitCbsKenmerken, uitRegisterGemeente, uitIbisTerrein,
  ouderVan, ouderketen, relatie, RELATIE, ligtIn, controleerOverlap, ontdubbel,
  provincieUitRegister, kernnaam, LAND_NL,
} from '../entiteiten.mjs';

const ARNHEM_2026 = {
  einddatum: '2026-12-31T23:59:59Z', id: 45, jaarcode: 2026,
  jrstatcode: '2026GM0202', rubriek: 'gemeente',
  startdatum: '2026-01-01T00:00:00Z', statcode: 'GM0202', statnaam: 'Arnhem',
};
const WIJK_2025 = {
  einddatum: '2025-12-31T23:59:59Z', jaarcode: 2025, jrstatcode: '2025WK020216',
  rubriek: 'wijk', startdatum: '2025-01-01T00:00:00Z',
  statcode: 'WK020216', statnaam: 'Malburgen-West',
};
const BUURT_2025 = {
  einddatum: '2025-12-31T23:59:59Z', jaarcode: 2025, jrstatcode: '2025BU02021682',
  rubriek: 'buurt', startdatum: '2025-01-01T00:00:00Z',
  statcode: 'BU02021682', statnaam: 'Malburgen-West',
};

/* De registervorm zoals data/geo/gemeenten.json hem werkelijk draagt. */
const REGISTER = {
  gemeenten: [
    { gemeentecode: '0202', naam: 'Arnhem', naam_officieel: 'Arnhem', provinciecode: 'PV25', provincie: 'Gelderland', aliassen: [], slug: 'arnhem' },
    { gemeentecode: '0373', naam: 'Bergen (NH)', naam_officieel: 'Bergen (NH)', provinciecode: 'PV27', provincie: 'Noord-Holland', aliassen: [], slug: 'bergen-nh' },
  ],
};

describe('entiteiten — bouwen en weigeren', () => {
  test('een gemeente uit de gemeten kenmerken draagt alle velden van het model', () => {
    const u = uitCbsKenmerken(ARNHEM_2026);
    assert.equal(u.ok, true);
    const g = u.gebied;
    assert.equal(g.soort, 'gemeente');
    assert.equal(g.identificatie, 'GM0202');
    assert.equal(g.identificatie_jaargang, '2026GM0202');
    assert.equal(g.naam, 'Arnhem');
    assert.equal(g.jaargang, 2026);
    assert.equal(g.geldigheid.van, '2026-01-01T00:00:00Z');
    assert.equal(g.geldigheid.tot, '2026-12-31T23:59:59Z');
    assert.equal(g.sleutel, 'gemeente:GM0202');
    assert.equal(g.sleutel_jaargang, 'gemeente:GM0202@2026');
    assert.equal(g.herkomst, HERKOMST.VASTGESTELD_FEIT);
  });

  test('de entiteit is bevroren: niemand schrijft er stil een naam in', () => {
    const g = uitCbsKenmerken(ARNHEM_2026).gebied;
    assert.throws(() => { 'use strict'; g.naam = 'Nijmegen'; });
  });

  test('de soort komt uit de CODE en niet uit rubriek', () => {
    /* `rubriek` is alleen op gemeente en provincie gemeten; de statcode op
       alle vier. Bij onenigheid wordt er niet gekozen. */
    const u = uitCbsKenmerken({ ...ARNHEM_2026, rubriek: 'wijk' });
    assert.equal(u.ok, false);
    assert.match(u.waarom, /niet gegokt/);
  });

  test('een gebied zonder naam of zonder identificatie is geen entiteit', () => {
    assert.equal(uitCbsKenmerken({ ...ARNHEM_2026, statnaam: null }).ok, false);
    assert.equal(uitCbsKenmerken({ ...ARNHEM_2026, statcode: null }).ok, false);
    assert.equal(maakGebied({ soort: 'gemeente', identificatie: 'GM0202' }).ok, false);
  });

  test('een identificatie die niet bij de soort hoort, wordt geweigerd', () => {
    const u = maakGebied({ soort: 'gemeente', identificatie: 'WK020216', naam: 'Malburgen-West' });
    assert.equal(u.ok, false);
    assert.match(u.waarom, /wijkcode/);
  });

  test('een jaargang die met de code botst, wordt geweigerd', () => {
    const u = maakGebied({ soort: 'gemeente', identificatie: '2026GM0202', naam: 'Arnhem', jaargang: 2025 });
    assert.equal(u.ok, false);
    assert.match(u.waarom, /jaargang 2026.*2025/);
  });

  test('kernnaam haalt het achtervoegsel weg en laat de rest staan', () => {
    assert.equal(kernnaam('Bergen (NH.)'), 'Bergen');
    assert.equal(kernnaam('Bergen op Zoom'), 'Bergen op Zoom');
    assert.equal(kernnaam("'s-Gravenhage"), "'s-Gravenhage");
  });

  test('het land is vastgelegd en draagt geen gemeten grens', () => {
    assert.equal(LAND_NL.identificatie, 'NL');
    assert.equal(LAND_NL.soort, 'land');
    assert.equal(LAND_NL.herkomst, HERKOMST.AFGELEID);
    assert.match(LAND_NL.extra.waarom_geen_bron, /geen landcollectie/);
  });
});

describe('entiteiten — de registers', () => {
  test('een gemeente uit het eigen register krijgt de provincie als ouder', () => {
    const u = uitRegisterGemeente(REGISTER.gemeenten[0], { jaargang: 2026 });
    assert.equal(u.ok, true);
    assert.equal(u.gebied.identificatie, 'GM0202');
    assert.equal(u.gebied.ouder.soort, 'provincie');
    assert.equal(u.gebied.ouder.identificatie, 'PV25');
  });

  test('de naam uit de Locatieserver mag niet zomaar in een document', () => {
    const u = uitRegisterGemeente(REGISTER.gemeenten[0], {});
    assert.equal(u.gebied.extra.weergave_toegestaan, false);
    assert.match(u.gebied.extra.waarom_geen_weergave, /geen licentieverklaring/);
    const w = uitRegisterGemeente(REGISTER.gemeenten[0], { weergave_toegestaan: true });
    assert.equal(w.gebied.extra.weergave_toegestaan, true);
    assert.equal(w.gebied.extra.waarom_geen_weergave, undefined);
  });

  test('een IBIS-terrein draagt zijn RIN en zijn peiljaar, maar geen jaargang', () => {
    /* GEMETEN: de IBIS-laag mengt peiljaar 2022 (311) en 2024 (3.335). Een
       peiljaar is geen gebiedsindeling en mag niet als jaargang meereizen. */
    const u = uitIbisTerrein({ rin: '812', naam: 'Rijnpark', jaar: 2024, ha_bruto: 64.5605, ha_netto: 59.0089, type: 'B1' }, { gemeentecode: '0202' });
    assert.equal(u.ok, true);
    assert.equal(u.gebied.identificatie, '812');
    assert.equal(u.gebied.jaargang, null);
    assert.equal(u.gebied.extra.peiljaar, 2024);
    assert.equal(u.gebied.ouder.identificatie, 'GM0202');
  });

  test('een terrein zonder RIN heeft geen stabiele identificatie', () => {
    const u = uitIbisTerrein({ naam: 'Naamloos' }, { gemeentecode: '0202' });
    assert.equal(u.ok, false);
    assert.match(u.waarom, /RIN/);
  });
});

describe('entiteiten — de ouderketen', () => {
  const provincieVan = provincieUitRegister(REGISTER);

  test('buurt → wijk → gemeente → provincie → land, op het gemeten geval', () => {
    const buurt = uitCbsKenmerken(BUURT_2025).gebied;
    const k = ouderketen(buurt, { provincieVan });
    assert.equal(k.ok, true);
    assert.deepEqual(k.keten.map((x) => `${x.soort}:${x.identificatie}`), [
      'wijk:WK020216', 'gemeente:GM0202', 'provincie:PV25', 'land:NL',
    ]);
    assert.equal(k.volledig, true);
    assert.deepEqual(k.keten.map((x) => x.wijze), ['uit de code', 'uit de code', 'uit het eigen register', 'vastgelegd']);
    assert.equal(k.keten[2].naam, 'Gelderland', 'de provincienaam komt uit het register');
  });

  test('de wijk van die buurt levert dezelfde gemeente', () => {
    const wijk = uitCbsKenmerken(WIJK_2025).gebied;
    const o = ouderVan(wijk);
    assert.equal(o.ok, true);
    assert.equal(o.ouder.identificatie, 'GM0202');
  });

  test('zonder register stopt de keten bij de gemeente, MET de reden', () => {
    const buurt = uitCbsKenmerken(BUURT_2025).gebied;
    const k = ouderketen(buurt);
    assert.equal(k.volledig, false);
    const laatste = k.keten.at(-1);
    assert.equal(laatste.soort, 'provincie');
    assert.equal(laatste.onbekend, true);
    assert.match(laatste.waarom, /NIET in de gemeentecode/);
    assert.match(laatste.waarom, /provincieVan/);
  });

  test('een gemeente die het register niet kent, levert geen geraden provincie', () => {
    const vreemd = maakGebied({ soort: 'gemeente', identificatie: 'GM1992', naam: 'Voorne aan Zee' }).gebied;
    const o = ouderVan(vreemd, { provincieVan });
    assert.equal(o.ok, false);
    assert.match(o.waarom, /kent geen provincie/);
  });

  test('boven een provincie ligt Nederland en boven Nederland niets', () => {
    const pv = maakGebied({ soort: 'provincie', identificatie: 'PV25', naam: 'Gelderland' }).gebied;
    assert.equal(ouderVan(pv).ouder.identificatie, 'NL');
    assert.equal(ouderVan(LAND_NL).ok, false);
  });

  test('een bedrijventerrein zonder meegegeven gemeente levert geen ouder', () => {
    const t = maakGebied({ soort: 'bedrijventerrein', identificatie: '812', naam: 'Rijnpark' }).gebied;
    const o = ouderVan(t);
    assert.equal(o.ok, false);
    assert.match(o.waarom, /draagt geen gemeentecode/);
  });

  test('een ouder van de verkeerde soort wordt geweigerd', () => {
    const u = maakGebied({
      soort: 'gemeente', identificatie: 'GM0202', naam: 'Arnhem',
      ouder: { soort: 'wijk', identificatie: 'WK020216' },
    });
    assert.equal(u.ok, false);
    assert.match(u.waarom, /hoort een provincie/);
  });
});

describe('entiteiten — overlappende gebieden tellen niet dubbel', () => {
  const arnhem = uitCbsKenmerken(ARNHEM_2026).gebied;
  const wijk = uitCbsKenmerken(WIJK_2025).gebied;
  const buurt = uitCbsKenmerken(BUURT_2025).gebied;
  const terrein = uitIbisTerrein({ rin: '812', naam: 'Rijnpark', jaar: 2024 }, { gemeentecode: '0202' }).gebied;
  const nijmegen = uitCbsKenmerken({ ...ARNHEM_2026, statcode: 'GM0268', statnaam: 'Nijmegen', jrstatcode: '2026GM0268' }).gebied;

  test('de nesting wordt uit de codes gelezen', () => {
    assert.equal(relatie(buurt, wijk), RELATIE.LIGT_IN);
    assert.equal(relatie(buurt, arnhem), RELATIE.LIGT_IN);
    assert.equal(relatie(wijk, arnhem), RELATIE.LIGT_IN);
    assert.equal(relatie(arnhem, buurt), RELATIE.GEEN);
    assert.equal(relatie(arnhem, nijmegen), RELATIE.GEEN);
    assert.equal(relatie(arnhem, arnhem), RELATIE.ZELFDE);
    assert.equal(ligtIn(buurt, arnhem), true);
  });

  test('een gemeente en een buurt in één lijst is dubbel tellen', () => {
    const c = controleerOverlap([arnhem, buurt]);
    assert.equal(c.ok, false);
    assert.deepEqual(c.botsingen, [{ binnen: 'buurt:BU02021682', bevat: 'gemeente:GM0202' }]);
    assert.match(c.waarom, /liggen in een ander gebied/);
  });

  test('twee losse gemeenten mogen wel worden opgeteld', () => {
    const c = controleerOverlap([arnhem, nijmegen]);
    assert.equal(c.ok, true);
    assert.equal(c.waarom, null);
  });

  test('dezelfde gemeente twee keer is ook dubbel', () => {
    const c = controleerOverlap([arnhem, uitCbsKenmerken(ARNHEM_2026).gebied]);
    assert.equal(c.ok, false);
    assert.deepEqual(c.dubbel, ['gemeente:GM0202']);
  });

  test('een terrein in zijn eigen gemeente is overlap, in een andere niet', () => {
    assert.equal(relatie(terrein, arnhem), RELATIE.LIGT_IN);
    assert.equal(relatie(terrein, nijmegen), RELATIE.GEEN);
    assert.equal(controleerOverlap([arnhem, terrein]).ok, false);
    assert.equal(controleerOverlap([nijmegen, terrein]).ok, true);
  });

  test('terrein tegenover wijk is ONBEKEND en dus géén groen licht', () => {
    /* IBIS draagt geen wijkcode (gemeten velden: rin, naam, jaar, ha_bruto,
       ha_netto, ha_uitgeefbaar, type). Zonder geometrie is dit niet te
       beoordelen, en 'onbekend' mag nooit als 'geen overlap' tellen. */
    assert.equal(relatie(terrein, wijk), RELATIE.ONBEKEND);
    const c = controleerOverlap([wijk, terrein]);
    assert.equal(c.ok, false);
    assert.equal(c.botsingen.length, 0);
    assert.equal(c.onzeker.length, 1);
    assert.match(c.waarom, /zonder geometrie niet te beoordelen/);
  });

  test('een gemeente in een provincie is zonder ouder niet vast te stellen', () => {
    const pv = maakGebied({ soort: 'provincie', identificatie: 'PV25', naam: 'Gelderland' }).gebied;
    assert.equal(relatie(arnhem, pv), RELATIE.ONBEKEND);
    const metOuder = uitRegisterGemeente(REGISTER.gemeenten[0], {}).gebied;
    assert.equal(relatie(metOuder, pv), RELATIE.LIGT_IN);
    const bergen = uitRegisterGemeente(REGISTER.gemeenten[1], {}).gebied;
    assert.equal(relatie(bergen, pv), RELATIE.GEEN, 'Bergen (NH) ligt in PV27 en niet in PV25');
  });

  test('alles ligt in Nederland, en Nederland ligt in niets', () => {
    assert.equal(relatie(arnhem, LAND_NL), RELATIE.LIGT_IN);
    assert.equal(relatie(LAND_NL, arnhem), RELATIE.GEEN);
  });

  test('ontdubbel houdt de eerste en gooit de tweede weg', () => {
    const uit = ontdubbel([arnhem, buurt, uitCbsKenmerken(ARNHEM_2026).gebied, null, { soort: 'onzin' }]);
    assert.deepEqual(uit.map((g) => g.sleutel), ['gemeente:GM0202', 'buurt:BU02021682']);
  });

  test('het voorbehoud over geometrie reist altijd mee', () => {
    assert.match(controleerOverlap([arnhem]).voorbehoud, /niet naar geometrie/);
  });
});
