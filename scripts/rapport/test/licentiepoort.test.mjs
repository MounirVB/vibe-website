/* ============================================================================
   LICENTIEPOORT — TESTS
   ----------------------------------------------------------------------------
   De poort bestaat omdat een onafhankelijke beoordelaar vijf licentiefouten
   vond in een rapport waarvan alle poorten PASS gaven. Dezelfde fout mag deze
   poort niet overkomen: de tests hieronder zijn daarom overwegend NEGATIEF.
   Een poort die alleen groen is op een goed document, bewijst niets.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { toetsLicenties, sleutelVoor, gebruikteBronnen, BRONSLEUTEL } from '../licentiepoort.mjs';
import { RECHTEN } from '../bronnen.mjs';
import { MODULESTATUS } from '../modules.mjs';

/** Een rapportje met één regel uit één bron. */
function rapportMet(bron, { status = MODULESTATUS.GEREED } = {}) {
  return {
    status: 'GEREED',
    modules: [{
      naam: 'Proef', sleutel: 'proef', status,
      blokken: [{ soort: 'kenmerken', regels: [{ label: 'Iets', waarde: '1', bron }] }],
      bronnen: [bron],
    }],
  };
}

/* Een document dat elke credit draagt, zodat L3 niet meeruist wanneer een
   test alleen L1 of L2 wil toetsen. */
const ALLE_CREDITS = Object.values(RECHTEN)
  .map((r) => r.credit_print || r.credit).filter(Boolean).join(' · ');

describe('L1 · een onbekende bron is een bevinding, geen stilte', () => {
  test('een bron die niet in BRONSLEUTEL staat wordt afgekeurd', () => {
    const u = toetsLicenties(rapportMet('Kadaster Koopsommenregister'), ALLE_CREDITS);
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((b) => b.code === 'L1'), JSON.stringify(u.bevindingen));
  });

  test('eigen gegevens en gebruikersinvoer zijn geen bron', () => {
    for (const bron of ['aanname van Vibe Energy', 'berekend uit de stappen hierboven', 'door u opgegeven']) {
      const u = toetsLicenties(rapportMet(bron), ALLE_CREDITS);
      assert.equal(u.ok, true, `'${bron}' werd als externe bron gelezen`);
    }
  });

  test('elke sleutel in BRONSLEUTEL bestaat ook in RECHTEN', () => {
    for (const [, sleutel] of BRONSLEUTEL) {
      if (sleutel.startsWith('_')) continue;
      assert.ok(RECHTEN[sleutel], `BRONSLEUTEL wijst naar '${sleutel}', maar RECHTEN kent die niet`);
    }
  });
});

describe('L2 · een verboden bron mag geen waarde dragen', () => {
  test('de Locatieserver wordt afgekeurd als bron van een waarde', () => {
    const u = toetsLicenties(rapportMet('PDOK Locatieserver'), ALLE_CREDITS);
    assert.equal(u.ok, false);
    const b = u.bevindingen.find((x) => x.code === 'L2');
    assert.ok(b, 'L2 vuurde niet');
    assert.match(b.waarom, /klantrapport: false/);
  });

  test('EP-Online wordt afgekeurd — ook al hebben wij straks een sleutel', () => {
    const u = toetsLicenties(rapportMet('EP-Online'), ALLE_CREDITS);
    assert.ok(u.bevindingen.some((x) => x.code === 'L2'));
  });

  test('de capaciteitskaart wordt NIET meer afgekeurd, en draagt haar credit', () => {
    /* OMGEKEERD OP 30 NOVEMBER 2026. Deze toets pinde vast dat de
       capaciteitskaart op licentiegrond werd geweigerd. De directie heeft de
       kaart vrijgegeven en de rechten per gebruiksvorm zijn bij de bron
       gemeten: klantrapport en datavisualisatie mogen, een openbare pagina en
       commerciële herpublicatie niet.

       Wat WEL blijft gelden, en wat deze toets nu bewaakt: de bron draagt een
       creditplicht, en zonder die regel in het document hoort L3 te vuren. */
    const u = toetsLicenties(rapportMet('Capaciteitskaart elektriciteitsnet, Netbeheer Nederland'), ALLE_CREDITS);
    assert.ok(!u.bevindingen.some((x) => x.code === 'L2'),
      'de capaciteitskaart wordt nog als verboden bron gelezen');

    const zonderCredit = toetsLicenties(
      rapportMet('Capaciteitskaart elektriciteitsnet, Netbeheer Nederland'),
      ALLE_CREDITS.replace('Capaciteitskaart elektriciteitsnet, Netbeheer Nederland', ''),
    );
    assert.ok(zonderCredit.bevindingen.some((x) => x.code === 'L3'),
      'zonder de creditregel hoort L3 te vuren');
  });

  test('een LEGE module draagt geen waarde en vuurt dus niet', () => {
    /* Een module die zegt "wij hebben dit niet" noemt zijn bron wél, maar
       publiceert er niets uit. Die mag niet als overtreding tellen, anders
       wordt de poort afgezet.

       DE FIXTURE IS OP 3 DECEMBER 2026 GECORRIGEERD, en dat hoort hier te
       staan. Hij droeg `status: LEEG` MÉT een gevuld blok
       (`regels: [{label:'Iets', waarde:'1', bron}]`) en eiste `ok === true`.
       Daarmee pinde deze toets precies het gat vast dat een beoordelaar vond:
       de STATUS besliste of er getoetst werd, niet de INHOUD, dus een module
       kon op LEEG staan en toch waarden publiceren.

       De BEDOELING van de toets blijft onaangeroerd — een werkelijk lege
       module publiceert niets en vuurt niet — en de fixture doet nu wat die
       bedoeling zegt. Dat is ook de vorm die de uitgeleverde set heeft:
       gemeten, alle drie de LEEG-modules daar dragen nul blokken.
       `scripts/rapport/test/bronplicht.test.mjs` pint de andere kant vast:
       LEEG mét een gevuld blok hoort wél te vuren. */
    const leeg = {
      status: 'GEREED',
      modules: [{
        naam: 'Proef', sleutel: 'proef', status: MODULESTATUS.LEEG,
        waarom: 'Wij hebben hierover geen gegevens.',
        blokken: [], bronnen: ['EP-Online'],
      }],
    };
    const u = toetsLicenties(leeg, ALLE_CREDITS);
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
  });
});

describe('L3 · de verplichte bronvermelding moet in het DOCUMENT staan', () => {
  const metDak = rapportMet('3DBAG');

  test('zonder de 3DBAG-creditregel faalt de poort', () => {
    const u = toetsLicenties(metDak, '<p>Een document zonder enige bronvermelding.</p>');
    assert.equal(u.ok, false);
    const b = u.bevindingen.find((x) => x.code === 'L3');
    assert.ok(b, 'L3 vuurde niet');
    assert.match(b.waarom, /3DBAG door tudelft3d en 3DGI/);
  });

  test('met de creditregel slaagt hij', () => {
    const u = toetsLicenties(metDak, `<p>${RECHTEN.drie_d_bag.credit_print}</p>`);
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
  });

  test('een HALVE creditregel telt niet', () => {
    /* "© 3DBAG" zonder de rest is geen attributie. */
    const u = toetsLicenties(metDak, '<p>© 3DBAG</p>');
    assert.equal(u.ok, false);
  });

  test('de credit mag ge-escapet in de HTML staan', () => {
    const u = toetsLicenties(rapportMet('CBS OData, tabel 81575NED'),
      '<p>Bron: CBS, CC BY 4.0 &quot;Vestigingen&quot;</p>');
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
  });

  test('zonder document draait L3 niet, maar L1 en L2 wel', () => {
    const u = toetsLicenties(rapportMet('3DBAG'), null);
    assert.equal(u.ok, true, 'L3 hoort over te slaan zonder document');
    const v = toetsLicenties(rapportMet('PDOK Locatieserver'), null);
    assert.equal(v.ok, false, 'L2 hoort ook zonder document te draaien');
  });
});

describe('de poort op echte rapporten', () => {
  test('gebruikteBronnen vindt de bron van elke regel én van elke rekenstap', () => {
    const r = {
      modules: [{
        sleutel: 'dak', status: MODULESTATUS.GEREED,
        blokken: [
          { soort: 'kenmerken', regels: [{ label: 'A', waarde: '1', bron: '3DBAG' }] },
          { soort: 'rekenstap', stappen: [{ wat: 'B', getal: '2', bron: 'PVGIS' }, { wat: 'C' }] },
        ],
        bronnen: ['3DBAG'],
      }],
    };
    const g = gebruikteBronnen(r);
    assert.ok(g.some((x) => x.bron === '3DBAG'));
    assert.ok(g.some((x) => x.bron === 'PVGIS'));
    /* Drie: de kenmerkregel, de rekenstap mét bron, en `m.bronnen`. Stap C
       draagt geen bron en levert er dus geen op. Dat zij ook geen getal heeft,
       doet sinds 3 december 2026 niet meer mee — een stap die een bron noemt,
       wordt getoetst met of zonder getal. */
    assert.equal(g.length, 3, 'een stap zonder bron hoort niet mee te tellen');
  });

  test('sleutelVoor herkent de bronnamen zoals ze in het rapport staan', () => {
    const paren = [
      ['PDOK BAG WFS (bag:verblijfsobject)', 'pdok_bag_wfs'],
      ['PDOK BAG WFS (bag:pand)', 'pdok_bag_wfs'],
      ['3DBAG', 'drie_d_bag'],
      ['PVGIS (JRC, Europese Commissie)', 'pvgis'],
      ['PDOK Bestuurlijke Gebieden (Kadaster), laag gemeentegebied', 'bestuurlijke_gebieden'],
      ['CBS OData, tabel 81575NED "Vestigingen van bedrijven; bedrijfstak, gemeente"', 'cbs'],
      ['Netbeheerderregister (eigen afgeleide uit mijnaansluiting open data)', 'netbeheerder_register'],
      ['Eigen projectregister', 'projecten_eigen'],
    ];
    for (const [naam, verwacht] of paren) {
      assert.equal(sleutelVoor(naam), verwacht, `'${naam}'`);
    }
  });

  test('de Locatieserver wordt NIET als BAG gelezen', () => {
    /* De volgorde in BRONSLEUTEL doet ertoe: 'PDOK Locatieserver' bevat geen
       'bag wfs', maar een slordig patroon zou het alsnog kunnen vangen. */
    assert.equal(sleutelVoor('PDOK Locatieserver'), 'pdok_locatieserver');
    assert.equal(sleutelVoor('PDOK Locatieserver v3_1'), 'pdok_locatieserver');
  });
});
