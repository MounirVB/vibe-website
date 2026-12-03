/* ============================================================================
   TOETS — DE LICENTIEPOORT PER PRODUCT
   ----------------------------------------------------------------------------
   DRIE DINGEN DIE DEZE SUITE MOET BEWIJZEN:

     1. Eén bron met `publiek: false` sluit het HELE product voor openbaar
        gebruik. Niet het veld — het product, want een lezer scheidt velden
        niet.
     2. De netcongestiepoort staat DICHT, en zij haalt dat antwoord op bij de
        rechtenmeting in capaciteit/bron.mjs in plaats van het te herhalen.
        Zou iemand `PER_GEBRUIKSVORM` openzetten, dan wordt deze toets rood —
        en dat is de bedoeling: dan moet er een licentiebesluit naast liggen.
     3. C1 vuurt op een letterlijke waarde van de Capaciteitskaart, en C2
        alleen wanneer de aanroeper hem aanzet.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  UITGIFTE, BUITEN_RECHTEN, rechtenVan, poortVoor, netcongestiepoort,
  VERBODEN_BRONWAARDEN, verbodenBrongetallen, scanBronwaarden, NETCONGESTIE_VORMEN,
} from '../producten/licentiepoort.mjs';

describe('rechtenVan()', () => {
  test('een post uit RECHTEN komt met zijn creditregel terug', () => {
    const r = rechtenVan('cbs');
    assert.equal(r.in_rechten, true);
    assert.equal(r.publiek, true);
    assert.equal(r.credit, 'CBS, CC BY 4.0');
  });

  test('de post met publiek: false is er ook, en die staat op false', () => {
    assert.equal(rechtenVan('rvo_subsidies').publiek, false);
    assert.equal(rechtenVan('rvo_subsidies').credit, 'Subsidiebedragen: RVO — SPRILA');
  });

  test('het transportvormenregister staat BUITEN RECHTEN, met de meting erbij', () => {
    const r = rechtenVan('transportvormenregister');
    assert.equal(r.in_rechten, false);
    assert.equal(r.publiek, false);
    assert.equal(r.uitkomst, 'ONBEVESTIGD');
    assert.equal(r.credit, null);
    assert.match(r.licentie, /GEEN licentieverklaring gemeten/);
    assert.equal(BUITEN_RECHTEN.transportvormenregister.bestand, 'data/netbeheerders/transportvormen.json');
  });

  test('een onbekende sleutel is geen toestemming maar een bevinding', () => {
    const r = rechtenVan('zomaar_een_bron');
    assert.equal(r.onbekend, true);
    assert.equal(r.publiek, false);
    assert.match(r.waarom, /staat niet in RECHTEN/);
  });
});

describe('poortVoor()', () => {
  test('alleen publieke bronnen: intern, en openbaar zou mogen', () => {
    const p = poortVoor({
      sleutel: 'proef',
      bronnen: [
        { sleutel: 'pdok_bag_wfs', waarvoor: 'panden' },
        { sleutel: 'cbs', waarvoor: 'zon' },
      ],
    });
    assert.equal(p.stand, UITGIFTE.INTERN);
    assert.equal(p.ok, true);
    assert.equal(p.publicatie_mogelijk, true);
    assert.deepEqual(p.credits, [
      'Basisregistratie Adressen en Gebouwen (BAG), Kadaster',
      'CBS, CC BY 4.0',
    ]);
    assert.match(p.waarom, /niet geserveerd/);
  });

  test('één bron met publiek: false sluit het hele product voor openbaar', () => {
    const p = poortVoor({
      sleutel: 'proef',
      bronnen: [
        { sleutel: 'wetten_overheid', waarvoor: 'wettekst' },
        { sleutel: 'rvo_subsidies', waarvoor: 'bedragen' },
      ],
    });
    assert.equal(p.stand, UITGIFTE.INTERN);
    assert.equal(p.publicatie_mogelijk, false);
    assert.match(p.waarom, /rvo_subsidies/);
  });

  test('een onbekende bron sluit het product helemaal', () => {
    const p = poortVoor({ sleutel: 'proef', bronnen: [{ sleutel: 'nergens', waarvoor: 'iets' }] });
    assert.equal(p.stand, UITGIFTE.GESLOTEN);
    assert.equal(p.ok, false);
    assert.equal(p.weigeringen.length, 1);
  });

  test('geen bron is geen product', () => {
    const p = poortVoor({ sleutel: 'proef', bronnen: [] });
    assert.equal(p.stand, UITGIFTE.GESLOTEN);
    assert.match(p.waarom, /geen product maar een bewering/);
  });
});

describe('netcongestiepoort()', () => {
  test('staat dicht, op twee geweigerde gebruiksvormen', () => {
    const p = netcongestiepoort();
    assert.equal(p.stand, UITGIFTE.GESLOTEN);
    assert.equal(p.mag_vullen, false);
    assert.deepEqual(NETCONGESTIE_VORMEN, ['SEO_PAGINA', 'COMMERCIELE_HERPUBLICATIE']);
    assert.equal(p.uitspraken.length, 2);
    assert.deepEqual(p.uitspraken.map((u) => u.uitkomst), ['GEWEIGERD', 'GEWEIGERD']);
    assert.match(p.waarom, /2 van de 2 gevraagde gebruiksvormen staat op GEWEIGERD/);
  });

  test('de zeven gemeten kanalen reizen mee, zonder hun inhoud', () => {
    const p = netcongestiepoort();
    assert.equal(p.kanalen.length, 7);
    assert.deepEqual(
      p.kanalen.map((k) => k.naam).sort(),
      [
        'brondata_documentatie', 'congestie_pc6', 'projecten', 'tennetcongestie',
        'tennetgebieden', 'voedingsgebieden', 'voedingsgebieden_year_granularity',
      ],
    );
    for (const k of p.kanalen) {
      assert.equal(Object.keys(k).sort().join(','), 'gemeten,naam,pad,responsvorm');
    }
  });

  test('de disclaimer en de afrading van de bron reizen letterlijk mee', () => {
    const p = netcongestiepoort();
    assert.match(p.disclaimer_bron, /U kunt hier geen rechten aan ontlenen/);
    assert.match(p.afrading_bron, /Het wordt afgeraden/);
  });
});

describe('scanBronwaarden()', () => {
  test('C1 vuurt op een legendatekst van de bron', () => {
    const b = scanBronwaarden('In dit gebied: Tekort aan transportcapaciteit met wachtrij.', 'proef.html');
    assert.equal(b.length, 1);
    assert.equal(b[0].code, 'C1');
    assert.equal(b[0].waar, 'proef.html');
  });

  test('de drie verboden strings zijn de strings uit de rechtenmeting', () => {
    assert.deepEqual(VERBODEN_BRONWAARDEN, [
      'Transportcapaciteit beschikbaar zonder wachtrij',
      'Tekort aan transportcapaciteit met wachtrij',
      'Station Rotterdam Centrum 150 kV',
    ]);
  });

  test('C2 staat standaard UIT en vuurt pas met getallen: true', () => {
    const tekst = 'Vaals heeft 1.701 panden uit 1975–1991.';
    assert.deepEqual(scanBronwaarden(tekst, 'gm0981.html'), []);
    const b = scanBronwaarden(tekst, 'gm0981.html', { getallen: true });
    assert.equal(b.length, 1);
    assert.equal(b[0].code, 'C2');
  });

  test('de verboden getallen zijn vier cijfers of meer, in beide schrijfwijzen', () => {
    const g = verbodenBrongetallen();
    assert.ok(g.includes('462935'), 'de rijtelling van congestie_pc6 plat');
    assert.ok(g.includes('462.935'), 'en met duizendscheiding');
    assert.ok(!g.includes('23'), 'de rijtelling 23 van tennetgebieden is te generiek en hoort er niet in');
    assert.ok(!g.includes('271'), 'de rijtelling 271 van tennetcongestie ook niet');
    for (const n of g) {
      assert.ok(n.replace(/\./g, '').length >= 4, `'${n}' is korter dan vier cijfers`);
    }
  });

  test('een schone tekst levert niets op', () => {
    assert.deepEqual(scanBronwaarden('Groningen heeft 119.223 panden.', 'x', { getallen: true }), []);
  });
});
