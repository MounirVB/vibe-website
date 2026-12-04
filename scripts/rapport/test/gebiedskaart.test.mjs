/* ============================================================================
   TOETS — DE EERSTE GEOGRAFISCHE VISUALISATIE IN DE RAPPORTAGE
   ----------------------------------------------------------------------------
   WAT HIER WERD GEMETEN, vóór deze ronde:

     grafiekbouwers in design/grafiek.mjs            6, geen enkele geografisch
     bloksoorten die render.mjs kent                 10, geen kaart
     'polygoon' in scripts/rapport                   alleen als WFS-zoekfilter,
                                                     nooit als beeld

   §29 noemt "Geografische visualisaties" bij naam als te verbeteren onderdeel.
   Een gebied werd met getallen beschreven en nooit getekend.

   DE INVOER IS RD, EN DAT IS GEEN KEUZE. `cbsGebied({metGeometrie:true})`
   levert GeoJSON Polygon of MultiPolygon met coördinaten in EPSG:28992
   (meters), want `?crs=…/28992` staat in de adapter op standaard. Daarom
   toetst dit bestand drie rekenstappen die een RD-kaart MOET doen, en niet de
   opmaak:

     1 · de y-as klapt om — in RD groeit y naar het noorden, in SVG naar beneden
     2 · één schaal voor beide assen — een gebied van 12 bij 8 km blijft 12 bij 8
     3 · de ringen blijven ringen — een gat in een MultiPolygon blijft een gat

   DE COÖRDINATEN HIERONDER LIGGEN IN HET ECHTE RD-BEREIK: x tussen ongeveer
   0 en 300.000 en y tussen 300.000 en 620.000. Een fixture met coördinaten
   rond nul zou de projectie wel doorlopen maar niet bewijzen dat zij met de
   werkelijke grootte-orde omgaat — en juist daar gaat een schaalberekening
   stuk. De VORM is synthetisch en dat staat er: wat hier wordt getoetst is het
   tekenen, niet de geografie.

   DE MODULE TEKENT GEEN VERVANGENDE VORM. `feiten.gebiedsgrens.waarde` draagt
   vandaag geen geometrie, en dan hoort er geen kaart te staan — geen contour
   uit een centroïde en een oppervlakte. Dat is de laatste groep toetsen
   hieronder, en zij is de belangrijkste: een verzonnen kaart is erger dan geen
   kaart.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { gebiedskaart, keurGeometrie, hoogteUitSvg } from '../design/grafiek.mjs';
import { gebiedModule, FEITSLEUTEL } from '../module-gebied.mjs';
import { METHODE } from '../adapters/bag-aggregatie.mjs';
import { STATUS } from '../bronnen.mjs';
import { MODULESTATUS } from '../contracten.mjs';

/* Een vierkant van 12 bij 8 kilometer, midden in het RD-bereik. */
const X0 = 190000; const Y0 = 440000;
const VIERKANT = {
  type: 'Polygon',
  coordinates: [[
    [X0, Y0], [X0 + 12000, Y0], [X0 + 12000, Y0 + 8000], [X0, Y0 + 8000], [X0, Y0],
  ]],
};

/* Eén polygoon met een GAT erin plus een los eiland: de vorm die een
   MultiPolygon van een gemeente met een enclave werkelijk heeft. */
const MET_GAT = {
  type: 'MultiPolygon',
  coordinates: [
    [
      [[X0, Y0], [X0 + 10000, Y0], [X0 + 10000, Y0 + 10000], [X0, Y0 + 10000], [X0, Y0]],
      [[X0 + 3000, Y0 + 3000], [X0 + 6000, Y0 + 3000], [X0 + 6000, Y0 + 6000],
        [X0 + 3000, Y0 + 6000], [X0 + 3000, Y0 + 3000]],
    ],
    [
      [[X0 + 12000, Y0 + 1000], [X0 + 14000, Y0 + 1000], [X0 + 14000, Y0 + 3000],
        [X0 + 12000, Y0 + 3000], [X0 + 12000, Y0 + 1000]],
    ],
  ],
};

const maat = (svg) => {
  const m = /width="([\d.]+)mm" height="([\d.]+)mm"/.exec(svg);
  return m ? { breedte: Number(m[1]), hoogte: Number(m[2]) } : null;
};
const punten = (svg) => {
  const d = /<path d="([^"]+)"/.exec(svg);
  if (!d) return [];
  return [...d[1].matchAll(/([\d.-]+) ([\d.-]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
};

describe('de geometriekeuring', () => {
  test('een Polygon en een MultiPolygon zijn beide tekenbaar', () => {
    assert.equal(keurGeometrie(VIERKANT).ok, true);
    assert.equal(keurGeometrie(MET_GAT).ok, true);
  });

  test('de omvang is de werkelijke omvang in meters', () => {
    const o = keurGeometrie(VIERKANT).omvang;
    assert.deepEqual(o, { minX: X0, minY: Y0, maxX: X0 + 12000, maxY: Y0 + 8000 });
  });

  test('alle ringen komen mee, ook het gat en het eiland', () => {
    assert.equal(keurGeometrie(MET_GAT).ringen.length, 3);
  });

  test('een geometrie die geen vlak is, wordt geweigerd met de reden', () => {
    for (const geo of [
      null, undefined, {}, { type: 'Point', coordinates: [X0, Y0] },
      { type: 'LineString', coordinates: [[X0, Y0], [X0 + 1, Y0]] },
    ]) {
      const k = keurGeometrie(geo);
      assert.equal(k.ok, false, JSON.stringify(geo));
      assert.match(k.waarom, /vlak|ring|gebied/);
    }
  });

  test('een ring van minder dan vier punten is geen ring', () => {
    const k = keurGeometrie({ type: 'Polygon', coordinates: [[[X0, Y0], [X0 + 1, Y0]]] });
    assert.equal(k.ok, false);
  });

  test('een lijn of een punt is geen gebied', () => {
    const lijn = {
      type: 'Polygon',
      coordinates: [[[X0, Y0], [X0 + 100, Y0], [X0 + 200, Y0], [X0, Y0]]],
    };
    const k = keurGeometrie(lijn);
    assert.equal(k.ok, false);
    assert.match(k.waarom, /lijn of een punt/);
  });

  test('NaN en Infinity maken de omvang niet oneindig', () => {
    const vies = {
      type: 'Polygon',
      coordinates: [[
        [X0, Y0], [Infinity, Y0], [X0 + 12000, Y0], [NaN, NaN],
        [X0 + 12000, Y0 + 8000], [X0, Y0 + 8000], [X0, Y0],
      ]],
    };
    const k = keurGeometrie(vies);
    assert.equal(k.ok, true);
    assert.deepEqual(k.omvang, { minX: X0, minY: Y0, maxX: X0 + 12000, maxY: Y0 + 8000 });
  });
});

describe('de gebiedskaart als SVG', () => {
  test('een onbruikbare geometrie geeft null en geen leeg kader', () => {
    assert.equal(gebiedskaart({ geometrie: null }), null);
    assert.equal(gebiedskaart({ geometrie: { type: 'Point', coordinates: [0, 0] } }), null);
  });

  test('de verhouding van het gebied blijft staan — één schaal voor beide assen', () => {
    const svg = gebiedskaart({ geometrie: VIERKANT, breedteMm: 120 });
    const m = maat(svg);
    /* 12 bij 8 km op 120 mm breed geeft 80 mm kaarthoogte. */
    assert.equal(m.breedte, 120);
    assert.ok(Math.abs(m.hoogte - 81) < 2, `hoogte ${m.hoogte}`);
  });

  test('een hoog gebied wordt door de maximale hoogte beperkt en niet vervormd', () => {
    const hoog = {
      type: 'Polygon',
      coordinates: [[[X0, Y0], [X0 + 4000, Y0], [X0 + 4000, Y0 + 40000], [X0, Y0 + 40000], [X0, Y0]]],
    };
    const svg = gebiedskaart({ geometrie: hoog, breedteMm: 120, maxHoogteMm: 90 });
    const m = maat(svg);
    assert.ok(m.hoogte <= 90, `hoogte ${m.hoogte}`);
    /* De kaart is dan 10 keer zo hoog als breed; op 90 mm hoogte is zij
       hoogstens 9 mm breed, dus zij vult de 120 mm NIET. */
    const xs = punten(svg).map((p) => p[0]);
    assert.ok(Math.max(...xs) - Math.min(...xs) < 15, 'de kaart hoort niet opgerekt te zijn');
  });

  test('de y-as klapt om: het noorden staat boven', () => {
    const svg = gebiedskaart({ geometrie: VIERKANT, breedteMm: 120, titel: null });
    const p = punten(svg);
    /* Het eerste punt is de zuidwesthoek (Y0) en het derde de noordoosthoek
       (Y0 + 8000). In SVG hoort het noordelijke punt de KLEINERE y te hebben. */
    const zuid = p[0];
    const noord = p[2];
    assert.ok(noord[1] < zuid[1], `noord op ${noord[1]}, zuid op ${zuid[1]}`);
  });

  test('de gaten blijven gaten — één pad met fill-rule evenodd', () => {
    const svg = gebiedskaart({ geometrie: MET_GAT, breedteMm: 120 });
    assert.equal((svg.match(/<path /g) || []).length, 1, 'de ringen horen in ÉÉN pad te staan');
    assert.match(svg, /fill-rule="evenodd"/);
    assert.equal((svg.match(/Z/g) || []).length, 3, 'drie ringen, drie gesloten subpaden');
  });

  test('hoogteUitSvg leest de hoogte die de bladvuller nodig heeft', () => {
    const svg = gebiedskaart({ geometrie: VIERKANT, breedteMm: 120 });
    assert.equal(hoogteUitSvg(svg), maat(svg).hoogte);
  });

  test('gemeten punten binnen het gebied worden getekend', () => {
    const svg = gebiedskaart({
      geometrie: VIERKANT, breedteMm: 120,
      punten: [{ x: X0 + 1000, y: Y0 + 1000, label: 'Pand A' }, { x: X0 + 2000, y: Y0 + 2000 }],
    });
    assert.equal((svg.match(/<circle /g) || []).length, 2);
    assert.match(svg, /Pand A/);
  });

  test('een punt buiten het gebied wordt NIET op de rand gezet', () => {
    const svg = gebiedskaart({
      geometrie: VIERKANT, breedteMm: 120,
      punten: [{ x: X0 - 50000, y: Y0 }, { x: NaN, y: Y0 }, { x: X0 + 1000, y: Y0 + 1000 }],
    });
    assert.equal((svg.match(/<circle /g) || []).length, 1);
  });

  test('de voet draagt de bron en staat in de kaart zelf', () => {
    const svg = gebiedskaart({
      geometrie: VIERKANT, breedteMm: 120,
      voet: 'CBS Gebiedsindelingen (PDOK OGC API Features) · jaargang 2026',
    });
    assert.match(svg, /CBS Gebiedsindelingen/);
  });

  test('een onzinnige breedte WERPT in plaats van stil niets te tekenen', () => {
    assert.throws(() => gebiedskaart({ geometrie: VIERKANT, breedteMm: 'breed' }));
    assert.throws(() => gebiedskaart({ geometrie: VIERKANT, breedteMm: 120, maxHoogteMm: 12 }),
      /blijft na de titel/);
  });

  test('de aria-tekst noemt de werkelijke omvang in kilometers', () => {
    const svg = gebiedskaart({ geometrie: VIERKANT, breedteMm: 120, titel: 'De grens van Arnhem' });
    assert.match(svg, /aria-label="De grens van Arnhem — de grens van het gebied, 12 bij 8 kilometer"/);
  });
});

/* ==========================================================================
   DE MODULE TEKENT ALLEEN WAT ZIJ HEEFT
   ========================================================================== */
describe('de gebiedsmodule en de kaart', () => {
  /** De minimale feitenset waarmee de gebiedsmodule GEREED wordt.
      De vorm en de methodewaarden komen uit `METHODE` in
      adapters/bag-aggregatie.mjs en niet uit een bedacht label. */
  function feiten(grens) {
    return {
      gemeente: { naam: 'Arnhem', provincie: 'Gelderland', gemeentecode: '0202' },
      [FEITSLEUTEL]: {
        status: STATUS.GEMETEN,
        waarde: {
          gebied: { methode: METHODE.POLYGOON },
          peildatum: '2026-12-01',
          panden_totaal: 1000,
          bouwjaar: {
            methode: METHODE.HITS_PER_KLASSE,
            klassen: [
              { label: 'voor 1945', panden: 400 },
              { label: '1945–1975', panden: 600 },
            ],
          },
        },
        bron: 'PDOK BAG WFS (bag:pand)',
      },
      ...(grens ? { gebiedsgrens: grens } : {}),
    };
  }

  const kaarten = (m) => (m.blokken || []).filter(
    (b) => b.soort === 'grafiek' && /aria-label="De grens van/.test(b.svg || ''),
  );

  test('zonder gebiedsgrens staat er geen kaart', () => {
    const m = gebiedModule(feiten(null), { entiteit: 'gebied', vastgoedtype: 'gebied' });
    assert.equal(kaarten(m).length, 0);
  });

  test('een gebiedsgrens ZONDER geometrie levert geen vervangende kaart op', () => {
    /* Dit is de vorm die de engine vandaag levert: statcode, naam, jaarcode.
       Er hoort dan geen kaart te staan — en al helemaal geen contour die uit
       een centroïde en een oppervlakte is bedacht. */
    const m = gebiedModule(feiten({
      status: STATUS.GEMETEN,
      waarde: { statcode: 'GM0202', naam: 'Arnhem', jaarcode: 2026 },
      bron: 'CBS Gebiedsindelingen (PDOK OGC API Features)',
      opgehaald: '2026-12-01',
    }), { entiteit: 'gebied', vastgoedtype: 'gebied' });
    assert.equal(m.status, MODULESTATUS.GEREED);
    assert.equal(kaarten(m).length, 0);
  });

  test('met geometrie erbij tekent de module de grens, met bron en jaargang', () => {
    const m = gebiedModule(feiten({
      status: STATUS.GEMETEN,
      waarde: { statcode: 'GM0202', naam: 'Arnhem', jaarcode: 2026, geometrie: VIERKANT },
      bron: 'CBS Gebiedsindelingen (PDOK OGC API Features)',
      opgehaald: '2026-12-01',
    }), { entiteit: 'gebied', vastgoedtype: 'gebied' });

    const k = kaarten(m);
    assert.equal(k.length, 1, 'de kaart hoort op het gebiedsblad te staan');
    assert.match(k[0].svg, /De grens van Arnhem/);
    assert.match(k[0].svg, /CBS Gebiedsindelingen/);
    assert.match(k[0].svg, /jaargang 2026/);
    assert.match(k[0].svg, /opgehaald 2026-12-01/);
    assert.equal(typeof k[0].hoogteMm, 'number');
    assert.ok(k[0].hoogteMm > 0);
  });

  test('een onbruikbare geometrie laat de module niet omvallen en tekent niets', () => {
    for (const geo of [{ type: 'Point', coordinates: [X0, Y0] }, { type: 'Polygon', coordinates: [] }]) {
      const m = gebiedModule(feiten({
        status: STATUS.GEMETEN,
        waarde: { statcode: 'GM0202', naam: 'Arnhem', jaarcode: 2026, geometrie: geo },
        bron: 'CBS Gebiedsindelingen (PDOK OGC API Features)',
      }), { entiteit: 'gebied', vastgoedtype: 'gebied' });
      assert.equal(m.status, MODULESTATUS.GEREED);
      assert.equal(kaarten(m).length, 0);
    }
  });

  test('een grens die NIET is gemeten levert geen kaart', () => {
    const m = gebiedModule(feiten({
      status: STATUS.ONBEKEND,
      waarde: { geometrie: VIERKANT },
    }), { entiteit: 'gebied', vastgoedtype: 'gebied' });
    assert.equal(kaarten(m).length, 0);
  });
});
