/* ============================================================================
   TOETS · GEBIEDEN/RESOLUTIE — 'BERGEN' IS NOOIT ÉÉN GEMEENTE
   ----------------------------------------------------------------------------
   De antwoordvormen van de stub zijn de vormen die de CBS-adapter in deze
   sessie WERKELIJK gaf; ze zijn overgenomen uit de meetuitvoer, niet bedacht.
   Er gaat in deze toets geen enkel verzoek naar het netwerk: de zoeker is
   altijd een stub, en waar dat niet zo is, hoort hij niet te worden
   aangeroepen — dat wordt geteld.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STATUS } from '../../bronnen.mjs';
import {
  ZEKERHEID, WIJZE, CODEROUTE_MOGELIJK,
  resolveerGebied, resolveerCode, resolveerNaamInLijst,
} from '../resolutie.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = join(HIER, '..', '..', '..', '..');

/* ---------------------------------------------------- de gemeten lijstvorm */
const GEMEENTEN_2026 = [
  { statcode: 'GM0202', statnaam: 'Arnhem', jaarcode: 2026, startdatum: '2026-01-01T00:00:00Z', einddatum: '2026-12-31T23:59:59Z' },
  { statcode: 'GM0373', statnaam: 'Bergen (NH.)', jaarcode: 2026 },
  { statcode: 'GM0893', statnaam: 'Bergen (L.)', jaarcode: 2026 },
  { statcode: 'GM0748', statnaam: 'Bergen op Zoom', jaarcode: 2026 },
  { statcode: 'GM0851', statnaam: 'Steenbergen', jaarcode: 2026 },
  { statcode: 'GM0164', statnaam: 'Hengelo (O.)', jaarcode: 2026 },
];

const PROVINCIES = [
  { statcode: 'PV21', naam: 'Fryslân', aliassen: ['Friesland'] },
  { statcode: 'PV25', naam: 'Gelderland', aliassen: [] },
];

/* --------------------------------------------- de gemeten antwoordvormen */
const ARNHEM_WAARDE = {
  rubriek: 'gemeente', collectie: 'gemeente_gegeneraliseerd',
  identificatie: 'GM0202', identificatie_jaar: '2026GM0202', naam: 'Arnhem',
  jaarcode: 2026, startdatum: '2026-01-01T00:00:00Z', einddatum: '2026-12-31T23:59:59Z',
  feature_id: 45, stelsel: 'EPSG:28992', bbox: [186000, 438000, 196000, 446000], geometrie: null,
};

function stub(antwoord) {
  const aanroepen = [];
  const fn = async (opties) => { aanroepen.push(opties); return typeof antwoord === 'function' ? antwoord(opties) : antwoord; };
  return { fn, aanroepen };
}

const GEMETEN = {
  status: STATUS.GEMETEN, waarde: ARNHEM_WAARDE, opgehaald: '2026-11-30',
  bron: 'CBS Gebiedsindelingen (PDOK OGC API Features, gemeente_gegeneraliseerd)',
  bron_url: 'https://api.pdok.nl/cbs/gebiedsindelingen/ogc/v1',
  mag: { intern: true, klantrapport: true, publiek: true, credit: 'CBS Gebiedsindelingen — CC BY 4.0' },
  voorbehoud: 'Dit is de gegeneraliseerde grens van het CBS.',
};

describe('resolutie — een naam die twee gemeenten raakt', () => {
  test("'Bergen' levert TWEE kandidaten en geen keuze", () => {
    const a = resolveerNaamInLijst(GEMEENTEN_2026, { naam: 'Bergen', soort: 'gemeente' });
    assert.equal(a.zekerheid, ZEKERHEID.MEERDUIDIG);
    assert.equal(a.status, STATUS.ONBEKEND);
    assert.equal(a.gebied, null, 'er wordt geen gebied gekozen');
    assert.equal(a.bevestiging_nodig, true);
    assert.deepEqual(a.kandidaten.map((k) => k.identificatie).sort(), ['GM0373', 'GM0893']);
    assert.equal(a.wijze, WIJZE.NAAM_KERN);
    assert.match(a.waarom, /kernnaam van 2 gemeenten/);
    assert.match(a.waarom, /er wordt niet gekozen/);
  });

  test("'Bergen' sleept 'Bergen op Zoom' en 'Steenbergen' NIET mee", () => {
    const a = resolveerNaamInLijst(GEMEENTEN_2026, { naam: 'Bergen', soort: 'gemeente' });
    const codes = a.kandidaten.map((k) => k.identificatie);
    assert.ok(!codes.includes('GM0748'), 'Bergen op Zoom is een andere naam, geen achtervoegsel');
    assert.ok(!codes.includes('GM0851'), 'Steenbergen eindigt op bergen en is iets anders');
  });

  test('de volledige naam is wél eenduidig, met en zonder punt', () => {
    for (const naam of ['Bergen (NH.)', 'bergen (nh)', 'BERGEN(NH.)']) {
      const a = resolveerNaamInLijst(GEMEENTEN_2026, { naam, soort: 'gemeente' });
      assert.equal(a.zekerheid, ZEKERHEID.EENDUIDIG, `${naam} hoort eenduidig te zijn`);
      assert.equal(a.kandidaten[0].identificatie, 'GM0373');
      assert.equal(a.wijze, WIJZE.NAAM_EXACT);
    }
  });

  test('een alias uit het eigen register telt als treffer, met eigen wijze', () => {
    const a = resolveerNaamInLijst(PROVINCIES, { naam: 'Friesland', soort: 'provincie', aliassenVan: (r) => r.aliassen });
    assert.equal(a.zekerheid, ZEKERHEID.EENDUIDIG);
    assert.equal(a.wijze, WIJZE.ALIAS);
    assert.equal(a.kandidaten[0].identificatie, 'PV21');
  });

  test('twee gelijknamige wijken leveren twee kandidaten', () => {
    const wijken = [
      { statcode: 'WK020201', statnaam: 'Centrum' },
      { statcode: 'WK026801', statnaam: 'Centrum' },
    ];
    const a = resolveerNaamInLijst(wijken, { naam: 'Centrum', soort: 'wijk' });
    assert.equal(a.zekerheid, ZEKERHEID.MEERDUIDIG);
    assert.equal(a.kandidaten.length, 2);
    assert.equal(a.wijze, WIJZE.NAAM_EXACT);
  });

  test('een naam die niet voorkomt levert GEEN, met suggesties als lijst', () => {
    const a = resolveerNaamInLijst(GEMEENTEN_2026, { naam: 'Berg', soort: 'gemeente' });
    assert.equal(a.zekerheid, ZEKERHEID.GEEN);
    assert.equal(a.gebied, null);
    assert.match(a.waarom, /komt niet voor in de 6 gemeenten/);
    assert.ok(a.suggesties.length >= 2, 'wie niets vindt, laat zien wat er in de buurt staat');
    assert.ok(a.suggesties.every((s) => s.identificatie));
  });

  test('een lege lijst is geen uitspraak over het register', () => {
    const a = resolveerNaamInLijst([], { naam: 'Arnhem', soort: 'gemeente' });
    assert.equal(a.zekerheid, ZEKERHEID.GEEN);
    assert.match(a.waarom, /geen uitspraak over het register/);
  });

  test('een lege naam of een onbekende soort wordt geweigerd', () => {
    assert.equal(resolveerNaamInLijst(GEMEENTEN_2026, { naam: '  ', soort: 'gemeente' }).zekerheid, ZEKERHEID.GEWEIGERD);
    assert.equal(resolveerNaamInLijst(GEMEENTEN_2026, { naam: 'Arnhem', soort: 'dorp' }).zekerheid, ZEKERHEID.GEWEIGERD);
  });
});

describe("resolutie — 'Bergen' in de ECHTE registers van deze repo", () => {
  test('data/geo/gemeenten.json levert twee Bergens, geen één', () => {
    const geo = JSON.parse(readFileSync(join(WORTEL, 'data/geo/gemeenten.json'), 'utf8'));
    const a = resolveerNaamInLijst(geo.gemeenten, { naam: 'Bergen', soort: 'gemeente' });
    assert.equal(a.zekerheid, ZEKERHEID.MEERDUIDIG);
    assert.deepEqual(a.kandidaten.map((k) => k.identificatie).sort(), ['GM0373', 'GM0893']);
  });

  test('data/geo/bestuurlijke-gebieden.json levert dezelfde twee', () => {
    const b = JSON.parse(readFileSync(join(WORTEL, 'data/geo/bestuurlijke-gebieden.json'), 'utf8'));
    const rijen = Object.entries(b.per_gemeente).map(([code, v]) => ({ gemeentecode: code, naam: v.naam }));
    const a = resolveerNaamInLijst(rijen, { naam: 'Bergen', soort: 'gemeente' });
    assert.equal(a.zekerheid, ZEKERHEID.MEERDUIDIG);
    assert.deepEqual(a.kandidaten.map((k) => k.identificatie).sort(), ['GM0373', 'GM0893']);
  });

  test('Arnhem is in beide registers eenduidig', () => {
    const geo = JSON.parse(readFileSync(join(WORTEL, 'data/geo/gemeenten.json'), 'utf8'));
    const a = resolveerNaamInLijst(geo.gemeenten, { naam: 'Arnhem', soort: 'gemeente' });
    assert.equal(a.zekerheid, ZEKERHEID.EENDUIDIG);
    assert.equal(a.kandidaten[0].identificatie, 'GM0202');
  });
});

describe('resolutie — een code', () => {
  test('de kale gemeentecode wordt vertaald naar de statcode', () => {
    const a = resolveerCode('0202', { soort: 'gemeente', jaargang: 2026 });
    assert.equal(a.zekerheid, ZEKERHEID.EENDUIDIG);
    assert.equal(a.verwijzing.statcode, 'GM0202');
    assert.equal(a.verwijzing.jaargang, 2026);
    assert.equal(a.grens_opvraagbaar, true);
  });

  test('een kale code zonder soort wordt geweigerd en niet geraden', () => {
    const a = resolveerCode('0202');
    assert.equal(a.zekerheid, ZEKERHEID.GEWEIGERD);
    assert.equal(a.status, STATUS.GEWEIGERD);
    /* DE WEIGERING BLIJFT; DE KANDIDATENLIJST IS VORMBEWUST GEWORDEN. Deze
       toets eiste ['gemeente', 'bedrijventerrein'] voor '0202', en die
       tweede was onmogelijk: gemeten draagt geen van de 3.646 IBIS-RIN-waarden
       een voorloopnul. Zie stelsels.test.mjs voor de vier gemeten vormen. */
    assert.deepEqual(a.kandidaat_soorten, ['gemeente']);
    /* En een code die wél op meer soorten past, noemt ze alle vier. */
    assert.deepEqual(
      resolveerCode('1690').kandidaat_soorten,
      ['gemeente', 'bedrijventerrein', 'woonplaats', 'postcodegebied'],
    );
  });

  test('een wijkcode levert de identiteit maar geen grens, met de meting erbij', () => {
    const a = resolveerCode('WK020216');
    assert.equal(a.zekerheid, ZEKERHEID.EENDUIDIG);
    assert.equal(a.verwijzing.soort, 'wijk');
    assert.equal(a.grens_opvraagbaar, false);
    assert.match(a.waarom, /1000 features met een next-link/);
    assert.equal(CODEROUTE_MOGELIJK.wijk, false);
    assert.equal(CODEROUTE_MOGELIJK.gemeente, true);
  });

  test('een jaargang die met de code botst, is twee vragen', () => {
    const a = resolveerCode('2026GM0202', { jaargang: 2025 });
    assert.equal(a.zekerheid, ZEKERHEID.GEWEIGERD);
    assert.match(a.waarom, /twee vragen/);
  });
});

describe('resolutie — de volledige route, met een stubzoeker', () => {
  test('de engine-naad: 0202 gaat als GM0202 naar de bron', async () => {
    const z = stub(GEMETEN);
    const a = await resolveerGebied({ soort: 'gemeente', code: '0202', jaargang: 2026 }, { zoeker: z.fn });
    assert.equal(a.zekerheid, ZEKERHEID.EENDUIDIG);
    assert.equal(a.status, STATUS.GEMETEN);
    assert.equal(a.gebied.identificatie, 'GM0202');
    assert.equal(a.gebied.naam, 'Arnhem');
    assert.equal(a.gebied.sleutel_jaargang, 'gemeente:GM0202@2026');
    assert.equal(z.aanroepen.length, 1);
    assert.equal(z.aanroepen[0].statcode, 'GM0202', 'de bron kent 0202 niet; dat was de gemeten naadfout');
    /* DE PARAMETER HEET `jaarcode` EN NIET `jaargang`. De adapter noemt hem zo
       (gemeten in zijn signatuur); wie `jaargang` meegeeft, krijgt stil de
       standaardwaarde 'dit jaar' en daarmee een andere jaargang dan gevraagd.
       Deze regel is de reden dat die fout in deze werkstroom is gevonden. */
    assert.equal(z.aanroepen[0].jaarcode, 2026, 'de jaargang gaat mee onder de naam die de adapter kent');
    assert.equal(z.aanroepen[0].jaargang, undefined);
  });

  test('een MEERDUIDIGE naam raakt het netwerk NIET', async () => {
    const z = stub(GEMETEN);
    const register = { gemeenten: { gemeenten: [
      { gemeentecode: '0373', naam: 'Bergen (NH)', aliassen: [] },
      { gemeentecode: '0893', naam: 'Bergen (L)', aliassen: [] },
    ] } };
    const a = await resolveerGebied({ soort: 'gemeente', naam: 'Bergen' }, { zoeker: z.fn, register });
    assert.equal(a.zekerheid, ZEKERHEID.MEERDUIDIG);
    assert.equal(a.kandidaten.length, 2);
    assert.equal(z.aanroepen.length, 0, 'een vraag zonder antwoord hoort geen bron te belasten');
  });

  test('een eenduidige naam gaat met de CODE naar de bron, niet met de naam', async () => {
    const z = stub(GEMETEN);
    const register = { gemeenten: { gemeenten: [{ gemeentecode: '0202', naam: 'Arnhem', aliassen: [] }] } };
    const a = await resolveerGebied({ soort: 'gemeente', naam: 'Arnhem', jaargang: 2026 }, { zoeker: z.fn, register });
    assert.equal(a.zekerheid, ZEKERHEID.EENDUIDIG);
    assert.equal(z.aanroepen[0].statcode, 'GM0202');
    assert.equal(z.aanroepen[0].naam, undefined, 'een naam uit de Locatieserver mag geen zoeksleutel bij de bron zijn');
  });

  test('zonder register is een naam niet op te lossen, en dat is een weigering', async () => {
    const z = stub(GEMETEN);
    const a = await resolveerGebied({ soort: 'gemeente', naam: 'Arnhem' }, { zoeker: z.fn });
    assert.equal(a.zekerheid, ZEKERHEID.GEWEIGERD);
    assert.equal(z.aanroepen.length, 0);
  });

  test('een wijk op naam wordt geweigerd: dat register bestaat hier niet', async () => {
    const z = stub(GEMETEN);
    const a = await resolveerGebied({ soort: 'wijk', naam: 'Malburgen-West' }, { zoeker: z.fn, register: {} });
    assert.equal(a.zekerheid, ZEKERHEID.GEWEIGERD);
    assert.match(a.waarom, /geen wijkregister/);
    assert.match(a.waarom, /punt/);
    assert.equal(z.aanroepen.length, 0);
  });

  test('een punt is de route die bij wijk en buurt werkt', async () => {
    const z = stub({ ...GEMETEN, waarde: { ...ARNHEM_WAARDE, rubriek: 'wijk', identificatie: 'WK020216', naam: 'Malburgen-West', jaarcode: 2025, einddatum: '2025-12-31T23:59:59Z' } });
    const a = await resolveerGebied({ soort: 'wijk', punt: [190400, 442400], jaargang: 2025 }, { zoeker: z.fn });
    assert.equal(a.zekerheid, ZEKERHEID.EENDUIDIG);
    assert.equal(a.gebied.identificatie, 'WK020216');
    assert.equal(a.wijze, WIJZE.PUNT);
    assert.deepEqual(z.aanroepen[0].punt, [190400, 442400]);
    assert.equal(z.aanroepen[0].stelsel, 'RD', 'een grens in graden snijdt in de BAG nul panden');
  });

  test('een verlopen jaargang levert een leesbare reden en de diagnose erbij', async () => {
    /* Dit is letterlijk wat de adapter in deze sessie gaf voor PV25 met
       jaarcode 2025. */
    const z = stub({
      status: STATUS.ONBEKEND, waarde: null,
      waarom: "'Gelderland' (PV25) heeft einddatum 2025-12-31T23:59:59Z en is dus een opgeheven of gewijzigd gebied. Vraag een actuele jaarcode op, of geef historisch: true mee wanneer een historische indeling juist de bedoeling is.",
      verlopen: { identificatie: 'PV25', naam: 'Gelderland', einddatum: '2025-12-31T23:59:59Z', jaarcode: 2025 },
      bron: 'CBS Gebiedsindelingen', bron_url: 'https://api.pdok.nl/cbs/gebiedsindelingen/ogc/v1',
    });
    const a = await resolveerGebied({ soort: 'provincie', code: 'PV25', jaargang: 2025 }, { zoeker: z.fn });
    assert.equal(a.zekerheid, ZEKERHEID.GEEN);
    assert.equal(a.gebied, null);
    assert.match(a.waarom, /einddatum 2025-12-31/);
    assert.equal(a.verlopen.naam, 'Gelderland', 'wat er gevonden is, blijft zichtbaar als diagnose');
  });

  test('een punt zonder treffer draagt de suggestie van de vorige jaargang', async () => {
    const z = stub({
      status: STATUS.ONBEKEND, waarde: null,
      waarom: 'de dienst kent voor jaarcode 2026 geen wijk op dit punt',
      suggestie: { jaarcode: 2025, toelichting: 'jaarcode 2025 levert voor deze rubriek wél gebieden.' },
    });
    const a = await resolveerGebied({ soort: 'wijk', punt: [190400, 442400], jaargang: 2026 }, { zoeker: z.fn });
    assert.equal(a.zekerheid, ZEKERHEID.GEEN);
    assert.equal(a.suggestie_jaargang, 2025, 'wijk en buurt hebben in jaargang 2026 NUL gebieden (gemeten)');
  });

  test('een storing is FOUT en nooit "niet gevonden"', async () => {
    const z = stub({ status: STATUS.FOUT, waarde: null, waarom: 'de bron gaf 503' });
    const a = await resolveerGebied({ soort: 'gemeente', code: 'GM0202' }, { zoeker: z.fn });
    assert.equal(a.status, STATUS.FOUT);
    assert.equal(a.gebied, null);
    assert.match(a.waarom, /503/);
  });

  test('een licentieweigering blijft een weigering', async () => {
    const z = stub({ status: STATUS.GEWEIGERD, waarde: null, waarom: 'de collectiewortel draagt geen licentieverwijzing' });
    const a = await resolveerGebied({ soort: 'gemeente', code: 'GM0202' }, { zoeker: z.fn });
    assert.equal(a.zekerheid, ZEKERHEID.GEWEIGERD);
    assert.equal(a.status, STATUS.GEWEIGERD);
  });

  test('de kandidaten van de adapter worden overgenomen en niet herleid tot één', async () => {
    const z = stub({
      status: STATUS.ONBEKEND, waarde: null, bevestiging_nodig: true,
      kandidaten: [{ identificatie: 'WK020201', naam: 'Centrum' }, { identificatie: 'WK026801', naam: 'Centrum' }],
      waarom: "'Centrum' past op 2 gebieden in jaarcode 2025",
    });
    const a = await resolveerGebied({ soort: 'wijk', punt: [190400, 442400], jaargang: 2025 }, { zoeker: z.fn });
    assert.equal(a.zekerheid, ZEKERHEID.MEERDUIDIG);
    assert.equal(a.kandidaten.length, 2);
    assert.equal(a.bevestiging_nodig, true);
  });

  test('land en bedrijventerrein komen niet uit deze dienst en worden geweigerd', async () => {
    const z = stub(GEMETEN);
    const l = await resolveerGebied({ soort: 'land', code: 'NL' }, { zoeker: z.fn });
    assert.equal(l.zekerheid, ZEKERHEID.GEWEIGERD);
    assert.match(l.waarom, /geen landcollectie|LAND_NL/);
    const t = await resolveerGebied({ soort: 'bedrijventerrein', code: '812' }, { zoeker: z.fn });
    assert.equal(t.zekerheid, ZEKERHEID.GEWEIGERD);
    assert.match(t.waarom, /IBIS/);
    assert.equal(z.aanroepen.length, 0);
  });

  test('zonder code, naam én punt wordt er niets gekozen', async () => {
    const z = stub(GEMETEN);
    const a = await resolveerGebied({ soort: 'gemeente' }, { zoeker: z.fn });
    assert.equal(a.zekerheid, ZEKERHEID.GEWEIGERD);
    assert.match(a.waarom, /willekeurig/);
    assert.equal(z.aanroepen.length, 0);
  });
});
