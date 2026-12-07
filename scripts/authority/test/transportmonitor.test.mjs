/* ============================================================================
   TOETS — MONITOR ALTERNATIEVE TRANSPORTMOGELIJKHEDEN
   ----------------------------------------------------------------------------
   DEZE SUITE IS DE BASISLIJN VAN HET REGISTER. Elk getal hieronder is een
   LITERAL, gemeten op 3 december 2026 in
   `data/netbeheerders/transportvormen.json` versie 1.0.0. Wordt het register
   uitgebreid, dan wordt deze suite rood — en dat is de bedoeling: een monitor
   die stil van 39 naar 41 vormen gaat, heeft twee vormen zonder dat iemand ze
   heeft gelezen.

   DE PEILDATUM STAAT VAST. `verouderdWaarom()` rekent met de dag van vandaag;
   zonder vaste peildatum zou deze suite over een half jaar rood worden op een
   verouderingsdrempel in plaats van op een echte wijziging.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { maakProduct, SLEUTEL, TITEL, BRONNEN, STATUSLABEL, tellingPerGemeente } from '../producten/transportmonitor.mjs';

const PEIL = '2026-12-03';
const product = maakProduct({ peildatum: PEIL });

const kern = (s) => product.kerncijfers.find((c) => c.sleutel === s);
const item = (s) => product.items.find((i) => i.sleutel === s);

describe('het register achter dit product', () => {
  test('de registerpoort van netbeheerder-intelligence staat groen', () => {
    assert.equal(product.registerpoort.ok, true);
    assert.deepEqual(product.registerpoort.bevindingen, []);
  });

  test('39 vormen, 7 netbeheerders, 11 families, 4 landelijke posten', () => {
    assert.equal(product.items.length, 39);
    assert.equal(kern('vormen_totaal').waarde, 39);
    assert.equal(kern('netbeheerders').waarde, 7);
    assert.equal(kern('landelijk').waarde, 4);
    assert.equal(new Set(product.items.map((i) => i.familie)).size, 11);
  });

  test('28 van de 39 vormen hebben een aanvraagroute op de gemeten pagina', () => {
    assert.equal(kern('aanvraagbaar').waarde, 28);
  });

  test('de statusverdeling is die van het register', () => {
    const per = {};
    for (const i of product.items) per[i.status] = (per[i.status] || 0) + 1;
    assert.deepEqual(per, {
      BESCHIKBAAR: 2,
      VOORWAARDELIJK: 25,
      PILOT: 2,
      AANGEKONDIGD: 4,
      NIET_BESCHIKBAAR: 3,
      ONBEKEND: 3,
    });
  });

  test('elke vorm draagt een bron-URL met een ophaaldatum', () => {
    for (const i of product.items) {
      assert.ok(i.bron.url, `${i.sleutel} heeft geen bron-URL`);
      assert.match(i.bron.opgehaald, /^\d{4}-\d{2}-\d{2}$/, `${i.sleutel} heeft geen ophaaldatum`);
    }
  });
});

describe('de gemeentetelling', () => {
  test('342 gemeenten getoetst, 10 zonder aanwijsbare netbeheerder', () => {
    assert.equal(kern('gemeenten_getoetst').waarde, 342);
    const t = tellingPerGemeente({ nu: PEIL });
    assert.equal(t.gemeenten_geteld, 342);
    assert.equal(t.gemeenten_zonder_netbeheerder, 10);
    assert.match(t.waarom_zonder_netbeheerder, /onbepaalbaarheid en geen nul/);
  });

  test('een reguliere ATO geldt in 332 gemeenten: 342 min de 10 verdeelde', () => {
    const ato = item('ato_regulier');
    assert.equal(ato.cijfers[0].sleutel, 'gemeenten_aantoonbaar');
    assert.equal(ato.cijfers[0].waarde, 332);
    assert.equal(ato.cijfers[0].herkomst, 'AFGELEID');
    assert.equal(ato.cijfers[0].gemeten, PEIL);
  });

  test('Blokstroom bij Liander geldt in 19 gemeenten: Fryslân plus Noordoostpolder', () => {
    assert.equal(item('blokstroom_liander').cijfers[0].waarde, 19);
  });

  test('een landelijke post telt landelijk en niet lokaal', () => {
    const g = item('gopacs_platform');
    assert.equal(g.landelijk, true);
    assert.equal(g.cijfers[0].waarde, 342);
    assert.match(g.cijfers[0].let_op, /Landelijk is GEEN lokale beschikbaarheid/);
    assert.deepEqual(g.telling, { lokaal: 0, mogelijk: 0, uitgesloten: 0, landelijk: 342 });
  });
});

describe('de veroudering op de peildatum', () => {
  test('drie vormen zijn verouderd, alle drie op de datum van de bron zelf', () => {
    const oud = product.items.filter((i) => i.verouderd);
    assert.equal(oud.length, 3);
    assert.deepEqual(oud.map((i) => i.sleutel).sort(), [
      'blokstroom_coteq', 'raamcontract_csp_landelijk', 'reststroom_coteq',
    ]);
    for (const i of oud) {
      assert.deepEqual(i.verouderd_redenen.map((r) => r.code), ['OUDE_BRON']);
    }
    assert.equal(kern('verouderd').waarde, 3);
  });

  test('de twee grenzen zijn 180 en 365 dagen', () => {
    assert.deepEqual(product.actualiteit.grenzen, { max_ophaaldagen: 180, max_brondagen: 365 });
    assert.equal(product.actualiteit.bron_actualiteitsdatum, '2026-11-30');
  });
});

describe('de rechten van dit product', () => {
  test('intern, en openbaar niet: het register heeft geen gemeten licentie', () => {
    assert.equal(product.uitgifte.stand, 'INTERN');
    assert.equal(product.uitgifte.publicatie_mogelijk, false);
    assert.deepEqual(BRONNEN.map((b) => b.sleutel), [
      'transportvormenregister', 'netbeheerder_register', 'cbs_gebiedsindelingen',
    ]);
  });

  test('de twee verplichte creditregels staan in het product', () => {
    assert.deepEqual(product.uitgifte.credits, [
      'Netbeheergebieden: Stichting Mijnaansluiting.nl. Gemeentegrenzen: CBS Gebiedsindelingen, CC BY 4.0.',
      'CBS Gebiedsindelingen — CC BY 4.0',
    ]);
  });
});

describe('de vorm van het product', () => {
  test('sleutel en titel liggen vast; daar hangen de bestandspaden aan', () => {
    assert.equal(SLEUTEL, 'transportvormen');
    assert.equal(TITEL, 'Monitor alternatieve transportmogelijkheden');
    assert.equal(product.sleutel, 'transportvormen');
  });

  test('drie filters: 6 statussen, 11 families, 7 netbeheerders', () => {
    assert.deepEqual(product.filters.map((f) => [f.naam, f.posten.length]), [
      ['status', 6], ['familie', 11], ['netbeheerder', 7],
    ]);
  });

  test('de vergelijking is familie x netbeheerder en legt uit wat leeg betekent', () => {
    assert.equal(product.vergelijking.rijen.length, 11);
    assert.equal(product.vergelijking.kolommen.length, 7);
    assert.match(product.vergelijking.lege_cel_betekent, /geen streepje en geen nul/);
    assert.match(product.vergelijking.landelijk_niet_in_de_tabel, /^De 4 landelijke posten/);
    for (const rij of product.vergelijking.rijen) {
      for (const cel of rij.cellen) {
        assert.ok(String(cel.tekst).trim().length > 0, 'een cel zonder tekst zou als streepje lezen');
        assert.ok(String(cel.titel).trim().length > 0, 'elke cel draagt een uitleg');
      }
    }
  });

  test('de statuslabels zijn de zeven van het register', () => {
    assert.equal(Object.keys(STATUSLABEL).length, 7);
    assert.equal(STATUSLABEL.ONBEKEND, 'Niet gemeten');
  });

  test('de gaten noemen TenneT, Coteq en Rendo en de niet-beoordeelde pagina\'s', () => {
    const tekst = product.gaten.map((g) => `${g.wat} ${g.waarom}`).join('\n');
    assert.match(tekst, /TENNET\. De site van TenneT antwoordt met HTTP 403/);
    assert.match(tekst, /COTEQ/);
    assert.match(tekst, /RENDO/);
    assert.match(tekst, /Gemeten maar niet beoordeeld/);
    assert.equal(product.gaten.length, 17);
  });

  test('de CTA belooft geen capaciteit en geen vergoeding', () => {
    assert.match(product.cta.waarmaakbaar_omdat, /Er wordt geen capaciteit en geen vergoeding beloofd/);
  });

  test('elke vorm met een gebiedsregel die niet te bepalen is, noemt dat als gat', () => {
    const perStation = product.items.filter((i) => i.geo.soort === 'PER_STATION');
    assert.ok(perStation.length > 0, 'er zijn vormen die per station worden beoordeeld');
    for (const i of perStation) {
      assert.ok(
        i.gaten.some((g) => /transformatorstation/.test(g.waarom)),
        `${i.sleutel} noemt de stationskoppeling niet als gat`,
      );
    }
  });
});
