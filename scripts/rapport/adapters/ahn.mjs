/* ============================================================================
   AHN — ACTUEEL HOOGTEBESTAND NEDERLAND VIA PDOK WCS 2.0.1
   ----------------------------------------------------------------------------
   Deel van DATA-01. Deze adapter haalt een hoogteraster op en levert het RUWE
   antwoord plus een datacontract dat uit de bytes zelf is afgelezen. Hij levert
   GEEN hoogtes. Dat is geen tekortkoming die later stil wordt gerepareerd maar
   de kern van dit bestand, en de reden staat hieronder.

   Omhulsel, STATUS en HERKOMST komen uit `bronnen.mjs` en worden hier niet
   herschreven.

   ────────────────────────────── GEMETEN, 29–30 NOVEMBER 2026 ───────────────
   Endpoint: `https://service.pdok.nl/rws/ahn/wcs/v1_0`

   GetCapabilities (HTTP 200, 10.447 B):
     ows:Fees                = NONE
     ows:AccessConstraints   = otherRestrictions; Geen beperkingen;
                               http://creativecommons.org/publicdomain/zero/1.0/deed.nl
     CoverageId              = dsm_05m, dtm_05m   (twee, niet meer)
     formatSupported         = image/tiff, image/png, image/jpeg, …
     crsSupported            = o.a. EPSG:28992, 4326, 3857

   DescribeCoverage(dtm_05m) (HTTP 200):
     envelope   EPSG:28992, 10000 306250 – 280000 618750, axisLabels "x y"
     grid       offsetVector 0,5 0 en 0 −0,5  ⇒ 0,5 m per pixel
     range      swe:field name="hoogte", "hoogte t.o.v Normaal Amsterdams Peil
                (NAP) in meter", uom m, interval −8 tot 322
     nilValues  LEEG. De dienst verklaart GEEN nodata-waarde.

   GetCoverage(dtm_05m, subset x(190000,190010) y(442000,442010), image/tiff):
     HTTP 200, content-type image/tiff, 1.536 B. Uit de TIFF-kop gelezen:
     ImageWidth 20, ImageLength 20, BitsPerSample 32, SampleFormat 3 (IEEE
     float), Compression 8 (Adobe Deflate), Predictor 3 (floating point),
     ModelPixelScale 0,5 0,5 0, ModelTiepoint 0 0 0 190000 442010 0,
     GeoAsciiParams "Amersfoort / RD New", GDAL_NODATA "3.4028234663852886e+38".

   Twee dingen die daaruit volgen en die niet in een document maar in code
   horen:

     · de 20 × 20 px uit het dossier is geen eigenschap van de dienst maar van
       de vraag: 10 m gedeeld door 0,5 m. Wie een ander venster vraagt, krijgt
       een ander raster, en de adapter leest de maat daarom uit het antwoord in
       plaats van hem te verwachten;
     · `swe:nilValues` is leeg terwijl het TIFF wél een nodata-waarde draagt
       (3,4028235e38, de bovengrens van float32). De DIENST zegt dus niets over
       ontbrekende metingen en het BESTAND wel. Een lezer die alleen de
       servicebeschrijving volgt, leest straks 3,4 × 10³⁸ meter als hoogte.

   ──────────────────── WAAROM ER GEEN HOOGTES UIT DEZE ADAPTER KOMEN ────────
   De pixels zijn float32, Deflate-gecomprimeerd, MET TIFF-predictor 3. Om er
   een hoogte uit te halen is nodig:

     1. inflate — zit in Node (`node:zlib`), geen afhankelijkheid;
     2. het terugdraaien van predictor 3, het floating-point-differencing van
        de TIFF-specificatie: per rij worden eerst alle hoogste bytes
        opgeslagen, dan alle tweede bytes, enzovoort, met horizontale
        differentie per bytevlak. Dat is een eigen implementatie met eigen
        fouten;
     3. het toepassen van de nodata-sentinel uit tag 42113;
     4. het omrekenen van een RD-coördinaat naar een pixel via ModelTiepoint
        en ModelPixelScale.

   Stap 2 is de reden dat `hoogteOpPunt()` hieronder bestaat en ALTIJD
   ONBEKEND teruggeeft. Die functie staat er met opzet, net als
   `capaciteitskaart()` in `bronnen.mjs`: wie een hoogte zoekt, komt haar tegen
   en leest waarom zij niets geeft, in plaats van zelf een decoder te schrijven
   of — erger — een getal te bedenken.

   NIET GEMETEN: de numerieke juistheid van de hoogtes tegen een onafhankelijke
   referentie. Alleen de ophaalbaarheid en de rastervorm staan vast.
   ========================================================================== */
import { STATUS, HERKOMST } from '../bronnen.mjs';

const AHN_WCS = 'https://service.pdok.nl/rws/ahn/wcs/v1_0';
const UA = 'vibe-report-engine/0.1 (hoogtemodel; read-only)';
const TIMEOUT_MS = Number(process.env.RAPPORT_AHN_TIMEOUT_MS || 30000);

/* De twee coverages die de dienst werkelijk aanbiedt. Een derde naam bedenken
   geeft HTTP 404 met exceptionCode NoSuchCoverage — gemeten. */
export const AHN_MODELLEN = {
  dtm: {
    coverage: 'dtm_05m',
    wat: 'maaiveld; het terreinmodel, met gebouwen en vegetatie eruit gefilterd',
  },
  dsm: {
    coverage: 'dsm_05m',
    wat: 'oppervlak; inclusief gebouwen, bomen en al wat op het terrein staat',
  },
};

/* HET DATACONTRACT. Dit is wat een afnemer van deze bron mag aannemen, en elk
   onderdeel is hierboven gemeten. `nodata_uit_bestand` staat apart van
   `nodata_uit_dienst` omdat de dienst er geen verklaart. */
export const AHN_CONTRACT = {
  eenheid: 'm',
  stelsel_hoogte: 'NAP (Normaal Amsterdams Peil)',
  stelsel_vlak: 'EPSG:28992 (Amersfoort / RD New)',
  resolutie_m: 0.5,
  waardesoort: 'IEEE float32',
  bereik_m: [-8, 322],
  nodata_uit_dienst: null,
  nodata_uit_bestand: 3.4028234663852886e38,
  dekking_rd: [10000, 306250, 280000, 618750],
};

/* De licentiepositie, uit de gemeten capabilities van de dienst zelf.

   GEEN `credit`-veld, en dat is een keuze met gevolgen. CC0 1.0 vraagt geen
   naamsvermelding, en `licentiepoort.mjs` maakt van elke `credit` een
   BLOKKERENDE eis op de documenttekst (L3). Een verplichting in code zetten die
   de licentie niet oplegt, laat een poort op iets afgaan dat niet hoeft. De
   vermelding die wij uit hoffelijkheid willen afdrukken staat daarom in
   `vermelding_wenselijk` en niet in `credit`. */
export const RECHTEN_AHN = {
  intern: true, klantrapport: true, publiek: true,
  licentie: 'CC0 1.0 (ows:AccessConstraints: "otherRestrictions; Geen beperkingen; ' +
    'http://creativecommons.org/publicdomain/zero/1.0/deed.nl"), ows:Fees = NONE',
  licentie_url: 'http://creativecommons.org/publicdomain/zero/1.0/deed.nl',
  vermelding_wenselijk: 'Actueel Hoogtebestand Nederland (AHN)',
};

/* ------------------------------------------------------------ HET INJECTIEPUNT
   Eigen punt en eigen netwerklaag, want deze bron levert BYTES. De laag in
   `bronnen.mjs` leest alles als JSON of tekst; een TIFF door een tekstdecoder
   halen vernielt hem stil. */
let haalVervanger = null;

/** Alleen voor tests. Geef null mee om het echte netwerk terug te zetten. */
export function _zetHaalVoorTests(fn) {
  haalVervanger = fn;
}

async function haal(url) {
  if (haalVervanger) return haalVervanger(url);
  return haalEcht(url);
}

async function haalEcht(url, { pogingen = 2 } = {}) {
  let laatste = null;
  for (let i = 1; i <= pogingen; i += 1) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), TIMEOUT_MS);
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: ac.signal });
      const ct = r.headers.get('content-type') || '';
      if (!r.ok && r.status >= 500 && i < pogingen) {
        laatste = `HTTP ${r.status}`;
        continue;
      }
      /* Een foutantwoord is XML en een goed antwoord is binair. Beide komen als
         bytes binnen; de tekstvorm wordt alleen gemaakt wanneer het geen beeld
         is, zodat een TIFF nooit door een decoder gaat. */
      const bytes = new Uint8Array(await r.arrayBuffer());
      const tekst = /image\//.test(ct) ? null : new TextDecoder().decode(bytes);
      return { ok: r.ok, status: r.status, ct, bytes, tekst };
    } catch (e) {
      laatste = e.name === 'AbortError' ? 'timeout' : String(e.message);
    } finally {
      clearTimeout(t);
    }
  }
  return { ok: false, status: 0, fout: laatste };
}

function omhulsel(status, waarde, extra = {}) {
  return { status, waarde, opgehaald: new Date().toISOString().slice(0, 10), ...extra };
}

/* ------------------------------------------------------------- DE TIFF-KOP
   Geen bibliotheek en geen decoder: alleen de Image File Directory, zodat het
   datacontract uit de BYTES komt en niet uit een verwachting. Dit is het
   verschil tussen "de dienst geeft float32" als bewering en als meting.

   De TIFF-kop is acht bytes: twee voor de byteorde ("II" of "MM"), twee voor
   het getal 42, vier voor de plaats van de eerste IFD. Daarna per veld twaalf
   bytes: tag, type, aantal, waarde-of-verwijzing. De byteorde wordt echt
   gelezen en niet aangenomen — PDOK gaf "II", maar een big-endian TIFF is
   geldig en een adapter die altijd little-endian leest, maakt van ImageWidth 20
   stil 5120. */
const TAG = {
  breedte: 256, hoogte: 257, bits: 258, compressie: 259,
  strip_offsets: 273, per_pixel: 277, rijen_per_strip: 278,
  voorspeller: 317, waardesoort: 339,
  pixelmaat: 33550, tiepoint: 33922, nodata: 42113,
};

/** De namen die de TIFF-specificatie aan `SampleFormat` geeft. */
const WAARDESOORT = { 1: 'unsigned int', 2: 'signed int', 3: 'IEEE float', 4: 'onbepaald' };

export function leesTiffKop(bytes) {
  if (!bytes || bytes.length < 8) return { ok: false, waarom: 'het antwoord is te kort voor een TIFF-kop' };
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const orde = String.fromCharCode(bytes[0], bytes[1]);
  if (orde !== 'II' && orde !== 'MM') {
    return { ok: false, waarom: `byteorde '${orde}' is geen TIFF; verwacht II of MM` };
  }
  const klein = orde === 'II';
  if (d.getUint16(2, klein) !== 42) {
    return { ok: false, waarom: 'het TIFF-magische getal 42 ontbreekt' };
  }
  const ifd = d.getUint32(4, klein);
  if (ifd + 2 > bytes.length) return { ok: false, waarom: 'de verwijzing naar de IFD ligt buiten het antwoord' };
  const n = d.getUint16(ifd, klein);

  const velden = new Map();
  for (let i = 0; i < n; i += 1) {
    const e = ifd + 2 + i * 12;
    if (e + 12 > bytes.length) return { ok: false, waarom: `IFD-veld ${i} ligt buiten het antwoord` };
    const tag = d.getUint16(e, klein);
    const type = d.getUint16(e + 2, klein);
    const aantal = d.getUint32(e + 4, klein);
    velden.set(tag, { type, aantal, plek: e + 8 });
  }

  const kort = (tag) => {
    const v = velden.get(tag);
    if (!v) return null;
    if (v.type === 3) return d.getUint16(v.plek, klein);
    if (v.type === 4) return d.getUint32(v.plek, klein);
    return null;
  };
  const doubles = (tag, hoeveel) => {
    const v = velden.get(tag);
    if (!v || v.type !== 12) return null;
    const p = d.getUint32(v.plek, klein);
    if (p + hoeveel * 8 > bytes.length) return null;
    return Array.from({ length: hoeveel }, (_, i) => d.getFloat64(p + i * 8, klein));
  };
  const ascii = (tag) => {
    const v = velden.get(tag);
    if (!v || v.type !== 2) return null;
    const p = v.aantal <= 4 ? v.plek : d.getUint32(v.plek, klein);
    if (p + v.aantal > bytes.length) return null;
    return new TextDecoder().decode(bytes.subarray(p, p + v.aantal)).replace(/\0+$/, '');
  };

  const pixelmaat = doubles(TAG.pixelmaat, 3);
  const tiepoint = doubles(TAG.tiepoint, 6);
  const nodataTekst = ascii(TAG.nodata);
  const soort = kort(TAG.waardesoort);

  return {
    ok: true,
    byteorde: orde,
    breedte: kort(TAG.breedte),
    hoogte: kort(TAG.hoogte),
    bits_per_waarde: kort(TAG.bits),
    waarden_per_pixel: kort(TAG.per_pixel),
    waardesoort_code: soort,
    waardesoort: soort === null ? null : (WAARDESOORT[soort] || `onbekende code ${soort}`),
    compressie_code: kort(TAG.compressie),
    voorspeller_code: kort(TAG.voorspeller),
    pixelmaat_m: pixelmaat ? [pixelmaat[0], pixelmaat[1]] : null,
    /* ModelTiepoint is (i, j, k, x, y, z): de rasterhoek en zijn plek in de
       wereld. Index 3 en 4 zijn dus de RD-coördinaten van pixel (0,0). */
    linksboven_rd: tiepoint ? [tiepoint[3], tiepoint[4]] : null,
    nodata: nodataTekst === null ? null : Number(nodataTekst),
  };
}

/* ---------------------------------------------------------- DE FOUTVORM
   De dienst antwoordt bij een fout met een `ows:ExceptionReport` en een eigen
   HTTP-code. Gemeten: een venster buiten Nederland geeft HTTP 400 met
   exceptionCode `ExtentError`, een onbekende coverage HTTP 404 met
   `NoSuchCoverage`. Dat onderscheid is inhoudelijk: het eerste betekent dat er
   over dit punt geen hoogtemeting bestaat (ONBEKEND), het tweede dat wij de
   dienst verkeerd aanroepen (FOUT). */
export function leesException(tekst) {
  const s = String(tekst || '');
  if (!/ExceptionReport/.test(s)) return null;
  const code = s.match(/exceptionCode="([^"]+)"/);
  const uitleg = s.match(/<ows:ExceptionText>([\s\S]*?)<\/ows:ExceptionText>/);
  return {
    code: code ? code[1] : null,
    tekst: uitleg ? uitleg[1].replace(/\s+/g, ' ').trim() : null,
  };
}

/* ============================================================== DE ADAPTER */
/**
 * Haalt een hoogteraster op en leest zijn vorm uit de bytes.
 *
 * @param {object} opties
 * @param {number[]} opties.bbox   [minx, miny, maxx, maxy] in RD-meters
 * @param {string} [opties.model]  'dtm' (maaiveld) of 'dsm' (oppervlak)
 * @returns {Promise<object>} omhulsel; bij GEMETEN draagt `waarde.bytes` het
 *   ruwe TIFF en `waarde.hoogte_m` NULL, met de reden erbij.
 */
export async function hoogteraster({ bbox, model = 'dtm' } = {}) {
  const m = AHN_MODELLEN[model];
  const basis = {
    bron: `AHN (PDOK WCS 2.0.1, ${m ? m.coverage : model})`,
    bron_url: AHN_WCS,
    herkomst: HERKOMST.VASTGESTELD_FEIT,
    mag: RECHTEN_AHN,
  };
  if (!m) {
    return omhulsel(STATUS.FOUT, null, {
      ...basis,
      waarom: `'${model}' is geen AHN-model; de dienst biedt ${Object.keys(AHN_MODELLEN).join(' en ')}`,
    });
  }
  const g = Array.isArray(bbox) && bbox.length === 4 ? bbox.map(Number) : null;
  if (!g || g.some((x) => !Number.isFinite(x))) {
    return omhulsel(STATUS.ONBEKEND, null, { ...basis, waarom: 'geen bruikbare bbox opgegeven' });
  }
  const [minx, miny, maxx, maxy] = g;
  if (minx >= maxx || miny >= maxy) {
    return omhulsel(STATUS.ONBEKEND, null, {
      ...basis, waarom: 'de bbox is leeg of omgekeerd: minx/miny moeten kleiner zijn dan maxx/maxy',
    });
  }
  /* Een bbox in graden valt buiten de gemeten dekking en zou dus een
     ExtentError opleveren, maar die leest als "hier is geen hoogtemeting". Dat
     is onwaar: de vraag stond in het verkeerde stelsel. Daarom hier afvangen. */
  const [dx0, dy0, dx1, dy1] = AHN_CONTRACT.dekking_rd;
  if (minx < dx0 || miny < dy0 || maxx > dx1 || maxy > dy1) {
    return omhulsel(STATUS.ONBEKEND, null, {
      ...basis,
      waarom:
        `de bbox valt buiten het gemeten dekkingsgebied van het AHN (RD ${dx0} ${dy0} – ${dx1} ${dy1}). ` +
        'Staan de waarden in graden, reken ze dan eerst om naar RD-meters; de dienst zou dan ' +
        'ExtentError geven en dat leest als "geen hoogtemeting" terwijl de vraag fout stond.',
    });
  }

  const url =
    `${AHN_WCS}?service=WCS&version=2.0.1&request=GetCoverage` +
    `&coverageId=${m.coverage}&format=image%2Ftiff` +
    `&subset=x(${minx},${maxx})&subset=y(${miny},${maxy})`;

  const r = await haal(url);
  if (!r.ok) {
    const ex = leesException(r.tekst);
    /* ExtentError is de enige foutcode die een inhoudelijk antwoord is: over
       dit venster bestaat geen hoogtemeting. De rest is onze fout of een
       storing, en die hoort niet als lege staat in een rapport. */
    if (ex?.code === 'ExtentError') {
      return omhulsel(STATUS.ONBEKEND, null, {
        ...basis, bron_url: url,
        waarom: 'het AHN heeft geen dekking voor dit venster (ExtentError van de dienst)',
      });
    }
    return omhulsel(STATUS.FOUT, null, {
      ...basis, bron_url: url,
      waarom: ex
        ? `de dienst weigerde met ${ex.code || 'een exceptie'}: ${ex.tekst || 'zonder toelichting'}`
        : `de bron gaf ${r.status || r.fout}`,
    });
  }
  /* HTTP 200 met XML. Gemeten komt dat bij deze dienst niet voor — fouten
     dragen hun eigen code — maar een proxy of onderhoudspagina doet het wel, en
     dan mag het antwoord niet als raster door. */
  if (!/image\//.test(r.ct || '')) {
    const ex = leesException(r.tekst);
    return omhulsel(STATUS.FOUT, null, {
      ...basis, bron_url: url,
      waarom: ex
        ? `HTTP 200 met een ExceptionReport (${ex.code || 'zonder code'})`
        : `HTTP 200 met content-type ${r.ct || 'onbekend'} in plaats van een beeld`,
    });
  }

  const kop = leesTiffKop(r.bytes);
  if (!kop.ok) {
    return omhulsel(STATUS.FOUT, null, {
      ...basis, bron_url: url,
      waarom: `het antwoord heet ${r.ct} maar is geen leesbaar TIFF: ${kop.waarom}`,
    });
  }
  /* DE HARDE WEIGERING. Het contract zegt float32. Zou de dienst ooit 16-bits
     integers leveren, dan ziet de respons er gelijk uit en levert elke latere
     decoder die float32 aanneemt onzin — hoogtes in de duizenden of negatieve
     hoogtes voor een dak. Liever hier stoppen dan dat zo'n getal doorreist. */
  if (kop.bits_per_waarde !== 32 || kop.waardesoort_code !== 3) {
    return omhulsel(STATUS.FOUT, null, {
      ...basis, bron_url: url,
      waarom:
        `het raster is ${kop.bits_per_waarde}-bits ${kop.waardesoort || 'onbekend'} en geen 32-bits ` +
        'IEEE float. Het datacontract van deze adapter gaat over float32-hoogtes; een andere ' +
        'waardesoort als hoogte lezen levert onzin.',
    });
  }

  const nog_nodig = [
    'inflate van de Deflate-stroom (node:zlib, geen afhankelijkheid)',
    `het terugdraaien van TIFF-predictor ${kop.voorspeller_code ?? '?'} (floating point differencing)`,
    `het weggooien van de nodata-waarde ${kop.nodata ?? AHN_CONTRACT.nodata_uit_bestand}`,
    'het omrekenen van RD naar pixel via linksboven_rd en pixelmaat_m',
  ];

  return omhulsel(STATUS.GEMETEN, {
    model, coverage: m.coverage, wat: m.wat,
    bbox_rd: g,
    contract: AHN_CONTRACT,
    raster: {
      breedte: kop.breedte,
      hoogte: kop.hoogte,
      bits_per_waarde: kop.bits_per_waarde,
      waardesoort: kop.waardesoort,
      compressie_code: kop.compressie_code,
      voorspeller_code: kop.voorspeller_code,
      pixelmaat_m: kop.pixelmaat_m,
      linksboven_rd: kop.linksboven_rd,
      nodata: kop.nodata,
      byteorde: kop.byteorde,
    },
    /* De ruwe respons reist mee, zodat een latere decoder niets opnieuw hoeft
       op te halen en op exact deze bytes kan worden getoetst. */
    bytes: r.bytes,
    bytes_lengte: r.bytes.length,
    gedecodeerd: false,
    hoogte_m: null,
    waarom_geen_hoogte:
      'de pixels zijn float32, Deflate-gecomprimeerd met TIFF-predictor 3. Deze adapter levert het ' +
      'raster en zijn vorm, niet de waarden; een hoogte verzinnen is erger dan geen hoogte.',
    nog_nodig,
  }, {
    ...basis, bron_url: url,
    voorbehoud:
      'STATUS GEMETEN betekent hier: het raster is opgehaald en zijn vorm is uit de bytes gelezen. ' +
      'Het betekent NIET dat er een hoogte bekend is, en ook niet dat er een hoogtemeting onder dit ' +
      'venster lag — gemeten op RD 11000/307000, in de Noordzee, gaf de dienst gewoon een raster van ' +
      '20 × 20 px. Een raster dat volledig uit nodata bestaat, is hier niet van een gevuld raster te ' +
      'onderscheiden zolang de pixels niet worden gelezen. De numerieke juistheid van de ' +
      'AHN-hoogtes is niet tegen een onafhankelijke referentie getoetst.',
  });
}

/* -------------------------------------------------- de hoogte die er niet is
   Deze functie bestaat om niet gemist te worden. Zonder haar schrijft de
   volgende aanroeper zijn eigen decoder of, waarschijnlijker, zijn eigen getal.
   Zij gaat aan zodra de decoder er is — dan vervalt de weigering en blijft de
   vorm gelijk. */
export async function hoogteOpPunt({ x, y, model = 'dtm' } = {}) {
  const m = AHN_MODELLEN[model] || AHN_MODELLEN.dtm;
  return omhulsel(STATUS.ONBEKEND, null, {
    bron: `AHN (PDOK WCS 2.0.1, ${m.coverage})`,
    bron_url: AHN_WCS,
    herkomst: HERKOMST.VASTGESTELD_FEIT,
    mag: RECHTEN_AHN,
    gevraagd: Number.isFinite(x) && Number.isFinite(y) ? { x, y, stelsel: 'EPSG:28992' } : null,
    waarom:
      'er is nog geen decoder voor het AHN-raster. De pixels zijn float32, Deflate-gecomprimeerd ' +
      'met TIFF-predictor 3; zie `hoogteraster().waarde.nog_nodig` voor wat daarvoor nodig is. ' +
      'Tot die decoder er is, geeft deze bron geen hoogte — ook niet uit een ander model en ook ' +
      'niet uit een interpolatie van de 3DBAG.',
  });
}
