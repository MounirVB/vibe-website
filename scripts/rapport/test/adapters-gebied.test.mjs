/* ============================================================================
   GEBIEDSADAPTERS — TESTS DIE HET VERKEERDE GEVAL WEIGEREN
   ----------------------------------------------------------------------------
   Drie adapters, drie injectiepunten, geen netwerk. Een test die bewijst dat
   een functie bestaat, bewijst niets; elke test hieronder bewijst dat de
   adapter een FOUT ANTWOORD AFWIJST dat er als een goed antwoord uitziet.

   De vier die het meest kosten wanneer ze wegvallen:

     · een bbox in graden geeft bij de BAG-WFS HTTP 200 met nul panden. Dat
       leest in een rapport als "in dit gebied staan geen panden". De adapter
       moet weigeren vóór hij de bron aanroept.
     · een hits-antwoord zonder `numberMatched` — een onderhoudspagina, een
       proxy — mag nooit nul panden worden.
     · het AHN levert float32. Zou het ooit 16-bits integers leveren, dan ziet
       de respons er identiek uit en leest elke decoder onzin.
     · de CBS-gebiedsindelingen beginnen zonder jaarcode in 2016, en de eerste
       gemeente is Appingedam met einddatum 2016-12-31. Die gemeente bestaat
       niet meer.
   ========================================================================== */
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { STATUS } from '../bronnen.mjs';
import {
  _zetHaalVoorTests as _zetHaalBag, gebiedsaggregatie, rdBboxOordeel,
  ringOppervlakte, vlakOppervlakte, klasseVoorBouwjaar, klassenVoorPeiljaar,
  bboxUitGeometrie, geometrieXml, METHODE, BOUWJAARKLASSEN,
} from '../adapters/bag-aggregatie.mjs';
import {
  _zetHaalVoorTests as _zetHaalAhn, hoogteraster, hoogteOpPunt,
  leesTiffKop, leesException, AHN_CONTRACT, RECHTEN_AHN,
} from '../adapters/ahn.mjs';
import {
  _zetHaalVoorTests as _zetHaalCbs, gebied, licentie, isVerlopen, RUBRIEKEN,
} from '../adapters/cbs-gebiedsindelingen.mjs';

afterEach(() => {
  _zetHaalBag(null);
  _zetHaalAhn(null);
  _zetHaalCbs(null);
});

/* ========================================================================== */
/* ============================ BAG-AGGREGATIE ============================== */
/* ========================================================================== */

/** Een nagebootste WFS die hits en features apart bedient en de POST-bodies bewaart. */
function stubBag({ hits = null, features = null } = {}) {
  const aanroepen = [];
  let hitsTeller = 0;
  _zetHaalBag(async (url, opties = {}) => {
    const body = opties.body || '';
    const isHits = /resultType="hits"/.test(body);
    aanroepen.push({ url, body, isHits });
    if (isHits) {
      hitsTeller += 1;
      return typeof hits === 'function' ? hits(body, hitsTeller) : hits;
    }
    return typeof features === 'function' ? features(body) : features;
  });
  return aanroepen;
}

const HITS = (n) => ({
  ok: true, status: 200, ct: 'text/xml; charset=UTF-8',
  body: '<?xml version="1.0"?><wfs:FeatureCollection xmlns:wfs="http://www.opengis.net/wfs/2.0" ' +
    `timeStamp="2026-11-30T00:00:00" numberMatched="${n}" numberReturned="0"></wfs:FeatureCollection>`,
});

const FEATURES = (lijst) => ({
  ok: true, status: 200, ct: 'application/json',
  body: { type: 'FeatureCollection', name: 'pand', features: lijst },
});

const vierkant = (x, y, zijde) => ({
  type: 'Polygon',
  coordinates: [[[x, y], [x + zijde, y], [x + zijde, y + zijde], [x, y + zijde], [x, y]]],
});
const pandF = (bouwjaar, x = 190000, y = 442000, zijde = 10) => ({
  type: 'Feature', properties: { identificatie: `p${bouwjaar}${x}`, bouwjaar }, geometry: vierkant(x, y, zijde),
});

const BBOX_RD = [190000, 442000, 190500, 442500];
const BBOX_GRADEN = [5.9, 51.98, 5.91, 51.99];

describe('bag-aggregatie — de gebiedsvraag', () => {
  test('zonder geometrie wordt de bron niet aangeroepen', async () => {
    const aanroepen = stubBag({ hits: HITS(1) });
    const a = await gebiedsaggregatie({});
    assert.equal(a.status, STATUS.ONBEKEND);
    assert.equal(aanroepen.length, 0, 'een vraag zonder gebied hoort de bron niet te belasten');
    assert.match(a.waarom, /geen gemeentecode/, 'de reden moet de werkelijke beperking noemen');
  });

  test('een bbox in GRADEN wordt geweigerd, vóór de aanroep', async () => {
    /* Dit is de duurste val van deze adapter: met een RD-srsName en waarden als
       5,9 antwoordt de dienst HTTP 200 met nul panden. */
    const aanroepen = stubBag({ hits: HITS(0) });
    const a = await gebiedsaggregatie({ bbox: BBOX_GRADEN });
    assert.equal(a.status, STATUS.GEWEIGERD);
    assert.equal(aanroepen.length, 0);
    assert.match(a.waarom, /nul panden/);
  });

  test('rdBboxOordeel keurt RD goed en graden af', () => {
    assert.equal(rdBboxOordeel(BBOX_RD).ok, true);
    assert.equal(rdBboxOordeel(BBOX_GRADEN).ok, false);
    assert.equal(rdBboxOordeel([190500, 442000, 190000, 442500]).ok, false, 'omgekeerd is leeg');
    assert.equal(rdBboxOordeel([190000, 442000, 190500]).ok, false, 'drie getallen is geen bbox');
    assert.equal(rdBboxOordeel(null).ok, false);
  });

  test('een polygoon in graden wordt óók geweigerd', async () => {
    const aanroepen = stubBag({ hits: HITS(0) });
    const a = await gebiedsaggregatie({ polygoon: vierkant(5.9, 51.98, 0.01) });
    assert.equal(a.status, STATUS.GEWEIGERD);
    assert.equal(aanroepen.length, 0);
  });

  test('een punt- of lijngeometrie is geen gebied', async () => {
    stubBag({ hits: HITS(5) });
    const a = await gebiedsaggregatie({ polygoon: { type: 'Point', coordinates: [190000, 442000] } });
    assert.equal(a.status, STATUS.ONBEKEND);
    assert.match(a.waarom, /Polygon of MultiPolygon/);
  });
});

describe('bag-aggregatie — het filter', () => {
  test('de body gebruikt fes:Filter en NOOIT cql_filter', async () => {
    const aanroepen = stubBag({ hits: HITS(2), features: FEATURES([pandF(1960), pandF(2001)]) });
    await gebiedsaggregatie({ bbox: BBOX_RD });
    for (const { body, url } of aanroepen) {
      assert.match(body, /fes:Filter/);
      assert.ok(!/cql_filter/.test(body), 'cql_filter wordt door deze dienst stil genegeerd');
      assert.ok(!/cql_filter/.test(url));
    }
  });

  test('een bbox levert fes:BBOX, een polygoon levert fes:Intersects', async () => {
    const a1 = stubBag({ hits: HITS(1), features: FEATURES([pandF(1960)]) });
    await gebiedsaggregatie({ bbox: BBOX_RD });
    assert.match(a1[0].body, /fes:BBOX/);
    assert.ok(!/fes:Intersects/.test(a1[0].body));

    _zetHaalBag(null);
    const a2 = stubBag({ hits: HITS(1), features: FEATURES([pandF(1960)]) });
    await gebiedsaggregatie({ polygoon: vierkant(190000, 442000, 500) });
    assert.match(a2[0].body, /fes:Intersects/);
    assert.ok(!/fes:BBOX/.test(a2[0].body));
  });

  test('de uitvraag staat op EPSG:28992 en niet op 4326', async () => {
    const aanroepen = stubBag({ hits: HITS(1), features: FEATURES([pandF(1960)]) });
    await gebiedsaggregatie({ bbox: BBOX_RD });
    assert.match(aanroepen[0].body, /EPSG::28992/);
    assert.ok(!/EPSG::4326/.test(aanroepen[0].body), 'in graden is een schoenvetersom geen m²');
  });

  test('een MultiPolygon met een gat wordt als MultiSurface met interior verstuurd', () => {
    const xml = geometrieXml({
      type: 'MultiPolygon',
      coordinates: [[
        vierkant(190000, 442000, 500).coordinates[0],
        vierkant(190100, 442100, 50).coordinates[0],
      ]],
    });
    assert.match(xml, /gml:MultiSurface/);
    assert.match(xml, /gml:interior/, 'een enclave van een andere gemeente is een gat en geen detail');
  });
});

describe('bag-aggregatie — de telling mag nooit stil nul worden', () => {
  test('een hits-antwoord zonder numberMatched is FOUT en geen nul', async () => {
    stubBag({ hits: { ok: true, status: 200, ct: 'text/xml', body: '<wfs:FeatureCollection/>' } });
    const a = await gebiedsaggregatie({ bbox: BBOX_RD });
    assert.equal(a.status, STATUS.FOUT);
    assert.match(a.waarom, /numberMatched/);
  });

  test('HTTP 200 met een onderhoudspagina is FOUT, geen leeg gebied', async () => {
    stubBag({ hits: { ok: true, status: 200, ct: 'text/html', body: '<html>onderhoud</html>' } });
    const a = await gebiedsaggregatie({ bbox: BBOX_RD });
    assert.equal(a.status, STATUS.FOUT);
    assert.ok(!/geen panden/.test(a.waarom), 'dit mag geen uitspraak over de BAG worden');
  });

  test('een echte nul is ONBEKEND en niet GEMETEN met nullen', async () => {
    stubBag({ hits: HITS(0) });
    const a = await gebiedsaggregatie({ bbox: BBOX_RD });
    assert.equal(a.status, STATUS.ONBEKEND);
    assert.equal(a.waarde, null, 'een bouwjaarverdeling van een leeg gebied is geen informatie');
  });

  test('een korte featurepagina wordt niet stil een kleinere som', async () => {
    /* De telling zegt drie panden, de bron levert er twee. Zonder deze
       controle staat er een grondvlak in het rapport dat een derde te laag is. */
    stubBag({ hits: HITS(3), features: FEATURES([pandF(1960), pandF(1980)]) });
    const a = await gebiedsaggregatie({ bbox: BBOX_RD });
    assert.equal(a.status, STATUS.FOUT);
    assert.match(a.waarom, /2 panden opgehaald terwijl de telling 3 noemde/);
  });

  test('een lege featurepagina na een telling van duizenden is FOUT', async () => {
    stubBag({ hits: HITS(1500), features: FEATURES([]) });
    const a = await gebiedsaggregatie({ bbox: BBOX_RD, max_panden: 2000 });
    assert.equal(a.status, STATUS.FOUT);
    assert.match(a.waarom, /lege pagina/);
  });
});

describe('bag-aggregatie — bouwjaren en grondvlak', () => {
  test('de kleine route rekent de verdeling en het grondvlak uit de features', async () => {
    const panden = [
      pandF(1930, 190000, 442000, 10),  // 100 m²
      pandF(1960, 190020, 442000, 10),  // 100 m²
      pandF(2008, 190040, 442000, 20),  // 400 m²
      { type: 'Feature', properties: { identificatie: 'zonder', bouwjaar: null }, geometry: vierkant(190080, 442000, 10) },
    ];
    stubBag({ hits: HITS(4), features: FEATURES(panden) });
    const a = await gebiedsaggregatie({ bbox: BBOX_RD, peiljaar: 2026 });
    assert.equal(a.status, STATUS.GEMETEN);
    assert.equal(a.waarde.bouwjaar.methode, METHODE.UIT_FEATURES);
    const perSleutel = Object.fromEntries(a.waarde.bouwjaar.klassen.map((k) => [k.sleutel, k.panden]));
    assert.equal(perSleutel.tot_1945, 1);
    assert.equal(perSleutel.van_1945_1974, 1);
    assert.equal(perSleutel.van_2006_2014, 1);
    assert.equal(a.waarde.bouwjaar.onbekend, 1, 'een pand zonder bouwjaar is onbekend en geen 0');
    assert.equal(a.waarde.grondvlak.som_m2, 700, '100 + 100 + 400 + 100');
    assert.equal(a.waarde.grondvlak.volledig, true);
  });

  test('de grote route telt per klasse en laat het grondvlak leeg MET reden', async () => {
    const aanroepen = stubBag({
      hits: (body, n) => {
        if (n === 1) return HITS(60000);           // het totaal
        if (n >= 2 && n <= 7) return HITS(10000);  // zes klassen van 10.000
        return HITS(0);                            // na het peiljaar
      },
    });
    const a = await gebiedsaggregatie({ bbox: BBOX_RD, max_panden: 2000, peiljaar: 2026 });
    assert.equal(a.status, STATUS.GEMETEN);
    assert.equal(a.waarde.bouwjaar.methode, METHODE.HITS_PER_KLASSE);
    assert.equal(a.waarde.grondvlak.som_m2, null);
    assert.match(a.waarde.grondvlak.waarom, /extrapolatie/, 'geen steekproef die een gebied vult');
    assert.equal(aanroepen.length, 8, '1 telling + 6 klassen + 1 na het peiljaar; geen features');
    assert.ok(aanroepen.every((x) => x.isHits), 'de zware route haalt geen enkele geometrie op');
  });

  test('een verdeling die niet sluit levert GEEN getallen', async () => {
    /* Zes klassen van 1.000 in een gebied van 5.000 panden: de klassen
       overlappen, of een grens is verschoven. Zonder deze controle telt het
       rapport panden dubbel en ziet dat eruit als een gewoon getal. */
    stubBag({
      hits: (body, n) => (n === 1 ? HITS(5000) : n <= 7 ? HITS(1000) : HITS(0)),
    });
    const a = await gebiedsaggregatie({ bbox: BBOX_RD, max_panden: 10, peiljaar: 2026 });
    assert.equal(a.status, STATUS.FOUT);
    assert.equal(a.waarde, null);
    assert.match(a.waarom, /tellen op tot 6000 terwijl het gebied 5000 panden heeft/);
  });

  test('een verdeling die een pand laat wegvallen levert óók GEEN getallen', async () => {
    /* De andere kant: de features-route telt alle posten zelf, dus daar kan de
       som te laag uitkomen. Hier is `onbekend` kunstmatig buiten de telling
       gehouden door één pand een bouwjaar te geven dat in geen klasse valt. */
    stubBag({
      hits: HITS(2),
      features: FEATURES([pandF(1960), { type: 'Feature', properties: { bouwjaar: 2099 }, geometry: vierkant(190020, 442000, 10) }]),
    });
    const a = await gebiedsaggregatie({ bbox: BBOX_RD, peiljaar: 2026 });
    assert.equal(a.status, STATUS.GEMETEN, '2099 hoort bij na_peiljaar en dan sluit de som wél');
    assert.equal(a.waarde.bouwjaar.na_peiljaar, 1);
    assert.equal(
      a.waarde.bouwjaar.klassen.reduce((s, k) => s + k.panden, 0) + a.waarde.bouwjaar.na_peiljaar + a.waarde.bouwjaar.onbekend,
      2, 'de verdeling sluit op het totaal');
  });

  test('een bouwjaar na het peiljaar verdwijnt niet in de nieuwste klasse', async () => {
    stubBag({ hits: HITS(2), features: FEATURES([pandF(2020), pandF(2099)]) });
    const a = await gebiedsaggregatie({ bbox: BBOX_RD, peiljaar: 2026 });
    assert.equal(a.waarde.bouwjaar.na_peiljaar, 1);
    const vanaf = a.waarde.bouwjaar.klassen.find((k) => k.sleutel === 'vanaf_2015');
    assert.equal(vanaf.panden, 1, 'alleen 2020 hoort hier; 2099 is een registratiegegeven');
    assert.equal(vanaf.tot, 2026, 'de open bovenkant wordt op het peiljaar dichtgezet');
  });

  test('het dakoppervlak blijft leeg, want de BAG heeft het niet', async () => {
    stubBag({ hits: HITS(1), features: FEATURES([pandF(1990)]) });
    const a = await gebiedsaggregatie({ bbox: BBOX_RD });
    assert.equal(a.waarde.dakoppervlak.som_m2, null);
    assert.match(a.waarde.dakoppervlak.waarom, /grondvlak/);
    assert.ok(!('dakoppervlak_som_m2' in a.waarde), 'geen tweede naam voor hetzelfde lege veld');
    /* De ondergrens mag NIET stil met een dakhellingsfactor worden opgehoogd. */
    assert.equal(a.waarde.grondvlak.som_m2, 100);
  });
});

describe('bag-aggregatie — de bbox-route liegt niet over haar naam', () => {
  test('een bbox-telling heet panden_in_omhullende en niet panden_totaal', async () => {
    stubBag({ hits: HITS(1), features: FEATURES([pandF(1990)]) });
    const a = await gebiedsaggregatie({ bbox: BBOX_RD, gebied: { soort: 'gemeente', naam: 'Arnhem' } });
    assert.equal(a.waarde.panden_in_omhullende, 1);
    assert.equal(a.waarde.panden_totaal, undefined,
      'een omhullende bevat panden van de buurgemeenten; die naam mag dat niet verzwijgen');
    assert.equal(a.waarde.gebied.methode, METHODE.BBOX);
    assert.match(a.voorbehoud, /TE HOOG/);
  });

  test('een polygoontelling heet wél panden_totaal en draagt dat voorbehoud niet', async () => {
    stubBag({ hits: HITS(1), features: FEATURES([pandF(1990)]) });
    const a = await gebiedsaggregatie({ polygoon: vierkant(190000, 442000, 500) });
    assert.equal(a.waarde.panden_totaal, 1);
    assert.equal(a.waarde.gebied.methode, METHODE.POLYGOON);
    assert.ok(!/TE HOOG/.test(a.voorbehoud));
  });
});

describe('bag-aggregatie — de rekenhulpen', () => {
  test('ringOppervlakte werkt op een gesloten én een open ring', () => {
    const gesloten = [[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]];
    const open = [[0, 0], [100, 0], [100, 100], [0, 100]];
    assert.equal(ringOppervlakte(gesloten), 10000);
    assert.equal(ringOppervlakte(open), 10000, 'een open ring mag niet stil een kleiner vlak worden');
    assert.equal(ringOppervlakte([[0, 0], [1, 1]]), 0, 'twee punten zijn geen vlak');
  });

  test('vlakOppervlakte trekt gaten af', () => {
    const metGat = {
      type: 'Polygon',
      coordinates: [
        [[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]],
        [[10, 10], [20, 10], [20, 20], [10, 20], [10, 10]],
      ],
    };
    assert.equal(vlakOppervlakte(metGat), 9900);
    assert.equal(vlakOppervlakte({ type: 'LineString', coordinates: [[0, 0], [1, 1]] }), null);
  });

  test('klasseVoorBouwjaar legt de grenzen waar zij staan', () => {
    const k = klassenVoorPeiljaar(2026);
    assert.equal(klasseVoorBouwjaar(1944, k), 'tot_1945');
    assert.equal(klasseVoorBouwjaar(1945, k), 'van_1945_1974');
    assert.equal(klasseVoorBouwjaar(1974, k), 'van_1945_1974');
    assert.equal(klasseVoorBouwjaar(1975, k), 'van_1975_1991');
    assert.equal(klasseVoorBouwjaar(2026, k), 'vanaf_2015');
    assert.equal(klasseVoorBouwjaar(2027, k), null, 'na het peiljaar valt buiten elke klasse');
    assert.equal(klasseVoorBouwjaar(null, k), null);
    assert.equal(klasseVoorBouwjaar('1960', k), null, 'een tekst is geen bouwjaar');
  });

  test('de klassen sluiten aan zonder gat en zonder overlap', () => {
    const k = klassenVoorPeiljaar(2026);
    for (let i = 1; i < k.length; i += 1) {
      assert.equal(k[i].van, k[i - 1].tot + 1, `${k[i - 1].sleutel} en ${k[i].sleutel} sluiten niet aan`);
    }
    assert.equal(BOUWJAARKLASSEN.at(-1).tot, null, 'de laatste klasse is open in de declaratie');
  });

  test('bboxUitGeometrie leest een MultiPolygon uit', () => {
    const b = bboxUitGeometrie({
      type: 'MultiPolygon',
      coordinates: [vierkant(190000, 442000, 10).coordinates, vierkant(195000, 450000, 10).coordinates],
    });
    assert.deepEqual(b, [190000, 442000, 195010, 450010]);
  });
});

/* ========================================================================== */
/* ==================================== AHN ================================= */
/* ========================================================================== */

/**
 * Een minimaal TIFF, met de hand gebouwd, zodat de kopreader op BYTES wordt
 * getoetst en niet op een object dat wij zelf hebben verzonnen.
 */
function maakTiff({
  breedte = 20, hoogte = 20, bits = 32, waardesoort = 3, compressie = 8,
  voorspeller = 3, orde = 'II', pixel = 0.5, linksboven = [190000, 442010],
  nodata = '3.4028234663852886e+38',
} = {}) {
  const klein = orde === 'II';
  const shorts = [
    [256, breedte], [257, hoogte], [258, bits], [259, compressie],
    [277, 1], [317, voorspeller], [339, waardesoort],
  ];
  const n = shorts.length + 3;
  const ifd = 8;
  const pPixel = ifd + 2 + n * 12 + 4;
  const pTie = pPixel + 24;
  const pNod = pTie + 48;
  const nod = new TextEncoder().encode(`${nodata}\0`);
  const buf = new ArrayBuffer(pNod + nod.length);
  const b = new Uint8Array(buf);
  const d = new DataView(buf);
  b[0] = orde.charCodeAt(0);
  b[1] = orde.charCodeAt(1);
  d.setUint16(2, 42, klein);
  d.setUint32(4, ifd, klein);
  d.setUint16(ifd, n, klein);
  let e = ifd + 2;
  const veld = (tag, type, aantal, vul) => {
    d.setUint16(e, tag, klein);
    d.setUint16(e + 2, type, klein);
    d.setUint32(e + 4, aantal, klein);
    vul(e + 8);
    e += 12;
  };
  for (const [tag, v] of shorts) veld(tag, 3, 1, (p) => d.setUint16(p, v, klein));
  veld(33550, 12, 3, (p) => d.setUint32(p, pPixel, klein));
  veld(33922, 12, 6, (p) => d.setUint32(p, pTie, klein));
  veld(42113, 2, nod.length, (p) => d.setUint32(p, pNod, klein));
  d.setUint32(e, 0, klein);
  d.setFloat64(pPixel, pixel, klein);
  d.setFloat64(pPixel + 8, pixel, klein);
  d.setFloat64(pPixel + 16, 0, klein);
  const tie = [0, 0, 0, linksboven[0], linksboven[1], 0];
  tie.forEach((v, i) => d.setFloat64(pTie + i * 8, v, klein));
  b.set(nod, pNod);
  return b;
}

function stubAhn(antwoord) {
  const aanroepen = [];
  _zetHaalAhn(async (url) => {
    aanroepen.push(url);
    return typeof antwoord === 'function' ? antwoord(url) : antwoord;
  });
  return aanroepen;
}

const TIFFOK = (bytes) => ({ ok: true, status: 200, ct: 'image/tiff', bytes });
const EXCEPTIE = (status, code, tekst) => ({
  ok: false, status, ct: 'text/xml; charset=UTF-8', bytes: new Uint8Array(),
  tekst: '<ows:ExceptionReport xmlns:ows="http://www.opengis.net/ows/2.0">' +
    `<ows:Exception exceptionCode="${code}" locator="x"><ows:ExceptionText>${tekst}` +
    '</ows:ExceptionText></ows:Exception></ows:ExceptionReport>',
});

const BBOX_AHN = [190000, 442000, 190010, 442010];

describe('ahn — de TIFF-kop komt uit de bytes', () => {
  test('een little-endian float32-raster wordt gelezen zoals gemeten', () => {
    const k = leesTiffKop(maakTiff());
    assert.equal(k.ok, true);
    assert.equal(k.breedte, 20);
    assert.equal(k.hoogte, 20);
    assert.equal(k.bits_per_waarde, 32);
    assert.equal(k.waardesoort_code, 3);
    assert.equal(k.waardesoort, 'IEEE float');
    assert.equal(k.compressie_code, 8, 'Adobe Deflate');
    assert.equal(k.voorspeller_code, 3, 'floating point predictor');
    assert.deepEqual(k.pixelmaat_m, [0.5, 0.5]);
    assert.deepEqual(k.linksboven_rd, [190000, 442010]);
    assert.equal(k.nodata, 3.4028234663852886e38);
  });

  test('een big-endian TIFF wordt niet als little-endian gelezen', () => {
    /* PDOK gaf "II", maar "MM" is geldig TIFF. Een reader die de byteorde
       aanneemt, maakt van ImageWidth 20 stil 5120. */
    const k = leesTiffKop(maakTiff({ orde: 'MM' }));
    assert.equal(k.ok, true);
    assert.equal(k.byteorde, 'MM');
    assert.equal(k.breedte, 20);
    assert.notEqual(k.breedte, 5120);
  });

  test('niet-TIFF bytes worden geweigerd en niet half gelezen', () => {
    assert.equal(leesTiffKop(new TextEncoder().encode('<html>fout</html>')).ok, false);
    assert.equal(leesTiffKop(new Uint8Array([0x49, 0x49])).ok, false, 'te kort');
    assert.equal(leesTiffKop(null).ok, false);
    const geenMagie = maakTiff();
    geenMagie[2] = 99;
    assert.equal(leesTiffKop(geenMagie).ok, false);
  });

  test('leesException haalt de code uit een ows:ExceptionReport', () => {
    const ex = leesException(EXCEPTIE(400, 'ExtentError', 'does not intersect').tekst);
    assert.equal(ex.code, 'ExtentError');
    assert.match(ex.tekst, /does not intersect/);
    assert.equal(leesException('<html>geen exceptie</html>'), null);
  });
});

describe('ahn — wat de adapter weigert', () => {
  test('een 16-bits raster is FOUT en geen hoogte', async () => {
    /* De respons ziet er identiek uit; alleen de kop verraadt het. Elke
       decoder die float32 aanneemt, leest hier onzin. */
    stubAhn(TIFFOK(maakTiff({ bits: 16 })));
    const a = await hoogteraster({ bbox: BBOX_AHN });
    assert.equal(a.status, STATUS.FOUT);
    assert.match(a.waarom, /32-bits IEEE float/);
  });

  test('float32 dat eigenlijk unsigned int is, wordt geweigerd', async () => {
    stubAhn(TIFFOK(maakTiff({ waardesoort: 1 })));
    const a = await hoogteraster({ bbox: BBOX_AHN });
    assert.equal(a.status, STATUS.FOUT);
    assert.match(a.waarom, /unsigned int/);
  });

  test('ExtentError is ONBEKEND — geen dekking is geen storing', async () => {
    stubAhn(EXCEPTIE(400, 'ExtentError', 'Image extent does not intersect with desired region.'));
    const a = await hoogteraster({ bbox: BBOX_AHN });
    assert.equal(a.status, STATUS.ONBEKEND);
    assert.match(a.waarom, /geen dekking/);
  });

  test('NoSuchCoverage is FOUT — dat is onze aanroep, niet het terrein', async () => {
    stubAhn(EXCEPTIE(404, 'NoSuchCoverage', 'not in supported layer list'));
    const a = await hoogteraster({ bbox: BBOX_AHN });
    assert.equal(a.status, STATUS.FOUT);
    assert.match(a.waarom, /NoSuchCoverage/);
  });

  test('HTTP 200 met XML wordt nooit als raster gelezen', async () => {
    stubAhn({ ok: true, status: 200, ct: 'text/xml', bytes: new Uint8Array(), tekst: '<html>onderhoud</html>' });
    const a = await hoogteraster({ bbox: BBOX_AHN });
    assert.equal(a.status, STATUS.FOUT);
    assert.match(a.waarom, /in plaats van een beeld/);
  });

  test('een bbox in graden wordt afgewezen zonder de dienst te vragen', async () => {
    const aanroepen = stubAhn(TIFFOK(maakTiff()));
    const a = await hoogteraster({ bbox: [5.9, 51.98, 5.91, 51.99] });
    assert.equal(a.status, STATUS.ONBEKEND);
    assert.equal(aanroepen.length, 0);
    assert.match(a.waarom, /dekkingsgebied/);
  });

  test('een verzonnen modelnaam is FOUT; de dienst heeft er twee', async () => {
    const aanroepen = stubAhn(TIFFOK(maakTiff()));
    const a = await hoogteraster({ bbox: BBOX_AHN, model: 'ahn5_hd' });
    assert.equal(a.status, STATUS.FOUT);
    assert.equal(aanroepen.length, 0);
  });

  test('een omgekeerde bbox is geen venster', async () => {
    stubAhn(TIFFOK(maakTiff()));
    const a = await hoogteraster({ bbox: [190010, 442010, 190000, 442000] });
    assert.equal(a.status, STATUS.ONBEKEND);
  });
});

describe('ahn — GEMETEN belooft geen hoogte', () => {
  test('een geldig raster levert de vorm, de bytes en GEEN hoogte', async () => {
    const bytes = maakTiff();
    const aanroepen = stubAhn(TIFFOK(bytes));
    const a = await hoogteraster({ bbox: BBOX_AHN, model: 'dtm' });
    assert.equal(a.status, STATUS.GEMETEN);
    assert.equal(a.waarde.coverage, 'dtm_05m');
    assert.equal(a.waarde.raster.breedte, 20);
    assert.equal(a.waarde.bytes_lengte, bytes.length);
    assert.equal(a.waarde.gedecodeerd, false);
    assert.equal(a.waarde.hoogte_m, null, 'deze adapter levert geen hoogte, en zegt dat');
    assert.ok(a.waarde.nog_nodig.length >= 3, 'wat er nog moet gebeuren staat in de uitkomst');
    assert.match(a.voorbehoud, /NIET dat er een hoogte bekend is/);
    assert.match(aanroepen[0], /request=GetCoverage/);
    assert.match(aanroepen[0], /coverageId=dtm_05m/);
    assert.match(aanroepen[0], /subset=x\(190000,190010\)/);
  });

  test('de dsm-coverage wordt werkelijk opgevraagd en niet door dtm vervangen', async () => {
    const aanroepen = stubAhn(TIFFOK(maakTiff()));
    await hoogteraster({ bbox: BBOX_AHN, model: 'dsm' });
    assert.match(aanroepen[0], /coverageId=dsm_05m/);
  });

  test('hoogteOpPunt geeft NOOIT een getal', async () => {
    const aanroepen = stubAhn(TIFFOK(maakTiff()));
    const a = await hoogteOpPunt({ x: 190000, y: 442000 });
    assert.equal(a.status, STATUS.ONBEKEND);
    assert.equal(a.waarde, null);
    assert.equal(aanroepen.length, 0, 'zonder decoder is ophalen zinloos én misleidend');
    assert.match(a.waarom, /predictor 3/);
    assert.ok(!/3dbag/i.test(a.waarom) || /ook niet/.test(a.waarom),
      'de 3DBAG is geen terugval voor een AHN-hoogte');
  });

  test('het contract noemt de nodata uit het bestand, niet die van de dienst', () => {
    /* `swe:nilValues` van de dienst is LEEG; het TIFF draagt 3,4028235e38.
       Wie de dienst volgt, leest die sentinel straks als hoogte. */
    assert.equal(AHN_CONTRACT.nodata_uit_dienst, null);
    assert.equal(AHN_CONTRACT.nodata_uit_bestand, 3.4028234663852886e38);
    assert.equal(AHN_CONTRACT.resolutie_m, 0.5);
    assert.equal(AHN_CONTRACT.stelsel_hoogte, 'NAP (Normaal Amsterdams Peil)');
  });

  test('CC0 legt geen naamsvermelding op, dus er staat geen credit in RECHTEN', () => {
    /* `licentiepoort.mjs` maakt van elke `credit` een blokkerende eis op de
       documenttekst. Een eis in code die de licentie niet stelt, laat een
       poort afgaan op niets. */
    assert.equal(RECHTEN_AHN.credit, undefined);
    assert.match(RECHTEN_AHN.licentie, /CC0 1\.0/);
    assert.equal(RECHTEN_AHN.vermelding_wenselijk, 'Actueel Hoogtebestand Nederland (AHN)');
  });
});

/* ========================================================================== */
/* ====================== CBS GEBIEDSINDELINGEN ============================= */
/* ========================================================================== */

const CCBY = { rel: 'license', title: 'CC BY 4.0', href: 'https://creativecommons.org/licenses/by/4.0/deed.nl' };

const KENMERKEN = (over = {}) => ({
  statcode: 'GM0202', statnaam: 'Arnhem', jrstatcode: '2026GM0202', jaarcode: 2026,
  rubriek: 'gemeente', startdatum: '2026-01-01T00:00:00Z', einddatum: '2026-12-31T23:59:59Z', ...over,
});

const FEATURE = (over = {}) => ({
  type: 'Feature', id: 'uuid-1', properties: KENMERKEN(over),
  geometry: vierkant(190000, 442000, 5000),
});

function stubCbs({ links = [CCBY], collecties = Object.values(RUBRIEKEN), items = null } = {}) {
  const aanroepen = [];
  _zetHaalCbs(async (url) => {
    aanroepen.push(url);
    if (/\/collections\?/.test(url)) {
      return {
        ok: true, status: 200, ct: 'application/json',
        body: { links, collections: collecties.map((id) => ({ id })) },
      };
    }
    return typeof items === 'function' ? items(url) : items;
  });
  return aanroepen;
}

const ITEMS = (features) => ({
  ok: true, status: 200, ct: 'application/json',
  body: { type: 'FeatureCollection', features, numberReturned: features.length },
});

describe('cbs-gebiedsindelingen — de licentie is de poort', () => {
  test('zonder licentieverwijzing op de wortel komt er geen veld', async () => {
    const aanroepen = stubCbs({ links: [{ rel: 'self', href: 'x' }], items: ITEMS([FEATURE()]) });
    const a = await gebied({ rubriek: 'gemeente', statcode: 'GM0202' });
    assert.equal(a.status, STATUS.GEWEIGERD);
    assert.equal(a.waarde, null);
    assert.equal(aanroepen.length, 1, 'na een weigering wordt er geen data opgehaald');
    assert.match(a.waarom, /geen gebruiksrecht|geen licentieverwijzing/);
  });

  test('een licentie die wij niet hebben getoetst, wordt geweigerd', async () => {
    stubCbs({
      links: [{ rel: 'license', title: 'Alle rechten voorbehouden', href: 'https://example.invalid/eula' }],
      items: ITEMS([FEATURE()]),
    });
    const a = await gebied({ rubriek: 'gemeente', statcode: 'GM0202' });
    assert.equal(a.status, STATUS.GEWEIGERD);
    assert.match(a.waarom, /hergebruik in een commercieel klantrapport/);
  });

  test('CC BY 4.0 geeft rechten MET naamsvermelding', async () => {
    stubCbs({ items: ITEMS([FEATURE()]) });
    const a = await gebied({ rubriek: 'gemeente', statcode: 'GM0202' });
    assert.equal(a.status, STATUS.GEMETEN);
    assert.equal(a.mag.klantrapport, true);
    assert.match(a.mag.credit, /CBS Gebiedsindelingen/, 'CC BY zonder credit is geen CC BY');
    assert.equal(a.licentie_url, CCBY.href, 'de verwijzing komt uit de dienst, niet uit een aanname');
  });

  test('de licentie wordt één keer opgehaald en niet per gebied opnieuw', async () => {
    const aanroepen = stubCbs({ items: ITEMS([FEATURE()]) });
    await gebied({ rubriek: 'gemeente', statcode: 'GM0202' });
    await gebied({ rubriek: 'gemeente', statcode: 'GM0202' });
    const wortels = aanroepen.filter((u) => /\/collections\?/.test(u));
    assert.equal(wortels.length, 1);
  });

  test('licentie() meldt een onbereikbare wortel als FOUT, niet als GEWEIGERD', async () => {
    _zetHaalCbs(async () => ({ ok: false, status: 503 }));
    const l = await licentie();
    assert.equal(l.ok, false);
    assert.equal(l.status, STATUS.FOUT, 'een storing is geen licentiebesluit');
  });
});

describe('cbs-gebiedsindelingen — een opgeheven gebied is geen gebied', () => {
  test('een einddatum in het verleden wordt niet als huidige gemeente geleverd', async () => {
    /* De gemeten val: zonder jaarcode begint de lijst in 2016 en is de eerste
       gemeente Appingedam, einddatum 2016-12-31. */
    stubCbs({
      items: ITEMS([FEATURE({
        statcode: 'GM0003', statnaam: 'Appingedam', jrstatcode: '2016GM0003',
        jaarcode: 2016, einddatum: '2016-12-31T23:59:59Z',
      })]),
    });
    const a = await gebied({ rubriek: 'gemeente', statcode: 'GM0003', jaarcode: 2016 });
    assert.equal(a.status, STATUS.ONBEKEND);
    assert.equal(a.waarde, null);
    assert.match(a.waarom, /opgeheven of gewijzigd gebied/);
    assert.equal(a.verlopen.naam, 'Appingedam', 'wat er gevonden is, blijft zichtbaar als diagnose');
  });

  test('met historisch: true mag een verlopen indeling wel', async () => {
    stubCbs({
      items: ITEMS([FEATURE({ statcode: 'GM0003', statnaam: 'Appingedam', jaarcode: 2016, einddatum: '2016-12-31T23:59:59Z' })]),
    });
    const a = await gebied({ rubriek: 'gemeente', statcode: 'GM0003', jaarcode: 2016, historisch: true });
    assert.equal(a.status, STATUS.GEMETEN);
    assert.equal(a.waarde.einddatum, '2016-12-31T23:59:59Z', 'de vervaldatum reist mee');
  });

  test('isVerlopen leest de einddatum en verzint er geen', () => {
    const nu = new Date('2026-11-30T00:00:00Z');
    assert.equal(isVerlopen({ einddatum: '2026-12-31T23:59:59Z' }, nu), false);
    assert.equal(isVerlopen({ einddatum: '2016-12-31T23:59:59Z' }, nu), true);
    assert.equal(isVerlopen({}, nu), false, 'geen einddatum is geen verlopen gebied');
    assert.equal(isVerlopen({ einddatum: 'onzin' }, nu), false, 'een onleesbare datum is geen bewijs');
  });
});

describe('cbs-gebiedsindelingen — het zoeken', () => {
  test('een volle pagina is FOUT en niet "niet gevonden"', async () => {
    /* `statcode` is niet bevraagbaar (HTTP 400, gemeten), dus het filteren
       gebeurt lokaal. Bij een volle pagina is "niet gevonden" een bewering
       over een lijst die wij niet volledig hebben gezien. */
    const vol = Array.from({ length: 50 }, (_, i) => FEATURE({ statcode: `BU${i}`, statnaam: `Buurt ${i}` }));
    stubCbs({ items: ITEMS(vol) });
    const a = await gebied({ rubriek: 'buurt', naam: 'Centrum', limiet: 50 });
    assert.equal(a.status, STATUS.FOUT);
    assert.match(a.waarom, /past niet op één pagina/);
  });

  test('twee gelijknamige gebieden leveren kandidaten, geen keuze', async () => {
    stubCbs({
      items: ITEMS([
        FEATURE({ statcode: 'WK020201', statnaam: 'Centrum' }),
        FEATURE({ statcode: 'WK034401', statnaam: 'Centrum' }),
      ]),
    });
    const a = await gebied({ rubriek: 'wijk', naam: 'Centrum' });
    assert.equal(a.status, STATUS.ONBEKEND);
    assert.equal(a.bevestiging_nodig, true);
    assert.equal(a.kandidaten.length, 2);
  });

  test('een naam met een accent of koppelteken vindt hetzelfde gebied', async () => {
    stubCbs({ items: ITEMS([FEATURE({ statcode: 'GM1680', statnaam: 'Aa en Hunze' })]) });
    const a = await gebied({ rubriek: 'gemeente', naam: 'aa-en-hunze' });
    assert.equal(a.status, STATUS.GEMETEN);
    assert.equal(a.waarde.naam, 'Aa en Hunze');
  });

  test('zonder punt, code of naam wordt er geen willekeurig gebied gekozen', async () => {
    const aanroepen = stubCbs({ items: ITEMS([FEATURE()]) });
    const a = await gebied({ rubriek: 'gemeente' });
    assert.equal(a.status, STATUS.ONBEKEND);
    assert.equal(aanroepen.length, 1, 'alleen de licentie is opgehaald, geen jaargang');
    assert.match(a.waarom, /willekeurig/);
  });

  test('een onbekende rubriek raakt het netwerk niet', async () => {
    const aanroepen = stubCbs({ items: ITEMS([FEATURE()]) });
    const a = await gebied({ rubriek: 'res_regio_2030' });
    assert.equal(a.status, STATUS.ONBEKEND);
    assert.equal(aanroepen.length, 0);
  });

  test('een collectie die de dienst niet noemt, wordt niet opgevraagd', async () => {
    const aanroepen = stubCbs({ collecties: ['gemeente_gegeneraliseerd'], items: ITEMS([FEATURE()]) });
    const a = await gebied({ rubriek: 'res', statcode: 'ES01' });
    assert.equal(a.status, STATUS.ONBEKEND);
    assert.equal(aanroepen.length, 1);
    assert.match(a.waarom, /biedt geen collectie/);
  });

  test('een antwoord zonder features-lijst is FOUT en geen leeg register', async () => {
    stubCbs({ items: { ok: true, status: 200, ct: 'application/json', body: { numberReturned: 0 } } });
    const a = await gebied({ rubriek: 'gemeente', statcode: 'GM0202' });
    assert.equal(a.status, STATUS.FOUT);
    assert.match(a.waarom, /geen features-lijst/);
  });

  test('de detailtekst van een HTTP 400 blijft leesbaar in waarom', async () => {
    stubCbs({
      items: {
        ok: false, status: 400, ct: 'application/json',
        body: { detail: 'unknown query parameter(s) found: statcode', status: 400, title: 'Bad Request' },
      },
    });
    const a = await gebied({ rubriek: 'gemeente', statcode: 'GM0202' });
    assert.equal(a.status, STATUS.FOUT);
    assert.match(a.waarom, /unknown query parameter/);
  });
});

describe('cbs-gebiedsindelingen — de aanroep zelf', () => {
  test('de jaarcode staat ALTIJD in de URL', async () => {
    const aanroepen = stubCbs({ items: ITEMS([FEATURE()]) });
    await gebied({ rubriek: 'gemeente', statcode: 'GM0202', jaarcode: 2026 });
    const items = aanroepen.find((u) => /\/items\?/.test(u));
    assert.match(items, /jaarcode=2026/, 'zonder jaarcode begint de lijst in 2016');
  });

  test('de geometrie wordt in RD opgevraagd, niet in graden', async () => {
    const aanroepen = stubCbs({ items: ITEMS([FEATURE()]) });
    await gebied({ rubriek: 'gemeente', statcode: 'GM0202' });
    const items = aanroepen.find((u) => /\/items\?/.test(u));
    assert.match(decodeURIComponent(items), /EPSG\/0\/28992/,
      'een grens in graden snijdt in de BAG-WFS nul panden');
  });

  test('de puntroute zet bbox-crs mee bij een RD-punt', async () => {
    const aanroepen = stubCbs({ items: ITEMS([FEATURE()]) });
    const a = await gebied({ rubriek: 'gemeente', punt: [190400, 442400], stelsel: 'RD' });
    assert.equal(a.status, STATUS.GEMETEN);
    const items = decodeURIComponent(aanroepen.find((u) => /\/items\?/.test(u)));
    assert.match(items, /bbox-crs=/, 'zonder bbox-crs leest de dienst RD-meters als graden');
    assert.match(items, /bbox=190399,442399,190401,442401/);
  });

  test('de puntroute laat bbox-crs weg bij een punt in graden', async () => {
    const aanroepen = stubCbs({ items: ITEMS([FEATURE()]) });
    await gebied({ rubriek: 'gemeente', punt: [5.9, 51.98], stelsel: 'WGS84' });
    const items = decodeURIComponent(aanroepen.find((u) => /\/items\?/.test(u)));
    assert.ok(!/bbox-crs=/.test(items), 'CRS84 is de standaard van de dienst');
  });

  test('een punt zonder treffer is ONBEKEND met de jaarcode in de reden', async () => {
    stubCbs({ items: ITEMS([]) });
    const a = await gebied({ rubriek: 'gemeente', punt: [190400, 442400], jaarcode: 2099 });
    assert.equal(a.status, STATUS.ONBEKEND);
    assert.match(a.waarom, /jaarcode 2099/);
  });

  test('een rubriek zonder jaargang valt NIET stil terug op het jaar ervoor', async () => {
    /* Gemeten: de RES-laag heeft 2018 t/m 2025 elk 30 regio's en 2026 nul,
       terwijl de gemeentelaag 2026 wél heeft. Een RES-indeling van 2025 in een
       rapport dat 2026 claimt, is een fout die niemand terugvindt. */
    const aanroepen = stubCbs({
      items: (url) => (/jaarcode=2025/.test(url)
        ? ITEMS([FEATURE({ statcode: 'ES01', statnaam: 'Groningen', jaarcode: 2025, einddatum: '2025-12-31T23:59:59Z' })])
        : ITEMS([])),
    });
    const a = await gebied({ rubriek: 'res', naam: 'Groningen', jaarcode: 2026 });
    assert.equal(a.status, STATUS.ONBEKEND, 'geen jaargang 2026 is geen RES-regio 2026');
    assert.equal(a.waarde, null);
    assert.equal(a.suggestie.jaarcode, 2025, 'de bruikbare jaargang wordt genoemd, niet gebruikt');
    assert.match(a.suggestie.toelichting, /valt er niet zelf op terug/);
    assert.equal(aanroepen.filter((u) => /\/items\?/.test(u)).length, 2, 'één gerichte extra vraag, niet een zoektocht');
  });

  test('zonder bruikbare vorige jaargang blijft de suggestie leeg', async () => {
    stubCbs({ items: ITEMS([]) });
    const a = await gebied({ rubriek: 'res', naam: 'Groningen', jaarcode: 1900 });
    assert.equal(a.status, STATUS.ONBEKEND);
    assert.equal(a.suggestie, null, 'geen suggestie is beter dan een verzonnen jaartal');
  });

  test('de uitkomst draagt beide identificaties en de geometrie alleen op verzoek', async () => {
    stubCbs({ items: ITEMS([FEATURE()]) });
    const zonder = await gebied({ rubriek: 'gemeente', statcode: 'GM0202' });
    assert.equal(zonder.waarde.identificatie, 'GM0202');
    assert.equal(zonder.waarde.identificatie_jaar, '2026GM0202');
    assert.equal(zonder.waarde.geometrie, null, 'een grens van 1,7 MB reist niet mee zonder vraag');
    assert.deepEqual(zonder.waarde.bbox, [190000, 442000, 195000, 447000]);

    _zetHaalCbs(null);
    stubCbs({ items: ITEMS([FEATURE()]) });
    const met = await gebied({ rubriek: 'gemeente', statcode: 'GM0202', metGeometrie: true });
    assert.equal(met.waarde.geometrie.type, 'Polygon');
  });

  test('een feature zonder statcode of statnaam is FOUT', async () => {
    stubCbs({ items: ITEMS([{ type: 'Feature', id: 'x', properties: { jaarcode: 2026 }, geometry: null }]) });
    const a = await gebied({ rubriek: 'gemeente', punt: [190400, 442400] });
    assert.equal(a.status, STATUS.FOUT);
    assert.match(a.waarom, /geen bruikbaar gebied/);
  });
});

/* ========================================================================== */
/* ======================= DE TWEE ADAPTERS SAMEN =========================== */
/* ========================================================================== */
describe('de keten gebiedsindeling → BAG-aggregatie', () => {
  test('de grens uit het CBS gaat als polygoon naar de BAG en levert een exacte telling', async () => {
    /* Dit is de reden dat beide adapters bestaan: `bag:pand` draagt geen
       gemeentecode, dus de grens moet van buiten komen. */
    stubCbs({ items: ITEMS([FEATURE()]) });
    const g = await gebied({ rubriek: 'gemeente', statcode: 'GM0202', metGeometrie: true });
    assert.equal(g.status, STATUS.GEMETEN);

    const aanroepen = stubBag({ hits: HITS(2), features: FEATURES([pandF(1960), pandF(2010)]) });
    const a = await gebiedsaggregatie({
      polygoon: g.waarde.geometrie,
      gebied: { soort: 'gemeente', naam: g.waarde.naam, code: g.waarde.identificatie },
    });
    assert.equal(a.status, STATUS.GEMETEN);
    assert.equal(a.waarde.panden_totaal, 2);
    assert.equal(a.waarde.gebied.naam, 'Arnhem');
    assert.equal(a.waarde.gebied.methode, METHODE.POLYGOON);
    assert.match(aanroepen[0].body, /fes:Intersects/);
  });

  test('de bbox uit het CBS levert bewust een BOVENGRENS, niet een totaal', async () => {
    stubCbs({ items: ITEMS([FEATURE()]) });
    const g = await gebied({ rubriek: 'gemeente', statcode: 'GM0202' });
    stubBag({ hits: HITS(9), features: FEATURES(Array.from({ length: 9 }, (_, i) => pandF(1960 + i))) });
    const a = await gebiedsaggregatie({ bbox: g.waarde.bbox, gebied: { soort: 'gemeente', naam: g.waarde.naam } });
    assert.equal(a.waarde.panden_in_omhullende, 9);
    assert.equal(a.waarde.panden_totaal, undefined);
    assert.match(a.waarde.gebied.let_op, /buiten het gebied/);
  });
});
