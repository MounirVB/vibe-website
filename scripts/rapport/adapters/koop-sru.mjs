/* ============================================================================
   BRONADAPTER — KOOP SRU (officiële publicaties, Staatscourant)
   ----------------------------------------------------------------------------
   Zelfde omhulsel als `bronnen.mjs`:

     { status, waarde, herkomst, bron, bron_url, opgehaald, waarom }

   WAAROM DEZE ADAPTER BESTAAT. De ACM heeft geen open-datakanaal: gemeten op
   29 november 2026 gaf `acm.nl/nl/publicaties/open-data` HTTP 404, stond er 0
   datasetrecord op data.overheid.nl onder `organization:autoriteit-consument-
   en-markt`, en is op `acm.nl/nl/copyright` geen hergebruiksverklaring gelezen.
   Scrapen van acm.nl zou technisch werken en is juridisch ongedekt. ACM-
   besluiten worden echter in de Staatscourant gepubliceerd, en die loopt via
   KOOP — CC0, zonder sleutel. Dat is de enige route naar ACM-materiaal waarvan
   het hergebruiksrecht vaststaat.

   DE HOSTVAL. Gebruik `repository.overheid.nl/sru`.
   `repository.officiele-bekendmakingen.nl` resolveert niet.

   DRIE GEMETEN VALLEN DIE IN DEZE CODE STAAN EN NIET IN EEN AFSPRAAK:

     1. EEN ONBEKENDE INDEX GEEFT HTTP 200. Gemeten met
        `dt.verzonnenindex any "energiewet"`: HTTP 200, een
        `<diagnostic>` met "Unsupported index", en GEEN
        `<numberOfRecords>`. Wie alleen `numberOfRecords` leest, krijgt null en
        leest dat als nul besluiten — een POSITIEVE bewering over het register
        terwijl het register de vraag heeft afgewezen. Een diagnose wordt hier
        FOUT, nooit een lege uitkomst.
     2. DE ACM-KENMERK IS GEEN VELD. Gemeten over de 49 energiebesluiten van
        het afgelopen jaar: 34 titels dragen een kenmerk als `ACM/UIT/657322`,
        15 niet. Het kenmerk staat UITSLUITEND in de titeltekst; er is geen
        `dcterms:kenmerk`. `kenmerkUitTitel()` leest hem daar, en geeft null
        wanneer hij er niet staat — nooit de publicatie-id als vervanger.
     3. `&amp;` MOET ALS LAATSTE WORDEN ONTDAAN. Doe je hem eerst, dan wordt
        `&amp;lt;` eerst `&lt;` en daarna `<`, en injecteert de brontekst
        opmakingstekens in een klantdocument.

   WAT DE RESPONS NIET DRAAGT. Gemeten op 49 records (176.288 bytes, ~3,6 kB
   per record): er is GEEN `dcterms:description` en GEEN `dcterms:abstract`.
   De SRU-respons is metadata plus verwijzingen; de besluittekst zelf staat
   achter `gzd:itemUrl` in de manifestaties html, xml, pdf, odt, metadata en
   metadataowms. Poort A2 in `authority/acm-besluiten.mjs` heeft die tekst
   nodig, en moet hem dus apart krijgen — deze adapter levert hem niet en doet
   alsof dat ook niet zo is.
   ========================================================================== */
import { STATUS, HERKOMST } from '../bronnen.mjs';

export { STATUS, HERKOMST };

/* HOORT THUIS IN `RECHTEN` IN bronnen.mjs. Dat bestand is de enige plek waar
   de licentieposities staan, en een module die ze opnieuw opschrijft loopt uit
   de pas. Deze taak mag bronnen.mjs niet aanraken, dus staat de positie hier
   met de opdracht erbij: bij de integratie verhuist `koop_sru` naar RECHTEN en
   verdwijnt deze constante. */
export const RECHTEN_KOOP_SRU = {
  intern: true, klantrapport: true, publiek: true,
  licentie: 'CC0 1.0 — officiële publicaties via het KOOP-repository (in fase 2 vastgesteld als CC0)',
  credit: 'Staatscourant, via KOOP (repository.overheid.nl) — CC0 1.0',
  voorwaarde: 'altijd met het publicatiekenmerk en de publicatiedatum erbij, en met een directe link naar de publicatie',
};

export const SRU = 'https://repository.overheid.nl/sru';
export const ACM_CREATOR = 'Autoriteit Consument en Markt';

/* DE GEMETEN ENERGIETERMEN. Deze tien woorden leveren samen 977 van de 5.207
   ACM-publicaties (29 november 2026). Ze staan hier en niet bij de aanroeper,
   omdat het getal 977 alleen betekenis heeft bij DEZE lijst.

   De lijst is op drie manieren gevalideerd voordat hij werd gebruikt:
     · `dt.title any "zzzqxgeenwoordzzz"` geeft 0 — de index filtert echt;
     · `dt.verzonnenindex` geeft een diagnose, geen stille 5.207;
     · `lektricitei` en `energi` geven 0 — de index matcht WOORDEN, geen
       deelstrings en geen voorvoegsels. Een term moet dus voluit in de titel
       staan, en een meervoud is een eigen term (`netbeheerder` naast
       `netbeheerders`). */
export const ACM_ENERGIETERMEN = Object.freeze([
  'energiewet', 'elektriciteitswet', 'gaswet', 'warmtewet',
  'elektriciteit', 'elektriciteitsnet',
  'netbeheerder', 'netbeheerders',
  'transportcapaciteit', 'congestiemanagement',
]);

const UA = 'vibe-report-engine/0.1 (fase 1 lokaal; read-only)';
const TIMEOUT_MS = Number(process.env.RAPPORT_TIMEOUT_MS || 15000);

/* HET INJECTIEPUNT VOOR TESTS, met dezelfde naam en vorm als in bronnen.mjs.
   Een test die van KOOP afhangt is op een slechte dag rood zonder dat er iets
   kapot is, en de hele testsuite van deze adapter draait daarom offline. */
let haalVervanger = null;

/** Alleen voor tests. Geef null mee om het echte netwerk terug te zetten. */
export function _zetHaalVoorTests(fn) {
  haalVervanger = fn;
}

async function haal(url, opties = {}) {
  if (haalVervanger) return haalVervanger(url, opties);
  return haalEcht(url, opties);
}

async function haalEcht(url, { pogingen = 2 } = {}) {
  let laatste = null;
  for (let i = 1; i <= pogingen; i += 1) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), TIMEOUT_MS);
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: ac.signal });
      const ct = r.headers.get('content-type') || '';
      /* Dezelfde val als in bronnen.mjs, maar omgekeerd: hier is XML het goede
         antwoord en HTML het verdachte. Een proxy of onderhoudspagina
         antwoordt met HTTP 200 én text/html, en dan vindt de ontleder geen
         enkel record — wat als "de Staatscourant kent geen ACM-besluiten over
         energie" in een publicatie zou belanden. Een storing moet als storing
         aankomen. */
      if (r.ok && !/xml/.test(ct)) {
        laatste = `de bron antwoordde met ${ct || 'een onbekend type'} in plaats van XML`;
        continue;
      }
      const body = await r.text();
      if (!r.ok && r.status >= 500 && i < pogingen) {
        laatste = `HTTP ${r.status}`;
        continue;
      }
      return { ok: r.ok, status: r.status, body, ct };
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

/* ------------------------------------------------------------------- XML
   Geen ontledingsbibliotheek: §geen nieuwe afhankelijkheden, en Node 24 heeft
   geen ingebouwde DOMParser. De metadata is vlak en goed gevormd, dus
   patroonwerk volstaat — maar dan wel per record afgebakend, zie `ontleed`. */

/** XML-entiteiten terug naar tekens. `&amp;` ALS LAATSTE, zie kopcommentaar. */
export function ontXml(s) {
  if (s === null || s === undefined) return null;
  return String(s)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

/** De eerste waarde van een element binnen één recordfragment. */
function veld(stuk, naam) {
  const m = stuk.match(new RegExp(`<${naam}(?:\\s[^>]*)?>([\\s\\S]*?)</${naam}>`));
  return m ? ontXml(m[1]) : null;
}

/* GEMETEN VORM, uit een echt antwoord van 29 november 2026. Alleen deze velden
   bestaan; er is niets bij verzonnen:

     dcterms:identifier            stcrt-2026-18961
     dcterms:title                 Besluit van de Autoriteit Consument en Markt…
     dcterms:language              nl
     dcterms:type                  overige overheidsinformatie
     dcterms:creator               Autoriteit Consument en Markt
     dcterms:modified              2026-05-27
     dcterms:available             2026-05-27
     dcterms:date                  2026-05-27
     dcterms:subject               Economie | Markttoezicht
     dcterms:publisher             Ministerie van Binnenlandse Zaken en Koninkrijksrelaties
     c:product-area                officielepublicaties
     c:content-area                officielepublicaties/stcrt/2026
     overheidwetgeving:jaargang    2026
     overheidwetgeving:publicatienummer  18961
     overheidwetgeving:publicatienaam    Staatscourant
     gzd:preferredUrl              https://zoek.officielebekendmakingen.nl/stcrt-2026-18961.html
     gzd:url                       https://repository.overheid.nl/frbr/…/xml/…
     gzd:itemUrl manifestation=…   html | xml | pdf | odt | metadata | metadataowms */

/** Het ACM-kenmerk uit een titel. `null` wanneer de titel er geen draagt. */
export function kenmerkUitTitel(titel) {
  if (!titel) return null;
  /* Twee gemeten vormen: `ACM/UIT/657322` en `ACM/DE/2017/205439`. De tweede
     draagt een jaartal als extra segment. Een kenmerk zonder cijferstaart is
     geen kenmerk. */
  const m = String(titel).match(/\bACM\/[A-Z]{2,6}\/(?:\d{4}\/)?\d{4,8}\b/);
  return m ? m[0] : null;
}

/**
 * Ontleedt een SRU-antwoord naar records.
 *
 * Per `<sru:record>` AFGEBAKEND en niet met losse lijsten per veldnaam. Dat is
 * geen netheid: wie `findall(title)` naast `findall(date)` zet en ze aan
 * elkaar rijgt, schuift alles één op zodra één record een veld mist — en
 * gemeten mist 15 van de 49 recente records het kenmerk. Dan staat er een
 * juiste datum bij een verkeerd besluit.
 *
 * @returns {{totaal: number|null, volgende: number|null, diagnose: string|null, records: object[]}}
 */
export function ontleed(xml) {
  const tekst = String(xml || '');
  const diag = tekst.match(/<(?:[a-zA-Z0-9]+:)?message>([\s\S]*?)<\/(?:[a-zA-Z0-9]+:)?message>/);
  const details = tekst.match(/<(?:[a-zA-Z0-9]+:)?details>([\s\S]*?)<\/(?:[a-zA-Z0-9]+:)?details>/);
  const n = tekst.match(/<(?:[a-zA-Z0-9]+:)?numberOfRecords>(\d+)</);
  const volg = tekst.match(/<(?:[a-zA-Z0-9]+:)?nextRecordPosition>(\d+)</);

  const stukken = tekst.split(/<(?:[a-zA-Z0-9]+:)?record>/).slice(1);
  const records = stukken.map((stuk) => {
    const titel = veld(stuk, 'dcterms:title');
    const html = stuk.match(/<gzd:itemUrl\s+manifestation="html">([\s\S]*?)<\/gzd:itemUrl>/);
    return {
      publicatie_id: veld(stuk, 'dcterms:identifier'),
      titel,
      /* HET KENMERK IS AFGELEID uit de titel, niet gelezen uit een veld. Het
         onderscheid telt: poort A1 mag een afgeleid kenmerk gebruiken, maar
         mag het niet VERZINNEN wanneer het er niet staat. */
      kenmerk: kenmerkUitTitel(titel),
      creator: veld(stuk, 'dcterms:creator'),
      datum: veld(stuk, 'dcterms:date'),
      gewijzigd: veld(stuk, 'dcterms:modified'),
      beschikbaar: veld(stuk, 'dcterms:available'),
      onderwerp: veld(stuk, 'dcterms:subject'),
      type: veld(stuk, 'dcterms:type'),
      taal: veld(stuk, 'dcterms:language'),
      publicatienaam: veld(stuk, 'overheidwetgeving:publicatienaam'),
      publicatienummer: veld(stuk, 'overheidwetgeving:publicatienummer'),
      jaargang: veld(stuk, 'overheidwetgeving:jaargang'),
      product_area: veld(stuk, 'c:product-area'),
      /* De link die in een publicatie hoort: de leesbare pagina bij de
         officiële bekendmaking, niet de FRBR-XML uit het repository. */
      link: veld(stuk, 'gzd:preferredUrl'),
      link_xml: veld(stuk, 'gzd:url'),
      link_html: html ? ontXml(html[1]) : null,
    };
  });

  return {
    totaal: n ? Number(n[1]) : null,
    volgende: volg ? Number(volg[1]) : null,
    diagnose: diag ? [ontXml(diag[1]), details ? `(${ontXml(details[1])})` : ''].filter(Boolean).join(' ') : null,
    records,
  };
}

/* ------------------------------------------------------------------- CQL
   Expliciete weigering in plaats van stille vertaling. Een aanhalingsteken in
   een zoekterm breekt de CQL-expressie, en een gebroken expressie geeft bij
   deze bron HTTP 200 met een diagnose. Dan is de uitkomst geen fout maar een
   lege lijst, en een lege lijst leest als "er is niets besloten". */
const TERM_OK = /^[a-z0-9][a-z0-9-]*$/;
const ISO_DATUM = /^\d{4}-\d{2}-\d{2}$/;

/** `true` wanneer de string een echte kalenderdatum in ISO-vorm is. */
export function isIsoDatum(s) {
  if (!ISO_DATUM.test(String(s || ''))) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/**
 * Bouwt de CQL-vraag. Geëxporteerd omdat de tests hem toetsen zonder netwerk:
 * de vraag IS het gegeven dat bepaalt welk getal eruit komt.
 */
export function bouwQuery({
  productArea = 'officielepublicaties',
  creator = ACM_CREATOR,
  titelWoorden = [],
  vanaf = null,
  tot = null,
  datumIndex = 'dt.date',
} = {}) {
  if (/["\\]/.test(String(creator))) throw new Error(`creator met een aanhalingsteken is geen geldige CQL: ${creator}`);
  if (!TERM_OK.test(String(productArea))) throw new Error(`product-area is geen enkelvoudige term: ${productArea}`);
  /* Gemeten: alleen dt.date, dt.modified en dt.available filteren op datum, en
     ze gaven op de energieset alle drie 49. Een vierde naam wordt door de bron
     met "Unsupported index" afgewezen — maar mét HTTP 200, dus die fout mag
     niet pas daar blijken. */
  if (!['dt.date', 'dt.modified', 'dt.available'].includes(datumIndex)) {
    throw new Error(`geen gemeten datumindex: ${datumIndex}`);
  }
  for (const w of titelWoorden) {
    if (!TERM_OK.test(String(w))) throw new Error(`geen geldige zoekterm: ${w}`);
  }
  for (const [naam, d] of [['vanaf', vanaf], ['tot', tot]]) {
    if (d !== null && d !== undefined && !isIsoDatum(d)) throw new Error(`${naam} is geen ISO-datum: ${d}`);
  }

  const delen = [`c.product-area==${productArea}`, `dt.creator=="${creator}"`];
  /* `any` is een OF over de woorden. Gecontroleerd: `energiewet` 26 en
     `gaswet` 152 leveren samen 167 en niet 178 — de bron telt de overlap van
     11 één keer, dus dit is echt een vereniging en geen optelsom. */
  if (titelWoorden.length) delen.push(`dt.title any "${titelWoorden.join(' ')}"`);
  if (vanaf) delen.push(`${datumIndex}>=${vanaf}`);
  if (tot) delen.push(`${datumIndex}<=${tot}`);
  return delen.join(' AND ');
}

/**
 * Zoekt publicaties bij KOOP SRU.
 *
 * `maximum: 0` vraagt alleen de telling — dat is de goedkoopste meting en de
 * manier waarop de 977 is vastgesteld. Een plafond is niet gevonden: gemeten
 * gaf `maximumRecords=1000` alle 977 records in één antwoord (3,5 MB), en
 * `startRecord=101` gaf recordPosition 101 en 102, dus bladeren werkt ook.
 */
export async function zoekBesluiten(opties = {}) {
  const { maximum = 25, startRecord = 1 } = opties;
  let query;
  try {
    query = bouwQuery(opties);
  } catch (e) {
    /* Een onbruikbare vraag is geen storing bij de bron en geen lege uitkomst.
       GEWEIGERD zou "wij mogen dit niet" betekenen; dit is FOUT bij ons. */
    return omhulsel(STATUS.FOUT, null, {
      bron: 'KOOP SRU (officiële publicaties)',
      waarom: `de zoekvraag is niet gebouwd: ${e.message}`,
      herkomst: HERKOMST.VASTGESTELD_FEIT,
    });
  }

  const url = `${SRU}?operation=searchRetrieve&version=2.0`
    + `&maximumRecords=${Number(maximum)}&startRecord=${Number(startRecord)}`
    + `&query=${encodeURIComponent(query)}`;

  const r = await haal(url);
  if (!r.ok) {
    return omhulsel(STATUS.FOUT, null, {
      bron: 'KOOP SRU (officiële publicaties)', bron_url: url,
      waarom: `de bron gaf ${r.status || r.fout}`,
      herkomst: HERKOMST.VASTGESTELD_FEIT,
    });
  }

  const uit = ontleed(r.body);

  /* VAL 1 UIT HET KOPCOMMENTAAR. Een diagnose komt met HTTP 200 binnen. Hij
     gaat vóór de rest, want bij een afgewezen index is `records` leeg én is
     `totaal` null, en dat tweetal is niet te onderscheiden van een eerlijke
     lege uitkomst. */
  if (uit.diagnose) {
    return omhulsel(STATUS.FOUT, null, {
      bron: 'KOOP SRU (officiële publicaties)', bron_url: url,
      waarom: `de bron wees de vraag af: ${uit.diagnose}`,
      herkomst: HERKOMST.VASTGESTELD_FEIT, query,
    });
  }
  if (uit.totaal === null) {
    return omhulsel(STATUS.FOUT, null, {
      bron: 'KOOP SRU (officiële publicaties)', bron_url: url,
      waarom: 'het antwoord draagt geen numberOfRecords; de vorm is niet die van een SRU-antwoord',
      herkomst: HERKOMST.VASTGESTELD_FEIT, query,
    });
  }

  /* Nul treffers is hier een ECHTE lege uitkomst, met de reden erbij: de vraag
     is gesteld en beantwoord. Dat is iets anders dan de twee gevallen
     hierboven, waar de vraag nooit is beantwoord. */
  if (uit.totaal === 0) {
    return omhulsel(STATUS.ONBEKEND, null, {
      bron: 'KOOP SRU (officiële publicaties)', bron_url: url,
      waarom: 'de Staatscourant bevat geen publicaties die aan deze vraag voldoen',
      herkomst: HERKOMST.VASTGESTELD_FEIT, query,
      mag: RECHTEN_KOOP_SRU,
    });
  }

  return omhulsel(STATUS.GEMETEN, {
    totaal: uit.totaal,
    teruggegeven: uit.records.length,
    volgende: uit.volgende,
    records: uit.records,
    /* HOEVEEL VAN DE TERUGGEGEVEN RECORDS EEN KENMERK DRAGEN. Geen sierveld:
       poort A1 valt hierop, en de verhouding hoort bij de meting te staan in
       plaats van pas bij de afkeuring te blijken. Gemeten over de 49 recente
       energiebesluiten: 34 van 49. */
    met_kenmerk: uit.records.filter((x) => x.kenmerk).length,
  }, {
    bron: 'KOOP SRU (officiële publicaties, Staatscourant)', bron_url: url,
    herkomst: HERKOMST.VASTGESTELD_FEIT, query,
    mag: RECHTEN_KOOP_SRU,
    voorbehoud:
      'De SRU-respons draagt metadata en verwijzingen, geen besluittekst. Een uitspraak over wat '
      + 'een besluit inhoudt vraagt de tekst zelf, via de html- of xml-manifestatie.',
  });
}

/**
 * De energiemeting als aanroepbare vraag.
 *
 * `vanaf`/`tot` leeg laten telt het hele bestand; dat is de aanroep waarmee
 * 977 is vastgesteld.
 */
export async function zoekAcmEnergie({ vanaf = null, tot = null, maximum = 25, startRecord = 1 } = {}) {
  return zoekBesluiten({
    creator: ACM_CREATOR,
    titelWoorden: ACM_ENERGIETERMEN,
    vanaf, tot, maximum, startRecord,
  });
}

/* ------------------------------------------------------------- DE METING
   Vastgelegd omdat de getallen anders bij elke aanroeper opnieuw worden
   geschat. Alles hieronder is in de nacht van 29 op 30 november 2026 van de
   bron gelezen; niets is afgerond of bijgeschat. Wie dit herhaalt, zal andere
   getallen vinden zodra de ACM publiceert — vandaar `gemeten_op`. */
export const ENERGIEMETING = Object.freeze({
  gemeten_op: '2026-11-30',
  acm_totaal: 5207,
  energie_totaal: 977,
  energie_aandeel: '18,8 %',
  laatste_12_maanden: 49,
  laatste_12_maanden_vanaf: '2025-11-01',
  met_acm_kenmerk_in_titel: 34,
  zonder_acm_kenmerk_in_titel: 15,
  titelwoord_ontheffing: 370,
  titelwoord_mededeling: 510,
  titelwoord_besluit: 373,
  termen: ACM_ENERGIETERMEN,
  /* De brede variant, mét de losse woorden `energie`, `gas`, `warmte`,
     `tarievencode`, `netcode` en `codebesluit`, gaf 1.071. Niet gekozen: `gas`
     alleen gaf 218 treffers en dat woord staat ook in titels over
     gasaansluitplicht van huishoudens, buiten het zakelijke netdomein. Het
     verschil van 94 records is de prijs van een smallere, uitlegbare lijst. */
  brede_variant: 1071,
});
