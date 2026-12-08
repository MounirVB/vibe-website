/* ============================================================================
   TOETS · GEBIEDEN/HISTORIE — EEN VERLOPEN JAARGANG IS GEEN OPGEHEVEN GEBIED
   ----------------------------------------------------------------------------
   Alle jaargangen, codes, namen en opvolgers in deze toets zijn op 30 november
   2026 bij de dienst gemeten. De opvolgers zijn met labelpunten uit
   `gemeente_labelpoint` (jaarcode 2016, RD) en de jaargang 2026 vastgesteld:
   GM0003 → GM1979, GM0007 → GM1950, GM0005 → GM1966.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { HERKOMST, STATUS } from '../../bronnen.mjs';
import {
  GELDIGHEID, LABELPUNT_COLLECTIES, beoordeelGeldigheid, vergelijkJaargangen,
  historieVanCode, leidOpvolgerAf, labelpuntUrl, labelpuntenUitFeatures,
} from '../historie.mjs';
import { uitCbsKenmerken } from '../entiteiten.mjs';

const NU = new Date('2026-11-30T12:00:00Z');

const jaargangRij = (statcode, statnaam, jaarcode) => ({
  statcode, statnaam, jaarcode,
  startdatum: `${jaarcode}-01-01T00:00:00Z`,
  einddatum: `${jaarcode}-12-31T23:59:59Z`,
  rubriek: 'gemeente',
});

/* De gemeten jaargangen, verkort tot wat de toets nodig heeft. */
const J2016 = [
  jaargangRij('GM0003', 'Appingedam', 2016),
  jaargangRij('GM0005', 'Bedum', 2016),
  jaargangRij('GM0164', 'Hengelo', 2016),
  jaargangRij('GM0202', 'Arnhem', 2016),
];
const J2026 = [
  jaargangRij('GM0164', 'Hengelo (O.)', 2026),
  jaargangRij('GM0202', 'Arnhem', 2026),
  jaargangRij('GM1966', 'Het Hogeland', 2026),
  jaargangRij('GM1979', 'Eemsdelta', 2026),
];

describe('historie — de einddatum van een jaargang is geen opheffing', () => {
  test('GM0202 uit jaargang 2025 is een AFGESLOTEN JAARGANG, geen opgeheven gemeente', () => {
    const g = uitCbsKenmerken(jaargangRij('GM0202', 'Arnhem', 2025)).gebied;
    const b = beoordeelGeldigheid(g, { nu: NU });
    assert.equal(b.status, GELDIGHEID.JAARGANG_AFGESLOTEN);
    assert.equal(b.opheffing_bewezen, false);
    assert.match(b.waarom, /einddatum van DE JAARGANG en niet van het gebied/);
    assert.match(b.waarom, /codesInJaargangNu/, 'de reden vertelt hoe je het WEL kunt vaststellen');
  });

  test('en met de lopende jaargang erbij is het aantoonbaar geen opheffing', () => {
    const g = uitCbsKenmerken(jaargangRij('GM0202', 'Arnhem', 2025)).gebied;
    const b = beoordeelGeldigheid(g, {
      nu: NU, jaargangNu: 2026, codesInJaargangNu: J2026.map((r) => r.statcode),
    });
    assert.equal(b.status, GELDIGHEID.JAARGANG_AFGESLOTEN);
    assert.equal(b.bestaat_nog, true);
    assert.equal(b.opheffing_bewezen, false);
    assert.match(b.waarom, /bestaat in jaargang 2026 nog/);
  });

  test('de lopende jaargang is LOPEND', () => {
    const g = uitCbsKenmerken(jaargangRij('GM0202', 'Arnhem', 2026)).gebied;
    const b = beoordeelGeldigheid(g, { nu: NU, jaargangNu: 2026, codesInJaargangNu: new Set(J2026.map((r) => r.statcode)) });
    assert.equal(b.status, GELDIGHEID.LOPEND);
    assert.equal(b.bestaat_nog, true);
  });

  test('zonder latere jaargang is de lopende jaargang ook LOPEND, op de datum', () => {
    const b = beoordeelGeldigheid(jaargangRij('GM0202', 'Arnhem', 2026), { nu: NU });
    assert.equal(b.status, GELDIGHEID.LOPEND);
    assert.equal(b.geldig_tot, '2026-12-31T23:59:59Z');
  });

  test('GM0003 Appingedam is OPGEHEVEN, en dat is met de jaargang bewezen', () => {
    const b = beoordeelGeldigheid(jaargangRij('GM0003', 'Appingedam', 2016), {
      nu: NU, jaargangNu: 2026, codesInJaargangNu: J2026.map((r) => r.statcode),
    });
    assert.equal(b.status, GELDIGHEID.OPGEHEVEN);
    assert.equal(b.bestaat_nog, false);
    assert.equal(b.opheffing_bewezen, true);
    assert.match(b.waarom, /staat niet in de 4 codes van jaargang 2026/);
    assert.match(b.waarom, /de einddatum van een jaargang is dat niet/);
  });

  test('geen einddatum en geen jaargang levert ONBEKEND, geen aanname', () => {
    const b = beoordeelGeldigheid({ statcode: 'GM0202', statnaam: 'Arnhem' }, { nu: NU });
    assert.equal(b.status, GELDIGHEID.ONBEKEND);
    assert.equal(b.opheffing_bewezen, false);
  });

  test('een onleesbare einddatum is geen bewijs', () => {
    const b = beoordeelGeldigheid({ statcode: 'GM0202', einddatum: 'vorig jaar' }, { nu: NU });
    assert.equal(b.status, GELDIGHEID.ONBEKEND);
    assert.match(b.waarom, /geen leesbare einddatum/);
  });

  test('zonder identificatie valt er niets te beoordelen', () => {
    assert.equal(beoordeelGeldigheid({}, { nu: NU }).status, GELDIGHEID.ONBEKEND);
    assert.equal(beoordeelGeldigheid(null, { nu: NU }).status, GELDIGHEID.ONBEKEND);
  });
});

describe('historie — twee jaargangen naast elkaar', () => {
  test('2016 tegen 2026: verdwenen, nieuw en herbenoemd staan apart', () => {
    const v = vergelijkJaargangen(J2016, J2026);
    assert.deepEqual(v.verdwenen.map((x) => x.identificatie), ['GM0003', 'GM0005']);
    assert.deepEqual(v.toegevoegd.map((x) => x.identificatie), ['GM1966', 'GM1979']);
    assert.deepEqual(v.naam_gewijzigd, [{ identificatie: 'GM0164', van: 'Hengelo', naar: 'Hengelo (O.)' }]);
    assert.deepEqual(v.ongewijzigd.map((x) => x.identificatie), ['GM0202']);
    assert.equal(v.aantallen.oud, 4);
    assert.equal(v.aantallen.nieuw, 4);
  });

  test('een andere naam bij dezelfde code is GEEN nieuw gebied', () => {
    const v = vergelijkJaargangen(J2016, J2026);
    assert.ok(!v.toegevoegd.some((x) => x.identificatie === 'GM0164'));
    assert.ok(!v.verdwenen.some((x) => x.identificatie === 'GM0164'));
  });

  test('een leestekencorrectie bij de bron is géén naamswijziging', () => {
    /* GEMETEN: GM0820 heet in 2016 'Nuenen. Gerwen en Nederwetten' en in 2026
       'Nuenen, Gerwen en Nederwetten'. Op de exacte tekst zijn dat zeven
       naamswijzigingen tussen die jaargangen, op de platte vorm zes. Een punt
       die een komma wordt, hoort geen mutatie in een rapport te worden. */
    const v = vergelijkJaargangen(
      [jaargangRij('GM0820', 'Nuenen. Gerwen en Nederwetten', 2016)],
      [jaargangRij('GM0820', 'Nuenen, Gerwen en Nederwetten', 2026)]
    );
    assert.equal(v.aantallen.naam_gewijzigd, 0);
    assert.equal(v.aantallen.ongewijzigd, 1);
  });

  test('twee identieke jaargangen leveren nul mutaties — gemeten op 2024 tegen 2026', () => {
    const v = vergelijkJaargangen(J2026, J2026.map((r) => ({ ...r })));
    assert.equal(v.aantallen.verdwenen, 0);
    assert.equal(v.aantallen.toegevoegd, 0);
    assert.equal(v.aantallen.naam_gewijzigd, 0);
    assert.equal(v.aantallen.ongewijzigd, 4);
  });

  test('het voorbehoud zegt dat de bron de opvolger niet draagt', () => {
    assert.match(vergelijkJaargangen(J2016, J2026).voorbehoud, /moet worden afgeleid/);
  });
});

describe('historie — de levensloop van één code', () => {
  test('GM0003 is voor het laatst gezien in 2016 en dus opgeheven', () => {
    const h = historieVanCode('GM0003', { 2016: J2016, 2026: J2026 });
    assert.equal(h.ok, true);
    assert.equal(h.status, GELDIGHEID.OPGEHEVEN);
    assert.equal(h.eerst_gezien, 2016);
    assert.equal(h.laatst_gezien, 2016);
    assert.match(h.waarom, /voor het laatst gezien in jaargang 2016/);
  });

  test('GM0164 bestaat nog maar heeft een andere naam gekregen', () => {
    const h = historieVanCode('GM0164', { 2016: J2016, 2026: J2026 });
    assert.equal(h.status, GELDIGHEID.LOPEND);
    assert.equal(h.naam_gewijzigd, true);
    assert.deepEqual(h.namen, ['Hengelo', 'Hengelo (O.)']);
  });

  test('GM0202 bestaat in beide jaargangen onder dezelfde naam', () => {
    const h = historieVanCode('GM0202', { 2016: J2016, 2026: J2026 });
    assert.equal(h.status, GELDIGHEID.LOPEND);
    assert.equal(h.naam_gewijzigd, false);
    assert.deepEqual(h.per_jaargang.map((p) => p.aanwezig), [true, true]);
  });

  test('een code die in geen jaargang voorkomt levert ONBEKEND en geen opheffing', () => {
    const h = historieVanCode('GM1992', { 2016: J2016, 2026: J2026 });
    assert.equal(h.status, GELDIGHEID.ONBEKEND);
    assert.match(h.waarom, /komt in geen van de meegegeven jaargangen/);
  });

  test('een onbruikbare code of een lege jaargangenlijst wordt geweigerd', () => {
    assert.equal(historieVanCode('0003', { 2016: J2016 }).ok, false);
    assert.equal(historieVanCode('GM0003', {}).ok, false);
  });
});

describe('historie — de opvolger wordt AFGELEID en niet gemeten', () => {
  const zoekerDie = (waarde) => async () => ({
    status: STATUS.GEMETEN, waarde,
    bron: 'CBS Gebiedsindelingen', bron_url: 'https://api.pdok.nl/cbs/gebiedsindelingen/ogc/v1',
  });

  test('Appingedam levert Eemsdelta, als AFGELEID met voorbehoud', async () => {
    const oud = uitCbsKenmerken(jaargangRij('GM0003', 'Appingedam', 2016)).gebied;
    const aanroepen = [];
    const zoeker = async (o) => {
      aanroepen.push(o);
      return { status: STATUS.GEMETEN, waarde: { rubriek: 'gemeente', identificatie: 'GM1979', naam: 'Eemsdelta', jaarcode: 2026 } };
    };
    const r = await leidOpvolgerAf({ gebiedOud: oud, punt: [252204, 593329], jaargangNieuw: 2026, zoeker });
    assert.equal(r.ok, true);
    assert.equal(r.opgeheven, true);
    assert.equal(r.opvolger.identificatie, 'GM1979');
    assert.equal(r.opvolger.naam, 'Eemsdelta');
    assert.equal(r.herkomst, HERKOMST.AFGELEID, 'de bron draagt geen opvolger; dit is afgeleid');
    assert.match(r.voorbehoud, /ÉÉN opvolger/);
    assert.match(r.voorbehoud, /verdeeld/);
    assert.deepEqual(aanroepen[0].punt, [252204, 593329]);
    assert.equal(aanroepen[0].jaarcode, 2026);
    assert.equal(aanroepen[0].stelsel, 'RD');
  });

  test('een gebied dat er nog is, krijgt GEEN opvolger', async () => {
    const oud = uitCbsKenmerken(jaargangRij('GM0202', 'Arnhem', 2025)).gebied;
    const r = await leidOpvolgerAf({
      gebiedOud: oud, punt: [190400, 442400], jaargangNieuw: 2026,
      zoeker: zoekerDie({ rubriek: 'gemeente', identificatie: 'GM0202', naam: 'Arnhem', jaarcode: 2026 }),
    });
    assert.equal(r.ok, true);
    assert.equal(r.opgeheven, false);
    assert.equal(r.opvolger, null);
    assert.match(r.waarom, /niet opgeheven/);
    assert.equal(r.herkomst, HERKOMST.VASTGESTELD_FEIT);
  });

  test('zonder punt wordt er niets afgeleid, met de reden waarom een bbox niet mag', async () => {
    const oud = uitCbsKenmerken(jaargangRij('GM0003', 'Appingedam', 2016)).gebied;
    const r = await leidOpvolgerAf({ gebiedOud: oud, jaargangNieuw: 2026, zoeker: zoekerDie({}) });
    assert.equal(r.ok, false);
    assert.match(r.waarom, /labelpunt/);
    assert.match(r.waarom, /middelpunt van een bbox kan/);
  });

  test('een storing bij de bron levert FOUT en geen lege opvolger', async () => {
    const oud = uitCbsKenmerken(jaargangRij('GM0003', 'Appingedam', 2016)).gebied;
    const r = await leidOpvolgerAf({
      gebiedOud: oud, punt: [252204, 593329], jaargangNieuw: 2026,
      zoeker: async () => ({ status: STATUS.FOUT, waarde: null, waarom: 'de bron gaf 503' }),
    });
    assert.equal(r.ok, false);
    assert.equal(r.status, STATUS.FOUT);
    assert.match(r.waarom, /storing/);
  });

  test('geen treffer op het punt is geen opvolger', async () => {
    const oud = uitCbsKenmerken(jaargangRij('GM0003', 'Appingedam', 2016)).gebied;
    const r = await leidOpvolgerAf({
      gebiedOud: oud, punt: [252204, 593329], jaargangNieuw: 2026,
      zoeker: async () => ({ status: STATUS.ONBEKEND, waarde: null, waarom: 'de dienst kent op dit punt geen gemeente' }),
    });
    assert.equal(r.ok, false);
    assert.equal(r.status, STATUS.ONBEKEND);
  });

  test('zonder zoeker gebeurt er niets', async () => {
    const oud = uitCbsKenmerken(jaargangRij('GM0003', 'Appingedam', 2016)).gebied;
    const r = await leidOpvolgerAf({ gebiedOud: oud, punt: [252204, 593329], jaargangNieuw: 2026 });
    assert.equal(r.ok, false);
    assert.match(r.waarom, /geen zoeker/);
  });
});

describe('historie — de labelpunten', () => {
  test('de URL is de URL die in de meting is gebruikt', () => {
    const u = labelpuntUrl({ soort: 'gemeente', jaargang: 2016 });
    assert.equal(u.ok, true);
    assert.equal(u.collectie, 'gemeente_labelpoint');
    assert.match(u.url, /jaarcode=2016/);
    assert.match(u.url, /limit=1000/);
    assert.match(decodeURIComponent(u.url), /EPSG\/0\/28992/, 'in graden snijdt een RD-bbox niets');
  });

  test('voor een bedrijventerrein bestaat deze collectie niet', () => {
    const u = labelpuntUrl({ soort: 'bedrijventerrein', jaargang: 2026 });
    assert.equal(u.ok, false);
    assert.equal(LABELPUNT_COLLECTIES.bedrijventerrein, undefined);
  });

  test('labelpunten worden alleen overgenomen als ze een code en twee getallen hebben', () => {
    const op = labelpuntenUitFeatures([
      { properties: { statcode: 'GM0003' }, geometry: { coordinates: [252204, 593329] } },
      { properties: { statcode: 'GM0005' }, geometry: { coordinates: ['x', 'y'] } },
      { properties: {}, geometry: { coordinates: [1, 2] } },
      { properties: { statcode: 'GM0007' } },
    ]);
    assert.equal(op.size, 1);
    assert.deepEqual(op.get('GM0003'), [252204, 593329]);
  });
});
