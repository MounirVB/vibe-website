/* ============================================================================
   DE GRENS VAN EEN WOONPLAATS — DE BRON DIE §33-POST 3 ONTBRAK
   ----------------------------------------------------------------------------
   §33 vraagt vijftien voorbeeldrapportages en post 3 is de WOONPLAATS. Die
   post stond maanden open met één en dezelfde grond: "er is geen gebiedssoort
   woonplaats, en dus geen grensbron". Van die grond was op 5 december 2026 de
   HELFT al achterhaald — `SOORTEN` in gebieden/stelsels.mjs draagt woonplaats
   sinds de §14-ronde van die dag, met het stelsel BAG_WOONPLAATS erbij — en de
   andere helft was nooit nagemeten.

   ─────────────────────── WAT HIER IS GEMETEN, 5 DECEMBER 2026 ───────────────
   Alles hieronder tegen `service.pdok.nl/lv/bag/wfs/v2_0`, dezelfde dienst
   waaruit de pandtelling al komt:

     · GetCapabilities geeft VIJF lagen: bag:pand, bag:ligplaats,
       bag:standplaats, bag:verblijfsobject en `bag:woonplaats`. Die laatste is
       de grensbron waarvan het register zei dat zij niet bestond.
     · DescribeFeatureType op bag:woonplaats: `geom` van het type
       `gml:MultiSurfacePropertyType`, plus `identificatie`, `rdf_seealso`,
       `status`, `woonplaats` en `fuuid`. Een VLAK, geen punt.
     · `resultType=hits` over de hele laag: numberMatched 2.503. Dat is exact
       het getal dat de Locatieserver in diezelfde ronde gaf
       (`fq=type:woonplaats`, 2.503 woonplaatsen), en daarmee een kruiscontrole
       op twee onafhankelijke ingangen van dezelfde registratie.
     · `outputFormat=application/json` met `srsName=EPSG:28992` werkt: HTTP 200,
       content-type application/json, `crs.properties.name`
       'urn:ogc:def:crs:EPSG::28992'. Woonplaats 1500 (Velp) komt terug als
       MultiPolygon van 15 kB; woonplaats 1296 is Arnhem.
     · identificatie '9999' geeft 0 features — de code bestaat niet. De
       GEMEENTEcode '0202' geeft ook 0 features, en dat is de reden dat deze
       laag hem niet eens probeert: een viercijferige code met voorloopnul is in
       deze repo een gemeentecode en nooit een woonplaatscode.
     · Over de eerste 1.000 features van de laag draagt elke `status` de waarde
       'Woonplaats aangewezen', alle codes zijn vier cijfers, geen enkele met
       een voorloopnul, bereik 1000–3602.

   ──────────────── WAT HIER NIET WORDT GEDAAN, EN WAAROM NIET ────────────────
   1. DE STATUS WORDT DOORGEGEVEN EN NIET BEOORDEELD. Over de 1.000 gemeten
      features staat er één waarde in dat veld. Of de BAG een INGETROKKEN
      woonplaats kent en hoe die dan heet, is in deze sessie NIET gemeten — dus
      wordt daar ook niet op geweigerd. Het veld reist mee in de uitkomst zodat
      een lezer ziet wat de bron zei; een weigering op een string die wij niet
      hebben gemeten zou een verzonnen regel zijn.
   2. DE GEMEENTE KOMT HIER NIET UIT. `bag:woonplaats` draagt geen
      gemeentecode — DescribeFeatureType zegt dat zelf — en uit de code is zij
      niet af te leiden: gemeten in gebieden/stelsels.mjs zijn 82 van de 2.503
      woonplaatscodes op vier tekens ÓÓK een geldige gemeentecode. De gemeente
      van een woonplaatsrapportage komt daarom uit de aanvraag, en
      `gebiedsonderwerp()` in engine.mjs weigert als zij er niet is.
   3. ER WORDT GEEN NAAM GEZOCHT. Een woonplaatsNAAM is niet uniek: gemeten op
      de Locatieserver bestaat 'Velp' twee keer — 1500 in Rheden en 3198 in
      Land van Cuijk. Deze laag neemt daarom uitsluitend een CODE aan. Wie een
      naam heeft, lost die eerst op; dat is een resolverstap en geen grensstap.
   ========================================================================== */
import { STATUS, HERKOMST, RECHTEN } from '../bronnen.mjs';
import { herkenCode } from '../gebieden/stelsels.mjs';

export const BAG_WFS = 'https://service.pdok.nl/lv/bag/wfs/v2_0';
const UA = 'vibe-report-engine/0.1 (woonplaatsgrens; read-only)';

/* Ruimer dan de 15 s van `bronnen.mjs` en gelijk aan de pandtelling: dit is
   een ruimtelijke uitvraag bij PDOK en geen sleutelzoekactie. Dezelfde
   omgevingsvariabele, zodat één knop beide stappen verruimt. */
const TIMEOUT_MS = Number(process.env.RAPPORT_GEBIED_TIMEOUT_MS || 30000);

/* DE ENIGE CRS DIE DEZE KETEN KAN VERWERKEN. `gebiedsaggregatie()` bouwt uit
   deze geometrie een `gml:MultiSurface` met srsName EPSG::28992 en rekent het
   grondvlak met een schoenveterformule op RD-meters. Zou de dienst ooit in
   graden antwoorden, dan is dat filter stil leeg — nul panden zonder één fout.
   Daarom wordt de CRS die de bron MELDT hier getoetst en niet aangenomen. */
export const RD_CRS = 'urn:ogc:def:crs:EPSG::28992';

/* ------------------------------------------------------------ HET INJECTIEPUNT
   Eigen punt, net als bij bag-aggregatie.mjs: de tests van deze laag mogen
   geen netwerk raken, en de laag van `bronnen.mjs` is hier niet te lenen omdat
   die een eigen foutvertaling heeft. */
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
      const json = /json/.test(ct) ? await r.json() : null;
      const tekst = json === null ? await r.text() : null;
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

/**
 * De uitvraag-URL voor één woonplaatscode.
 *
 * DE CODE WORDT GEÏNTERPOLEERD IN XML, en dat is precies waarom hij er
 * uitsluitend als VIER CIJFERS in komt: `woonplaatsgrens()` laat hem eerst
 * door `herkenCode()`, die alles weigert wat niet `/^[1-9]\d{3}$/` is. Er is
 * dus niets te escapen — en zou deze functie ooit een naam of een vrije tekst
 * moeten dragen, dan hoort daar escaping bij en moet dit comment weg. Dezelfde
 * afspraak als in bag-aggregatie.mjs.
 */
export function grensUrl(code) {
  const filter = '<Filter><PropertyIsEqualTo><ValueReference>identificatie</ValueReference>'
    + `<Literal>${code}</Literal></PropertyIsEqualTo></Filter>`;
  return `${BAG_WFS}?service=WFS&version=2.0.0&request=GetFeature&typeNames=bag:woonplaats`
    + '&outputFormat=application/json&srsName=EPSG:28992&count=2'
    + `&filter=${encodeURIComponent(filter)}`;
}

/**
 * Het antwoord van de dienst naar een grens, of een reden waarom niet.
 *
 * PUUR EN APART, zodat elke weigering zonder netwerk te meten is. Dat is de
 * les van `gebiedsonderwerp()`: een keuze die alleen met een echte aanroep te
 * toetsen is, wordt in de praktijk niet getoetst.
 *
 * @returns {{ok:true, waarde:object}|{ok:false, status:string, waarom:string}}
 */
export function leesGrens(json, code) {
  if (!json || typeof json !== 'object') {
    return {
      ok: false,
      status: STATUS.FOUT,
      waarom: 'het antwoord van bag:woonplaats is geen JSON-object; een XML-foutrapport of een '
        + 'onderhoudspagina mag hier nooit als "geen woonplaats" eindigen',
    };
  }
  const features = Array.isArray(json.features) ? json.features : null;
  if (features === null) {
    return {
      ok: false,
      status: STATUS.FOUT,
      waarom: 'het antwoord draagt geen features-lijst en is dus geen FeatureCollection',
    };
  }
  /* DE CRS WORDT GETOETST VOORDAT ER ÉÉN COÖRDINAAT WORDT DOORGEGEVEN. Zie de
     toelichting bij `RD_CRS`: een geometrie in graden levert verderop een leeg
     ruimtelijk filter en dus nul panden, zonder dat er iets faalt.
     Ontbreekt het veld, dan is dat NIET GEMETEN en geen bevestiging. */
  const crs = json.crs?.properties?.name ?? null;
  if (crs !== RD_CRS) {
    return {
      ok: false,
      status: STATUS.FOUT,
      waarom: `bag:woonplaats antwoordde in '${crs === null ? 'een niet gemeld stelsel' : crs}' `
        + `en niet in ${RD_CRS}. De pandtelling rekent in RD-meters; een geometrie in een ander `
        + 'stelsel levert een leeg ruimtelijk filter en dus nul panden zonder één foutmelding',
    };
  }
  if (features.length === 0) {
    return {
      ok: false,
      status: STATUS.ONBEKEND,
      waarom: `bag:woonplaats kent geen woonplaats met identificatie '${code}'. Gemeten op `
        + "5 december 2026 draagt die laag 2.503 woonplaatsen; '9999' en de gemeentecode '0202' "
        + 'geven er beide nul',
    };
  }
  if (features.length > 1) {
    return {
      ok: false,
      status: STATUS.FOUT,
      waarom: `identificatie '${code}' levert ${features.length} woonplaatsen. Gemeten: 2.503 `
        + 'woonplaatsen met 2.503 unieke codes — bij meer dan één treffer is de sleutel niet meer '
        + 'de sleutel en wordt er niet gekozen',
    };
  }
  const f = features[0];
  const geo = f?.geometry || null;
  if (geo?.type !== 'Polygon' && geo?.type !== 'MultiPolygon') {
    return {
      ok: false,
      status: STATUS.ONBEKEND,
      waarom: `de woonplaats '${code}' kwam terug zonder vlak (geometrie `
        + `${geo?.type ? `'${geo.type}'` : 'ontbreekt'}). Zonder grens is er niets om een `
        + 'BAG-telling op te doen, en een vervangende contour zou een verzonnen grens zijn',
    };
  }
  const naam = typeof f.properties?.woonplaats === 'string' ? f.properties.woonplaats.trim() : '';
  if (!naam) {
    return {
      ok: false,
      status: STATUS.ONBEKEND,
      waarom: `de woonplaats '${code}' kwam terug zonder naam; zonder naam is dit gebied niet in `
        + 'een document te zetten en een naam uit de code afleiden zou hem verzinnen',
    };
  }
  return {
    ok: true,
    waarde: {
      identificatie: typeof f.properties?.identificatie === 'string'
        ? f.properties.identificatie : String(code),
      naam,
      /* DOORGEGEVEN, NIET BEOORDEELD — zie punt 1 in de kop. */
      bag_status: typeof f.properties?.status === 'string' ? f.properties.status : null,
      geometrie: geo,
      crs,
    },
  };
}

function omhulsel(status, waarde, extra = {}) {
  return { status, waarde, opgehaald: new Date().toISOString().slice(0, 10), ...extra };
}

/**
 * De grens van één woonplaats, op zijn BAG-woonplaatscode.
 *
 * Het omhulsel is dat van `bronnen.mjs`, zodat de engine er niets bijzonders
 * mee hoeft te doen: `{status, waarde, bron, bron_url, herkomst, opgehaald,
 * waarom, mag}`.
 *
 * @param {object} opties
 * @param {string} opties.code  de BAG-woonplaatscode, vier cijfers zonder nul
 */
export async function woonplaatsgrens({ code } = {}) {
  const basis = {
    bron: 'PDOK BAG WFS (bag:woonplaats)',
    bron_url: BAG_WFS,
    herkomst: HERKOMST.VASTGESTELD_FEIT,
    mag: RECHTEN.pdok_bag_wfs,
  };
  /* DE VORMTOETS KOMT UIT DE STELSELLAAG en wordt hier niet overgedaan. Die
     laag kent de gemeten vorm (vier cijfers, nooit een voorloopnul, bereik
     1000–3636) en de botsing met de gemeentecode; een tweede regexp hier zou
     een tweede plek zijn waar die kennis kan verouderen. */
  const h = herkenCode(code, { soort: 'woonplaats' });
  if (!h.ok) {
    return omhulsel(STATUS.FOUT, null, {
      ...basis,
      waarom: `'${code}' is geen BAG-woonplaatscode: ${h.waarom}`,
    });
  }
  const url = grensUrl(h.code);
  const r = await haal(url);
  if (!r.ok) {
    return omhulsel(STATUS.FOUT, null, {
      ...basis,
      bron_url: url,
      waarom: `bag:woonplaats gaf ${r.fout || `HTTP ${r.status}`}`,
    });
  }
  const g = leesGrens(r.body, h.code);
  if (!g.ok) {
    return omhulsel(g.status, null, { ...basis, bron_url: url, waarom: g.waarom });
  }
  return omhulsel(STATUS.GEMETEN, g.waarde, { ...basis, bron_url: url });
}
