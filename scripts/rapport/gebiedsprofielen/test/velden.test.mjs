/* ============================================================================
   TOETSEN · DE VELDEN EN DE DEKKINGSREGEL
   ----------------------------------------------------------------------------
   De kern van deze toetsen: een getal zonder noemer bestaat niet, en de regel
   die dat bepaalt wordt GELEEND uit `module-gebied.mjs` en niet nagebouwd. Er
   staat daarom ook een toets op de leen zelf: zodra die regel van vorm
   verandert, moet dit omvallen in plaats van stil een eigen tekst te gaan
   schrijven.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dekking as dekkingVanHetBlad } from '../../module-gebied.mjs';
import { VELDEN, maakVeld, vervallen, dekkingMetSoort, gevuld, vervallenVelden, M2_PER_KWP } from '../velden.mjs';
import { OBJECTSOORT } from '../bronmeting.mjs';

test('de dekkingsregel komt onveranderd uit module-gebied.mjs', () => {
  const eigen = dekkingMetSoort(340, 1200, OBJECTSOORT.PAND);
  assert.equal(eigen.ok, true);
  assert.equal(eigen.tekst, dekkingVanHetBlad(340, 1200));
});

test('een andere objectsoort krijgt een ander zelfstandig naamwoord', () => {
  const vbo = dekkingMetSoort(836, 869, OBJECTSOORT.VERBLIJFSOBJECT);
  assert.match(vbo.tekst, /verblijfsobjecten \(/);
  assert.ok(!/panden/.test(vbo.tekst), 'het woord panden hoort hier niet te staan');
  assert.equal(dekkingMetSoort(2, 3, OBJECTSOORT.DAKVLAK).tekst.includes('dakvlakken'), true);
  assert.equal(dekkingMetSoort(2, 3, OBJECTSOORT.TERREIN).tekst.includes('terreinen'), true);
});

test('de drie weigeringen van de geleende regel reizen mee', () => {
  assert.equal(dekkingMetSoort(null, 100, OBJECTSOORT.PAND).ok, false);
  assert.equal(dekkingMetSoort(10, 0, OBJECTSOORT.PAND).ok, false);
  /* Een deel groter dan het geheel: dat was een gat in het blad en is daar
     gerepareerd. Het profiel mag die reparatie niet omzeilen. */
  const teveel = dekkingMetSoort(900, 869, OBJECTSOORT.PAND);
  assert.equal(teveel.ok, false);
  assert.match(teveel.waarom, /groter is dan het geheel/);
});

test('een onbekende objectsoort wordt geweigerd', () => {
  assert.equal(dekkingMetSoort(1, 2, 'GEBOUWTJE').ok, false);
});

test('maakVeld eist een bestaand veld, een getal, een route en een methode', () => {
  const noemer = { geteld: 10, van: 10, soort: OBJECTSOORT.PAND };
  assert.match(maakVeld('bestaat_niet', { waarde: 1, noemer, route: 'bag_wfs_telling', methode: 'x' }).waarom, /veldenboek/);
  assert.match(maakVeld('panden_totaal', { waarde: null, noemer, route: 'bag_wfs_telling', methode: 'x' }).waarom, /geen getal/);
  assert.match(maakVeld('panden_totaal', { waarde: 1, noemer, route: 'verzonnen', methode: 'x' }).waarom, /gemeten route/);
  assert.match(maakVeld('panden_totaal', { waarde: 1, noemer, route: 'bag_wfs_telling', methode: '' }).waarom, /methode/);
  assert.match(maakVeld('panden_totaal', { waarde: 1, route: 'bag_wfs_telling', methode: 'x' }).waarom, /geen noemer/);
});

test('een noemer van de verkeerde objectsoort laat het veld vervallen', () => {
  const uit = maakVeld('panden_totaal', {
    waarde: 869,
    noemer: { geteld: 836, van: 836, soort: OBJECTSOORT.VERBLIJFSOBJECT },
    route: 'bag_wfs_telling',
    methode: 'telling',
  });
  assert.equal(uit.vervallen, true);
  assert.match(uit.waarom, /verblijfsobjecten/);
  assert.match(uit.waarom, /panden/);
});

test('een gevuld veld draagt dekking, route, bron, methode en eenheid', () => {
  const v = maakVeld('grondvlak_som_m2', {
    waarde: 123456,
    noemer: { geteld: 800, van: 869, soort: OBJECTSOORT.PAND },
    route: 'bag_wfs_panden',
    methode: 'som van de pandcontouren in RD-meters',
    peildatum: '2026-11-30',
  });
  assert.equal(v.vervallen, false);
  assert.equal(v.eenheid, 'm²');
  assert.equal(v.bron, 'PDOK BAG WFS (bag:pand)');
  assert.equal(v.volledig, false);
  assert.match(v.dekking, /over 800 van de 869 panden/);
  assert.ok(v.aandeel > 0.9 && v.aandeel < 1);
});

test('volledig is waar zodra de noemer gelijk is aan de teller', () => {
  const v = maakVeld('panden_totaal', {
    waarde: 869,
    noemer: { geteld: 869, van: 869, soort: OBJECTSOORT.PAND },
    route: 'bag_wfs_telling',
    methode: 'hits',
  });
  assert.equal(v.volledig, true);
  assert.match(v.dekking, /\(100 %\)/);
});

test('een veld is bevroren, zodat een lezer het niet kan bijstellen', () => {
  const v = maakVeld('panden_totaal', {
    waarde: 10, noemer: { geteld: 10, van: 10, soort: OBJECTSOORT.PAND },
    route: 'bag_wfs_telling', methode: 'hits',
  });
  assert.throws(() => { v.waarde = 99; }, TypeError);
});

test('gevuld en vervallenVelden splitsen de twee soorten uitkomst', () => {
  const velden = {
    panden_totaal: maakVeld('panden_totaal', {
      waarde: 10, noemer: { geteld: 10, van: 10, soort: OBJECTSOORT.PAND },
      route: 'bag_wfs_telling', methode: 'hits',
    }),
    dakoppervlak_som_m2: vervallen('niet gemeten voor dit gebied'),
  };
  assert.equal(gevuld(velden).length, 1);
  assert.deepEqual(vervallenVelden(velden), [{ sleutel: 'dakoppervlak_som_m2', waarom: 'niet gemeten voor dit gebied' }]);
});

test('het gebruiksdoel is het enige veld dat mag overlappen', () => {
  const mogen = Object.entries(VELDEN).filter(([, d]) => d.mag_overlappen).map(([k]) => k);
  assert.deepEqual(mogen, ['gebruiksdoel_posten']);
});

test('elk veld noemt een eenheid, een objectsoort en een noemersoort', () => {
  for (const [sleutel, d] of Object.entries(VELDEN)) {
    assert.ok(d.titel, `${sleutel} draagt geen titel`);
    assert.ok(d.eenheid, `${sleutel} draagt geen eenheid`);
    assert.ok(Object.values(OBJECTSOORT).includes(d.telt), `${sleutel} telt '${d.telt}'`);
    assert.ok(Object.values(OBJECTSOORT).includes(d.noemer_soort), `${sleutel} meet tegen '${d.noemer_soort}'`);
  }
});

test('de paneelaanname komt uit het gebiedsblad en wordt hier niet opnieuw gekozen', async () => {
  const blad = await import('../../module-gebied.mjs');
  assert.equal(M2_PER_KWP, blad.M2_PER_KWP);
});
