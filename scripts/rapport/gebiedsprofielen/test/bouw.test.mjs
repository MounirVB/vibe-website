/* ============================================================================
   TOETSEN · DE BOUW
   ----------------------------------------------------------------------------
   Alles hier draait OFFLINE. Het netwerk gaat door één injectiepunt, en de
   tegelfixture is een fragment van een ECHTE 3DBAG-tegel (v20250903, tegel
   8-760-72, opgehaald 30 november 2026): drie Buildings met hun BuildingParts,
   waarvan één zonder `geographicalExtent` zodat de tegeltransformatie wordt
   geraakt en één zonder dakoppervlak zodat de restpost wordt geraakt.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  nieuweTeller, vboFilterXml, leesHits, telVerblijfsobjecten, zonUitBulk, ZONPOSTEN,
  puntInVlak, middelpuntVanBuilding, dakUitTegels, haalZonbulk, haalTegel, meetPanden,
  _zetHaalVoorTests,
} from '../bouw.mjs';
import { STATUS } from '../../bronnen.mjs';
import { MOMENT } from '../bronmeting.mjs';
import { leesNumberMatched, _zetHaalVoorTests as _zetBagHaal } from '../../adapters/bag-aggregatie.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const TEGEL = JSON.parse(readFileSync(join(HIER, 'fixtures', '3dbag-tegel-fragment.json'), 'utf8'));

/* De omhullende van de drie panden uit de fixture, ruim genomen. */
const OM_ALLES = {
  type: 'Polygon',
  coordinates: [[[204200, 325550], [204400, 325550], [204400, 325700], [204200, 325700], [204200, 325550]]],
};
/* Een vlak dat alleen het eerste pand bevat (middelpunt 204277,6 / 325621,1). */
const OM_EEN = {
  type: 'Polygon',
  coordinates: [[[204275, 325615], [204281, 325615], [204281, 325625], [204275, 325625], [204275, 325615]]],
};

const hits = (n) =>
  `<?xml version="1.0"?><wfs:FeatureCollection numberMatched="${n}" numberReturned="0" ` +
  'xmlns:wfs="http://www.opengis.net/wfs/2.0"/>';

test('leesHits weigert een antwoord dat geen FeatureCollection is', () => {
  assert.equal(leesHits('<html>onderhoud</html>').ok, false);
  assert.match(leesHits('<html>onderhoud</html>').waarom, /geen wfs:FeatureCollection/);
  assert.equal(leesHits('<wfs:FeatureCollection/>').ok, false);
  assert.equal(leesHits(hits(869)).aantal, 869);
});

/* Deze toets houdt vast dat `leesHits()` GEEN tweede implementatie is. Hier
   stonden een ronde lang dezelfde wacht en dezelfde regexp twee keer — in
   bouw.mjs en in bag-aggregatie.mjs — en dan loopt de ene kopie op een dag uit
   de pas met de andere zonder dat iets rood wordt. */
test('leesHits leent de regel en bouwt hem niet na', () => {
  for (const tekst of [
    hits(0), hits(1), hits(93276), '<html>onderhoud</html>', '<wfs:FeatureCollection/>',
    '<ows:ExceptionReport/>', '', null,
    '<wfs:FeatureCollection numberMatched="unknown"/>',
  ]) {
    const mijn = leesHits(tekst);
    const gedeeld = leesNumberMatched(tekst);
    assert.equal(mijn.ok, gedeeld.getal !== null, `verschillend oordeel over ${JSON.stringify(tekst)}`);
    if (mijn.ok) assert.equal(mijn.aantal, gedeeld.getal);
    else assert.equal(mijn.waarom, gedeeld.waarom, 'ook de reden hoort uit één bron te komen');
  }
});

test('het woonplaatsfilter weigert tekst die geen woonplaatsnaam is', () => {
  assert.equal(vboFilterXml({ woonplaats: 'Arnhem' }).ok, true);
  assert.equal(vboFilterXml({ woonplaats: "'s-Hertogenbosch" }).ok, true);
  assert.equal(vboFilterXml({ woonplaats: 'Arnhem</fes:Literal><fes:Literal>x' }).ok, false);
  assert.equal(vboFilterXml({ woonplaats: 'a'.repeat(200) }).ok, false);
});

test('een naam met een apostrof wordt geëscaped en niet geweigerd', () => {
  const f = vboFilterXml({ woonplaats: "'s-Gravenhage" });
  assert.ok(f.filter.includes('&apos;s-Gravenhage'), f.filter);
  assert.ok(!/<fes:Literal>'/.test(f.filter));
});

test('postcode-4 gebruikt een LIKE en postcode-6 een gelijkheid', () => {
  const vier = vboFilterXml({ postcode: '6821' });
  assert.match(vier.filter, /PropertyIsLike/);
  assert.match(vier.filter, /6821%/);
  const zes = vboFilterXml({ postcode: '6821ab' });
  assert.match(zes.filter, /PropertyIsEqualTo/);
  assert.match(zes.filter, /6821AB/, 'een postcode gaat in hoofdletters naar de bron');
});

test('een onmogelijke postcode wordt geweigerd', () => {
  for (const p of ['0821', '68211', '68', 'abcd', '6821abc']) {
    assert.equal(vboFilterXml({ postcode: p }).ok, false, `'${p}' hoort te worden geweigerd`);
  }
});

test('zonder woonplaats, postcode of geometrie is er geen filter', () => {
  assert.equal(vboFilterXml({}).ok, false);
});

test('de verblijfsobjecttelling kost één verzoek en boekt dat', async (t) => {
  t.after(() => _zetHaalVoorTests(null));
  const teller = nieuweTeller();
  _zetHaalVoorTests(async () => ({ ok: true, status: 200, body: hits(93812), bytes: 751 }));
  const uit = await telVerblijfsobjecten({ woonplaats: 'Arnhem', teller });
  assert.equal(uit.status, STATUS.GEMETEN);
  assert.equal(uit.waarde, 93812);
  assert.equal(uit.soort, 'VERBLIJFSOBJECT');
  assert.equal(teller.verzoeken, 1);
  assert.equal(teller.bytes, 751);
  assert.equal(teller.per_route.bag_wfs_telling.verzoeken, 1);
});

test('een onbereikbare bron levert FOUT en geen nul', async (t) => {
  t.after(() => _zetHaalVoorTests(null));
  _zetHaalVoorTests(async () => ({ ok: false, status: 503, bytes: 0 }));
  const uit = await telVerblijfsobjecten({ woonplaats: 'Arnhem' });
  assert.equal(uit.status, STATUS.FOUT);
  assert.equal(uit.waarde, null);
});

test('HTTP 200 met HTML levert FOUT en geen nul', async (t) => {
  t.after(() => _zetHaalVoorTests(null));
  _zetHaalVoorTests(async () => ({ ok: true, status: 200, body: '<html>onderhoud</html>', bytes: 22 }));
  const uit = await telVerblijfsobjecten({ postcode: '6821' });
  assert.equal(uit.status, STATUS.FOUT);
  assert.equal(uit.waarde, null);
});

/* ------------------------------------------------------------------ ZONBULK */
const BULK = {
  periode: '2025JJ00',
  rijen: [
    { SectorEnVermogensklasse: 'E007161', RegioS: 'GM0202', Installaties_1: 21847, OpgesteldVermogenVanZonnepanelen_2: 122408 },
    { SectorEnVermogensklasse: 'E007037', RegioS: 'GM0202', Installaties_1: 20659, OpgesteldVermogenVanZonnepanelen_2: 75524 },
    { SectorEnVermogensklasse: 'A050178', RegioS: 'GM0202', Installaties_1: 4, OpgesteldVermogenVanZonnepanelen_2: 12898 },
    { SectorEnVermogensklasse: 'A050179', RegioS: 'GM0202', Installaties_1: 372, OpgesteldVermogenVanZonnepanelen_2: 32429 },
    { SectorEnVermogensklasse: 'A050176', RegioS: 'GM0202', Installaties_1: 21471, OpgesteldVermogenVanZonnepanelen_2: 77081 },
    { SectorEnVermogensklasse: 'E007161', RegioS: 'PV25  ', Installaties_1: 200000, OpgesteldVermogenVanZonnepanelen_2: 2000000 },
  ],
};

test('zonUitBulk leest de gemeten Arnhemse getallen terug', () => {
  const uit = zonUitBulk(BULK, 'GM0202');
  assert.equal(uit.ok, true);
  assert.equal(uit.totaal_kwp, 122408);
  assert.equal(uit.installaties, 21847);
  assert.equal(uit.veld_kwp, 12898);
  assert.equal(uit.groot_op_dak_kwp, 32429);
  assert.equal(uit.posten_in_bron, 5);
});

test('de negen posten worden nooit opgeteld', () => {
  const uit = zonUitBulk(BULK, 'GM0202');
  const somVanAlles = BULK.rijen
    .filter((r) => r.RegioS === 'GM0202')
    .reduce((s, r) => s + r.OpgesteldVermogenVanZonnepanelen_2, 0);
  assert.ok(somVanAlles > uit.totaal_kwp * 2, 'de som van de posten is een veelvoud van het echte totaal');
  assert.equal(uit.totaal_kwp, 122408, 'alleen post E007161 geldt als totaal');
});

test('een opgevulde regiosleutel wordt gevonden', () => {
  /* Gemeten: "PV25  " en "NL01  " dragen trailing spaces en GM0202 niet. */
  assert.equal(zonUitBulk(BULK, 'PV25').ok, true);
  assert.equal(zonUitBulk(BULK, 'pv25').ok, true);
});

test('een regio die de tabel niet kent, levert een reden en geen nul', () => {
  const uit = zonUitBulk(BULK, 'WK020216');
  assert.equal(uit.ok, false);
  assert.match(uit.waarom, /geen wijk, buurt, woonplaats of postcodegebied/);
});

test('een regio zonder totaalpost levert een reden', () => {
  const uit = zonUitBulk({ periode: '2025JJ00', rijen: [{ SectorEnVermogensklasse: 'A050176', RegioS: 'GM0003' }] }, 'GM0003');
  assert.equal(uit.ok, false);
  assert.match(uit.waarom, new RegExp(ZONPOSTEN.ALLES));
});

test('zonder veldpost waarschuwt zonUitBulk', () => {
  const uit = zonUitBulk({
    periode: '2025JJ00',
    rijen: [{ SectorEnVermogensklasse: 'E007161', RegioS: 'GM0003', Installaties_1: 10, OpgesteldVermogenVanZonnepanelen_2: 100 }],
  }, 'GM0003');
  assert.equal(uit.ok, true);
  assert.equal(uit.veld_kwp, null);
  assert.match(uit.let_op, /niet op een dak/);
});

test('een lege periode levert een reden met het gemeten bereik erbij', async (t) => {
  t.after(() => _zetHaalVoorTests(null));
  _zetHaalVoorTests(async () => ({ ok: true, status: 200, body: JSON.stringify({ value: [] }), bytes: 12 }));
  const uit = await haalZonbulk({ periode: '2030JJ00' });
  assert.equal(uit.ok, false);
  assert.match(uit.waarom, /2019 tot 2025/);
});

/* --------------------------------------------------------------- DE TEGELS */
test('puntInVlak kent binnen, buiten en een gat', () => {
  assert.equal(puntInVlak(204277, 325620, OM_ALLES), true);
  assert.equal(puntInVlak(0, 0, OM_ALLES), false);
  const metGat = {
    type: 'Polygon',
    coordinates: [
      [[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]],
      [[40, 40], [60, 40], [60, 60], [40, 60], [40, 40]],
    ],
  };
  assert.equal(puntInVlak(10, 10, metGat), true);
  assert.equal(puntInVlak(50, 50, metGat), false, 'een enclave hoort buiten te vallen');
});

test('het middelpunt komt uit geographicalExtent wanneer die er is', () => {
  const obj = TEGEL.CityObjects['NL.IMBAG.Pand.0882100000000006'];
  const mp = middelpuntVanBuilding(obj, TEGEL);
  assert.equal(mp.uit, 'geographicalExtent');
  assert.ok(Math.abs(mp.x - 204277.585) < 0.01, `x = ${mp.x}`);
  assert.ok(Math.abs(mp.y - 325621.08) < 0.01, `y = ${mp.y}`);
});

test('zonder geographicalExtent komt het middelpunt uit de tegeltransformatie', () => {
  const obj = TEGEL.CityObjects['NL.IMBAG.Pand.0882100000000007'];
  assert.equal(obj.geographicalExtent, undefined);
  const mp = middelpuntVanBuilding(obj, TEGEL);
  assert.match(mp.uit, /tegeltransformatie/);
  /* De tegel staat op translate 204147,5 / 325340,6 — het middelpunt moet dus
     in dezelfde hoek van Nederland liggen en niet op nul. */
  assert.ok(mp.x > 204000 && mp.x < 205000, `x = ${mp.x}`);
  assert.ok(mp.y > 325000 && mp.y < 326000, `y = ${mp.y}`);
});

test('een Building zonder punt levert null en wordt niet op nul gezet', () => {
  assert.equal(middelpuntVanBuilding({ type: 'Building' }, TEGEL), null);
});

test('de dakmeting eist een gebiedsgrens', () => {
  const uit = dakUitTegels([{ naam: 't', json: TEGEL }], {});
  assert.equal(uit.ok, false);
  assert.match(uit.waarom, /quadtree/);
  assert.equal(dakUitTegels([{ naam: 't', json: TEGEL }], { polygoon: { type: 'Point', coordinates: [0, 0] } }).ok, false);
});

test('de dakmeting telt panden, niet CityObjects', () => {
  const uit = dakUitTegels([{ naam: '8-760-72', json: TEGEL }], { polygoon: OM_ALLES });
  assert.equal(uit.ok, true);
  assert.equal(uit.panden_in_gebied, 3, 'drie Buildings, niet zes CityObjects');
  assert.equal(uit.panden_met_dakmeting, 2, 'één pand draagt geen dakoppervlak');
  assert.equal(uit.overgeslagen.zonder_dakoppervlak, 1);
});

test('de dakmeting somt de gemeten oppervlakken uit de echte tegel', () => {
  const uit = dakUitTegels([{ naam: '8-760-72', json: TEGEL }], { polygoon: OM_ALLES });
  /* Gemeten in de fixture: 15,55 + 7,35 plat en 65,88 + 0 schuin. */
  assert.equal(uit.plat_m2, 23);
  assert.equal(uit.schuin_m2, 66);
  assert.equal(uit.dak_m2, 89);
  assert.equal(uit.dakvlakken, 4, 'b3_n_vlakken 3 + 1');
});

test('panden buiten de grens worden geteld en niet meegerekend', () => {
  const uit = dakUitTegels([{ naam: '8-760-72', json: TEGEL }], { polygoon: OM_EEN });
  assert.equal(uit.panden_in_gebied, 1);
  assert.equal(uit.overgeslagen.buiten_de_grens, 2);
  assert.equal(uit.dak_m2, Math.round(15.55 + 65.88));
});

test('dezelfde tegel twee keer aanbieden verandert de som niet', () => {
  const een = dakUitTegels([{ naam: 'a', json: TEGEL }], { polygoon: OM_ALLES });
  const twee = dakUitTegels([{ naam: 'a', json: TEGEL }, { naam: 'b', json: TEGEL }], { polygoon: OM_ALLES });
  assert.equal(twee.dak_m2, een.dak_m2);
  assert.equal(twee.panden_in_gebied, een.panden_in_gebied);
  assert.equal(twee.overgeslagen.dubbel_in_tegels, 3, 'de drie dubbelen worden gemeld en niet weggewerkt');
});

test('de drempel telt panden boven een expliciete grens', () => {
  const uit = dakUitTegels([{ naam: 'a', json: TEGEL }], { polygoon: OM_ALLES, drempel_m2: 50 });
  assert.equal(uit.drempel_m2, 50);
  assert.equal(uit.panden_boven_drempel, 1, 'alleen het pand van 81,43 m² komt erboven');
  assert.equal(dakUitTegels([{ naam: 'a', json: TEGEL }], { polygoon: OM_ALLES }).panden_boven_drempel, null);
});

test('de dakmeting draagt de bouwjaren uit dezelfde tegel', () => {
  const uit = dakUitTegels([{ naam: 'a', json: TEGEL }], { polygoon: OM_ALLES });
  assert.equal(uit.bouwjaren[1974], 1);
  assert.equal(uit.bouwjaren[1980], 1);
  assert.equal(1994 in uit.bouwjaren, false, 'het pand zonder dakoppervlak valt af vóór het bouwjaar');
});

test('de bouwjaren overleven JSON — een Map zou leeg wegschrijven', () => {
  const uit = dakUitTegels([{ naam: 'a', json: TEGEL }], { polygoon: OM_ALLES });
  const terug = JSON.parse(JSON.stringify(uit));
  assert.deepEqual(terug.bouwjaren, { 1974: 1, 1980: 1 });
  assert.notDeepEqual(terug.bouwjaren, {}, 'een Map zou hier een leeg object worden');
});

test('de dakmeting zegt zelf dat de toewijzing op één punt gebeurt', () => {
  const uit = dakUitTegels([{ naam: 'a', json: TEGEL }], { polygoon: OM_ALLES });
  assert.match(uit.voorbehoud, /GEEN meting van het oppervlak/);
  assert.match(uit.methode, /ontdubbeld op de BAG-pandidentificatie/);
});

/* ─────────────────────── EEN BUILDINGPART IS GEEN PAND ─────────────────────
   'BuildingPart is geen pand' is een belofte van deze laag, en de echte
   tegelfixture kon hem niet bewijzen: haar BuildingParts dragen geen attributen
   en geen geometrie, dus wie de typecontrole weghaalt, verschuift alleen de
   restpost `zonder_middelpunt` van 0 naar 3 en geen enkele som. Daarom twee
   toetsen: één op de restpost van de echte fixture, en één op een tegel waarin
   een BuildingPart WEL attributen en een omhullende draagt — daar verandert de
   som wél, en dat is wat er in de 3DBAG op een dag kan gebeuren. */
const TEGEL_MET_ZWARE_DEEL = {
  type: 'CityJSON',
  transform: { scale: [0.001, 0.001, 0.001], translate: [0, 0, 0] },
  vertices: [],
  CityObjects: {
    'NL.IMBAG.Pand.0882100000000001': {
      type: 'Building',
      geographicalExtent: [10, 10, 0, 20, 20, 6],
      attributes: {
        b3_opp_dak_plat: 100, b3_opp_dak_schuin: 0, b3_opp_grond: 100,
        b3_n_vlakken: 1, oorspronkelijkbouwjaar: 1990,
      },
    },
    'NL.IMBAG.Pand.0882100000000002-0': {
      type: 'BuildingPart',
      geographicalExtent: [30, 30, 0, 40, 40, 6],
      attributes: {
        b3_opp_dak_plat: 900, b3_opp_dak_schuin: 99, b3_opp_grond: 900,
        b3_n_vlakken: 9, oorspronkelijkbouwjaar: 1890,
      },
    },
  },
};
const OM_BEIDE = {
  type: 'Polygon',
  coordinates: [[[0, 0], [50, 0], [50, 50], [0, 50], [0, 0]]],
};

test('een BuildingPart met eigen attributen komt NIET in de som', () => {
  const uit = dakUitTegels([{ naam: 'kunstmatig', json: TEGEL_MET_ZWARE_DEEL }], { polygoon: OM_BEIDE });
  assert.equal(uit.panden_in_gebied, 1, 'één Building, en het BuildingPart is geen tweede pand');
  assert.equal(uit.dak_m2, 100, 'de 999 m² van het BuildingPart hoort er niet bij te zitten');
  assert.equal(uit.plat_m2, 100);
  assert.equal(uit.schuin_m2, 0);
  assert.equal(uit.dakvlakken, 1, 'b3_n_vlakken van het BuildingPart telt niet mee');
  assert.deepEqual(uit.bouwjaren, { 1990: 1 }, 'het bouwjaar van het BuildingPart telt niet mee');
  /* En het deel wordt ook niet als restpost geboekt: het is niet overgeslagen
     omdat er iets aan mankeerde, het is gewoon geen pand. */
  assert.equal(uit.overgeslagen.zonder_middelpunt, 0);
  assert.equal(uit.overgeslagen.zonder_dakoppervlak, 0);
  assert.equal(uit.overgeslagen.buiten_de_grens, 0);
});

test('de BuildingParts van de echte tegel komen in geen enkele restpost terecht', () => {
  /* De fixture draagt drie Buildings EN drie BuildingParts (gemeten). Zou de
     typecontrole wegvallen, dan gaat deze restpost naar 3 — dat is het signaal
     dat de vorige ronde niemand opving. */
  const delen = Object.values(TEGEL.CityObjects).filter((o) => o?.type === 'BuildingPart');
  assert.equal(delen.length, 3, 'de fixture hoort drie BuildingParts te dragen');
  const uit = dakUitTegels([{ naam: '8-760-72', json: TEGEL }], { polygoon: OM_ALLES });
  assert.equal(uit.overgeslagen.zonder_middelpunt, 0);
  assert.equal(uit.panden_in_gebied + uit.overgeslagen.buiten_de_grens, 3, 'drie panden, geen zes objecten');
});

/* ───────────────────────────── DE GRENDEL VAN §20 ──────────────────────────
   `mag()` werd een ronde lang door geen enkele regel code aangeroepen: de
   bescherming was structureel en niet gemeten. Deze toetsen houden vast dat
   elke netwerkfunctie hem WERKELIJK vraagt, en dat een weigering vóór het
   verzoek valt — nul verzoeken, nul bytes. */
/* Een vierkant van 100 × 100 m in RD, in Arnhem. De adapter weigert een
   geometrie die niet in Rijksdriehoek ligt — terecht — dus een proefpolygoon
   moet echte RD-meters dragen. */
const RD_VIERKANT = {
  type: 'Polygon',
  coordinates: [[
    [190400, 442400], [190500, 442400], [190500, 442500], [190400, 442500], [190400, 442400],
  ]],
};

test('de pandroute weigert op PER_RAPPORTAGE, vóór het eerste verzoek', async (t) => {
  t.after(() => { _zetHaalVoorTests(null); _zetBagHaal(null); });
  let geraakt = 0;
  const tel = async () => { geraakt += 1; return { ok: true, status: 200, ct: 'text/xml', body: hits(1) }; };
  _zetHaalVoorTests(async () => { geraakt += 1; return { ok: true, status: 200, body: hits(1), bytes: 1 }; });
  _zetBagHaal(tel);
  const uit = await meetPanden({
    gebied: { soort: 'gemeente', naam: 'Arnhem', code: 'GM0202' },
    polygoon: RD_VIERKANT,
    max_panden: 500000,
    moment: MOMENT.PER_RAPPORTAGE,
  });
  assert.equal(uit.ok, false);
  assert.equal(uit.status, STATUS.GEWEIGERD);
  assert.equal(uit.route, 'bag_wfs_panden');
  assert.match(uit.waarom, /budget dat deze ronde niet mag verhogen/);
  assert.equal(geraakt, 0, 'een geweigerde route mag geen enkel verzoek hebben gedaan');
});

test('de kale telling mag wél per rapportage', async (t) => {
  /* De grendel is geen verbod op alles: `max_panden = 0` vraagt
     `bag_wfs_telling`, en die route staat op PER_RAPPORTAGE. Zou deze toets
     omvallen, dan is de grendel te streng gezet en levert een gebiedsrapportage
     geen pandtelling meer. Het netwerk van de adapter gaat hier door zijn eigen
     testhaak; er wordt niets opgehaald. */
  t.after(() => _zetBagHaal(null));
  let verzoeken = 0;
  _zetBagHaal(async () => {
    verzoeken += 1;
    /* De eerste telling is het totaal; de klassetellingen daarna moeten
       OPTELLEN tot niet meer dan dat totaal, anders slaat de sluitingscontrole
       van de adapter toe — en dan meet deze toets die controle in plaats van de
       grendel. */
    return { ok: true, status: 200, ct: 'text/xml', body: hits(verzoeken === 1 ? 2578 : 0) };
  });
  const uit = await meetPanden({
    gebied: { soort: 'gemeente', naam: 'Arnhem', code: 'GM0202' },
    polygoon: RD_VIERKANT,
    max_panden: 0,
    moment: MOMENT.PER_RAPPORTAGE,
  });
  assert.equal(uit.ok, true, `de telling hoort door de grendel te komen: ${uit.waarom}`);
  assert.equal(uit.panden_totaal.waarde, 2578);
  assert.equal(uit.panden_totaal.route, 'bag_wfs_telling');
  assert.ok(verzoeken > 0, 'de toegestane route hoort wél bij de bron te zijn geweest');
});

test('de zonbulk en de 3DBAG-tegel weigeren buiten hun uitgave', async (t) => {
  t.after(() => _zetHaalVoorTests(null));
  let geraakt = 0;
  _zetHaalVoorTests(async () => { geraakt += 1; return { ok: true, status: 200, body: '{}', bytes: 2 }; });
  for (const moment of [MOMENT.PER_RAPPORTAGE, MOMENT.PROFIELBOUW]) {
    const z = await haalZonbulk({ periode: '2025JJ00', moment });
    assert.equal(z.ok, false, `de zonbulk hoort op ${moment} te weigeren`);
    assert.match(z.waarom, /cbs_zonnestroom/);
    const t3 = await haalTegel('https://example.invalid/8-760-72.city.json.gz', { moment });
    assert.equal(t3.ok, false, `de tegel hoort op ${moment} te weigeren`);
    assert.match(t3.waarom, /drie_d_bag_tegels/);
  }
  assert.equal(geraakt, 0, 'geen van de weigeringen mag een verzoek hebben gedaan');
});

test('een weigering is zichtbaar in de uitkomst en niet stil nul', async () => {
  const uit = await telVerblijfsobjecten({ woonplaats: 'Arnhem', moment: 'WANNEER_DAN_OOK' });
  assert.equal(uit.status, STATUS.GEWEIGERD);
  assert.equal(uit.waarde, null);
  assert.match(uit.waarom, /geen bekend moment/);
});
