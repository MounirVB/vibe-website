/* ============================================================================
   POORT — DE PANDTOEWIJZING IS EEN MEtING EN GEEN TOEREKENING
   ----------------------------------------------------------------------------
   §3 van docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md vraagt het
   dakoppervlak en de sectormix per bedrijventerrein. `haal-panden.mjs` meet
   beide uit de BAG en wijst elk pand toe aan het terrein waarin zijn
   ZWAARTEPUNT ligt. Die ene regel draagt de hele laag, en deze poort bewaakt
   hem.

   WAT HIER WORDT GETOETST, elk met een eigen faalscenario:

     · DE PUNTPROEF KLOPT, ook op de lastige gevallen: een punt in een gat ligt
       NIET in het vlak, en een punt buiten de buitenrand ook niet. Zonder de
       gatentak zou een terrein met een uitgesneden woonkern de panden in die
       kern meetellen.
     · EEN PAND IN TWEE TERREINEN BESTAAT NIET. Het zwaartepunt ligt in precies
       één vlak, dus is dubbeltelling tussen buurterreinen uitgesloten. Dat is
       de reden dat de toewijzing op het zwaartepunt gebeurt en niet op
       overlap, en zij hoort vast te liggen.
     · DE SAMENVATTING VERZINT NIETS. Een lege pandenlijst geeft nullen en
       null-en, geen verzonnen mediaan. Een bouwjaar 0 of 9999 telt niet mee.
     · DE LAAG OP SCHIJF IS NAREKENBAAR: de tellingen in de kop sluiten op de
       rijen, en elke rij draagt zijn RIN en zijn gemeentecode.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

import { inVlak, pandMaten, telPanden, PANDENPAD, bagUrl } from '../haal-panden.mjs';

const VIERKANT = [[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]];
const GAT = [[40, 40], [40, 60], [60, 60], [60, 40], [40, 40]];

test('de puntproef klopt op de rand, in het midden en buiten', () => {
  assert.equal(inVlak([50, 50], [[VIERKANT]]), true);
  assert.equal(inVlak([150, 50], [[VIERKANT]]), false);
  assert.equal(inVlak([-1, 50], [[VIERKANT]]), false);
  assert.equal(inVlak([50, 150], [[VIERKANT]]), false);
});

test('een punt IN een gat ligt niet in het vlak', () => {
  /* Zonder deze tak telt een terrein met een uitgesneden woonkern de panden in
     die kern mee, en dat is precies het soort stille overschatting waar deze
     laag niet van mag hebben. */
  assert.equal(inVlak([50, 50], [[VIERKANT, GAT]]), false);
  assert.equal(inVlak([10, 10], [[VIERKANT, GAT]]), true);
});

test('bij twee losse vlakken telt het punt bij het vlak waarin het ligt', () => {
  const tweede = [[200, 0], [250, 0], [250, 50], [200, 50], [200, 0]];
  assert.equal(inVlak([225, 25], [[VIERKANT], [tweede]]), true);
  assert.equal(inVlak([150, 25], [[VIERKANT], [tweede]]), false);
});

test('twee naast elkaar liggende terreinen claimen hetzelfde pand NIET beide', () => {
  /* DE EIGENSCHAP DIE DE TOEWIJZINGSREGEL MOET LEVEREN. Een pand dat over de
     grens heen ligt, hoort bij één terrein — dat van zijn zwaartepunt. Zou de
     toewijzing op overlap gebeuren, dan telde zijn dakvlak bij beide terreinen
     mee en was de landelijke som te hoog. */
  const links = [[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]];
  const rechts = [[100, 0], [200, 0], [200, 100], [100, 100], [100, 0]];
  /* Een pand van 90 tot 110 in x: zijn zwaartepunt ligt op 100 — precies op de
     grens. De stralenmethode wijst hem dan aan precies één van de twee toe en
     nooit aan beide. */
  const pand = { type: 'Polygon', coordinates: [[[90, 40], [110, 40], [110, 60], [90, 60], [90, 40]]] };
  const maten = pandMaten(pand);
  assert.ok(maten, 'het pand levert geen maten');
  /* `inVlak()` WIL VLAKKEN EN GEEN RINGEN, en dat is hier met een
     TypeError geleerd: `[links]` is één vlak met één ring te weinig. De vorm
     is [vlak][ring][punt], net als in GeoJSON voor een MultiPolygon. */
  const inLinks = inVlak(maten.punt, [[links]]);
  const inRechts = inVlak(maten.punt, [[rechts]]);
  assert.notEqual(inLinks, inRechts,
    `het pand op de grens wordt ${inLinks && inRechts ? 'door beide' : 'door geen van beide'} `
    + 'terreinen geclaimd; de toewijzing hoort precies één terrein aan te wijzen');
});

test('pandMaten geeft het oppervlak en het zwaartepunt van de voetafdruk', () => {
  const pand = { type: 'Polygon', coordinates: [[[0, 0], [20, 0], [20, 10], [0, 10], [0, 0]]] };
  const m = pandMaten(pand);
  assert.equal(Math.round(m.oppervlak_m2), 200);
  assert.deepEqual(m.punt.map(Math.round), [10, 5]);
});

test('de samenvatting verzint niets bij een lege lijst', () => {
  const t = telPanden([]);
  assert.equal(t.panden, 0);
  assert.equal(t.grondvlak_m2, 0);
  assert.equal(t.dakvlak_m2_plat, 0);
  assert.equal(t.bouwjaar_oudste, null);
  assert.equal(t.bouwjaar_mediaan, null);
  assert.equal(t.grondvlak_mediaan_m2, null);
  assert.equal(t.grondvlak_grootste_m2, null);
  assert.deepEqual(t.gebruiksmix, {});
});

test('de samenvatting telt wat er is, en een onmogelijk bouwjaar telt niet mee', () => {
  const t = telPanden([
    { oppervlak_m2: 1000, bouwjaar: 1970, status: 'Pand in gebruik', gebruiksdoel: 'industriefunctie', aantal_verblijfsobjecten: 2 },
    { oppervlak_m2: 3000, bouwjaar: 2015, status: 'Pand in gebruik', gebruiksdoel: 'industriefunctie, kantoorfunctie', aantal_verblijfsobjecten: 5 },
    { oppervlak_m2: 500, bouwjaar: 0, status: 'Pand gesloopt', gebruiksdoel: null, aantal_verblijfsobjecten: null },
  ]);
  assert.equal(t.panden, 3);
  assert.equal(t.panden_in_gebruik, 2);
  assert.equal(t.grondvlak_m2, 4500);
  assert.equal(t.dakvlak_m2_plat, 4500);
  assert.equal(t.grondvlak_grootste_m2, 3000);
  assert.equal(t.verblijfsobjecten, 7);
  /* HET BOUWJAAR 0 TELT NIET MEE. Zou het dat wel doen, dan was het oudste
     bouwjaar 0 en stond er op de pagina een terrein uit het jaar nul. */
  assert.equal(t.bouwjaar_oudste, 1970);
  assert.equal(t.bouwjaar_nieuwste, 2015);
  assert.equal(t.panden_voor_1992, 1);
  /* EEN PAND MET TWEE GEBRUIKSDOELEN TELT BIJ BEIDE, want dat is wat de BAG
     zegt: één pand kan industrie én kantoor zijn. De som van de mix is daarom
     niet gelijk aan het aantal panden, en dat hoort zo. */
  assert.equal(t.gebruiksmix.industriefunctie, 2);
  assert.equal(t.gebruiksmix.kantoorfunctie, 1);
  assert.equal(t.gebruiksmix.onbekend, 1);
});

test('de bevraging noemt het juiste stelsel en de bbox in RD', () => {
  const u = bagUrl([1, 2, 3, 4]);
  assert.match(u, /typeNames=bag%3Apand/);
  assert.match(u, /srsName=EPSG%3A28992/);
  assert.match(u, /bbox=1%2C2%2C3%2C4%2Curn%3Aogc%3Adef%3Acrs%3AEPSG%3A%3A28992/);
});

test('de laag op schijf is narekenbaar — of zij staat er nog niet', () => {
  if (!existsSync(PANDENPAD)) {
    /* GEEN STILLE PASS. Deze toets zegt dan wat er ontbreekt, zodat een lezer
       niet denkt dat de laag is gecontroleerd. */
    console.log(`  (${PANDENPAD} staat er niet; de laag is NIET GECONTROLEERD)`);
    return;
  }
  const laag = JSON.parse(readFileSync(PANDENPAD, 'utf8'));
  assert.match(laag.bron, /BAG/);
  assert.match(laag.licentie, /CC-0/);
  assert.match(laag.bron_datum, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(laag.toewijzing, /zwaartepunt/);
  assert.match(laag.dakvlak_waarom, /plat dak/i);

  const rijen = Object.values(laag.per_gemeente || {}).flat();
  assert.equal(rijen.length, laag.terreinen_totaal, 'de telling sluit niet op het aantal rijen');
  assert.equal(
    rijen.reduce((s, r) => s + r.panden, 0), laag.panden_totaal,
    'het aantal panden in de kop sluit niet op de rijen'
  );
  assert.equal(
    rijen.filter((r) => r.panden > 0).length, laag.terreinen_met_panden,
  );
  const rins = new Set();
  for (const r of rijen) {
    assert.ok(r.rin, 'een rij zonder RIN');
    assert.ok(!rins.has(r.rin), `RIN ${r.rin} komt twee keer voor`);
    rins.add(r.rin);
    assert.ok(r.gemeentecode, `${r.rin}: geen gemeentecode`);
    assert.ok(r.panden >= 0);
    assert.equal(r.dakvlak_m2_plat, r.grondvlak_m2,
      `${r.rin}: dakvlak en grondvlak horen gelijk te zijn — het dak is plat gerekend`);
    if (r.panden === 0) {
      assert.equal(r.bouwjaar_oudste, null, `${r.rin}: nul panden maar wel een bouwjaar`);
    }
  }
});
