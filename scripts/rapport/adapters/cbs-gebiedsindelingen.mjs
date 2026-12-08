/* ============================================================================
   CBS GEBIEDSINDELINGEN — GEOMETRIE EN NAAM PER GEBIED (PDOK OGC API FEATURES)
   ----------------------------------------------------------------------------
   Deel van DATA-01. Deze adapter levert per gebied twee dingen: de
   geometrie-identificatie en de naam, plus de geometrie zelf wanneer er om
   gevraagd wordt. Hij is de ontbrekende helft van `bag-aggregatie.mjs`: die
   kan niet per gemeente tellen omdat `bag:pand` geen gemeentecode draagt, en
   hier komt de grens vandaan.

   DE LICENTIE WORDT OPGEHAALD, NIET AANGENOMEN — hetzelfde patroon als
   `haal-bestuurlijke-gebieden.mjs`, waar één regel de hele reden is dat dat
   script bestaat: `if (!licentie) throw new Error('geen licentieverwijzing op
   de collectiewortel — niet gebruiken')`. Hier is het geen throw maar een
   GEWEIGERD met de reden erbij, zodat een rapport de ontbrekende bron ziet.

   ────────────────────────────── GEMETEN, 29–30 NOVEMBER 2026 ───────────────
   Endpoint: `https://api.pdok.nl/cbs/gebiedsindelingen/ogc/v1`

     · `/collections?f=json` geeft HTTP 200 met 63 collecties, en in `links`
       staat {rel: "license", title: "CC BY 4.0",
       href: "https://creativecommons.org/licenses/by/4.0/deed.nl"}.
     · DIE LICENTIEVERWIJZING STAAT ALLEEN OP DE WORTEL. Het document van een
       losse collectie (`/collections/gemeente_gegeneraliseerd?f=json`) draagt
       links met rel self, alternate, preview, items, schema en queryables —
       geen license. Wie per collectie naar de licentie zoekt, concludeert dat
       er geen is.
     · Onder de 63 zit `regionale_energiestrategie_gegeneraliseerd` (de
       RES-regio's), naast wijk, buurt, provincie, veiligheidsregio en nog 58
       andere.
     · De items-respons draagt GEEN `numberMatched`, alleen `numberReturned`
       en een `next`-link. Een aanroeper die `numberMatched` leest, krijgt
       undefined; wie dat als nul behandelt, meldt een leeg register.
     · ALLEEN `jaarcode` IS BEVRAAGBAAR. `/queryables` geeft precies twee
       eigenschappen: `geometry` en `jaarcode`. `?statcode=GM0202` geeft HTTP
       400 `unknown query parameter(s) found` — net als `?properties=...`. Dat
       is het tegendeel van de `fl`-val bij de Locatieserver en van
       `cql_filter` bij de BAG-WFS, waar onbekende parameters STIL worden
       genegeerd. Hier weigert de dienst, en dat is te vertrouwen.
     · ZONDER `jaarcode` BEGINT DE LIJST IN 2016. Gemeten op de eerste twee
       features van `gemeente_gegeneraliseerd`: statcode GM0003, statnaam
       Appingedam, jaarcode 2016, einddatum 2016-12-31T23:59:59Z. Appingedam is
       een opgeheven gemeente. Een adapter die de eerste treffer pakt, zet een
       gemeente in een rapport die niet meer bestaat.
     · `?jaarcode=2026&limit=1000` geeft 342 gemeenten in 1.726.032 B. Dat is
       hetzelfde aantal als `data/geo/bestuurlijke-gebieden.json` draagt.
     · `?bbox=5.9,51.98,5.91,51.99&jaarcode=2026` geeft één feature, GM0202
       Arnhem, in 5.516 B. Dat is de goedkope route en de enige die bij een
       grote rubriek als buurt werkt.
     · NIET ELKE RUBRIEK HEEFT ELK JAAR. De RES-laag geeft voor jaarcode 2018
       tot en met 2025 elk 30 regio's en voor 2026 NUL, terwijl de gemeentelaag
       2026 wél heeft. `extent.temporal.interval` staat bij alle drie de
       gemeten collecties op ["2016-01-01T00:00:00Z", null], dus de nieuwste
       jaargang is niet uit de dienst af te lezen. Zie `vorigJaar()`.
     · `?crs=http://www.opengis.net/def/crs/EPSG/0/28992` werkt en levert
       RD-coördinaten; `storageCrs` van de collectie is ook 28992. ZONDER die
       parameter komt de geometrie in CRS84 (graden), en een grens in graden
       die naar `bag-aggregatie.mjs` gaat, snijdt nul panden. Daarom staat RD
       hier op standaard.
   ========================================================================== */
import { STATUS, HERKOMST } from '../bronnen.mjs';

const BASIS = 'https://api.pdok.nl/cbs/gebiedsindelingen/ogc/v1';
const UA = 'vibe-report-engine/0.1 (gebiedsindelingen; read-only)';
const TIMEOUT_MS = Number(process.env.RAPPORT_GEBIED_TIMEOUT_MS || 30000);

const RD_URI = 'http://www.opengis.net/def/crs/EPSG/0/28992';

/** De rubrieken die de rapportage gebruikt, met hun collectienaam. */
export const RUBRIEKEN = {
  gemeente: 'gemeente_gegeneraliseerd',
  provincie: 'provincie_gegeneraliseerd',
  wijk: 'wijk_gegeneraliseerd',
  buurt: 'buurt_gegeneraliseerd',
  res: 'regionale_energiestrategie_gegeneraliseerd',
  subres: 'subres_regio_gegeneraliseerd',
  veiligheidsregio: 'veiligheidsregio_gegeneraliseerd',
  arbeidsmarktregio: 'arbeidsmarktregio_gegeneraliseerd',
  coropgebied: 'coropgebied_gegeneraliseerd',
  landsdeel: 'landsdeel_gegeneraliseerd',
};

/* Welke licenties wij kunnen dragen. De dienst geeft vandaag CC BY 4.0; een
   andere verwijzing is geen reden om te stoppen met meten maar wel om de bron
   niet in een klantrapport te zetten voordat iemand ernaar heeft gekeken.
   Zonder deze lijst zou 'de dienst noemt een licentie' genoeg zijn, en dan
   draagt een gesloten licentie net zo veel gewicht als CC BY. */
const AANVAARDE_LICENTIES = [
  /creativecommons\.org\/licenses\/by\/4\.0/i,
  /creativecommons\.org\/publicdomain\/zero\/1\.0/i,
];

/* ------------------------------------------------------------ HET INJECTIEPUNT
   Eigen punt, eigen laag: deze dienst antwoordt in JSON maar zijn FOUTEN ook
   (`{"detail": "...", "status": 400, "title": "Bad Request"}`), en die tekst
   hoort in `waarom` terecht te komen in plaats van verloren te gaan achter een
   HTTP-code. Bij het zetten van de vervanger wordt de licentiecache gewist,
   anders lekt de ene test zijn licentie naar de volgende. */
let haalVervanger = null;
let licentieCache = null;

/** Alleen voor tests. Geef null mee om het echte netwerk terug te zetten. */
export function _zetHaalVoorTests(fn) {
  haalVervanger = fn;
  licentieCache = null;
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
      if (r.ok && !/json/.test(ct)) {
        /* Dezelfde val als in `bronnen.mjs`: HTTP 200 met HTML is een storing,
           en mag nooit als "de dienst kent dit gebied niet" eindigen. */
        laatste = `de bron antwoordde met ${ct || 'een onbekend type'} in plaats van JSON`;
        continue;
      }
      const body = /json/.test(ct) ? await r.json() : await r.text();
      if (!r.ok && r.status >= 500 && i < pogingen) {
        laatste = `HTTP ${r.status}`;
        continue;
      }
      return { ok: r.ok, status: r.status, ct, body };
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

function foutregel(r) {
  const d = r.body?.detail || r.body?.title;
  return d ? `${r.status || r.fout} — ${d}` : String(r.status || r.fout);
}

/* ------------------------------------------------------------- DE LICENTIE
   Eén aanroep naar de collectiewortel, en het antwoord is bindend: zonder
   licentieverwijzing draait deze adapter niet. Niet omdat het endpoint dan
   onbereikbaar is — het werkt prima — maar omdat een technisch toegankelijk
   endpoint geen bewijs van gebruiksrecht is. Dat staat zo in `bronnen.mjs` en
   het geldt ook voor een bron die er netjes uitziet. */
export async function licentie() {
  if (licentieCache) return licentieCache;
  const url = `${BASIS}/collections?f=json`;
  const r = await haal(url);
  if (!r.ok) {
    return { ok: false, status: STATUS.FOUT, waarom: `de collectiewortel gaf ${foutregel(r)}`, url };
  }
  const l = (r.body?.links || []).find((x) => x?.rel === 'license');
  if (!l?.href) {
    return {
      ok: false, status: STATUS.GEWEIGERD, url,
      waarom:
        'de collectiewortel van deze dienst draagt geen licentieverwijzing. Een technisch ' +
        'toegankelijk endpoint is geen gebruiksrecht, dus deze bron levert geen veld.',
    };
  }
  if (!AANVAARDE_LICENTIES.some((p) => p.test(l.href))) {
    return {
      ok: false, status: STATUS.GEWEIGERD, url,
      waarom:
        `de dienst verwijst naar '${l.title || l.href}' en dat is geen licentie waarvan wij het ` +
        'hergebruik in een commercieel klantrapport hebben vastgesteld.',
    };
  }
  const collecties = (r.body?.collections || []).map((c) => c?.id).filter(Boolean);
  licentieCache = {
    ok: true,
    titel: l.title || 'CC BY 4.0',
    url: l.href,
    collecties,
    /* CC BY 4.0 vraagt naamsvermelding, dus hier hoort `credit` WEL te staan —
       anders dan bij het AHN, dat CC0 is. `licentiepoort.mjs` maakt hiervan
       een blokkerende eis op de documenttekst, en dat is precies goed. */
    mag: {
      intern: true, klantrapport: true, publiek: true,
      licentie: `${l.title || 'CC BY 4.0'} (licentieverwijzing op de collectiewortel van de dienst)`,
      licentie_url: l.href,
      credit: 'CBS Gebiedsindelingen — CC BY 4.0',
    },
  };
  return licentieCache;
}

/* ------------------------------------------------------ DE VORIGE JAARGANG
   NIET ELKE RUBRIEK HEEFT ELK JAAR. Gemeten op de RES-laag: jaarcode 2018 tot
   en met 2025 geven elk 30 regio's, jaarcode 2026 geeft NUL. De gemeentelaag
   heeft 2026 wél. Een standaardwaarde van "dit jaar" loopt dus voor sommige
   rubrieken dood, en voor de rapportage is dat een stille lege module.

   En de dienst zelf helpt daar niet bij: `extent.temporal.interval` staat voor
   ALLE collecties op ["2016-01-01T00:00:00Z", null] — gemeten op RES, gemeente
   én buurt. De bovengrens is open, dus de nieuwste jaargang is er niet uit te
   lezen.

   Daarom één gerichte extra vraag na een lege uitkomst, met één jaar terug, en
   het antwoord daarvan is een SUGGESTIE en geen waarde. Er wordt NIET stil op
   een andere jaargang teruggevallen: een RES-indeling van 2025 in een rapport
   dat 2026 claimt, is een fout die niemand meer terugvindt. */
async function vorigJaar(collectie, jaarcode, crs) {
  const jr = Number(jaarcode) - 1;
  if (!Number.isFinite(jr)) return null;
  const url = `${BASIS}/collections/${collectie}/items?jaarcode=${jr}&limit=1&f=json` +
    (crs ? `&crs=${encodeURIComponent(crs)}` : '');
  const r = await haal(url);
  const n = Array.isArray(r.body?.features) ? r.body.features.length : 0;
  if (!r.ok || n === 0) return null;
  return {
    jaarcode: jr,
    toelichting:
      `jaarcode ${jr} levert voor deze rubriek wél gebieden. Geef die expliciet mee wanneer een ` +
      'oudere indeling bruikbaar is; deze adapter valt er niet zelf op terug.',
  };
}

/* --------------------------------------------------------- DE GELDIGHEID
   `einddatum` is het einde van de geldigheid van deze gebiedsversie. Voor
   jaarcode 2026 staat daar 2026-12-31T23:59:59Z; voor Appingedam in jaarcode
   2016 staat er 2016-12-31 en die gemeente bestaat niet meer. Een verlopen
   gebied mag niet als huidig gebied in een rapport. */
export function isVerlopen(kenmerken, nu = new Date()) {
  const e = kenmerken?.einddatum;
  if (!e) return false;
  const d = new Date(e);
  if (Number.isNaN(d.getTime())) return false;
  return d.getTime() < nu.getTime();
}

function naarGebied(feature, { rubriek, collectie, stelsel, metGeometrie }) {
  const p = feature?.properties || {};
  return {
    rubriek,
    collectie,
    /* `statcode` is de identificatie van het gebied (GM0202), `jrstatcode` die
       van het gebied IN DIT JAAR (2026GM0202). De tweede is de sleutel die
       hoort bij deze geometrie; de eerste is wat een lezer herkent. */
    identificatie: p.statcode || null,
    identificatie_jaar: p.jrstatcode || null,
    naam: p.statnaam || null,
    jaarcode: p.jaarcode ?? null,
    startdatum: p.startdatum || null,
    einddatum: p.einddatum || null,
    feature_id: feature?.id ?? null,
    stelsel,
    bbox: bboxUit(feature?.geometry),
    geometrie: metGeometrie ? feature?.geometry || null : null,
  };
}

function bboxUit(geo) {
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

/** Namen vergelijken zonder over een accent of een koppelteken te vallen. */
function plat(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '');
}

/* ============================================================== DE ADAPTER */
/**
 * Eén gebied: identificatie, naam en — op verzoek — de geometrie.
 *
 * Twee routes, en de dienst bepaalt welke bruikbaar is:
 *
 *   punt      `bbox`-query met het punt erin. Goedkoop (gemeten 5.516 B) en de
 *             enige route die bij wijk en buurt werkt.
 *   code/naam de hele jaargang ophalen en LOKAAL filteren, want `statcode` is
 *             niet bevraagbaar (HTTP 400, gemeten). Werkt bij gemeente (342
 *             features, 1,7 MB) en wordt geweigerd zodra de pagina vol is.
 *
 * @param {object} opties
 * @param {string} opties.rubriek        sleutel uit RUBRIEKEN
 * @param {number} [opties.jaarcode]     standaard het huidige jaar; NOOIT weggelaten
 * @param {string} [opties.statcode]     bijvoorbeeld 'GM0202'
 * @param {string} [opties.naam]         bijvoorbeeld 'Arnhem'
 * @param {number[]} [opties.punt]       [x, y] in het stelsel van `stelsel`
 * @param {string} [opties.stelsel]      'RD' (standaard) of 'WGS84'
 * @param {boolean} [opties.metGeometrie] de geometrie meeleveren
 * @param {boolean} [opties.historisch]  verlopen gebieden toestaan
 */
export async function gebied({
  rubriek, jaarcode = new Date().getFullYear(), statcode = null, naam = null,
  punt = null, stelsel = 'RD', metGeometrie = false, historisch = false, limiet = 1000,
} = {}) {
  const collectie = RUBRIEKEN[rubriek];
  const basis = {
    bron: `CBS Gebiedsindelingen (PDOK OGC API Features, ${collectie || rubriek})`,
    bron_url: BASIS,
    herkomst: HERKOMST.VASTGESTELD_FEIT,
  };
  if (!collectie) {
    return omhulsel(STATUS.ONBEKEND, null, {
      ...basis,
      waarom: `'${rubriek}' is geen bekende rubriek; beschikbaar: ${Object.keys(RUBRIEKEN).join(', ')}`,
    });
  }

  /* ---- 1 · de licentie, vóór de data ---- */
  const lic = await licentie();
  if (!lic.ok) {
    return omhulsel(lic.status, null, { ...basis, bron_url: lic.url, waarom: lic.waarom });
  }
  const metRechten = { ...basis, mag: lic.mag, licentie: lic.titel, licentie_url: lic.url };
  if (lic.collecties.length && !lic.collecties.includes(collectie)) {
    return omhulsel(STATUS.ONBEKEND, null, {
      ...metRechten,
      waarom: `de dienst biedt geen collectie '${collectie}' (zij noemt er ${lic.collecties.length})`,
    });
  }

  const crs = stelsel === 'RD' ? RD_URI : null;
  const stelselnaam = stelsel === 'RD' ? 'EPSG:28992' : 'CRS84';
  const vast = `jaarcode=${Number(jaarcode)}&f=json${crs ? `&crs=${encodeURIComponent(crs)}` : ''}`;

  /* ---- 2a · route punt ---- */
  if (Array.isArray(punt) && punt.length === 2 && punt.every((n) => Number.isFinite(Number(n)))) {
    const [x, y] = punt.map(Number);
    /* De bbox-parameter staat ALTIJD in hetzelfde stelsel als `bbox-crs`, en
       dat laten wij op de standaard (CRS84) wanneer het punt in graden komt.
       Bij een RD-punt moet `bbox-crs` mee, anders leest de dienst RD-meters als
       graden en vindt hij niets. */
    const bboxCrs = stelsel === 'RD' ? `&bbox-crs=${encodeURIComponent(RD_URI)}` : '';
    const marge = stelsel === 'RD' ? 1 : 0.00001;
    const url =
      `${BASIS}/collections/${collectie}/items?${vast}&limit=5` +
      `&bbox=${x - marge},${y - marge},${x + marge},${y + marge}${bboxCrs}`;
    const r = await haal(url);
    if (!r.ok) {
      return omhulsel(STATUS.FOUT, null, { ...metRechten, bron_url: url, waarom: `de bron gaf ${foutregel(r)}` });
    }
    const features = r.body?.features;
    if (!Array.isArray(features)) {
      return omhulsel(STATUS.FOUT, null, {
        ...metRechten, bron_url: url, waarom: 'het antwoord draagt geen features-lijst',
      });
    }
    if (!features.length) {
      return omhulsel(STATUS.ONBEKEND, null, {
        ...metRechten, bron_url: url,
        waarom: `de dienst kent voor jaarcode ${jaarcode} geen ${rubriek} op dit punt`,
        suggestie: await vorigJaar(collectie, jaarcode, crs),
      });
    }
    return beoordeel(features[0], { rubriek, collectie, stelsel: stelselnaam, metGeometrie }, {
      ...metRechten, bron_url: url,
    }, historisch);
  }

  /* ---- 2b · route code of naam ---- */
  if (!statcode && !naam) {
    return omhulsel(STATUS.ONBEKEND, null, {
      ...metRechten,
      waarom: 'geef een punt, een statcode of een naam mee; zonder sleutel levert deze dienst de ' +
        'hele jaargang en is de eerste treffer willekeurig',
    });
  }
  const url = `${BASIS}/collections/${collectie}/items?${vast}&limit=${Number(limiet)}`;
  const r = await haal(url);
  if (!r.ok) {
    return omhulsel(STATUS.FOUT, null, { ...metRechten, bron_url: url, waarom: `de bron gaf ${foutregel(r)}` });
  }
  const features = r.body?.features;
  if (!Array.isArray(features)) {
    return omhulsel(STATUS.FOUT, null, {
      ...metRechten, bron_url: url, waarom: 'het antwoord draagt geen features-lijst',
    });
  }
  if (!features.length) {
    return omhulsel(STATUS.ONBEKEND, null, {
      ...metRechten, bron_url: url,
      waarom: `de dienst kent geen ${rubriek} voor jaarcode ${jaarcode}`,
      suggestie: await vorigJaar(collectie, jaarcode, crs),
    });
  }
  /* DE PAGINA MAG NIET VOL ZIJN. `statcode` is niet bevraagbaar, dus het
     filteren gebeurt hier; een volle pagina betekent dat er een vervolg is en
     dat het gezochte gebied daar kan liggen. Dan is "niet gevonden" een
     bewering over een lijst die wij niet volledig hebben gezien. */
  if (features.length >= Number(limiet)) {
    return omhulsel(STATUS.FOUT, null, {
      ...metRechten, bron_url: url,
      waarom:
        `de dienst gaf ${features.length} features en dat is de opgevraagde limiet: deze rubriek ` +
        'past niet op één pagina. Zoek met een punt in plaats van met een code — de items-respons ' +
        'draagt geen numberMatched, dus een telling vooraf bestaat niet.',
    });
  }

  const gezocht = features.filter((f) => {
    const p = f?.properties || {};
    if (statcode) return plat(p.statcode) === plat(statcode);
    return plat(p.statnaam) === plat(naam);
  });
  if (!gezocht.length) {
    return omhulsel(STATUS.ONBEKEND, null, {
      ...metRechten, bron_url: url,
      waarom: `'${statcode || naam}' staat niet in de ${features.length} ${rubriek}-gebieden van jaarcode ${jaarcode}`,
    });
  }
  if (gezocht.length > 1) {
    /* Twee gebieden met dezelfde naam in één jaargang is geen keuze die een
       adapter mag maken. Bij wijk en buurt komt dat voor: 'Centrum' bestaat in
       tientallen gemeenten. */
    return omhulsel(STATUS.ONBEKEND, null, {
      ...metRechten, bron_url: url,
      kandidaten: gezocht.map((f) => ({
        identificatie: f.properties?.statcode, naam: f.properties?.statnaam,
      })),
      bevestiging_nodig: true,
      waarom: `'${statcode || naam}' past op ${gezocht.length} gebieden in jaarcode ${jaarcode}`,
    });
  }
  return beoordeel(gezocht[0], { rubriek, collectie, stelsel: stelselnaam, metGeometrie }, {
    ...metRechten, bron_url: url,
  }, historisch);
}

function beoordeel(feature, vorm, extra, historisch) {
  const g = naarGebied(feature, vorm);
  if (!g.identificatie || !g.naam) {
    return omhulsel(STATUS.FOUT, null, {
      ...extra,
      waarom: 'het feature draagt geen statcode of statnaam; zonder identificatie en naam is dit ' +
        'geen bruikbaar gebied',
    });
  }
  if (!historisch && isVerlopen(feature.properties)) {
    /* De val uit de meting: zonder jaarcode begint de lijst in 2016 en is de
       eerste gemeente Appingedam, einddatum 2016-12-31. Die gemeente bestaat
       niet meer. Een opgeheven gebied is geen huidige gemeente, en liever geen
       gebied dan het verkeerde. */
    return omhulsel(STATUS.ONBEKEND, null, {
      ...extra,
      waarom:
        `'${g.naam}' (${g.identificatie}) heeft einddatum ${g.einddatum} en is dus een opgeheven ` +
        'of gewijzigd gebied. Vraag een actuele jaarcode op, of geef historisch: true mee wanneer ' +
        'een historische indeling juist de bedoeling is.',
      verlopen: g,
    });
  }
  return omhulsel(STATUS.GEMETEN, g, {
    ...extra,
    voorbehoud:
      'Dit is de gegeneraliseerde grens van het CBS, bedoeld voor kaartweergave en gebiedsselectie. ' +
      'Zij is geen kadastrale grens en geen uitspraak over eigendom. De indeling verandert bij ' +
      'herindelingen, doorgaans per 1 januari; `jaarcode` en `einddatum` reizen daarom mee.',
  });
}
