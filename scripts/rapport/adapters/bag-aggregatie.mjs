/* ============================================================================
   GEBIEDSAGGREGATIE UIT DE BAG — PANDEN, BOUWJAREN, GRONDVLAK
   ----------------------------------------------------------------------------
   AREA-02. Eén functie, `gebiedsaggregatie()`, die voor een gebied drie dingen
   teruggeeft: hoeveel panden erin staan, hoe die over bouwjaarklassen zijn
   verdeeld, en — wanneer dat zonder de bron te belasten kan — de som van het
   grondvlak.

   Het omhulsel is dat van `bronnen.mjs`: {status, waarde, herkomst, bron,
   bron_url, opgehaald, waarom, mag}. STATUS en HERKOMST worden daar
   geïmporteerd en niet herschreven, zodat er één lijst blijft.

   ───────────────────────────── WAT HIER IS GEMETEN ─────────────────────────
   Alles hieronder is op 29–30 november 2026 tegen
   `service.pdok.nl/lv/bag/wfs/v2_0` gemeten, op een proefvierkant van 500 × 500
   m in Arnhem (RD 190000 442000 – 190500 442500):

     · `resultType=hits` werkt en kost niets: HTTP 200, en het getal staat in
       het attribuut `numberMatched` van een LEGE FeatureCollection. Op dat
       vierkant: 869.
     · `resultType=hits` antwoordt ALTIJD in XML, OOK met
       `outputFormat=application/json`. Gemeten: content-type
       `text/xml; charset=UTF-8`. De netwerklaag van `bronnen.mjs` weigert een
       HTTP 200 die geen JSON is — terecht, want daar is dat een storing. Hier
       is het het normale antwoord, en daarom heeft deze adapter zijn eigen
       netwerklaag en leent hij die niet.
     · `fes:Intersects` met een `gml:Polygon` geeft op hetzelfde vierkant
       hetzelfde getal (869) als `fes:BBOX`, en met een `gml:MultiSurface` van
       twee aansluitende helften óók 869. De exacte gemeentegrens is dus een
       werkbare route en geen theorie.
     · `fes:And` van BBOX en `fes:PropertyIsBetween` op `bouwjaar` werkt:
       1945–1974 gaf 658 van die 869.
     · Een onbekend veld in het filter geeft HTTP 400 met een
       `ows:ExceptionReport`. Dat is het tegendeel van `cql_filter`, dat volgens
       het fase-2-dossier STIL WORDT GENEGEERD en dan de eerste rijen van de
       hele laag teruggeeft met HTTP 200. Daarom staat er in dit bestand geen
       `cql_filter`, en toetst de testsuite dat ook.
     · POST met een `wfs:GetFeature`-body werkt en geeft hetzelfde getal als
       GET. Dat is nodig, niet mooier: een gemeentegrens is een MultiPolygon van
       duizenden punten en die past niet in een URL.
     · `startIndex` werkt: met `startIndex=865&count=1000` kwamen er 4 features
       terug en bleef `numberMatched` 869.

   ────────────────────── WAT DE BAG NIET HEEFT, EN WAT DAT BETEKENT ─────────
   1. `bag:pand` DRAAGT GEEN GEMEENTECODE. Gemeten met DescribeFeatureType: de
      laag heeft identificatie, rdf_seealso, bouwjaar, status, gebruiksdoel,
      oppervlakte_min, oppervlakte_max, aantal_verblijfsobjecten, fuuid en de
      geometrie. Niets meer. `bag:verblijfsobject` draagt postcode en
      woonplaats, maar ook geen gemeente. Een telling "per gemeente" is dus
      ALTIJD een geometrische vraag, en de geometrie moet van buiten komen —
      uit `cbs-gebiedsindelingen.mjs` of uit Bestuurlijke Gebieden.

      Daarom accepteert deze adapter twee gebiedsvormen, en zegt hij in de
      uitkomst WELKE hij heeft gebruikt:

        POLYGOON   fes:Intersects op de echte grens        — exact
        BBOX       fes:BBOX op de omhullende rechthoek     — TE HOOG

      Een gemeente-bbox bevat panden van de buurgemeenten. Dat is geen klein
      verschil en geen afrondingskwestie, dus de BBOX-route draagt een
      voorbehoud en de uitkomst heet `panden_in_omhullende` in plaats van
      `panden_totaal`.

   2. DE BAG DRAAGT GEEN DAKOPPERVLAK. Wat `bag:pand` heeft is de
      PANDCONTOUR: het grondvlak. Een dakoppervlak staat in de 3DBAG en is daar
      per pand opvraagbaar — voor een hele gemeente zijn dat tienduizenden
      aanroepen. Deze adapter geeft daarom `grondvlak_som_m2` en laat
      `dakoppervlak_som_m2` op null staan MET de reden. Het grondvlak is
      meetkundig de ondergrens van het dakvlak (een schuin dak is groter dan
      zijn projectie), en dat is het enige dat erover gezegd mag worden. Er
      wordt NIET met een dakhellingsfactor opgehoogd: dat zou een schatting
      zijn die als meting in een klantrapport belandt.

   3. EEN VOLLEDIGE GEOMETRIE-OPHALING IS ZWAAR. Gemeten: 869 panden met
      geometrie in RD is 555 kB. Een gemeente met tienduizenden panden is
      tientallen megabytes en tientallen pagina's. Daarom een budget
      (`max_panden`, standaard 2000) en bij overschrijding een EERLIJKE
      DEELUITKOMST: de telling en de bouwjaarverdeling komen er wél, het
      grondvlak niet, en de methode staat erbij. Geen extrapolatie van een
      steekproef naar een gebied — dat is het getal waar een klant een besluit
      op neemt.
   ========================================================================== */
import { STATUS, HERKOMST, RECHTEN } from '../bronnen.mjs';

const BAG_WFS = 'https://service.pdok.nl/lv/bag/wfs/v2_0';
const UA = 'vibe-report-engine/0.1 (gebiedsaggregatie; read-only)';

/* Getallen in teksten die een klant leest. */
const nl = (n) => (typeof n === 'number' && Number.isFinite(n) ? n.toLocaleString('nl-NL') : String(n));
/* Ruimer dan de 15 s van `bronnen.mjs`: een hits-telling over een hele
   gemeente is bij PDOK een echte ruimtelijke vraag en geen sleutelzoekactie. */
const TIMEOUT_MS = Number(process.env.RAPPORT_GEBIED_TIMEOUT_MS || 30000);

/** Paginagrootte bij de feature-route. Gemeten: count=1000 wordt bediend. */
export const PAGINA = 1000;

/** Hoeveel panden wij bereid zijn volledig op te halen voor het grondvlak. */
export const MAX_PANDEN_STANDAARD = 2000;

/** De methode die in de uitkomst staat, zodat een lezer weet wat hij ziet. */
export const METHODE = {
  POLYGOON: 'POLYGOON_INTERSECTS',
  BBOX: 'BBOX_OMHULLENDE',
  UIT_FEATURES: 'UIT_FEATURES',
  HITS_PER_KLASSE: 'HITS_PER_KLASSE',
};

/* DE BOUWJAARKLASSEN ZIJN ONZE INDELING EN NIET DIE VAN DE BAG OF HET CBS.
   Zij staan hier zodat elk rapport dezelfde klassen gebruikt; wie ze
   verschuift, verschuift ze voor alle rapporten tegelijk en moet de
   vergelijkbaarheid met eerder uitgegeven rapporten zelf afwegen. De grenzen
   volgen de momenten waarop de bouwregelgeving veranderde, maar dat is een
   motivering van de indeling en geen uitspraak over een individueel pand:
   een bouwjaar zegt niets over wat er sindsdien is geïsoleerd.

   `tot: null` betekent OPEN AAN DE BOVENKANT. Die open bovenkant wordt bij
   elke meting dichtgezet op het peiljaar — zie `klassenVoorPeiljaar()` — want
   de BAG bevat registratiejaren die in de toekomst liggen en die horen niet
   stil in de nieuwste klasse te verdwijnen. */
export const BOUWJAARKLASSEN = [
  { sleutel: 'tot_1945', label: 'tot 1945', van: null, tot: 1944 },
  { sleutel: 'van_1945_1974', label: '1945–1974', van: 1945, tot: 1974 },
  { sleutel: 'van_1975_1991', label: '1975–1991', van: 1975, tot: 1991 },
  { sleutel: 'van_1992_2005', label: '1992–2005', van: 1992, tot: 2005 },
  { sleutel: 'van_2006_2014', label: '2006–2014', van: 2006, tot: 2014 },
  { sleutel: 'vanaf_2015', label: '2015 en later', van: 2015, tot: null },
];

/** De klassen met een dichtgezette bovenkant, voor één peiljaar. */
export function klassenVoorPeiljaar(peiljaar) {
  return BOUWJAARKLASSEN.map((k) => ({ ...k, tot: k.tot === null ? peiljaar : k.tot }));
}

/** In welke klasse valt dit bouwjaar? null = in geen enkele. */
export function klasseVoorBouwjaar(bouwjaar, klassen) {
  if (typeof bouwjaar !== 'number' || !Number.isFinite(bouwjaar)) return null;
  for (const k of klassen) {
    if ((k.van === null || bouwjaar >= k.van) && (k.tot === null || bouwjaar <= k.tot)) return k.sleutel;
  }
  return null;
}

/* ------------------------------------------------------------ HET INJECTIEPUNT
   Net als in `bronnen.mjs`: één plek waar het netwerk vervangbaar is, zodat de
   tests offline draaien. Deze adapter heeft zijn eigen punt omdat hij zijn
   eigen netwerklaag heeft — hij POST'et XML en verwerkt zowel een XML- als een
   JSON-antwoord, en de laag in `bronnen.mjs` weigert elke HTTP 200 die geen
   JSON is. Dat is daar juist en zou hier elke hits-telling als storing
   afstempelen. */
let haalVervanger = null;

/** Alleen voor tests. Geef null mee om het echte netwerk terug te zetten. */
export function _zetHaalVoorTests(fn) {
  haalVervanger = fn;
}

async function haal(url, opties = {}) {
  if (haalVervanger) return haalVervanger(url, opties);
  return haalEcht(url, opties);
}

async function haalEcht(url, { body = null, pogingen = 2 } = {}) {
  let laatste = null;
  for (let i = 1; i <= pogingen; i += 1) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), TIMEOUT_MS);
    try {
      const r = await fetch(url, {
        method: body ? 'POST' : 'GET',
        headers: body
          ? { 'User-Agent': UA, 'Content-Type': 'text/xml; charset=UTF-8' }
          : { 'User-Agent': UA },
        body,
        signal: ac.signal,
      });
      const ct = r.headers.get('content-type') || '';
      const tekst = /json/.test(ct) ? null : await r.text();
      const json = /json/.test(ct) ? await r.json() : null;
      if (!r.ok && r.status >= 500 && i < pogingen) {
        laatste = `HTTP ${r.status}`;
        continue;
      }
      return { ok: r.ok, status: r.status, ct, body: json !== null ? json : tekst };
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

/* ------------------------------------------------------------- HET FILTER
   Er wordt GEEN enkele door een aanroeper geleverde tekst in dit XML
   geïnterpoleerd. Alleen getallen, en elk getal gaat eerst door
   `getalOfNull()`. Dat is geen defensieve reflex maar de reden dat hier geen
   escaping staat: er is niets om te escapen. Zou er ooit een naam of code in
   het filter moeten, dan hoort daar escaping bij en moet dit comment weg. */
function getalOfNull(n) {
  const x = typeof n === 'number' ? n : Number(n);
  return Number.isFinite(x) ? x : null;
}

const FES_NS = 'xmlns:fes="http://www.opengis.net/fes/2.0" xmlns:gml="http://www.opengis.net/gml/3.2"';

function envelopeXml([minx, miny, maxx, maxy]) {
  return (
    '<gml:Envelope srsName="urn:ogc:def:crs:EPSG::28992">' +
    `<gml:lowerCorner>${minx} ${miny}</gml:lowerCorner>` +
    `<gml:upperCorner>${maxx} ${maxy}</gml:upperCorner>` +
    '</gml:Envelope>'
  );
}

function ringXml(ring) {
  const pos = ring.map(([x, y]) => `${x} ${y}`).join(' ');
  return `<gml:LinearRing><gml:posList>${pos}</gml:posList></gml:LinearRing>`;
}

function polygoonXml(ringen) {
  /* Ring 0 is de buitengrens, de rest zijn gaten. De BAG-telling moet een gat
     in een gemeente (een enclave van een andere gemeente) respecteren, anders
     telt een rapport over gemeente A de panden van gemeente B mee. */
  const binnen = ringen.slice(1).map((r) => `<gml:interior>${ringXml(r)}</gml:interior>`).join('');
  return (
    '<gml:Polygon srsName="urn:ogc:def:crs:EPSG::28992">' +
    `<gml:exterior>${ringXml(ringen[0])}</gml:exterior>${binnen}` +
    '</gml:Polygon>'
  );
}

/** GeoJSON Polygon of MultiPolygon in RD naar een GML-geometrie. */
export function geometrieXml(geo) {
  if (geo?.type === 'Polygon') return polygoonXml(geo.coordinates);
  if (geo?.type === 'MultiPolygon') {
    const leden = geo.coordinates
      .map((ringen) => `<gml:surfaceMember>${polygoonXml(ringen)}</gml:surfaceMember>`)
      .join('');
    return `<gml:MultiSurface srsName="urn:ogc:def:crs:EPSG::28992">${leden}</gml:MultiSurface>`;
  }
  return null;
}

function ruimtelijkFilter({ bbox, polygoon }) {
  if (polygoon) {
    const g = geometrieXml(polygoon);
    if (!g) return null;
    return `<fes:Intersects><fes:ValueReference>geom</fes:ValueReference>${g}</fes:Intersects>`;
  }
  return `<fes:BBOX><fes:ValueReference>geom</fes:ValueReference>${envelopeXml(bbox)}</fes:BBOX>`;
}

function bouwjaarFilter({ van, tot }) {
  const v = getalOfNull(van);
  const t = getalOfNull(tot);
  if (v !== null && t !== null) {
    return (
      '<fes:PropertyIsBetween><fes:ValueReference>bouwjaar</fes:ValueReference>' +
      `<fes:LowerBoundary><fes:Literal>${v}</fes:Literal></fes:LowerBoundary>` +
      `<fes:UpperBoundary><fes:Literal>${t}</fes:Literal></fes:UpperBoundary>` +
      '</fes:PropertyIsBetween>'
    );
  }
  if (v !== null) {
    return '<fes:PropertyIsGreaterThan><fes:ValueReference>bouwjaar</fes:ValueReference>' +
      `<fes:Literal>${v - 1}</fes:Literal></fes:PropertyIsGreaterThan>`;
  }
  if (t !== null) {
    return '<fes:PropertyIsLessThan><fes:ValueReference>bouwjaar</fes:ValueReference>' +
      `<fes:Literal>${t + 1}</fes:Literal></fes:PropertyIsLessThan>`;
  }
  return null;
}

/** Een `wfs:GetFeature`-body. `hits` vraagt alleen het getal, geen features. */
export function getFeatureXml({ ruimtelijk, extra = null, hits = false, start = 0, aantal = PAGINA }) {
  const inner = extra ? `<fes:And>${ruimtelijk}${extra}</fes:And>` : ruimtelijk;
  const attrs = hits
    ? 'resultType="hits"'
    : `count="${aantal}" startIndex="${start}" outputFormat="application/json"`;
  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    `<wfs:GetFeature service="WFS" version="2.0.0" ${attrs}` +
    ' xmlns:wfs="http://www.opengis.net/wfs/2.0"' +
    ` ${FES_NS} xmlns:bag="http://bag.geonovum.nl">` +
    '<wfs:Query typeNames="bag:pand" srsName="urn:ogc:def:crs:EPSG::28992">' +
    `<fes:Filter>${inner}</fes:Filter>` +
    '</wfs:Query></wfs:GetFeature>'
  );
}

/* --------------------------------------------------------------- DE TELLING
   `numberMatched` uit een XML-antwoord. Twee dingen moeten kloppen voordat er
   een getal uit komt: het is een FeatureCollection, en het attribuut staat
   erin. Een onderhoudspagina met HTTP 200 of een ExceptionReport mag NOOIT als
   "nul panden" eindigen — dat is de valse lege staat die eruitziet als een
   eerlijke. */
export function leesNumberMatched(tekst) {
  const s = String(tekst || '');
  if (!/FeatureCollection/.test(s)) return { getal: null, waarom: 'het antwoord is geen wfs:FeatureCollection' };
  const m = s.match(/numberMatched="(\d+)"/);
  if (!m) return { getal: null, waarom: 'het antwoord draagt geen numberMatched' };
  return { getal: Number(m[1]), waarom: null };
}

async function tel(filter) {
  const body = getFeatureXml({ ...filter, hits: true });
  const r = await haal(BAG_WFS, { body });
  if (!r.ok) {
    return { getal: null, waarom: `de bron gaf ${r.status || r.fout}` };
  }
  return leesNumberMatched(r.body);
}

/* ------------------------------------------------------------- HET GRONDVLAK
   Schoenveterformule op RD-coördinaten. RD is het nationale metrische stelsel,
   dus de uitkomst is m² en geen graden — en dat is precies waarom het filter en
   de uitvraag op EPSG:28992 staan en niet op 4326. Gaten worden afgetrokken. */
export function ringOppervlakte(ring) {
  if (!Array.isArray(ring) || ring.length < 3) return 0;
  let som = 0;
  /* De sluitende zijde loopt mee via de modulo. GeoJSON levert een gesloten
     ring (eerste punt = laatste punt) en dan voegt die zijde nul toe; een ring
     die niet gesloten is, wordt zo niet stil een kleiner vlak. */
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    som += x1 * y2 - x2 * y1;
  }
  return Math.abs(som) / 2;
}

export function vlakOppervlakte(geo) {
  if (!geo) return null;
  if (geo.type === 'Polygon') {
    const [buiten, ...gaten] = geo.coordinates;
    if (!buiten) return null;
    return ringOppervlakte(buiten) - gaten.reduce((s, g) => s + ringOppervlakte(g), 0);
  }
  if (geo.type === 'MultiPolygon') {
    return geo.coordinates.reduce(
      (s, ringen) => s + (vlakOppervlakte({ type: 'Polygon', coordinates: ringen }) || 0), 0);
  }
  return null;
}

/* ------------------------------------------------------- DE GEBIEDSGEOMETRIE
   Een bbox in GRADEN is de gevaarlijkste invoer die deze adapter kan krijgen:
   `fes:BBOX` met RD-srsName en waarden als 5,9 en 51,98 geeft HTTP 200 met nul
   panden, en dat leest in een rapport als "in dit gebied staan geen panden".
   Daarom een harde ondergrens op de getallen zelf. Het doel is niet het
   RD-domein exact afgrenzen maar een WGS84-bbox betrappen; de grenzen zijn
   daarom ruim genomen rond het gemeten AHN-grid (x 10.000–280.000,
   y 306.250–618.750). */
const RD_X = [0, 300000];
const RD_Y = [280000, 640000];

export function rdBboxOordeel(bbox) {
  if (!Array.isArray(bbox) || bbox.length !== 4) {
    return { ok: false, waarom: 'een bbox is een lijst van vier getallen [minx, miny, maxx, maxy]' };
  }
  const g = bbox.map(getalOfNull);
  if (g.some((x) => x === null)) return { ok: false, waarom: 'de bbox bevat een waarde die geen getal is' };
  const [minx, miny, maxx, maxy] = g;
  if (minx >= maxx || miny >= maxy) {
    return { ok: false, waarom: 'de bbox is leeg of omgekeerd: minx/miny moeten kleiner zijn dan maxx/maxy' };
  }
  const binnen = minx >= RD_X[0] && maxx <= RD_X[1] && miny >= RD_Y[0] && maxy <= RD_Y[1];
  if (!binnen) {
    return {
      ok: false,
      waarom:
        'deze bbox staat niet in Rijksdriehoek (EPSG:28992). Een bbox in graden levert bij deze ' +
        'dienst HTTP 200 met nul panden, en dat zou in een rapport als een eerlijke lege staat ' +
        'lezen. Reken de bbox eerst om naar RD-meters.',
    };
  }
  return { ok: true, bbox: g };
}

/** De omhullende rechthoek van een GeoJSON-vlak, in de eenheid van de invoer. */
export function bboxUitGeometrie(geo) {
  const punten = [];
  const loop = (c) => {
    if (typeof c?.[0] === 'number') punten.push(c);
    else if (Array.isArray(c)) c.forEach(loop);
  };
  loop(geo?.coordinates);
  if (!punten.length) return null;
  const xs = punten.map((p) => p[0]);
  const ys = punten.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/* ============================================================== DE ADAPTER */
/**
 * Telt panden, bouwjaren en grondvlak in een gebied.
 *
 * @param {object} opties
 * @param {object} [opties.gebied]      {soort, naam, code} — alleen voor de weergave
 * @param {object} [opties.polygoon]    GeoJSON Polygon/MultiPolygon in RD — de exacte route
 * @param {number[]} [opties.bbox]      [minx,miny,maxx,maxy] in RD — de omhullende route
 * @param {number} [opties.max_panden]  budget voor de volledige geometrie-ophaling
 * @param {number} [opties.peiljaar]    sluit de open bouwjaarklasse af; standaard dit jaar
 *
 * LET OP DE NAAM VAN HET TELVELD. Bij de polygoonroute heet hij
 * `panden_totaal`, bij de bbox-route `panden_in_omhullende`. Dat is bewust: een
 * aanroeper die blind `panden_totaal` leest, krijgt bij een bbox `undefined` en
 * rendert niets, in plaats van een te hoog getal onder een naam die belooft dat
 * het het totaal is.
 */
export async function gebiedsaggregatie({
  gebied = null, polygoon = null, bbox = null,
  max_panden = MAX_PANDEN_STANDAARD, peiljaar = new Date().getFullYear(),
} = {}) {
  const basis = {
    bron: 'PDOK BAG WFS (bag:pand)',
    bron_url: BAG_WFS,
    herkomst: HERKOMST.BEREKEND,
    mag: RECHTEN.pdok_bag_wfs,
  };

  /* ---- 1 · is er een gebied, en staat het in RD? ---- */
  if (!polygoon && !bbox) {
    return omhulsel(STATUS.ONBEKEND, null, {
      ...basis,
      waarom:
        'geen gebiedsgeometrie opgegeven. `bag:pand` draagt geen gemeentecode — gemeten met ' +
        'DescribeFeatureType — dus een telling per gemeente kan alleen met een polygoon of een ' +
        'bbox uit een gebiedsregister.',
    });
  }

  let methode = METHODE.POLYGOON;
  let omhullende = null;
  if (polygoon) {
    if (!geometrieXml(polygoon)) {
      return omhulsel(STATUS.ONBEKEND, null, {
        ...basis,
        waarom: `geometrietype '${polygoon.type || 'onbekend'}' is geen vlak; verwacht Polygon of MultiPolygon`,
      });
    }
    /* De polygoon moet óók in RD staan, om dezelfde reden als de bbox: een
       grens in graden met een RD-srsName snijdt niets en geeft nul panden. */
    const oordeel = rdBboxOordeel(bboxUitGeometrie(polygoon));
    if (!oordeel.ok) {
      return omhulsel(STATUS.GEWEIGERD, null, {
        ...basis,
        waarom: `de gebiedsgeometrie is niet bruikbaar: ${oordeel.waarom}`,
      });
    }
    omhullende = oordeel.bbox;
  } else {
    const oordeel = rdBboxOordeel(bbox);
    if (!oordeel.ok) {
      /* GEWEIGERD en niet FOUT: de bron heeft niets misdaan. Wij weigeren de
         meting, omdat het antwoord dat eruit komt (nul panden) niet van een
         eerlijke lege staat te onderscheiden is. */
      return omhulsel(STATUS.GEWEIGERD, null, { ...basis, waarom: oordeel.waarom });
    }
    methode = METHODE.BBOX;
    omhullende = oordeel.bbox;
  }

  const ruimtelijk = ruimtelijkFilter({ bbox: omhullende, polygoon });
  const klassen = klassenVoorPeiljaar(peiljaar);

  /* ---- 2 · de telling. Eén hits-aanroep, geen features. ---- */
  const totaal = await tel({ ruimtelijk });
  if (totaal.getal === null) {
    return omhulsel(STATUS.FOUT, null, { ...basis, waarom: `de telling mislukte: ${totaal.waarom}` });
  }

  const gebiedsvorm = {
    ...(gebied || {}),
    methode,
    bbox_rd: omhullende,
    ...(methode === METHODE.BBOX
      ? { let_op: 'de telling loopt over de omhullende rechthoek en bevat panden buiten het gebied' }
      : {}),
  };

  if (totaal.getal === 0) {
    /* NUL IS EEN GELDIGE UITKOMST, maar alleen als de vraag goed was — en dat
       is hierboven afgedwongen. Geen GEMETEN-waarde met nullen eromheen, want
       een bouwjaarverdeling van een leeg gebied is geen informatie. */
    return omhulsel(STATUS.ONBEKEND, null, {
      ...basis,
      waarom: 'de BAG kent geen panden in dit gebied',
      gebied: gebiedsvorm,
    });
  }

  /* ---- 3 · de verdeling. Twee routes, en de uitkomst zegt welke. ---- */
  let verdeling = null;
  let grondvlak = null;
  let methodeBouwjaar = null;

  if (totaal.getal <= max_panden) {
    const uit = await haalFeatures({ ruimtelijk, totaal: totaal.getal });
    if (uit.fout) {
      return omhulsel(STATUS.FOUT, null, { ...basis, waarom: uit.fout, gebied: gebiedsvorm });
    }
    methodeBouwjaar = METHODE.UIT_FEATURES;
    verdeling = verdeelLokaal(uit.features, klassen, peiljaar);
    const som = uit.features.reduce((s, f) => s + (vlakOppervlakte(f.geometry) || 0), 0);
    const zonderGeometrie = uit.features.filter((f) => vlakOppervlakte(f.geometry) === null).length;
    grondvlak = {
      som_m2: Math.round(som),
      panden_gemeten: uit.features.length - zonderGeometrie,
      panden_zonder_geometrie: zonderGeometrie,
      volledig: zonderGeometrie === 0,
      methode: 'som van de pandcontouren in RD-meters, gaten afgetrokken',
    };
  } else {
    methodeBouwjaar = METHODE.HITS_PER_KLASSE;
    const perKlasse = [];
    for (const k of klassen) {
      const t = await tel({ ruimtelijk, extra: bouwjaarFilter(k) });
      if (t.getal === null) {
        return omhulsel(STATUS.FOUT, null, {
          ...basis, gebied: gebiedsvorm,
          waarom: `de telling voor bouwjaarklasse ${k.label} mislukte: ${t.waarom}`,
        });
      }
      perKlasse.push({ ...k, panden: t.getal });
    }
    const na = await tel({ ruimtelijk, extra: bouwjaarFilter({ van: peiljaar + 1, tot: null }) });
    if (na.getal === null) {
      return omhulsel(STATUS.FOUT, null, {
        ...basis, gebied: gebiedsvorm,
        waarom: `de telling voor bouwjaren na ${peiljaar} mislukte: ${na.waarom}`,
      });
    }
    verdeling = {
      klassen: perKlasse,
      na_peiljaar: na.getal,
      /* Een pand zonder bouwjaar valt in geen enkel filter; het verschil is dus
         de restpost. Hij wordt AFGELEID en niet gemeten, en heet daarom ook zo. */
      onbekend: totaal.getal - perKlasse.reduce((s, k) => s + k.panden, 0) - na.getal,
    };
    grondvlak = {
      som_m2: null,
      panden_gemeten: 0,
      volledig: false,
      waarom:
        /* MET DUIZENDSCHEIDING. Deze `waarom` is geen logregel: hij reist
           letterlijk mee naar het blad en stond daar als "93276 panden en het
           budget staat op 2000". Een adapter die tekst schrijft die een klant
           leest, schrijft die tekst in het Nederlands. */
        `dit gebied heeft ${nl(totaal.getal)} panden en het budget staat op ${nl(max_panden)}. Een ` +
        'volledige geometrie-ophaling is gemeten op 555 kB per 869 panden; voor dit gebied is dat ' +
        'tientallen megabytes. Een steekproef zou hier een extrapolatie worden en die geven wij niet.',
    };
  }

  /* ---- 4 · de verdeling moet sluiten. Zo niet, dan geen getallen. ----
     Twee controles, want de twee routes falen anders. Bij de hits-route is
     `onbekend` het VERSCHIL en sluit de som dus altijd; wat daar kan misgaan is
     dat de klassen samen al meer tellen dan het gebied heeft — overlappende of
     verschoven grenzen. Bij de features-route worden alle posten geteld en kan
     de som zelf scheef staan. Zonder deze twee telt een rapport panden dubbel
     of laat het ze weg, en beide zien eruit als een gewoon getal. */
  const somKlassen = verdeling.klassen.reduce((s, k) => s + k.panden, 0);
  const metDatering = somKlassen + verdeling.na_peiljaar;
  if (metDatering > totaal.getal) {
    return omhulsel(STATUS.FOUT, null, {
      ...basis, gebied: gebiedsvorm,
      waarom:
        `de bouwjaarklassen tellen op tot ${metDatering} terwijl het gebied ${totaal.getal} panden ` +
        'heeft. Klassen die overlappen of een grens die is verschoven, tellen panden dubbel.',
    });
  }
  const som = metDatering + verdeling.onbekend;
  if (som !== totaal.getal) {
    return omhulsel(STATUS.FOUT, null, {
      ...basis, gebied: gebiedsvorm,
      waarom:
        `de bouwjaarverdeling telt op tot ${som} terwijl het gebied ${totaal.getal} panden heeft. ` +
        'Een verdeling die niet sluit, hoort niet in een rapport.',
    });
  }

  return omhulsel(STATUS.GEMETEN, {
    gebied: gebiedsvorm,
    laag: 'bag:pand',
    peildatum: new Date().toISOString().slice(0, 10),
    peiljaar,
    [methode === METHODE.BBOX ? 'panden_in_omhullende' : 'panden_totaal']: totaal.getal,
    bouwjaar: {
      methode: methodeBouwjaar,
      klassen_bron: 'eigen indeling van Vibe Energy, zie BOUWJAARKLASSEN',
      klassen: verdeling.klassen.map((k) => ({
        sleutel: k.sleutel, label: k.label, van: k.van, tot: k.tot, panden: k.panden,
      })),
      /* Een bouwjaar na het peiljaar is een registratiegegeven en geen pand dat
         nog gebouwd moet worden; het staat apart zodat het niet stil in de
         nieuwste klasse verdwijnt. */
      na_peiljaar: verdeling.na_peiljaar,
      onbekend: verdeling.onbekend,
    },
    grondvlak,
    /* De BAG heeft dit gegeven niet. Dat is een lege staat met een reden en
       geen veld dat vergeten is. */
    dakoppervlak: {
      som_m2: null,
      waarom:
        'de BAG draagt geen dakoppervlak; `bag:pand` levert de pandcontour (het grondvlak). Een ' +
        'dakoppervlak staat in de 3DBAG en is daar per pand opvraagbaar, wat voor een gebied ' +
        'tienduizenden aanroepen zijn. Het grondvlak is meetkundig de ondergrens van het dakvlak; ' +
        'ophogen met een dakhellingsfactor zou een schatting als meting presenteren.',
    },
  }, {
    ...basis,
    voorbehoud:
      'Een gebiedstelling is geen uitspraak over een afzonderlijk pand, en het grondvlak is geen ' +
      'dakoppervlak en geen uitspraak over geschiktheid voor zonnepanelen. De BAG is een ' +
      'dagactueel register: dezelfde vraag kan morgen een ander getal geven.' +
      (methode === METHODE.BBOX
        ? ' Deze telling loopt over de omhullende rechthoek van het gebied en is daarmee TE HOOG: ' +
          'zij bevat panden die buiten het gebied liggen.'
        : ''),
  });
}

/** Alle panden in het gebied, gepagineerd. Stopt eerlijk bij een kort antwoord. */
async function haalFeatures({ ruimtelijk, totaal }) {
  const features = [];
  for (let start = 0; start < totaal; start += PAGINA) {
    const body = getFeatureXml({ ruimtelijk, start, aantal: PAGINA });
    const r = await haal(BAG_WFS, { body });
    if (!r.ok) return { fout: `de bron gaf ${r.status || r.fout} bij startIndex ${start}` };
    const pagina = r.body?.features;
    if (!Array.isArray(pagina)) {
      /* Geen features-lijst betekent hier niet "geen panden": de telling zei
         net dat er ${totaal} zijn. Een HTML-onderhoudspagina of een
         ExceptionReport hoort niet als lege pagina door te reizen. */
      return { fout: `het antwoord bij startIndex ${start} draagt geen features-lijst (content-type ${r.ct || 'onbekend'})` };
    }
    if (pagina.length === 0) {
      return {
        fout:
          `de bron gaf een lege pagina bij startIndex ${start} terwijl de telling ${totaal} panden ` +
          'noemde. Een korte som is erger dan geen som.',
      };
    }
    features.push(...pagina);
  }
  if (features.length !== totaal) {
    return { fout: `${features.length} panden opgehaald terwijl de telling ${totaal} noemde` };
  }
  return { features };
}

function verdeelLokaal(features, klassen, peiljaar) {
  const tellers = new Map(klassen.map((k) => [k.sleutel, 0]));
  let onbekend = 0;
  let na = 0;
  for (const f of features) {
    const bj = f?.properties?.bouwjaar;
    if (typeof bj !== 'number' || !Number.isFinite(bj)) { onbekend += 1; continue; }
    if (bj > peiljaar) { na += 1; continue; }
    const sleutel = klasseVoorBouwjaar(bj, klassen);
    if (sleutel === null) { onbekend += 1; continue; }
    tellers.set(sleutel, tellers.get(sleutel) + 1);
  }
  return {
    klassen: klassen.map((k) => ({ ...k, panden: tellers.get(k.sleutel) })),
    na_peiljaar: na,
    onbekend,
  };
}
