/* ============================================================================
   BLADBEELD — toetsen
   ----------------------------------------------------------------------------
   Een visuele basislijn kan op twee manieren waardeloos zijn, en beide zijn
   erger dan geen basislijn:

     TE STRENG  hij wordt op elke machine rood, en dan zet iemand hem na één
                ronde uit. Daarom toetst dit bestand dat ruis ONDER de speling
                geen verandering heet, en dat een afwijkende rasteraar
                NIET_VERGELIJKBAAR oplevert en niet VERANDERD.
     TE SLAP    hij ziet een verdwenen blok niet. Daarom toetst dit bestand dat
                een blok inkt dat verschuift, mét bladnummer en gebied wordt
                gemeld.

   DE ECHTE KETEN DRAAIT HIER OOK, op een PDF die deze toetsen zelf in elkaar
   zetten: twee A4-bladen met een rechthoek op verschillende plaatsen. Daardoor
   is de rasterstap te toetsen zonder dat er eerst veertien voorbeeld-
   rapportages gemaakt hoeven te zijn — en de bladtelling is te vergelijken met
   wat `bladkeuring.mjs` op hetzelfde bestand meet.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

import {
  RASTER, bladnaam, benoemVlakken, beschrijfDocument, kenmerkVan, leesPgm,
  maakBladbeelden, maakIndexHtml, naarHex, omgevingSleutel, ontsnap, rasterDocument, toonTitel,
  typegroep, uitHex, veiligeMapnaam, veranderdeVlakken, vergelijkBasislijn, vlakkenVan,
} from '../bladbeeld.mjs';
import { keurPdf as keurBladen } from '../bladkeuring.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const VOORBEELDEN = join(HIER, '..', '..', '..', 'uitvoer', 'voorbeelden-ronde3');

/* ==========================================================================
   GEREEDSCHAP — een PGM en een PDF die deze toetsen zelf maken
   ========================================================================== */

/** Een binaire PGM met een opgegeven vulling, eventueel met commentaarregel. */
function maakPgm(breedte, hoogte, vul, metCommentaar = false) {
  const kop = metCommentaar
    ? `P5\n# gemaakt door een toets\n${breedte} ${hoogte}\n255\n`
    : `P5\n${breedte} ${hoogte}\n255\n`;
  const pixels = Buffer.alloc(breedte * hoogte);
  for (let y = 0; y < hoogte; y += 1) {
    for (let x = 0; x < breedte; x += 1) pixels[y * breedte + x] = vul(x, y);
  }
  return Buffer.concat([Buffer.from(kop, 'latin1'), pixels]);
}

/**
 * Een geldige PDF met twee A4-bladen, zonder ingebed lettertype.
 *
 * De objecten worden op volgorde geschreven en de xref krijgt de werkelijke
 * byte-offsets mee: poppler kan een kapotte xref wel herstellen, maar dan
 * toetst dit bestand het herstelgedrag van poppler in plaats van de eigen
 * keten.
 */
function maakTweebladPdf(blokTweeOpY = 120) {
  const inhoud = (tekst, blokY) =>
    `BT /F1 28 Tf 60 760 Td (${tekst}) Tj ET\n0 0 0 rg 60 ${blokY} 420 180 re f\n`;
  const objecten = [
    '<</Type/Catalog/Pages 2 0 R>>',
    '<</Type/Pages/Kids[3 0 R 5 0 R]/Count 2>>',
    '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.276 841.89]'
      + '/Resources<</Font<</F1 7 0 R>>>>/Contents 4 0 R>>',
    null, /* stroom 1 */
    '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.276 841.89]'
      + '/Resources<</Font<</F1 7 0 R>>>>/Contents 6 0 R>>',
    null, /* stroom 2 */
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>',
  ];
  const stromen = { 3: inhoud('BLAD EEN', 560), 5: inhoud('BLAD TWEE', blokTweeOpY) };

  let uit = '%PDF-1.4\n';
  const offsets = [];
  for (let i = 0; i < objecten.length; i += 1) {
    offsets.push(uit.length);
    const nummer = i + 1;
    if (objecten[i] === null) {
      const s = stromen[nummer === 4 ? 3 : 5];
      uit += `${nummer} 0 obj\n<</Length ${s.length}>>\nstream\n${s}endstream\nendobj\n`;
    } else {
      uit += `${nummer} 0 obj\n${objecten[i]}\nendobj\n`;
    }
  }
  const xref = uit.length;
  uit += `xref\n0 ${objecten.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) uit += `${String(o).padStart(10, '0')} 00000 n \n`;
  uit += `trailer\n<</Size ${objecten.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(uit, 'latin1');
}

function wegwerpmap() {
  return mkdtempSync(join(tmpdir(), 'bladbeeld-toets-'));
}

/** Een basislijn in de vorm die `vergelijkBasislijn()` verwacht. */
function basislijn(vlakkenPerBlad, omgeving = { rasteraar: 'poppler 1.0', dpi: { vingerafdruk: 36 }, raster: RASTER }) {
  return {
    omgeving,
    documenten: [{
      bestand: 'proef',
      titel: 'Proefrapportage',
      bladen: vlakkenPerBlad.map((hex, i) => ({
        nummer: i + 1, bestand: bladnaam(i + 1, vlakkenPerBlad.length),
        kenmerk: kenmerkVan(hex), vlakken: hex,
      })),
    }],
  };
}

/** Een raster van `kolommen × rijen` vlakken met één waarde. */
function effen(waarde) {
  return naarHex(new Uint8Array(RASTER.kolommen * RASTER.rijen).fill(waarde));
}

/* ==========================================================================
   DE PGM-LEZER
   ========================================================================== */
describe('de PGM-lezer leest wat poppler schrijft, en weigert de rest', () => {
  test('breedte, hoogte en pixels komen terug', () => {
    const b = leesPgm(maakPgm(7, 5, () => 200));
    assert.equal(b.breedte, 7);
    assert.equal(b.hoogte, 5);
    assert.equal(b.pixels.length, 35);
    assert.equal(b.pixels[0], 200);
  });

  test('een commentaarregel in de kop breekt de lezer niet', () => {
    const b = leesPgm(maakPgm(4, 3, () => 17, true));
    assert.equal(b.breedte, 4);
    assert.equal(b.hoogte, 3);
    assert.equal(b.pixels[11], 17);
  });

  test('iets wat geen P5 is, wordt geweigerd en niet half gelezen', () => {
    assert.throws(() => leesPgm(Buffer.from('P2\n2 2\n255\n1 2 3 4\n')), /geen binaire PGM/);
    assert.throws(() => leesPgm(Buffer.from([0x89, 0x50, 0x4e, 0x47])), /geen binaire PGM/);
  });

  test('een afgeknotte pixelstroom is een fout en geen halve vingerafdruk', () => {
    const heel = maakPgm(10, 10, () => 128);
    assert.throws(() => leesPgm(heel.subarray(0, heel.length - 20)), /pixels/);
  });

  test('een andere maxwaarde wordt niet stilzwijgend als 255 gelezen', () => {
    assert.throws(() => leesPgm(Buffer.from('P5\n2 2\n15\n', 'latin1')), /maxwaarde/);
  });
});

/* ==========================================================================
   DE VINGERAFDRUK
   ========================================================================== */
describe('de vingerafdruk vat een blad samen in 352 vlakken', () => {
  test('het aantal vlakken staat vast, ongeacht de beeldmaat', () => {
    for (const [b, h] of [[298, 421], [596, 842], [60, 85]]) {
      const v = vlakkenVan(leesPgm(maakPgm(b, h, () => 255)));
      assert.equal(v.length, RASTER.kolommen * RASTER.rijen, `${b}×${h}`);
      assert.ok([...v].every((x) => x === 255), 'een wit blad hoort overal 255 te geven');
    }
  });

  test('een zwart blok linksboven raakt alleen de vlakken linksboven', () => {
    const wit = leesPgm(maakPgm(320, 440, () => 255));
    const metBlok = leesPgm(maakPgm(320, 440, (x, y) => (x < 60 && y < 60 ? 0 : 255)));
    const a = naarHex(vlakkenVan(wit));
    const b = naarHex(vlakkenVan(metBlok));
    assert.notEqual(kenmerkVan(a), kenmerkVan(b));

    const { indexen, grootste } = veranderdeVlakken(a, b, RASTER.speling);
    assert.ok(indexen.length >= 4, `verwacht meerdere vlakken, kreeg ${indexen.length}`);
    assert.equal(grootste, 255);
    assert.deepEqual(benoemVlakken(indexen), ['linksboven']);
  });

  test('hetzelfde blad geeft hetzelfde kenmerk — anders is vergelijken zinloos', () => {
    const een = naarHex(vlakkenVan(leesPgm(maakPgm(298, 421, (x, y) => (x + y) % 256))));
    const twee = naarHex(vlakkenVan(leesPgm(maakPgm(298, 421, (x, y) => (x + y) % 256))));
    assert.equal(een, twee);
    assert.equal(kenmerkVan(een), kenmerkVan(twee));
    assert.equal(veranderdeVlakken(een, twee, 0).indexen.length, 0);
  });

  test('RUIS ONDER DE SPELING IS GEEN VERANDERING — anders is elke machine rood', () => {
    /* Dit is de toets die de basislijn bruikbaar houdt. Gemeten op een echte
       rapportage: dezelfde PDF twee keer rasteren geeft 0 verschil, maar op
       37 in plaats van 36 dpi verschuiven vlakken tot 13 van 255. Binnen de
       speling hoort niets gemeld te worden; precies erboven alles. */
    const basis = new Uint8Array(RASTER.kolommen * RASTER.rijen).fill(128);
    const metRuis = Uint8Array.from(basis, (v, i) => v + (i % 2 ? RASTER.speling : -RASTER.speling));
    assert.equal(veranderdeVlakken(naarHex(basis), naarHex(metRuis), RASTER.speling).indexen.length, 0);

    const netErboven = Uint8Array.from(basis, (v) => v + RASTER.speling + 1);
    assert.equal(
      veranderdeVlakken(naarHex(basis), naarHex(netErboven), RASTER.speling).indexen.length,
      basis.length,
    );
  });

  test('rasters van ongelijke maat worden niet half vergeleken', () => {
    assert.throws(
      () => veranderdeVlakken(effen(10), naarHex(new Uint8Array(8)), 6),
      /ongelijke maat/,
    );
  });

  test('hex heen en terug levert dezelfde vlakken', () => {
    const v = vlakkenVan(leesPgm(maakPgm(100, 140, (x) => x % 256)));
    assert.deepEqual([...uitHex(naarHex(v))], [...v]);
  });

  test('de negen gebieden dekken het hele blad en heten in gewone woorden', () => {
    const alles = [...Array(RASTER.kolommen * RASTER.rijen).keys()];
    assert.deepEqual(benoemVlakken(alles).sort(), [
      'linksboven', 'linksmidden', 'linksonder',
      'midden', 'middenboven', 'middenonder',
      'rechtsboven', 'rechtsmidden', 'rechtsonder',
    ]);
    assert.deepEqual(benoemVlakken([RASTER.kolommen * RASTER.rijen - 1]), ['rechtsonder']);
  });
});

/* ==========================================================================
   NAMEN DIE TUSSEN TWEE RONDEN GELIJK BLIJVEN
   ========================================================================== */
describe('de bladnaam is stabiel en sorteert op bladvolgorde', () => {
  test('altijd minstens twee cijfers', () => {
    assert.equal(bladnaam(1, 9), 'blad-01.png');
    assert.equal(bladnaam(1, 10), 'blad-01.png');
    assert.equal(bladnaam(13, 13), 'blad-13.png');
  });

  test('honderd bladen of meer verbreedt het getal', () => {
    assert.equal(bladnaam(7, 120), 'blad-007.png');
    assert.equal(bladnaam(120, 120), 'blad-120.png');
  });

  test('alfabetisch sorteren geeft de bladvolgorde', () => {
    const namen = [...Array(23).keys()].map((i) => bladnaam(i + 1, 23));
    assert.deepEqual([...namen].sort(), namen);
  });

  test('een mapnaam kan niet uit zijn eigen map ontsnappen', () => {
    assert.equal(veiligeMapnaam('../../ontsnapt'), 'ontsnapt');
    assert.equal(veiligeMapnaam('01-gebiedsrapportage-arnhem'), '01-gebiedsrapportage-arnhem');
    assert.equal(veiligeMapnaam(''), 'document');
  });
});

/* ==========================================================================
   DE BASISLIJN
   ========================================================================== */
describe('de basislijn geeft vier uitkomsten, en het verschil doet het werk', () => {
  test('zonder vorige ronde is er geen oordeel, maar wel een reden', () => {
    const v = vergelijkBasislijn(null, basislijn([effen(100)]));
    assert.equal(v.oordeel, 'GEEN_BASISLIJN');
    assert.match(v.waarom, /nog geen basislijn/);
  });

  test('gelijke bladen geven GELIJK', () => {
    const v = vergelijkBasislijn(basislijn([effen(100), effen(80)]), basislijn([effen(100), effen(80)]));
    assert.equal(v.oordeel, 'GELIJK');
    assert.equal(v.bladen.length, 0);
  });

  test('een verschoven blok geeft VERANDERD, mét bladnummer en gebied', () => {
    const wit = naarHex(vlakkenVan(leesPgm(maakPgm(320, 440, () => 255))));
    const metBlok = naarHex(vlakkenVan(leesPgm(maakPgm(320, 440,
      (x, y) => (x > 260 && y > 380 ? 0 : 255)))));
    const v = vergelijkBasislijn(basislijn([wit, wit]), basislijn([wit, metBlok]));
    assert.equal(v.oordeel, 'VERANDERD');
    assert.equal(v.bladen.length, 1);
    assert.equal(v.bladen[0].blad, 2);
    assert.deepEqual(v.bladen[0].gebieden, ['rechtsonder']);
    assert.match(v.bladen[0].wat, /van de 352 vlakken/);
  });

  test('EEN ANDERE RASTERAAR GEEFT NIET_VERGELIJKBAAR EN NIET VERANDERD', () => {
    /* Zonder deze regel wordt de basislijn rood zodra iemand poppler bijwerkt,
       en dan zegt rood niets meer over het rapport. De vlakken hieronder
       verschillen ruim boven de speling: een vergelijking die tóch een oordeel
       gaf, zou hier VERANDERD melden. */
    const oud = basislijn([effen(100)], { rasteraar: 'pdftoppm version 24.02.0', dpi: { vingerafdruk: 36 }, raster: RASTER });
    const nieuw = basislijn([effen(180)], { rasteraar: 'pdftoppm version 26.08.0', dpi: { vingerafdruk: 36 }, raster: RASTER });
    const v = vergelijkBasislijn(oud, nieuw);
    assert.equal(v.oordeel, 'NIET_VERGELIJKBAAR');
    assert.match(v.waarom, /24\.02\.0/);
    assert.match(v.waarom, /26\.08\.0/);
    assert.equal(v.bladen.length, 0);
  });

  test('een andere resolutie of een ander raster is net zo onvergelijkbaar', () => {
    const basis = { rasteraar: 'poppler 1.0', dpi: { vingerafdruk: 36 }, raster: RASTER };
    const andereDpi = { ...basis, dpi: { vingerafdruk: 72 } };
    const anderRaster = { ...basis, raster: { ...RASTER, kolommen: 8 } };
    assert.equal(vergelijkBasislijn(basislijn([effen(100)], basis), basislijn([effen(100)], andereDpi)).oordeel, 'NIET_VERGELIJKBAAR');
    assert.equal(vergelijkBasislijn(basislijn([effen(100)], basis), basislijn([effen(100)], anderRaster)).oordeel, 'NIET_VERGELIJKBAAR');
    assert.notEqual(omgevingSleutel(basis), omgevingSleutel(andereDpi));
  });

  test('een blad erbij of eraf wordt apart gemeld, niet als beeldverschil', () => {
    const erbij = vergelijkBasislijn(basislijn([effen(100)]), basislijn([effen(100), effen(100)]));
    assert.equal(erbij.oordeel, 'VERANDERD');
    assert.equal(erbij.bijgekomen.length, 1);
    assert.equal(erbij.bijgekomen[0].blad, 2);
    assert.ok(erbij.bladen.some((b) => b.soort === 'bladtelling'), 'de bladtelling hoort als zodanig te worden gemeld');

    const eraf = vergelijkBasislijn(basislijn([effen(100), effen(100)]), basislijn([effen(100)]));
    assert.equal(eraf.verdwenen.length, 1);
    assert.equal(eraf.verdwenen[0].blad, 2);
  });

  test('een heel document dat verdwijnt, valt niet stil weg', () => {
    const oud = basislijn([effen(100)]);
    const leeg = { omgeving: oud.omgeving, documenten: [] };
    const v = vergelijkBasislijn(oud, leeg);
    assert.equal(v.oordeel, 'VERANDERD');
    assert.equal(v.verdwenen[0].soort, 'document');
  });
});

/* ==========================================================================
   DE INDEX
   ========================================================================== */
describe('de index laat een mens per rapportagetype door de bladen lopen', () => {
  const documenten = [
    {
      bestand: '01-gebied', map: '01-gebied', isBijlage: false,
      titel: 'Energie-inzicht <Arnhem>', ondertitel: 'Gebiedsrapportage',
      typelabel: 'Gebiedsrapportage', vastgoedtype: 'gebied', status: 'GEREED',
      dataversie: 'dv1-aaaa', bladkeuringTelling: 2, tellingKlopt: true,
      bladen: [
        { nummer: 1, bestand: 'blad-01.png', bytes: 10 },
        { nummer: 2, bestand: 'blad-02.png', bytes: 10 },
      ],
    },
    {
      bestand: '05-kantoor', map: '05-kantoor', isBijlage: false,
      titel: 'Utrechtseweg 310-B01', ondertitel: null,
      typelabel: 'Kantoorpand', vastgoedtype: 'kantoorpand', status: 'GEREED',
      dataversie: 'dv1-bbbb', bladkeuringTelling: 3, tellingKlopt: false,
      bladen: [{ nummer: 1, bestand: 'blad-01.png', bytes: 10 }],
    },
  ];
  const omgeving = {
    rasteraar: 'pdftoppm version 26.08.0', browser: 'Google Chrome 999',
    dpi: { beeld: 100, vingerafdruk: 36 }, raster: RASTER,
  };
  const html = maakIndexHtml({
    documenten, omgeving, gemaaktOp: '2026-12-03T00:00:00.000Z', pdfmap: '/pad/naar/pdf',
    vergelijking: {
      oordeel: 'VERANDERD',
      bladen: [{ bestand: '01-gebied', blad: 2, wat: '9 van de 352 vlakken wijken af', gebieden: ['rechtsonder'] }],
    },
  });

  test('elk blad draagt zijn bladnummer en de rapportagetitel', () => {
    assert.match(html, /blad 1 van 2/);
    assert.match(html, /blad 2 van 2/);
    assert.ok(
      (html.match(/Utrechtseweg 310-B01/g) || []).length >= 2,
      'de titel hoort zowel bij het document als bij het bladbijschrift te staan',
    );
  });

  test('de bladen staan per rapportagetype bij elkaar', () => {
    assert.match(html, /Gebiedsrapportage <span class="telling">1 document\(en\) · 2 bladen/);
    assert.match(html, /Kantoorpand <span class="telling">1 document\(en\) · 1 bladen/);
  });

  test('elke afbeelding wordt ook werkelijk ingeladen, met een voorspelbaar pad', () => {
    assert.match(html, /src="bladen\/01-gebied\/blad-01\.png"/);
    assert.match(html, /src="bladen\/05-kantoor\/blad-01\.png"/);
  });

  test('een afwijkende bladtelling staat in de index en wordt niet weggerond', () => {
    assert.match(html, /TELLING WIJKT AF/);
  });

  test('een veranderd blad is in de index aan te wijzen', () => {
    assert.match(html, /class="anders"/);
    assert.match(html, /rechtsonder/);
  });

  test('de omgeving staat erbij, want zonder die regel zegt de basislijn niets', () => {
    assert.match(html, /pdftoppm version 26\.08\.0/);
    assert.match(html, /Google Chrome 999/);
    assert.match(html, /100 dpi beeld · 36 dpi vingerafdruk/);
  });

  test('een titel met tekens uit HTML wordt ontsnapt en niet uitgevoerd', () => {
    assert.ok(!html.includes('<Arnhem>'));
    assert.match(html, /Energie-inzicht &lt;Arnhem&gt;/);
    assert.equal(ontsnap('<img src=x onerror="1">'), '&lt;img src=x onerror=&quot;1&quot;&gt;');
  });

  test('zonder JSON verzint de index geen titel', () => {
    const kaal = { bestand: '99-los', status: null, vastgoedtype: null, typelabel: null, titel: null };
    assert.equal(typegroep(kaal), '(type niet in de JSON)');
    /* Een weigering draagt geen typelabel. Dan stond er in de index een groep
       'bedrijfspand' náást 'Bedrijfspand', en dat las als hetzelfde type. */
    assert.equal(
      typegroep({ typelabel: null, vastgoedtype: 'bedrijfspand' }),
      'bedrijfspand — geen typelabel in de JSON',
    );
    assert.match(toonTitel(kaal), /geen JSON naast 99-los\.pdf/);
    assert.match(toonTitel({ bestand: 'x', status: 'ONVOLDOENDE_DATA' }), /status ONVOLDOENDE_DATA/);
  });
});

/* ==========================================================================
   DE ECHTE KETEN — op een PDF die deze toetsen zelf maken
   ========================================================================== */
describe('van PDF naar een afbeelding per blad', () => {
  test('elk blad wordt een PNG, en de telling is die van de bladkeuring', () => {
    const werk = wegwerpmap();
    try {
      const pdf = join(werk, 'proef.pdf');
      writeFileSync(pdf, maakTweebladPdf());
      const doel = join(werk, 'beelden');
      const { bladen } = rasterDocument(pdf, doel);

      assert.equal(bladen.length, 2);
      assert.deepEqual(bladen.map((b) => b.bestand), ['blad-01.png', 'blad-02.png']);

      for (const b of bladen) {
        const bytes = readFileSync(join(doel, b.bestand));
        assert.deepEqual([...bytes.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47], 'dit is geen PNG');
        assert.ok(statSync(join(doel, b.bestand)).size > 500, 'een leeg bestand is geen bladbeeld');
        assert.ok(b.breedte > 200 && b.hoogte > b.breedte, 'het grijsraster hoort staand A4 te zijn');
      }

      /* DE TELLING KOMT UIT DE ANDERE LAAG. Wijken die twee af, dan leest de
         keuring een ander document dan de rasteraar — en dan is een groene
         keuring geen bewijs over de bladen die een mens te zien krijgt. */
      assert.equal(keurBladen(pdf).bladen, bladen.length);
    } finally {
      rmSync(werk, { recursive: true, force: true });
    }
  });

  test('twee ronden over hetzelfde bestand geven dezelfde namen en kenmerken', () => {
    const werk = wegwerpmap();
    try {
      const pdf = join(werk, 'proef.pdf');
      writeFileSync(pdf, maakTweebladPdf());
      const een = rasterDocument(pdf, join(werk, 'a')).bladen;
      const twee = rasterDocument(pdf, join(werk, 'b')).bladen;
      assert.deepEqual(een.map((b) => b.bestand), twee.map((b) => b.bestand));
      assert.deepEqual(een.map((b) => b.kenmerk), twee.map((b) => b.kenmerk));
      /* Twee bladen met de rechthoek op een andere hoogte horen juist NIET
         hetzelfde kenmerk te hebben; anders meet de vingerafdruk niets. */
      assert.notEqual(een[0].kenmerk, een[1].kenmerk);
    } finally {
      rmSync(werk, { recursive: true, force: true });
    }
  });

  test('een verschoven blok op blad 2 wordt gezien, met het juiste gebied', () => {
    const werk = wegwerpmap();
    try {
      const hoog = join(werk, 'hoog.pdf');
      const laag = join(werk, 'laag.pdf');
      writeFileSync(hoog, maakTweebladPdf(560));
      writeFileSync(laag, maakTweebladPdf(90));
      const a = rasterDocument(hoog, join(werk, 'a')).bladen;
      const b = rasterDocument(laag, join(werk, 'b')).bladen;

      assert.equal(veranderdeVlakken(a[0].vlakken, b[0].vlakken, RASTER.speling).indexen.length, 0,
        'blad 1 is in beide bestanden gelijk en hoort geen verschil te geven');

      const { indexen } = veranderdeVlakken(a[1].vlakken, b[1].vlakken, RASTER.speling);
      assert.ok(indexen.length > 10, `een verschoven blok van 420×180 pt hoort op te vallen (${indexen.length} vlakken)`);
      assert.ok(benoemVlakken(indexen).includes('linksonder'), benoemVlakken(indexen).join(', '));
    } finally {
      rmSync(werk, { recursive: true, force: true });
    }
  });

  test('een blad dat verdwijnt, laat geen afbeelding van de vorige ronde achter', () => {
    const werk = wegwerpmap();
    try {
      const pdf = join(werk, 'proef.pdf');
      const doel = join(werk, 'beelden');
      writeFileSync(pdf, maakTweebladPdf());
      rasterDocument(pdf, doel);
      assert.equal(readdirSync(doel).filter((n) => n.endsWith('.png')).length, 2);

      /* Nu hetzelfde document met één blad. Blijft blad-02.png staan, dan
         toont de index een blad dat het rapport niet meer heeft. */
      const een = maakTweebladPdf().toString('latin1')
        .replace('/Kids[3 0 R 5 0 R]/Count 2', '/Kids[3 0 R]/Count 1      ');
      writeFileSync(pdf, Buffer.from(een, 'latin1'));
      const { bladen } = rasterDocument(pdf, doel);
      assert.equal(bladen.length, 1);
      assert.deepEqual(readdirSync(doel).filter((n) => n.endsWith('.png')), ['blad-01.png']);
    } finally {
      rmSync(werk, { recursive: true, force: true });
    }
  });
});

/* ==========================================================================
   DE BASISLIJN DIE IN DE REPOSITORY BELANDT
   --------------------------------------------------------------------------
   De afbeeldingen zijn genegeerd, de basislijn wordt gevolgd. Dan geldt voor
   dat bestand alles wat voor elk gevolgd bestand geldt: geen absoluut pad en
   geen persoonsgegeven. GEMETEN OP 4 DECEMBER 2026: de eerste versie zette er
   `/Users/…` in én de titel van elke rapportage, en die titel is bij een
   pandrapportage het ADRES. Een `git add -A` van een andere sessie zette het
   bestand in de geschiedenis, waar een bewaartermijn niet geldt.
   ========================================================================== */
describe('de basislijn draagt geen adres en geen absoluut pad', () => {
  test('het bestand dat wordt weggeschreven, is schoon', () => {
    const werk = wegwerpmap();
    try {
      const pdfmap = join(werk, 'pdf');
      mkdirSync(pdfmap, { recursive: true });
      writeFileSync(join(pdfmap, 'proef.pdf'), maakTweebladPdf());
      /* Een JSON ernaast mét titel, zodat de index hem kan tonen — en de
         basislijn hem aantoonbaar NIET overneemt. */
      writeFileSync(join(pdfmap, 'proef.json'), JSON.stringify({
        titel: 'Havenstraat 7B-1', typelabel: 'Individueel appartement',
        status: 'GEREED', dataversie: 'dv1-proef',
      }));
      const uitmap = join(werk, 'uit');
      maakBladbeelden({ pdfmap, uitmap, schrijfBasislijn: true });

      const ruw = readFileSync(join(uitmap, 'basislijn.json'), 'utf8');
      assert.ok(!/\/Users\//.test(ruw), 'er staat een absoluut /Users-pad in de basislijn');
      assert.ok(!ruw.includes(werk), 'er staat een absoluut pad naar de werkmap in de basislijn');
      assert.ok(!/"titel"/.test(ruw), 'de titel — en dus het pandadres — staat in de basislijn');
      assert.ok(!ruw.includes('Havenstraat'), 'er staat een adres in de basislijn');

      const j = JSON.parse(ruw);
      assert.equal(j.pdfmap, '(buiten de werkboom)');
      assert.equal(j.documenten[0].bladen.length, 2);
      assert.ok(j.documenten[0].bladen[0].vlakken, 'de vingerafdruk hoort er juist wél in te staan');

      /* De index staat in de genegeerde map en mág de titel wél tonen; zonder
         titel kan een mens niet zien waar hij naar kijkt. */
      const index = readFileSync(join(uitmap, 'index.html'), 'utf8');
      assert.match(index, /Havenstraat 7B-1/);
    } finally {
      rmSync(werk, { recursive: true, force: true });
    }
  });

  test('een map binnen de werkboom komt er relatief in te staan', (t) => {
    if (!existsSync(VOORBEELDEN)) {
      t.skip('NIET GEDRAAID — uitvoer/voorbeelden-ronde3 ontbreekt; maak hem met: '
        + 'node scripts/rapport/cli.mjs --voorbeelden --map uitvoer/voorbeelden-ronde3');
      return;
    }
    const werk = wegwerpmap();
    try {
      const { basislijn: b } = maakBladbeelden({
        pdfmap: VOORBEELDEN, uitmap: join(werk, 'uit'), met: '03-corporatiebezit',
      });
      assert.equal(b.pdfmap, 'uitvoer/voorbeelden-ronde3');
      assert.ok(!/^\//.test(b.pdfmap), 'het pad hoort relatief te zijn');
    } finally {
      rmSync(werk, { recursive: true, force: true });
    }
  });
});

/* ==========================================================================
   DE VOORBEELDRAPPORTAGES — alleen als zij er staan
   --------------------------------------------------------------------------
   Deze map is gegenereerd materiaal en staat in .gitignore. Ontbreekt hij, dan
   wordt deze toets OVERGESLAGEN MET REDEN en niet stil groen: een overgeslagen
   toets die als PASS wordt geteld, is precies hoe een poort betekenisloos
   wordt.
   ========================================================================== */
describe('een echte voorbeeldrapportage', () => {
  const pdfs = existsSync(VOORBEELDEN)
    ? readdirSync(VOORBEELDEN).filter((n) => n.endsWith('.pdf')).sort()
      .map((n) => join(VOORBEELDEN, n))
    : [];

  test('de JSON ernaast levert titel, type en status', (t) => {
    if (!pdfs.length) {
      t.skip('NIET GEDRAAID — er staat geen voorbeeldrapportage in uitvoer/voorbeelden-ronde3; '
        + 'maak hem met: node scripts/rapport/cli.mjs --voorbeelden --map uitvoer/voorbeelden-ronde3');
      return;
    }
    const metJson = pdfs.map(beschrijfDocument).find((b) => b.jsonAanwezig);
    assert.ok(metJson, 'geen enkele PDF had een JSON ernaast');
    assert.ok(metJson.status, 'de status hoort uit de JSON te komen');
    assert.equal(typeof typegroep(metJson), 'string');
  });

  test('het kleinste voorbeeld rastert, en telt gelijk met de bladkeuring', (t) => {
    if (!pdfs.length) {
      t.skip('NIET GEDRAAID — geen voorbeeldrapportages aanwezig; zie de toets hierboven');
      return;
    }
    const kleinste = pdfs.sort((a, b) => statSync(a).size - statSync(b).size)[0];
    const werk = wegwerpmap();
    try {
      const { bladen } = rasterDocument(kleinste, join(werk, 'beelden'));
      assert.ok(bladen.length >= 1);
      assert.equal(bladen.length, keurBladen(kleinste).bladen);
      for (const b of bladen) {
        assert.ok(b.gemiddeldGrijs >= 0 && b.gemiddeldGrijs <= 255);
        assert.equal(uitHex(b.vlakken).length, RASTER.kolommen * RASTER.rijen);
      }
    } finally {
      rmSync(werk, { recursive: true, force: true });
    }
  });
});
