/* ============================================================================
   TOETS — SUBSIDIE- EN WETGEVINGSMONITOR
   ----------------------------------------------------------------------------
   VIER DINGEN DIE DEZE SUITE MOET BEWIJZEN:

     1. Dit product doet GEEN uitspraak over een adres of een onderneming. Het
        kent alleen standen over een REGELING, en de statussen van
        `beoordeelVerplichtingen()` (VASTGESTELD, MOGELIJK,
        NIET_VAN_TOEPASSING) komen er niet in voor.
     2. De twee registers houden hun eigen meetdatum. De wetteksten zijn van
        2026-11-30 en de subsidiebedragen van 2026-11-29; één datum voor beide
        zou een van de twee onwaar maken.
     3. De interne prijsposten lekken niet. Het prijsregister draagt zes posten
        met zichtbaarheid INTERN, en geen van hun sleutels komt in dit product
        voor.
     4. Elke verplichting noemt haar open punten. Gemeten op 3 december 2026
        hebben alle 13 er minstens één, en dus staat er niets op
        "toepasselijkheid rond".
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { maakProduct, SLEUTEL, BRONNEN, REGELINGSTAND, standVan } from '../producten/wetgevingsmonitor.mjs';
import { interneSleutels } from '../producten/poort.mjs';

const PEIL = '2026-12-03';
const product = maakProduct({ peildatum: PEIL });

const kern = (s) => product.kerncijfers.find((c) => c.sleutel === s);
const item = (s) => product.items.find((i) => i.sleutel === s);

describe('het verplichtingenregister', () => {
  test('13 verplichtingen, 11 gelden op de peildatum en 2 gaan later in', () => {
    assert.equal(product.items.length, 13);
    assert.equal(kern('verplichtingen').waarde, 13);
    assert.equal(kern('geldt_nu').waarde, 11);
    assert.equal(kern('gaat_later_in').waarde, 2);
  });

  test('de twee die later ingaan zijn de EED-energiebeheersysteemplicht en de CO2-grenswaarde', () => {
    const later = product.items.filter((i) => i.stand === REGELINGSTAND.GAAT_LATER_IN);
    assert.deepEqual(later.map((i) => i.sleutel).sort(), [
      'co2_grenswaarde_werkgebonden_mobiliteit', 'energiebeheersysteem_herziene_eed',
    ]);
    assert.deepEqual(later.map((i) => i.ingangsdatum).sort(), ['2027-10-11', '2050-01-01']);
  });

  test('alle 13 dragen ten minste één open punt, samen 53', () => {
    assert.equal(kern('met_open_punt').waarde, 13);
    assert.equal(product.items.reduce((s, i) => s + i.gaten.length, 0), 53);
    assert.match(kern('met_open_punt').let_op, /niet in machineleesbare criteria is omgezet/);
  });

  test('de productgaten zijn de 53 open punten plus twee eigen bevindingen', () => {
    assert.equal(product.gaten.length, 55);
    const wat = product.gaten.map((g) => g.wat);
    assert.ok(wat.includes('De leesbare wetsartikel-URL is niet opgehaald'));
    assert.ok(wat.includes('De ingangsdatum van de subsidieregeling is niet vastgesteld'));
  });

  test('de standen zijn uitspraken over de REGELING en niet over een adres', () => {
    assert.deepEqual(Object.keys(REGELINGSTAND), [
      'GELDT_OP_DE_PEILDATUM', 'GAAT_LATER_IN', 'INGANGSDATUM_ONBEKEND',
    ]);
    const tekst = JSON.stringify(product);
    for (const verboden of ['VASTGESTELD', 'NIET_VAN_TOEPASSING', 'ONVOLDOENDE_GEGEVENS']) {
      assert.ok(!tekst.includes(`"${verboden}"`), `de adresstatus ${verboden} hoort hier niet`);
    }
  });

  test('standVan() leest alleen de ingangsdatum en zegt waarom', () => {
    assert.equal(standVan({ ingangsdatum: null }, PEIL).stand, 'INGANGSDATUM_ONBEKEND');
    assert.equal(standVan({ ingangsdatum: '2050-01-01' }, PEIL).stand, 'GAAT_LATER_IN');
    assert.equal(standVan({ ingangsdatum: '2050-01-01' }, PEIL).dagen, 8430);
    assert.equal(
      standVan({ ingangsdatum: '2024-01-01', ingangsdatum_grondslag: 'Stb. 2023, 113' }, PEIL).stand,
      'GELDT_OP_DE_PEILDATUM',
    );
  });
});

describe('één verplichting: de energiebesparingsplicht voor de activiteit', () => {
  const v = item('energiebesparingsplicht_activiteit');

  test('de grondslag draagt regeling, artikel, toestand en het bewijsadres', () => {
    assert.equal(v.grondslag.regeling, 'Besluit activiteiten leefomgeving');
    assert.equal(v.grondslag.artikel, 'artikel 5.15');
    assert.equal(v.grondslag.toestand, '2026-11-20');
    assert.equal(v.grondslag.bwb_id, 'BWBR0041330');
    assert.equal(v.grondslag.opgehaald, '2026-11-30');
    assert.equal(v.grondslag.http_status, 200);
    assert.match(v.grondslag.url, /^https:\/\/repository\.officiele-overheidspublicaties\.nl\//);
  });

  test('de leesbare wetsartikel-URL staat er, maar als NIET gemeten', () => {
    assert.equal(v.grondslag.leesbare_url_gemeten, false);
    assert.match(v.grondslag.leesbare_url, /^https:\/\/wetten\.overheid\.nl\//);
  });

  test('de twee drempels zijn getallen met het artikel als bron', () => {
    assert.deepEqual(v.cijfers.map((c) => [c.sleutel, c.waarde]), [
      ['energieverbruik_min_kwh', 50000],
      ['aardgasequivalent_min_m3', 25000],
    ]);
    assert.equal(v.cijfers[0].gemeten, '2026-11-30');
    assert.equal(v.cijfers[0].credit, 'Wettekst via KOOP (officielebekendmakingen.nl)');
    assert.match(v.cijfers[0].bron, /artikel 5\.15, toestand 2026-11-20$/);
  });

  test('de criteria-logica legt uit dat één van de twee grenzen volstaat', () => {
    assert.match(v.criteria_logica, /zodra een van de twee grenzen wordt gehaald/);
  });
});

describe('de subsidiekant', () => {
  test('16 posten leveren 28 gemeten bedragen op: 14 losse en twee staffels van zeven', () => {
    assert.equal(product.subsidies.length, 16);
    assert.equal(product.subsidies.flatMap((s) => s.cijfers).length, 28);
    assert.equal(kern('subsidiebedragen').waarde, 28);
    const staffels = product.subsidies.filter((s) => s.cijfers.length > 1);
    assert.equal(staffels.length, 2);
    assert.deepEqual(staffels.map((s) => s.cijfers.length), [7, 7]);
  });

  test('de bedragen dragen hun eigen meetdatum en geldigheid', () => {
    const c = product.subsidies.flatMap((s) => s.cijfers)[0];
    assert.equal(c.gemeten, '2026-11-29');
    assert.match(c.dekking, /geldig van 2026-11-29 tot en met 2026-12-18/);
    assert.equal(c.credit, 'Subsidiebedragen: RVO — SPRILA');
  });

  test('de ondergrens per locatie is 2.500 euro', () => {
    const c = product.subsidies
      .flatMap((s) => s.cijfers)
      .find((x) => x.sleutel === 'sprila_ondergrens_per_locatie');
    assert.equal(c.waarde, 2500);
    assert.equal(c.eenheid, 'euro');
  });

  test('geen enkele interne prijspost komt in dit product voor', () => {
    const sleutels = interneSleutels();
    assert.deepEqual(sleutels, [
      'pv_inkoop_per_kwp', 'batterij_inkoop_per_kwh', 'laadstation_ac_inkoop_per_stuk',
      'montage_uurtarief_intern', 'brutomarge_doel_deel', 'kortingsruimte_max_deel',
    ]);
    const tekst = JSON.stringify(product);
    for (const s of sleutels) assert.ok(!tekst.includes(s), `${s} lekt in dit product`);
  });

  test('het budgetvoorbehoud van de bron reist mee in de bronmeting', () => {
    const v = product.bronmeting.subsidie.voorbehoud.join(' ');
    assert.match(v, /Een subsidiebedrag is geen toekenning/);
    assert.match(v, /al overtekend/);
  });
});

describe('de agenda', () => {
  test('vijf data in de toekomst, de eerste de sluiting van de subsidieronde', () => {
    assert.equal(product.agenda.length, 5);
    assert.equal(product.agenda[0].datum, '2026-12-18');
    assert.equal(product.agenda[0].dagen, 15);
    assert.match(product.agenda[0].wat, /^SPRILA/);
  });

  test('de agenda staat op datum en elke post draagt haar bron', () => {
    const data = product.agenda.map((a) => a.datum);
    assert.deepEqual(data, [...data].sort());
    assert.deepEqual(data, ['2026-12-18', '2027-10-11', '2027-12-01', '2027-12-01', '2050-01-01']);
    for (const a of product.agenda) assert.ok(a.bron && a.bron.length > 5, `${a.datum} zonder bron`);
  });
});

describe('de rechten en de belofte', () => {
  test('twee bronnen; rvo_subsidies staat op publiek: false en sluit openbaar', () => {
    assert.deepEqual(BRONNEN.map((b) => b.sleutel), ['wetten_overheid', 'rvo_subsidies']);
    assert.equal(product.uitgifte.stand, 'INTERN');
    assert.equal(product.uitgifte.publicatie_mogelijk, false);
    assert.match(product.uitgifte.waarom, /rvo_subsidies/);
  });

  test('de twee voorgeschreven creditregels staan in het product', () => {
    assert.deepEqual(product.uitgifte.credits, [
      'Wettekst via KOOP (officielebekendmakingen.nl)',
      'Subsidiebedragen: RVO — SPRILA',
    ]);
  });

  test('de weigering om naleving te beloven staat in het product, zonder uitzondering', () => {
    assert.equal(product.weigering.toegestaan, false);
    assert.equal(product.weigering.status, 'GEWEIGERD');
    assert.match(product.weigering.antwoord, /^Nee\./);
    assert.equal(product.weigering.waarom.length, 3);
  });

  test('de sleutel ligt vast; daar hangt de map aan', () => {
    assert.equal(SLEUTEL, 'subsidie-en-wetgevingsmonitor');
  });
});

describe('de vergelijking: welk gegeven hoort bij welke verplichting', () => {
  test('13 kolommen en één rij per uniek benodigd gegeven', () => {
    assert.equal(product.vergelijking.kolommen.length, 13);
    assert.ok(product.vergelijking.rijen.length >= 20);
    for (const rij of product.vergelijking.rijen) {
      assert.equal(rij.cellen.length, 13);
      assert.ok(rij.cellen.some((c) => c.tekst === 'nodig'), `${rij.label} wordt door niemand gevraagd`);
    }
  });

  test('elke cel draagt een uitleg, ook de lege', () => {
    for (const rij of product.vergelijking.rijen) {
      for (const cel of rij.cellen) assert.ok(cel.titel.length > 10);
    }
    assert.match(product.vergelijking.lege_cel_betekent, /uitspraak over het register/);
  });
});
