/* ============================================================================
   GEBIEDSPROFIELEN · DE BOUW — DE ENIGE LAAG IN DE BOUWKETEN DIE HET NETWERK
   RAAKT (het meetharnas `meet.mjs` haalt zijn grenzen zelf op; zie DE GRENDEL)
   ----------------------------------------------------------------------------
   AREA-21. Hier staan de routes die `bronmeting.mjs` heeft gemeten, en hier
   staat de teller die bijhoudt hoeveel verzoeken een profiel heeft gekost.
   Die teller is geen sieraad: de hele opdracht van deze ronde is dat het
   aantal aanroepen per rapportage NIET omhoog gaat, en dat is alleen vol te
   houden wanneer het wordt geteld.

   WAT HIER WORDT HERGEBRUIKT EN NIET NAGEBOUWD:

     `gebiedsaggregatie()` uit ../adapters/bag-aggregatie.mjs
         de pandtelling, de bouwjaarverdeling en het grondvlak. Die adapter
         heeft al een eigen netwerklaag, een eigen XML-filter, de RD-controle
         en de sluitingscontrole op de verdeling. Er komt hier geen tweede.
     `leesNumberMatched()` uit ../adapters/bag-aggregatie.mjs
         de hits-telling uit een WFS-antwoord, mét de val dat HTTP 200 met HTML
         nooit als nul mag eindigen. `leesHits()` hieronder is alleen nog de
         vormomzetting naar `{ok, aantal}` — de regel staat één keer.
     `gebied()` uit ../adapters/cbs-gebiedsindelingen.mjs
         de grens, met zijn licentiepoort op de collectiewortel.
     `mag()` uit ./bronmeting.mjs
         de grendel van §20. Elke netwerkfunctie hieronder vraagt hem VOORDAT
         zij `haal()` doet; zie `grendel()`.
     `maakGebiedsprofiel()` uit ./profiel.mjs
         de velden en de dekkingsregel.

   WAT HIER WEL NIEUW IS, EN WAAROM:

     telVerblijfsobjecten()   `bag-aggregatie.mjs` telt uitsluitend `bag:pand`.
                              Een telling van verblijfsobjecten is een andere
                              laag, een andere objectsoort en — dat is het punt
                              van deze ronde — een route die GEEN POLYGOON
                              nodig heeft: `bag:verblijfsobject` draagt
                              `woonplaats` en `postcode` als gewoon kenmerk
                              (gemeten). Daarmee krijgen een woonplaats en een
                              postcodegebied een telling van één aanroep,
                              terwijl CBS Gebiedsindelingen die twee
                              gebiedssoorten helemaal niet heeft.
     dakUitTegels()           de 3DBAG-bulktegel. Dit is het veld dat de
                              huidige aggregatie structureel mist, en de BAG
                              kan het niet leveren.
     zonUitBulk()             één CBS-aanroep voor alle 361 gemeenten.

   ───────────────── DE TEGELSTRUCTUUR, GEMETEN OP 30 NOVEMBER 2026 ──────────
   Twee tegels van uitgave v20250903 opgehaald en uitgepakt:

     8-760-72   468.028 B gezipt → 2.711.928 B; 882 CityObjects, 441 Buildings
     8-760-64   147.658 B gezipt →   848.767 B; 294 CityObjects, 147 Buildings

   · DE ATTRIBUTEN STAAN OP DE BUILDING, niet op de BuildingPart. Gemeten op
     NL.IMBAG.Pand.0882100000000006: b3_opp_dak_plat 15,55, b3_opp_dak_schuin
     65,88, b3_opp_grond 72,5, b3_n_vlakken 3, b3_dak_type 'slanted',
     oorspronkelijkbouwjaar 1974, status 'Pand in gebruik'. De BuildingPart
     draagt alleen geometrie (Solid op lod 1.2, 1.3 en 2.2) en geen attributen.
   · DE BUILDING DRAAGT ÓÓK EEN VLAK: een MultiSurface op lod "0", en dat is de
     pandcontour. Eén tegel levert dus panden, bouwjaren, grondvlak EN
     dakoppervlak — vier velden uit één bestand.
   · `geographicalExtent` staat per Building in RD-meters; het bestand is
     EPSG:7415 (RD New met NAP-hoogte). `transform` is per tegel:
     scale 0,001 en een eigen translate.
   · 1.061 respectievelijk 1.005 B gezipt per pand. Dat is méér dan de 639 B
     per pand van de BAG-WFS, maar daar zit het dakoppervlak niet in — en dat
     is het getal waar het deze ronde om gaat.

   EEN TEGEL IS GEEN GEBIED. De tegels zijn een quadtree (gemeten: 966 × 905 m
   en 367 × 1213 m) en zijn niet op een gemeentegrens gesneden. Elke tegel moet
   dus tegen de gebiedsgrens worden afgesneden, en elk pand moet op
   identificatie worden ontdubbeld — zie `ontdubbeling.mjs`. Of een pand op een
   tegelrand in twee tegels voorkomt, is in deze ronde NIET gemeten; daarom
   wordt er altijd ontdubbeld en wordt het aantal dubbelen gerapporteerd.
   ========================================================================== */
import { gunzipSync } from 'node:zlib';
import { STATUS } from '../bronnen.mjs';
import { gebiedsaggregatie, leesNumberMatched } from '../adapters/bag-aggregatie.mjs';
import { OBJECTSOORT, MOMENT, mag } from './bronmeting.mjs';
import { pandSleutel, voegObjectenSamen } from './ontdubbeling.mjs';

const BAG_WFS = 'https://service.pdok.nl/lv/bag/wfs/v2_0';
const CBS_ODATA = 'https://opendata.cbs.nl/ODataApi/odata';
const UA = 'vibe-report-engine/0.1 (gebiedsprofielen; read-only)';
const TIMEOUT_MS = Number(process.env.RAPPORT_PROFIEL_TIMEOUT_MS || 30000);

/* ------------------------------------------------------------ DE TELLER
   Eén plek waar de verzoeken worden geteld, en één plek waar het netwerk
   vervangbaar is. De teller hoort bij de BOUW en niet bij een test: wie wil
   weten of een profiel binnen zijn budget is gebleven, leest hem in productie. */
export function nieuweTeller() {
  return { verzoeken: 0, bytes: 0, ms: 0, per_route: {} };
}

function boek(teller, routeId, bytes, ms) {
  if (!teller) return;
  teller.verzoeken += 1;
  teller.bytes += bytes || 0;
  teller.ms += ms || 0;
  const r = teller.per_route[routeId] || { verzoeken: 0, bytes: 0, ms: 0 };
  r.verzoeken += 1;
  r.bytes += bytes || 0;
  r.ms += ms || 0;
  teller.per_route[routeId] = r;
}

/* ------------------------------------------------------------- DE GRENDEL
   HIER WORDT `mag()` UIT bronmeting.mjs WERKELIJK AANGEROEPEN. Zonder deze
   aanroep was `mag()` een poort met een toets en zonder meethaak — de grendel
   van §20 bestond dan alleen in de tekst.

   WAT DEZE GRENDEL NIET DEKT, zodat niemand hem voor meer houdt dan hij is:
   `meet.mjs` haalt zijn gemeentegrenzen met een eigen `fetch()` op (zie
   `grenzen()` en `grensOpPunt()` daar) en komt dus niet langs deze functie. Dat
   is een meetharnas dat per uitgave draait en geen rapportagepad; maar "de
   enige laag die het netwerk raakt" geldt voor de BOUWKETEN en niet voor het
   hele bestand naast je.

   ELKE NETWERKFUNCTIE DRAAGT HIERONDER EEN `moment`. Dat is geen vlag die de
   aanroeper vrijblijvend zet: het is de VERKLARING waarin hij draait, en de
   routetabel bepaalt of dat mag. `meetPanden({ max_panden: 500000 })` vraagt
   `bag_wfs_panden`, en die route staat op MOMENT.PROFIELBOUW; wie hem met
   `moment: MOMENT.PER_RAPPORTAGE` aanroept, krijgt GEWEIGERD met de reden en
   geen verzoek. Dat is precies het budget dat deze ronde niet mag verhogen.

   De weigering komt VÓÓR `haal()` en wordt dus ook niet geboekt: een geweigerde
   route kost nul verzoeken en nul bytes. */
function grendel(routeId, moment) {
  const g = mag(routeId, moment);
  if (g.ok) return null;
  return `route ${routeId} is hier niet toegestaan: ${g.waarom}`;
}

let haalVervanger = null;

/** Alleen voor tests. Geef null mee om het echte netwerk terug te zetten. */
export function _zetHaalVoorTests(fn) {
  haalVervanger = fn;
}

async function haal(url, { body = null, routeId = 'onbekend', teller = null, binair = false } = {}) {
  const start = Date.now();
  if (haalVervanger) {
    const r = await haalVervanger(url, { body, routeId, binair });
    boek(teller, routeId, r?.bytes ?? 0, Date.now() - start);
    return r;
  }
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'User-Agent': UA, 'Content-Type': 'text/xml; charset=UTF-8' } : { 'User-Agent': UA },
      body,
      signal: ac.signal,
    });
    const ct = r.headers.get('content-type') || '';
    const ruw = binair ? Buffer.from(await r.arrayBuffer()) : await r.text();
    boek(teller, routeId, ruw.length, Date.now() - start);
    return { ok: r.ok, status: r.status, ct, body: ruw, bytes: ruw.length };
  } catch (e) {
    boek(teller, routeId, 0, Date.now() - start);
    return { ok: false, status: 0, fout: e.name === 'AbortError' ? 'timeout' : String(e.message) };
  } finally {
    clearTimeout(t);
  }
}

/* ============================================ 1 · VERBLIJFSOBJECTEN TELLEN */
const FES = 'xmlns:wfs="http://www.opengis.net/wfs/2.0" xmlns:fes="http://www.opengis.net/fes/2.0" '
  + 'xmlns:gml="http://www.opengis.net/gml/3.2" xmlns:bag="http://bag.geonovum.nl"';

/* Een woonplaatsnaam of een postcode gaat als LITERAL in XML. Daarom wordt hij
   geëscaped én gekeurd: alleen letters, cijfers, ruimte, punt, streepje en
   apostrof. Dat is geen paranoia maar de reden dat hier geen XML-injectie
   mogelijk is, en wie de keuring weghaalt, haalt die zekerheid weg. */
const NAAMPATROON = /^[A-Za-zÀ-ÿ0-9 .'-]{1,80}$/;
const POSTCODEPATROON = /^[1-9][0-9]{3}([A-Za-z]{2})?$/;

function esc(s) {
  return String(s).replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
}

export function vboFilterXml({ woonplaats = null, postcode = null, polygoonXml = null }) {
  if (woonplaats) {
    if (!NAAMPATROON.test(woonplaats)) {
      return { ok: false, waarom: `'${woonplaats}' is geen woonplaatsnaam die deze laag doorlaat` };
    }
    return {
      ok: true,
      filter:
        '<fes:PropertyIsEqualTo><fes:ValueReference>woonplaats</fes:ValueReference>' +
        `<fes:Literal>${esc(woonplaats)}</fes:Literal></fes:PropertyIsEqualTo>`,
      methode: `bag:verblijfsobject met woonplaats = '${woonplaats}'`,
    };
  }
  if (postcode) {
    if (!POSTCODEPATROON.test(postcode)) {
      return {
        ok: false,
        waarom:
          `'${postcode}' is geen postcode; verwacht vier cijfers (een postcode-4-gebied) of vier ` +
          'cijfers met twee letters',
      };
    }
    const vier = postcode.length === 4;
    return {
      ok: true,
      filter: vier
        ? "<fes:PropertyIsLike wildCard='%' singleChar='_' escapeChar='\\'>" +
          `<fes:ValueReference>postcode</fes:ValueReference><fes:Literal>${esc(postcode)}%</fes:Literal>` +
          '</fes:PropertyIsLike>'
        : '<fes:PropertyIsEqualTo><fes:ValueReference>postcode</fes:ValueReference>' +
          `<fes:Literal>${esc(postcode.toUpperCase())}</fes:Literal></fes:PropertyIsEqualTo>`,
      methode: vier
        ? `bag:verblijfsobject met postcode die begint met '${postcode}'`
        : `bag:verblijfsobject met postcode '${postcode.toUpperCase()}'`,
    };
  }
  if (polygoonXml) {
    return {
      ok: true,
      filter: `<fes:Intersects><fes:ValueReference>geom</fes:ValueReference>${polygoonXml}</fes:Intersects>`,
      methode: 'bag:verblijfsobject binnen de grens van het gebied (fes:Intersects)',
    };
  }
  return { ok: false, waarom: 'geef een woonplaats, een postcode of een geometrie mee' };
}

/**
 * Leest numberMatched uit een WFS-hits-antwoord.
 *
 * GELEEND, NIET NAGEBOUWD. De regel zelf — eerst FeatureCollection, dan het
 * attribuut, en een onderhoudspagina met HTTP 200 nooit als nul panden — staat
 * in `leesNumberMatched()` van bag-aggregatie.mjs. Hier stond die regel een
 * ronde lang een tweede keer, met dezelfde regexp en een andere retourvorm; dat
 * is precies de duplicatie waar een afwijking in wegkruipt. Deze functie is nu
 * alleen nog de VORMOMZETTING naar `{ok, aantal}`, want dat is de vorm die
 * `telVerblijfsobjecten()` leest.
 */
export function leesHits(tekst) {
  const uit = leesNumberMatched(tekst);
  if (uit.getal === null) return { ok: false, waarom: uit.waarom };
  return { ok: true, aantal: uit.getal };
}

/**
 * Telt verblijfsobjecten. Eén aanroep, ongeacht de grootte van het gebied.
 *
 * GEMETEN: woonplaats 'Arnhem' gaf 93.812 in 751 B en 3,7 s; postcode '6821'
 * gaf 3.091 in 750 B en 3,6 s.
 */
export async function telVerblijfsobjecten({
  woonplaats = null, postcode = null, polygoonXml = null, teller = null,
  moment = MOMENT.PER_RAPPORTAGE,
} = {}) {
  /* Deze route MAG per rapportage: één aanroep, gemeten 751 B, en hij schaalt
     niet met het aantal objecten. Daarom staat `moment` hier op PER_RAPPORTAGE
     en niet op PROFIELBOUW — de grendel is geen verbod op alles. */
  const nee = grendel('bag_wfs_telling', moment);
  if (nee) return { status: STATUS.GEWEIGERD, waarde: null, waarom: nee };
  const f = vboFilterXml({ woonplaats, postcode, polygoonXml });
  if (!f.ok) return { status: STATUS.ONBEKEND, waarde: null, waarom: f.waarom };
  const body =
    '<?xml version="1.0" encoding="UTF-8"?>' +
    `<wfs:GetFeature service="WFS" version="2.0.0" resultType="hits" ${FES}>` +
    `<wfs:Query typeNames="bag:verblijfsobject"><fes:Filter>${f.filter}</fes:Filter></wfs:Query>` +
    '</wfs:GetFeature>';
  const r = await haal(BAG_WFS, { body, routeId: 'bag_wfs_telling', teller });
  if (!r.ok) {
    return { status: STATUS.FOUT, waarde: null, waarom: `de bron gaf ${r.status || r.fout}` };
  }
  const uit = leesHits(r.body);
  if (!uit.ok) return { status: STATUS.FOUT, waarde: null, waarom: uit.waarom };
  return {
    status: STATUS.GEMETEN,
    waarde: uit.aantal,
    soort: OBJECTSOORT.VERBLIJFSOBJECT,
    methode: f.methode,
    route: 'bag_wfs_telling',
  };
}

/* ======================================================== 2 · DE ZONBULK */
/**
 * Haalt één periode van CBS 85005NED op: alle regio's in één aanroep.
 *
 * GEMETEN: 1 aanroep, 964.609 B, 0,59 s, 4.068 rijen, 361 gemeentecodes.
 * Toegerekend 2.672 B per gemeente.
 */
export async function haalZonbulk({ periode = '2025JJ00', teller = null, moment = MOMENT.PER_UITGAVE } = {}) {
  /* CBS 85005NED staat op MOMENT.PER_UITGAVE: de tabel verandert twee keer per
     jaar en levert alle 361 gemeenten in één aanroep. Per rapportage opnieuw
     ophalen is 964.609 B voor één gemeentegetal. */
  const nee = grendel('cbs_zonnestroom', moment);
  if (nee) return { ok: false, waarom: nee };
  const url = `${CBS_ODATA}/85005NED/TypedDataSet?$filter=Perioden%20eq%20'${encodeURIComponent(periode)}'`;
  const r = await haal(url, { routeId: 'cbs_zonnestroom', teller });
  if (!r.ok) return { ok: false, waarom: `CBS gaf ${r.status || r.fout}` };
  let json = null;
  try { json = JSON.parse(r.body); } catch { return { ok: false, waarom: 'het CBS-antwoord is geen JSON' }; }
  const rijen = json?.value;
  if (!Array.isArray(rijen)) return { ok: false, waarom: 'het CBS-antwoord draagt geen value-lijst' };
  if (!rijen.length) {
    return {
      ok: false,
      waarom: `CBS 85005NED heeft geen rijen voor periode '${periode}'. De reeks liep bij het meten van 2019 tot 2025.`,
    };
  }
  return { ok: true, periode, rijen, bytes: r.bytes };
}

/** De posten uit de dimensie SectorEnVermogensklasse die wij gebruiken. */
export const ZONPOSTEN = Object.freeze({
  ALLES: 'E007161',
  WONINGEN: 'E007037',
  GROOT_OP_DAK: 'A050179',
  GROOT_OP_VELD: 'A050178',
  KLEIN: 'A050176',
});

/**
 * Het zonvermogen van één regio uit de bulk.
 *
 * DE SLEUTELS ZIJN OPGEVULD. Gemeten: "PV25  " en "NL01  " dragen trailing
 * spaces, "GM0202" niet. Wie exact vergelijkt zonder te trimmen, vindt een
 * provincie nooit.
 */
export function zonUitBulk(bulk, regiocode) {
  if (!bulk?.rijen) return { ok: false, waarom: 'er is geen zonbulk meegegeven' };
  const code = String(regiocode || '').trim().toUpperCase();
  const rijen = bulk.rijen.filter((r) => String(r.RegioS || '').trim().toUpperCase() === code);
  if (!rijen.length) {
    return {
      ok: false,
      waarom:
        `CBS 85005NED kent geen regio '${code}' in periode ${bulk.periode}. De dimensie draagt ` +
        'gemeten 452 regio\'s: het land, landsdelen, provincies, 361 gemeentecodes en ' +
        'energie- en toeristengebieden — en geen wijk, buurt, woonplaats of postcodegebied.',
    };
  }
  const post = (sleutel) => rijen.find((r) => String(r.SectorEnVermogensklasse || '').trim() === sleutel) || null;
  const alles = post(ZONPOSTEN.ALLES);
  if (!alles) {
    return { ok: false, waarom: `regio '${code}' draagt geen post ${ZONPOSTEN.ALLES} (alle economische activiteit en woningen)` };
  }
  const veld = post(ZONPOSTEN.GROOT_OP_VELD);
  return {
    ok: true,
    regio: code,
    periode: bulk.periode,
    totaal_kwp: alles.OpgesteldVermogenVanZonnepanelen_2 ?? null,
    installaties: alles.Installaties_1 ?? null,
    veld_kwp: veld?.OpgesteldVermogenVanZonnepanelen_2 ?? null,
    woningen_kwp: post(ZONPOSTEN.WONINGEN)?.OpgesteldVermogenVanZonnepanelen_2 ?? null,
    groot_op_dak_kwp: post(ZONPOSTEN.GROOT_OP_DAK)?.OpgesteldVermogenVanZonnepanelen_2 ?? null,
    /* DE NEGEN POSTEN WORDEN NIET OPGETELD. Zij zijn totalen, subtotalen en
       vermogensklassen door elkaar; hun som is drie keer hetzelfde vermogen. */
    posten_in_bron: rijen.length,
    let_op:
      veld
        ? null
        : `regio '${code}' draagt geen post ${ZONPOSTEN.GROOT_OP_VELD}; het veldvermogen kan dan niet ` +
          'worden afgetrokken en het totaal bevat mogelijk opstellingen die niet op een dak staan',
  };
}

/* =================================================== 3 · DE DAKMETING */
/** Een punt in een ring, met de even-odd-regel. */
function puntInRing(x, y, ring) {
  let binnen = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) binnen = !binnen;
  }
  return binnen;
}

/** Een punt in een GeoJSON-vlak in RD. Gaten tellen als buiten. */
export function puntInVlak(x, y, geo) {
  if (!geo) return false;
  if (geo.type === 'Polygon') {
    const [buiten, ...gaten] = geo.coordinates;
    if (!buiten || !puntInRing(x, y, buiten)) return false;
    return !gaten.some((g) => puntInRing(x, y, g));
  }
  if (geo.type === 'MultiPolygon') {
    return geo.coordinates.some((ringen) => puntInVlak(x, y, { type: 'Polygon', coordinates: ringen }));
  }
  return false;
}

/** Het middelpunt van de omhullende van een Building, in RD-meters. */
export function middelpuntVanBuilding(obj, j) {
  const ge = obj?.geographicalExtent;
  if (Array.isArray(ge) && ge.length >= 5) {
    return { x: (ge[0] + ge[3]) / 2, y: (ge[1] + ge[4]) / 2, uit: 'geographicalExtent' };
  }
  /* Zonder geographicalExtent uit de lod0-contour, met de tegeltransformatie.
     De vertices staan als hele getallen in het bestand: RD = v × scale +
     translate (gemeten: scale 0,001, translate per tegel). */
  const idx = [];
  const loop = (b) => { if (typeof b === 'number') idx.push(b); else if (Array.isArray(b)) b.forEach(loop); };
  for (const g of obj?.geometry || []) loop(g.boundaries);
  if (!idx.length || !j?.vertices || !j?.transform) return null;
  const sx = j.transform.scale[0];
  const sy = j.transform.scale[1];
  const tx = j.transform.translate[0];
  const ty = j.transform.translate[1];
  let minx = Infinity; let miny = Infinity; let maxx = -Infinity; let maxy = -Infinity;
  for (const i of idx) {
    const v = j.vertices[i];
    if (!v) continue;
    const x = v[0] * sx + tx;
    const y = v[1] * sy + ty;
    if (x < minx) minx = x;
    if (y < miny) miny = y;
    if (x > maxx) maxx = x;
    if (y > maxy) maxy = y;
  }
  if (!Number.isFinite(minx)) return null;
  return { x: (minx + maxx) / 2, y: (miny + maxy) / 2, uit: 'lod0-contour met de tegeltransformatie' };
}

/**
 * Telt dakoppervlak, grondvlak en bouwjaren uit CityJSON-tegels.
 *
 * `polygoon` is VERPLICHT. Zonder grens is dit geen gebiedsmeting maar een
 * telling over tegels, en tegels lopen over gemeentegrenzen heen (gemeten:
 * 966 × 905 m en 367 × 1213 m, niet op een grens gesneden). Een optionele
 * grens zou precies de fout toelaten die deze ronde moet voorkomen.
 *
 * ELK PAND WORDT TOEGEWEZEN OP ÉÉN PUNT: het middelpunt van zijn omhullende.
 * Een pand dat over de grens heen ligt, hoort daardoor bij één gebied en niet
 * bij twee — dat is een keuze tegen dubbeltelling en niet een meting van het
 * werkelijke oppervlak binnen de grens. De uitkomst zegt dat zelf.
 */
export function dakUitTegels(tegels, { polygoon, drempel_m2 = null } = {}) {
  if (!polygoon || !['Polygon', 'MultiPolygon'].includes(polygoon.type)) {
    return {
      ok: false,
      waarom:
        'een dakmeting uit tegels vraagt de gebiedsgrens als Polygon of MultiPolygon in RD. ' +
        'Tegels zijn een quadtree en zijn niet op een gemeentegrens gesneden; zonder grens zou de ' +
        'som panden van buiten het gebied meetellen.',
    };
  }
  const gezienPerTegel = [];
  const gezien = new Map();
  let platTotaal = 0;
  let schuinTotaal = 0;
  let grondTotaal = 0;
  let dakvlakken = 0;
  let bovenDrempel = 0;
  let zonderOppervlak = 0;
  let zonderPunt = 0;
  let buiten = 0;
  const bouwjaren = new Map();

  for (const tegel of tegels || []) {
    const j = tegel?.json || tegel;
    const naam = tegel?.naam || 'onbenoemde tegel';
    const hier = [];
    for (const [sleutel, obj] of Object.entries(j?.CityObjects || {})) {
      if (obj?.type !== 'Building') continue;
      const s = pandSleutel(sleutel);
      if (!s.ok) continue;
      const mp = middelpuntVanBuilding(obj, j);
      if (!mp) { zonderPunt += 1; continue; }
      if (!puntInVlak(mp.x, mp.y, polygoon)) { buiten += 1; continue; }
      hier.push(s.identificatie);
      if (gezien.has(s.identificatie)) continue;
      gezien.set(s.identificatie, naam);

      const a = obj.attributes || {};
      const plat = Number(a.b3_opp_dak_plat);
      const schuin = Number(a.b3_opp_dak_schuin);
      if (!Number.isFinite(plat) || !Number.isFinite(schuin)) { zonderOppervlak += 1; continue; }
      platTotaal += plat;
      schuinTotaal += schuin;
      if (Number.isFinite(Number(a.b3_opp_grond))) grondTotaal += Number(a.b3_opp_grond);
      if (Number.isFinite(Number(a.b3_n_vlakken))) dakvlakken += Number(a.b3_n_vlakken);
      if (drempel_m2 !== null && plat + schuin >= drempel_m2) bovenDrempel += 1;
      const bj = Number(a.oorspronkelijkbouwjaar);
      if (Number.isFinite(bj)) bouwjaren.set(bj, (bouwjaren.get(bj) || 0) + 1);
    }
    gezienPerTegel.push({ herkomst: naam, identificaties: hier });
  }

  const samen = voegObjectenSamen(gezienPerTegel);
  const metDak = gezien.size - zonderOppervlak;
  return {
    ok: true,
    panden_in_gebied: gezien.size,
    panden_met_dakmeting: metDak,
    plat_m2: Math.round(platTotaal),
    schuin_m2: Math.round(schuinTotaal),
    dak_m2: Math.round(platTotaal + schuinTotaal),
    grond_m2: Math.round(grondTotaal),
    dakvlakken,
    panden_boven_drempel: drempel_m2 === null ? null : bovenDrempel,
    drempel_m2,
    /* EEN PLAT OBJECT EN GEEN MAP. Een Map serialiseert naar `{}` en dan staat
       er in een meetverslag een leeg object waar een bouwjaarverdeling hoort —
       dat is precies een stille lege staat. Het meetharnas vond dit. */
    bouwjaren: Object.fromEntries([...bouwjaren.entries()].sort((a, b) => a[0] - b[0])),
    overgeslagen: {
      buiten_de_grens: buiten,
      zonder_middelpunt: zonderPunt,
      zonder_dakoppervlak: zonderOppervlak,
      dubbel_in_tegels: samen.dubbel,
    },
    methode:
      "alleen CityObjects met type 'Building' uit de 3DBAG-tegels; per pand b3_opp_dak_plat plus " +
      'b3_opp_dak_schuin, toegewezen aan het gebied op het middelpunt van zijn omhullende, ' +
      'ontdubbeld op de BAG-pandidentificatie',
    voorbehoud:
      'de toewijzing op één middelpunt betekent dat een pand dat over de gebiedsgrens ligt heel ' +
      'bij één gebied hoort. Dat voorkomt dubbeltelling en is dus GEEN meting van het oppervlak ' +
      'dat binnen de grens valt.',
  };
}

/** Haalt één tegel op en pakt hem uit. Gemeten: 468.028 B gezipt → 2.711.928 B. */
export async function haalTegel(url, { teller = null, moment = MOMENT.PER_UITGAVE } = {}) {
  /* Een tegel hoort bij een 3DBAG-UITGAVE (gemeten: v20250903, 8.941 tegels,
     geschat 2,46 GB voor heel Nederland). Dit is de duurste route in de tabel
     en hij mag nooit in een rapportage of in een profielbouw per gebied vallen. */
  const nee = grendel('drie_d_bag_tegels', moment);
  if (nee) return { ok: false, waarom: nee };
  const r = await haal(url, { routeId: 'drie_d_bag_tegels', teller, binair: true });
  if (!r.ok) return { ok: false, waarom: `de tegel gaf ${r.status || r.fout}` };
  try {
    const ruw = /\.gz$/.test(url) ? gunzipSync(r.body) : r.body;
    return { ok: true, naam: url.split('/').pop(), json: JSON.parse(ruw.toString('utf8')), bytes: r.bytes };
  } catch (e) {
    return { ok: false, waarom: `de tegel is niet uit te pakken of niet te lezen: ${e.message}` };
  }
}

/* ============================================ 4 · DE TELLING EN DE BOUWJAREN */
/**
 * De pandtelling, de bouwjaarverdeling en het grondvlak — uit de BESTAANDE
 * adapter. Hier staat geen tweede telling; er wordt alleen een teller om de
 * aanroep heen gehangen en de uitkomst naar de profielvorm gebracht.
 */
export async function meetPanden({
  gebied, polygoon, max_panden = 0, peiljaar = null, teller = null,
  moment = MOMENT.PROFIELBOUW,
} = {}) {
  /* DIT IS DE GRENDEL DIE HET ECHT UITMAAKT. `max_panden > 0` laat de adapter
     de panden ZELF ophalen, en dat is `bag_wfs_panden`: 639 B per pand GEMETEN,
     dus voor Arnhem GERAAMD 95 verzoeken en 59.603.364 B — die route is daar
     nooit helemaal doorheen gelopen, zie `kostenraming()`. Die route staat op
     MOMENT.PROFIELBOUW. Met `moment: MOMENT.PER_RAPPORTAGE` weigert hij hier,
     vóór het eerste verzoek — en de kale telling (`max_panden = 0`,
     `bag_wfs_telling`) blijft wél toegestaan.

     De route wordt bepaald door DE AANVRAAG en niet door de uitkomst: de
     uitkomst weten wij pas na het verzoek, en dan is het budget al op. */
  const route = Number(max_panden) > 0 ? 'bag_wfs_panden' : 'bag_wfs_telling';
  const nee = grendel(route, moment);
  if (nee) return { ok: false, status: STATUS.GEWEIGERD, route, waarom: nee };
  const uit = await gebiedsaggregatie({
    gebied, polygoon,
    max_panden,
    ...(peiljaar ? { peiljaar } : {}),
  });
  if (teller) {
    /* De adapter heeft zijn eigen netwerklaag en telt zelf niet. Wat hier
       wordt geboekt is dus een RAMING uit de route, en dat staat erbij. */
    teller.ongetelde_routes = teller.ongetelde_routes || [];
    teller.ongetelde_routes.push({
      route: uit.waarde?.bouwjaar?.methode === 'UIT_FEATURES' ? 'bag_wfs_panden' : 'bag_wfs_telling',
      waarom: 'gebiedsaggregatie() heeft een eigen netwerklaag; deze teller ziet die verzoeken niet',
    });
  }
  if (uit.status !== STATUS.GEMETEN || !uit.waarde) {
    return { ok: false, status: uit.status, waarom: uit.waarom || 'de aggregatie leverde geen waarde' };
  }
  const w = uit.waarde;
  const viaFeatures = w.bouwjaar?.methode === 'UIT_FEATURES';
  return {
    ok: true,
    panden_totaal: {
      waarde: w.panden_totaal ?? null,
      route: viaFeatures ? 'bag_wfs_panden' : 'bag_wfs_telling',
      methode: 'fes:Intersects op bag:pand, geteld met resultType=hits',
      peildatum: w.peildatum,
    },
    bouwjaar: {
      klassen: (w.bouwjaar?.klassen || []).map((k) => ({ sleutel: k.sleutel, label: k.label, panden: k.panden })),
      na_peiljaar: w.bouwjaar?.na_peiljaar ?? null,
      onbekend: w.bouwjaar?.onbekend ?? null,
      peiljaar: w.peiljaar ?? null,
      route: viaFeatures ? 'bag_wfs_panden' : 'bag_wfs_telling',
      methode: viaFeatures ? 'pand voor pand geteld uit de opgehaalde panden' : 'één telling per klasse bij de bron',
      peildatum: w.peildatum,
    },
    grondvlak: w.grondvlak?.som_m2 != null
      ? {
        som_m2: w.grondvlak.som_m2,
        panden_gemeten: w.grondvlak.panden_gemeten,
        route: 'bag_wfs_panden',
        methode: w.grondvlak.methode,
        peildatum: w.peildatum,
      }
      : { som_m2: null, waarom: w.grondvlak?.waarom || 'de aggregatie leverde geen grondvlak' },
    voorbehoud: uit.voorbehoud,
  };
}
