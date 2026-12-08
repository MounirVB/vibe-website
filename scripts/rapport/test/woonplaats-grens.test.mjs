/* ============================================================================
   TOETS — DE WOONPLAATSROUTE, §33-POST 3
   ----------------------------------------------------------------------------
   WAT ER OPEN STOND. Van de vijftien voorbeeldrapportages die §33 vraagt, droeg
   post 3 — de WOONPLAATS — als enige geen voorbeeld maar een reden: "er is geen
   gebiedssoort woonplaats, en `gebieden/stelsels.mjs` kent voor haar geen
   stelsel en dus geen grensbron".

   DIE REDEN WAS OP 5 DECEMBER 2026 OP BEIDE HELFTEN ACHTERHAALD, en dat is
   nagemeten en niet nagelezen:

     · `SOORTEN.woonplaats` draagt het stelsel BAG_WOONPLAATS, vier cijfers,
       ouder_soort 'gemeente'.
     · `bag:woonplaats` op de PDOK BAG WFS bestaat: GetCapabilities noemt vijf
       lagen (pand, ligplaats, standplaats, verblijfsobject, woonplaats), de
       laag draagt numberMatched 2.503, en woonplaats 1500 komt terug als
       MultiPolygon met `crs.properties.name` 'urn:ogc:def:crs:EPSG::28992' en
       naam 'Velp'. identificatie '9999' en gemeentecode '0202' geven er beide
       nul.

   WAT ER WERKELIJK ONTBRAK was de aanname in `verzamelFeiten()` dat elke
   gebiedssoort zijn grens bij CBS Gebiedsindelingen haalt. `GRENSBRON_PER_SOORT`
   is die naad, en deze toets bewaakt hem.

   DEZE TOETS RAAKT GEEN NETWERK. `leesGrens()` is met opzet een pure functie en
   `woonplaatsgrens()` heeft een eigen injectiepunt; de weigeringen die de
   voorbeeldgeneratie zou moeten geven, zijn daarmee zonder één extern verzoek
   te meten. Dat de dienst werkelijk antwoordt, staat in het verslag van deze
   ronde: `25-woonplaats-velp-rheden` komt GEREED op met 12.386 panden binnen de
   grens van Velp tegen 35.086 in de hele gemeente Rheden.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  gebiedsonderwerp, GEBIEDSSOORTEN, GRENSBRON, GRENSBRON_PER_SOORT,
} from '../engine.mjs';
import {
  woonplaatsgrens, leesGrens, grensUrl, RD_CRS, BAG_WFS, _zetHaalVoorTests,
} from '../adapters/bag-woonplaats.mjs';
import { VOORBEELDEN, PARAGRAAF33_DEKKING } from '../cli.mjs';
import { STATUS } from '../bronnen.mjs';
import { SOORTEN } from '../gebieden/stelsels.mjs';

/** Het antwoord van de dienst zoals het op 5 december 2026 voor Velp kwam. */
const velp = (over = {}) => ({
  type: 'FeatureCollection',
  crs: { properties: { name: RD_CRS } },
  features: [{
    type: 'Feature',
    geometry: { type: 'MultiPolygon', coordinates: [[[[195000, 444000], [195100, 444000], [195100, 444100], [195000, 444000]]]] },
    properties: { identificatie: '1500', woonplaats: 'Velp', status: 'Woonplaats aangewezen' },
  }],
  ...over,
});

/* ==========================================================================
   1 · DE NAAD: WELKE BRON LEVERT DE GRENS VAN WELKE SOORT
   ========================================================================== */
describe('de woonplaats is een gebiedssoort met een eigen grensbron', () => {
  test('woonplaats staat in GEBIEDSSOORTEN en in de stelsellaag', () => {
    assert.ok(GEBIEDSSOORTEN.includes('woonplaats'),
      'zonder deze soort is §33-post 3 onbereikbaar: gebiedsonderwerp() weigert haar');
    assert.equal(SOORTEN.woonplaats?.stelsel, 'BAG_WOONPLAATS');
  });

  test('haar grens komt van de BAG en niet van CBS Gebiedsindelingen', () => {
    /* DE RICHTING DOET ERTOE. Zou deze soort naar CBS wijzen, dan vraagt
       `cbsGebied()` een collectie die daar niet bestaat (63 collecties, geen
       woonplaatslaag) en is de grens LEEG in plaats van anders — nul panden
       zonder één foutmelding. */
    assert.equal(GRENSBRON_PER_SOORT.woonplaats.bron, GRENSBRON.BAG_WOONPLAATS);
    assert.equal(GRENSBRON_PER_SOORT.woonplaats.rubriek, null);
  });

  test('de uitvraag gaat naar de laag bag:woonplaats in RD', () => {
    const u = grensUrl('1500');
    assert.ok(u.startsWith(BAG_WFS));
    assert.match(u, /typeNames=bag:woonplaats/);
    assert.match(u, /srsName=EPSG:28992/);
    /* DE CODE ZIT IN EEN XML-FILTER. Hij komt er uitsluitend als vier cijfers
       in — `woonplaatsgrens()` laat hem eerst door `herkenCode()` — dus er is
       niets te escapen; staat die vormtoets er ooit niet meer, dan hoort hier
       escaping bij. */
    assert.match(decodeURIComponent(u), /<Literal>1500<\/Literal>/);
  });
});

/* ==========================================================================
   2 · HET ONDERWERP — EEN WOONPLAATS BRENGT ZIJN GEMEENTE NIET MEE
   ========================================================================== */
describe('gebiedsonderwerp() op een woonplaats', () => {
  test('met gemeente erbij levert zij een onderwerp zonder statcode', () => {
    const r = gebiedsonderwerp(
      { gebiedsoort: 'woonplaats', gebiedscode: '1500' },
      { gemeentecode: '0275', naam: 'Rheden' },
    );
    assert.equal(r.ok, true, r.waarom);
    assert.equal(r.soort, 'woonplaats');
    assert.equal(r.code, '1500');
    assert.equal(r.gemeentecode, '0275');
    assert.equal(r.grensbron, GRENSBRON.BAG_WOONPLAATS);
    /* GEEN STATCODE EN GEEN RUBRIEK. '1500' is een BAG-code; hem als statcode
       doorgeven zou hem verderop in het CBS-stelsel laten lezen, en daar is
       '1500' niets. */
    assert.equal(r.statcode, null);
    assert.equal(r.rubriek, null);
    /* EN GEEN NAAM UIT DE CODE — die komt van de bron, uit het veld
       `woonplaats`. Gemeten: de naam 'Velp' hoort bij twee codes (1500 in
       Rheden, 3198 in Land van Cuijk), dus een naam is hier geen sleutel. */
    assert.equal(r.naam, null);
  });

  test('zonder gemeente WEIGERT zij, met de meting in de reden', () => {
    const r = gebiedsonderwerp({ gebiedsoort: 'woonplaats', gebiedscode: '1500' }, null);
    assert.equal(r.ok, false);
    assert.match(r.waarom, /gemeente/);
    /* HET IS GEEN TEKORT VAN DE BRON MAAR EEN EIGENSCHAP: de gemeentecode is
       niet uit de woonplaatscode af te leiden. De reden hoort dat te zeggen,
       anders leest een aanroeper hem als een storing en probeert hij opnieuw. */
    assert.match(r.waarom, /82 van de 2\.503|niet af te leiden/);
    assert.equal(r.statcode, null);
    assert.equal(r.gemeentecode, null);
  });

  test('een gemeentecode is geen woonplaatscode, ook niet als zij ernaar lijkt', () => {
    /* '0202' is Arnhem en bij de dienst zelf gemeten: nul features. Zonder deze
       weigering zou een gemeentecode een leeg antwoord opleveren en daarmee
       "deze woonplaats bestaat niet" in plaats van "dit is geen
       woonplaatscode". */
    for (const code of ['0202', '150', '15000', 'WK020216', '']) {
      const r = gebiedsonderwerp(
        { gebiedsoort: 'woonplaats', gebiedscode: code },
        { gemeentecode: '0275', naam: 'Rheden' },
      );
      assert.equal(r.ok, false, code);
      assert.ok(r.waarom, code);
    }
  });
});

/* ==========================================================================
   3 · DE BRON — ELKE WEIGERING IS ZONDER NETWERK TE METEN
   --------------------------------------------------------------------------
   `leesGrens()` is het stuk waar een stille fout het duurst is: een geometrie
   in het verkeerde stelsel levert verderop een leeg ruimtelijk filter, en dan
   staat er een gebiedsrapportage met nul panden zonder dat er iets faalde.
   ========================================================================== */
describe('leesGrens() scheidt een grens van een niet-grens', () => {
  test('het antwoord voor Velp levert een vlak, een naam en de BAG-status', () => {
    const g = leesGrens(velp(), '1500');
    assert.equal(g.ok, true, g.waarom);
    assert.equal(g.waarde.naam, 'Velp');
    assert.equal(g.waarde.identificatie, '1500');
    assert.equal(g.waarde.geometrie.type, 'MultiPolygon');
    assert.equal(g.waarde.crs, RD_CRS);
    /* DOORGEGEVEN, NIET BEOORDEELD: over de eerste 1.000 gemeten features staat
       er één waarde in dit veld, dus er is geen gemeten grond om op een andere
       te weigeren. */
    assert.equal(g.waarde.bag_status, 'Woonplaats aangewezen');
  });

  test('een geometrie in een ander stelsel is een FOUT en geen grens', () => {
    const g = leesGrens(velp({ crs: { properties: { name: 'urn:ogc:def:crs:EPSG::4326' } } }), '1500');
    assert.equal(g.ok, false);
    assert.equal(g.status, STATUS.FOUT);
    assert.match(g.waarom, /4326/);
    assert.match(g.waarom, /nul panden|RD/);
  });

  test('een niet gemeld stelsel is NIET GEMETEN en dus geen bevestiging', () => {
    const zonder = velp();
    delete zonder.crs;
    const g = leesGrens(zonder, '1500');
    assert.equal(g.ok, false);
    assert.equal(g.status, STATUS.FOUT);
  });

  test('nul features is ONBEKEND — de code bestaat niet, de dienst werkte', () => {
    const g = leesGrens(velp({ features: [] }), '9999');
    assert.equal(g.ok, false);
    assert.equal(g.status, STATUS.ONBEKEND);
    assert.match(g.waarom, /9999/);
  });

  test('twee treffers op één sleutel is een FOUT en er wordt niet gekozen', () => {
    const twee = velp();
    twee.features = [twee.features[0], { ...twee.features[0] }];
    const g = leesGrens(twee, '1500');
    assert.equal(g.ok, false);
    assert.equal(g.status, STATUS.FOUT);
  });

  test('een punt of een ontbrekende geometrie is geen grens', () => {
    for (const geometry of [{ type: 'Point', coordinates: [195000, 444000] }, null]) {
      const een = velp();
      een.features[0].geometry = geometry;
      const g = leesGrens(een, '1500');
      assert.equal(g.ok, false, String(geometry?.type));
      assert.equal(g.status, STATUS.ONBEKEND);
    }
  });

  test('een vlak zonder naam komt niet in een document terecht', () => {
    const een = velp();
    een.features[0].properties.woonplaats = '   ';
    const g = leesGrens(een, '1500');
    assert.equal(g.ok, false);
    assert.equal(g.status, STATUS.ONBEKEND);
  });

  test('een XML-foutrapport mag nooit als "geen woonplaats" eindigen', () => {
    /* HET VERSCHIL IS ONDERHOUD TEGEN BESTAAN. Een onderhoudspagina die als
       ONBEKEND leest, zet "deze woonplaats bestaat niet" in een document. */
    for (const ruw of ['<ows:ExceptionReport/>', null, 42, '']) {
      const g = leesGrens(ruw, '1500');
      assert.equal(g.ok, false, String(ruw));
      assert.equal(g.status, STATUS.FOUT, String(ruw));
    }
  });
});

describe('woonplaatsgrens() zet er het bronomhulsel om', () => {
  test('een geslaagde uitvraag is GEMETEN en noemt de bron en het recht', async () => {
    _zetHaalVoorTests(() => ({ ok: true, status: 200, ct: 'application/json', body: velp() }));
    try {
      const r = await woonplaatsgrens({ code: '1500' });
      assert.equal(r.status, STATUS.GEMETEN);
      assert.equal(r.waarde.naam, 'Velp');
      assert.match(r.bron, /bag:woonplaats/);
      /* DE GRENS IS EEN BRON EN GEEN HULPMIDDEL: zij bepaalt WELKE panden zijn
         geteld, dus zij hoort met naam in de verantwoording van het document. */
      assert.ok(r.mag, 'zonder gebruiksrecht komt deze bron niet in een rapportage');
      assert.ok(r.opgehaald);
    } finally {
      _zetHaalVoorTests(null);
    }
  });

  test('een vormfout kost GEEN verzoek', async () => {
    let verzoeken = 0;
    _zetHaalVoorTests(() => { verzoeken += 1; return { ok: true, status: 200, body: velp() }; });
    try {
      const r = await woonplaatsgrens({ code: '0202' });
      assert.equal(r.status, STATUS.FOUT);
      assert.equal(verzoeken, 0, 'een code die de vorm niet heeft, gaat toch het net op');
      assert.match(r.waarom, /woonplaatscode/);
    } finally {
      _zetHaalVoorTests(null);
    }
  });

  test('een stukke dienst is een FOUT met het antwoord erbij', async () => {
    _zetHaalVoorTests(() => ({ ok: false, status: 503, fout: null }));
    try {
      const r = await woonplaatsgrens({ code: '1500' });
      assert.equal(r.status, STATUS.FOUT);
      assert.match(r.waarom, /503/);
      assert.equal(r.waarde, null);
    } finally {
      _zetHaalVoorTests(null);
    }
  });
});

/* ==========================================================================
   4 · HET VOORBEELD DEKT DE POST OP DE ROUTE EN NIET OP ZIJN NAAM
   --------------------------------------------------------------------------
   DIT IS DE POORT DIE DE VERWISSELING TEGENHOUDT die de oude reden noemde: "een
   gemeenterapportage onder de naam woonplaats zou een verwisseling zijn". Een
   bestandsnaam met het woord erin bewijst niets; de AANVRAAG moet door de
   woonplaatsroute gaan.
   ========================================================================== */
describe('§33-post 3 rust op een aanvraag die werkelijk een woonplaats is', () => {
  const dekking = PARAGRAAF33_DEKKING.woonplaats;

  test('de post draagt een voorbeeld en geen reden meer', () => {
    assert.equal(dekking.door.length, 1, 'post 3 heeft geen voorbeeld');
    assert.equal(dekking.reden, undefined,
      'een post met voorbeeld houdt geen reden waarom hij er geen heeft');
  });

  test('dat voorbeeld loopt door de woonplaatsroute naar de BAG', () => {
    const v = VOORBEELDEN.find((x) => x.bestand === dekking.door[0]);
    assert.ok(v, `'${dekking.door[0]}' staat niet in VOORBEELDEN`);
    assert.equal(v.aanvraag.gebiedsoort, 'woonplaats');
    /* MET DE GEMEENTE ERBIJ, anders is dit voorbeeld een weigering. */
    assert.ok(v.aanvraag.gemeente, 'de aanvraag draagt geen gemeente en zou dus weigeren');
    const r = gebiedsonderwerp(v.aanvraag, { gemeentecode: '0275', naam: v.aanvraag.gemeente });
    assert.equal(r.ok, true, r.waarom);
    assert.equal(r.grensbron, GRENSBRON.BAG_WOONPLAATS);
    assert.equal(r.soort, 'woonplaats');
  });

  test('en het is niet dezelfde rapportage als een van de twee gemeenteposten', () => {
    /* GEMETEN VERSCHIL, 5 december 2026: gemeente Rheden 35.086 panden uit het
       gebiedsprofiel, woonplaats Velp 12.386 panden binnen de BAG-grens. Deze
       toets kan dat getal niet halen zonder netwerk, maar zij kan wel eisen dat
       het onderwerp een ANDER gebied is dan de gemeente — een aanvraag met
       alleen een gemeente levert de gemeenteroute op. */
    const v = VOORBEELDEN.find((x) => x.bestand === dekking.door[0]);
    const zonderSoort = gebiedsonderwerp({}, { gemeentecode: '0275', naam: 'Rheden' });
    const metSoort = gebiedsonderwerp(v.aanvraag, { gemeentecode: '0275', naam: 'Rheden' });
    assert.equal(zonderSoort.soort, 'gemeente');
    assert.notEqual(metSoort.soort, zonderSoort.soort);
    assert.notEqual(metSoort.code, zonderSoort.code);
    assert.notEqual(metSoort.grensbron, zonderSoort.grensbron);
  });
});
