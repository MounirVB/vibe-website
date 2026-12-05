#!/usr/bin/env node
/* ============================================================================
   VIBE ENERGY — LEZER VOOR HISTORISCHE PRESTATIE-EXPORTS (SEARCH CONSOLE + GA4)
   ----------------------------------------------------------------------------
     node scripts/seo/analytics/prestatie-export.mjs <export.csv> [meer.csv ...]

     --totaal <n>   het GEZAGHEBBENDE totaal voor deze export, overgenomen uit
                    het overzicht van de interface waar hij uit komt
     --json         de volledige uitkomst als JSON
     --help         de herkende profielen en kolomnamen

   WAAROM DIT BESTAAT, EN WAAROM HET NIET DE BESTAANDE IMPORTER IS

   `scripts/seo/gsc-import.mjs` leest de INDEXERINGSexport: de lijst
   niet-gevonden URL's. Hij kent ook een profiel `prestaties`, en dat profiel
   blijft daar staan — het schrijft naar `gsc_inventaris` in
   `data/seo/historische-urls.json` en dat is een URL-inventaris, geen
   verkeersreeks.

   Deze lezer doet iets anders: hij koppelt een LANDINGSPAGINA uit een
   prestatie-export aan de rapportage-aanvragen in de opslag. Daarvoor is GA4
   nodig naast Search Console, en GA4-kolomnamen horen niet in de
   indexeringsimporter — zie de toelichting bij `normaliseerKop` daar.

   WAT ER WEL IS HERGEBRUIKT, en dat is alles wat met lezen te maken heeft:
   `leesCsv()` (RFC 4180), `kiesScheiding()`, `geheelGetal()`, `kommaGetal()`,
   `normaliseerUrl()`, `normaliseerKop()` en `GSC_AFKAPGRENS` komen letterlijk
   uit `../gsc-import.mjs`. Er staat hier geen tweede CSV-ontleder en geen
   tweede URL-normalisatie.

   HEADERGESTUURD EN WEIGEREND BIJ TWIJFEL — dezelfde regel als daar

   Herkent deze lezer de kopregel niet, dan WEIGERT hij en drukt hij de
   gevonden kopregel letterlijk af. Raden is hier erger dan weigeren: een
   verkeerd gelezen kolom levert verkeerscijfers onder de verkeerde pagina, en
   daar wordt vervolgens besloten waar het publicatiebudget naartoe gaat.

   DE KOLOMNAMEN ZIJN SINDS 5 DECEMBER 2026 GEDEELTELIJK GEMETEN

   Deze kop zei tot die dag dat ALLE namen INFERRED waren en dat niemand in dit
   project een echte export had gezien. Dat tweede is niet meer waar: met de
   sleutel die al in de bestaande infrastructuur staat is een ECHTE Search
   Console-export opgehaald (333 pagina's, 821 zoekvragen, HTTP 200) en door
   deze lezer gelezen. Welke namen daarmee GEMETEN zijn en welke INFERRED
   blijven, staat per veld in `KOLOMHERKOMST` — met de scherpe grens die daar
   hoort: de API is niet de interface, dus de Nederlandse kopregels van een
   handmatig gedownloade CSV blijven INFERRED.

   ELKE TELLING IS EEN ONDERGRENS, TENZIJ ER EEN GEZAGHEBBEND TOTAAL IS

   Overgenomen uit `gsc-import.mjs`, en hier om twee REDENEN die apart gemeten
   zijn:

     1. DE RIJGRENS. De indexeringsexport kapt op `GSC_AFKAPGRENS` (1.000) af.
        Voor het tabblad Prestaties is diezelfde grens INFERRED en niet
        gemeten; voor een GA4-export is in deze sessie GEEN grens gemeten, en
        daarom staat `GA4_AFKAPGRENS` op null MET die reden, niet op een
        geschat getal.
     2. DE NULDREMPEL. `intelligence/docs/R2-GSC-TOEGANG.md` §6 stelt vast:
        "De GSC-export bevat alleen rijen met ≥ 1 vertoning." Een pagina die
        NIET in de export staat, heeft dus geen nul vertoningen — van die
        pagina is NIETS gemeten. Daarom draagt een ontbrekende pagina in de
        samenvoeging ONTBREEKT en nooit 0.
   ============================================================================ */
import { readFileSync, existsSync } from 'node:fs';
import { basename, resolve, dirname } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

import {
  leesCsv, kiesScheiding, geheelGetal, kommaGetal, normaliseerUrl, normaliseerKop,
  GSC_AFKAPGRENS, HOOFDHOST,
} from '../gsc-import.mjs';
/* HET BESTAANDE INTENTIEVOCABULAIRE, en niet een tweede. Zie de toelichting bij
   het uitvoerpad voor het tabblad Zoekopdrachten, verderop in dit bestand. */
import { INTENTIES } from '../../rapport/intentie.mjs';

export { GSC_AFKAPGRENS, HOOFDHOST };

/* DE RIJGRENS VAN EEN GA4-EXPORT IS NIET GEMETEN, en daarom staat hier null en
   geen getal. Een geschatte grens zou in het rapport als een gemeten grens
   worden gelezen, en dan zou `afgekapt: false` kunnen opduiken op grond van
   een vergelijking met een verzonnen plafond. Met null is er precies één
   gevolg: een GA4-export is ALTIJD afgekapt tenzij de eigenaar een
   gezaghebbend totaal meegeeft dat gelijk is aan het aantal rijen. */
export const GA4_AFKAPGRENS = null;
export const GA4_AFKAPGRENS_REDEN =
  'de rijgrens van een GA4-export is in deze sessie niet gemeten; daarom is een GA4-export '
  + 'altijd ONDERGRENS tenzij er een gezaghebbend totaal (--totaal) bij is dat gelijk is aan '
  + 'het aantal ingelezen rijen';

/* ============================================================== KOLOMNAMEN ===
   INFERRED, niet gemeten. Elke naam hieronder is een naam die wij HERKENNEN.
   Staat de echte naam er niet bij, dan weigert deze lezer met de gevonden
   kopregel erbij — dan is deze lijst te smal en moet hij worden aangevuld met
   de ECHTE naam, niet omzeild.
   ========================================================================== */
export const KOLOMNAMEN = Object.freeze({
  /* De pagina. Search Console noemt dit op het tabblad Pagina's "Bovenste
     pagina's"; GA4 noemt het "Bestemmingspagina" of "Landingspagina". */
  pagina: [
    'url', 'urls', "url's", 'volledige url', 'page', 'pages', 'pagina', "pagina's",
    "bovenste pagina's", 'bovenste paginas', 'top pages', "belangrijkste pagina's",
    "meest voorkomende pagina's", 'adres', 'address',
    'landingspagina', 'landing page', 'bestemmingspagina',
    'landing page + query string', 'landingspagina + queryreeks',
    'landingspagina + zoekreeks', 'paginapad', 'page path',
    'paginapad en queryreeks', 'page path and query string',
    'paginapad + queryreeks', 'page path + query string',
    'paginapad en schermklasse', 'page path and screen class',
  ],
  /* Search Console-maten. */
  klikken: ['clicks', 'klikken', 'aantal klikken', 'totaal aantal klikken', 'total clicks'],
  vertoningen: [
    'impressions', 'vertoningen', 'weergaven in de zoekresultaten', 'aantal vertoningen',
    'totaal aantal vertoningen', 'total impressions',
  ],
  ctr: [
    'ctr', 'klikfrequentie', 'doorklikratio', 'click through rate', 'clickthrough rate',
    'gemiddelde ctr', 'average ctr', 'gem. ctr',
  ],
  positie: ['position', 'positie', 'average position', 'gemiddelde positie', 'gem. positie'],
  /* GA4-maten. */
  sessies: ['sessions', 'sessies', 'aantal sessies', 'sessies totaal'],
  gebruikers: [
    'users', 'gebruikers', 'totaal aantal gebruikers', 'total users',
    'actieve gebruikers', 'active users', 'nieuwe gebruikers', 'new users',
  ],
  weergaven: [
    'views', 'weergaven', 'paginaweergaven', 'page views', 'pageviews',
    'screen page views', 'weergaven van pagina of scherm',
  ],
  betrokken_sessies: ['engaged sessions', 'sessies met betrokkenheid', 'betrokken sessies'],
  conversies: [
    'conversions', 'conversies', 'key events', 'belangrijke gebeurtenissen',
    'aantal belangrijke gebeurtenissen', 'key event count',
  ],
  gebeurtenissen: ['event count', 'gebeurtenissen', 'aantal gebeurtenissen', 'events'],
  /* De kanaalgroep. Onmisbaar om ORGANISCH verkeer van de rest te scheiden —
     §54 vraagt naar organische acquisitie, niet naar alle sessies. */
  kanaal: [
    'session default channel group', 'session default channel grouping',
    'standaardkanaalgroepering van sessie', 'sessiekanaalgroepering',
    'standaard kanaalgroepering', 'default channel group', 'default channel grouping',
    'kanaalgroepering', 'channel group',
  ],
  /* De periode, als de export hem per rij draagt. */
  datum: ['date', 'datum', 'dag', 'day', 'maand', 'month', 'week'],
  /* Een zoekterm. Een prestatie-export op het tabblad ZOEKOPDRACHTEN draagt
     deze kolom en GEEN pagina — dat is een eigen profiel, want een zoekterm
     koppelt niet aan een landingspagina en mag er dus ook niet aan worden
     gekoppeld. */
  zoekterm: ['query', 'queries', 'zoekopdracht', 'zoekopdrachten', 'zoekterm', 'zoektermen', 'search query'],
});

/* ========================================================== DE HERKOMST ===
   WELKE VAN DIE NAMEN IS GEMETEN, EN WELKE IS NOG INFERRED
   ----------------------------------------------------------------------------
   Tot 5 december 2026 stond boven `KOLOMNAMEN` één regel voor alle namen:
   INFERRED. Dat was waar en het werd op die dag voor een deel ONWAAR, en een
   lijst die zijn eigen stand te laag houdt, is net zo onbetrouwbaar als een
   lijst die hem te hoog houdt.

   WAT ER IS GEMETEN. Met de sleutel die al in de bestaande infrastructuur
   staat (INTEL_GCS_SLEUTEL op vibe-intel-worker) is op 5 december 2026 een
   ECHTE export opgehaald uit `sc-domain:vibeenergy.nl` over 2026-11-05 t/m
   2026-12-02: 333 pagina's en 821 zoekvragen, HTTP 200. De veldnamen zijn met
   `Object.keys()` van het antwoord afgelezen en niet gegokt, en de export is
   daarna door `leesPrestatieExport()` zelf gehaald: profiel
   `gsc-prestaties-paginas`, alle vijf kolommen toegewezen. Zie
   `gsc-api.mjs` en `data/seo/analytics/gsc-meting.json`.

   WAT ER NIET IS GEMETEN, EN DAAROM INFERRED BLIJFT. De API is niet de
   interface. Een CSV die iemand in Search Console of GA4 aanklikt, draagt een
   kopregel in de taal van die interface, en die kopregel heeft in dit project
   nog niemand gezien. Alle Nederlandse namen en alle lange Engelse varianten
   hierboven blijven dus INFERRED. Ze worden niet geschrapt — ze dekken de
   interface-kant — maar ze dragen geen gemeten stempel.

   DRIETALLIG, EN DAT IS DE REDEN DAT `herkomstVanKolom()` null KAN GEVEN: een
   naam die in `KOLOMNAMEN` helemaal niet staat, is niet INFERRED (dat zou
   betekenen dat iemand hem heeft afgeleid) maar ONGEMETEN. Deze lezer weigert
   zo'n kopregel; dat is precies het gedrag dat hoort bij 'niets weten'.
   ========================================================================== */
export const KOLOMHERKOMST = Object.freeze({
  gemeten_op: '2026-12-05',
  hoe:
    'POST {basis}/sites/sc-domain:vibeenergy.nl/searchAnalytics/query over 2026-11-05 t/m '
    + '2026-12-02 met de bestaande INTEL_GCS_SLEUTEL; de veldnamen zijn met Object.keys() van het '
    + 'antwoord afgelezen, en de daaruit geschreven CSV is door leesPrestatieExport() gelezen '
    + '(profiel gsc-prestaties-paginas, vijf kolommen toegewezen)',
  bewijs: 'data/seo/analytics/gsc-meting.json · scripts/seo/analytics/gsc-api.mjs',
  /* DE NAMEN DIE DE ECHTE API GEEFT, per logisch veld. Dimensienamen (page,
     query, date) zijn gemeten doordat de vraag met die dimensie HTTP 200 gaf;
     maatnamen (clicks, impressions, ctr, position) doordat zij letterlijk als
     sleutel in de rijen stonden. */
  gemeten_api: Object.freeze({
    pagina: Object.freeze(['page']),
    klikken: Object.freeze(['clicks']),
    vertoningen: Object.freeze(['impressions']),
    ctr: Object.freeze(['ctr']),
    positie: Object.freeze(['position']),
    zoekterm: Object.freeze(['query']),
    datum: Object.freeze(['date']),
  }),
  niet_gemeten: Object.freeze({
    interface_kopregel:
      'de kopregel van een CSV die iemand in de Search Console- of GA4-interface downloadt is NIET '
      + 'gemeten. De API geeft veldnamen, geen kopregel. Alle Nederlandse namen en de lange Engelse '
      + 'varianten in KOLOMNAMEN blijven daarom INFERRED.',
    ga4:
      'geen enkele GA4-naam is gemeten. Dezelfde sleutel levert voor analytics.readonly wel een '
      + 'token (HTTP 200), maar accountSummaries geeft HTTP 403 omdat analyticsadmin.googleapis.com '
      + 'in GCP-project 982954656950 uit staat. Zie scripts/seo/analytics/ga4.mjs.',
  }),
});

export const HERKOMST = Object.freeze({ GEMETEN: 'GEMETEN', INFERRED: 'INFERRED' });

/**
 * De herkomst van één kolomnaam. DRIETALLIG:
 *   'GEMETEN'   de echte API gaf deze naam, met datum en wijze in KOLOMHERKOMST
 *   'INFERRED'  de naam staat in KOLOMNAMEN maar is niet tegen een bron gemeten
 *   null        de naam staat nergens; er is niets over bekend
 */
export function herkomstVanKolom(veld, naam) {
  const n = normaliseerKop(naam);
  if (!n) return null;
  const gemeten = KOLOMHERKOMST.gemeten_api[veld];
  if (gemeten?.includes(n)) return HERKOMST.GEMETEN;
  if (KOLOMNAMEN[veld]?.includes(n)) return HERKOMST.INFERRED;
  return null;
}

/** Per logisch veld: hoeveel namen gemeten zijn en hoeveel nog INFERRED. */
export function herkomstOverzicht() {
  const rijen = Object.entries(KOLOMNAMEN).map(([veld, namen]) => {
    const gemeten = namen.filter((n) => herkomstVanKolom(veld, n) === HERKOMST.GEMETEN);
    return {
      veld,
      namen: namen.length,
      gemeten: gemeten.length,
      gemeten_namen: gemeten,
      inferred: namen.length - gemeten.length,
    };
  });
  return {
    gemeten_op: KOLOMHERKOMST.gemeten_op,
    hoe: KOLOMHERKOMST.hoe,
    velden: rijen,
    /* GEEN AANTAL ALS EIS. Dit getal staat in de uitvoer en nergens als
       drempel: zodra een echte interface-export opduikt, hoort het te stijgen
       zonder dat er een toets omvalt. */
    velden_met_een_gemeten_naam: rijen.filter((r) => r.gemeten > 0).length,
  };
}

/* ====================================================== DE KANAALKLASSE ===
   §54 vraagt naar ORGANISCHE acquisitie, niet naar alle sessies. De kanaalkolom
   werd hier per rij gelezen en daarna weggegooid: `voegExportsSamen()` droeg het
   veld niet over en de dubbeltelling binnen één export telde rijen op ZONDER
   naar kanaal te kijken. Gevolg, en dat is de val die deze code dicht: een
   GA4-export met een kanaaldimensie leverde betaald, direct en referral
   OPGETELD onder een kop die "organisch bezoek" belooft.

   DRIE KLASSEN EN NIET TWEE. Een kanaalnaam die wij niet kennen, mag NOOIT
   stilzwijgend bij organisch of bij niet-organisch belanden: dat is precies de
   vorm waarin een afwezige waarde als waarde gaat lezen. Zij wordt ONBEKEND, en
   een maat waar een onbekende klasse aan meedoet, draagt in de samenvoeging
   ONTBREEKT met die reden.

   DE NAMEN ZIJN INFERRED, net als de kolomnamen hierboven: niemand in dit
   project heeft een echte GA4-export gezien. Staat de echte naam er niet bij,
   dan is de uitkomst ONBEKEND — en dat is zichtbaar, niet stil.

   SEARCH CONSOLE HEEFT GEEN KANAALKOLOM, EN DAT IS GEEN ONBEKEND. Search
   Console rapporteert uitsluitend verkeer uit Google Zoeken; een pagina-export
   van dat tabblad is per constructie organisch. Dat is geen aanname over de
   data maar over de BRON, en daarom hangt het aan `profiel.bron` en niet aan
   een cel.

   GA4 ZONDER KANAALKOLOM IS WEL ONBEKEND. Een GA4-export zonder kanaaldimensie
   draagt alle kanalen door elkaar, en er is niets in het bestand dat zegt
   welke. Hier stond de verleiding om dat als organisch te lezen; dat zou de
   hele poort zinloos maken.
   ========================================================================== */
export const KANAALKLASSE = Object.freeze({
  ORGANISCH: 'ORGANISCH',
  NIET_ORGANISCH: 'NIET_ORGANISCH',
  ONBEKEND: 'ONBEKEND',
});

/** INFERRED — de standaardkanaalgroepen van GA4 die ORGANISCH zoekverkeer zijn. */
export const ORGANISCHE_KANAALNAMEN = Object.freeze([
  'organic search', 'organisch zoeken', 'organische zoekresultaten',
  'organisch zoekverkeer', 'organic', 'organisch',
]);

/** INFERRED — de standaardkanaalgroepen van GA4 die uitdrukkelijk NIET organisch zijn. */
export const NIET_ORGANISCHE_KANAALNAMEN = Object.freeze([
  'direct', 'rechtstreeks',
  'paid search', 'betaald zoeken', 'betaalde zoekresultaten',
  'paid social', 'betaalde sociale media',
  'paid video', 'paid shopping', 'paid other', 'betaald overig',
  'display', 'cross-network', 'netwerkoverschrijdend',
  'referral', 'verwijzing', 'verwijzingen',
  'email', 'e-mail', 'affiliates', 'affiliate',
  'organic social', 'organische sociale media', 'social', 'sociale media',
  'organic video', 'organische video', 'video',
  'organic shopping', 'organisch shoppen', 'shopping',
  'audio', 'sms', 'mobile push notifications', 'push-meldingen',
  'unassigned', 'niet toegewezen',
]);

/* ORGANIC SOCIAL EN ORGANIC VIDEO STAAN BIJ NIET-ORGANISCH, en dat is een
   bewuste keuze die hier hoort te staan omdat zij tegen hun eigen naam in gaat.
   §54 gaat over ACQUISITIE UIT ZOEKEN — het hele dossier meet zoekvragen,
   posities en vertoningen. Een bezoeker uit een onbetaalde LinkedIn-post is
   geen zoekresultaat en hoort niet in een kolom naast vertoningen in Search
   Console. Wie die wél wil meetellen, splitst deze lijst in twee lijsten; hij
   verschuift geen naam in stilte. */

/**
 * De klasse van één exportrij.
 *
 * @param {string|null} ruw   de celwaarde van de kanaalkolom, of null
 * @param {object} opties
 * @param {boolean} opties.heeftKanaalkolom  draagt de export een kanaalkolom?
 * @param {string|null} opties.bron          SEARCH_CONSOLE of GA4
 */
export function kanaalklasse(ruw, { heeftKanaalkolom = false, bron = null } = {}) {
  if (!heeftKanaalkolom) {
    if (bron === 'SEARCH_CONSOLE') {
      return {
        klasse: KANAALKLASSE.ORGANISCH,
        waarom: 'Search Console rapporteert uitsluitend verkeer uit Google Zoeken; een pagina-export '
          + 'van dat tabblad is per constructie organisch zoekverkeer',
        naam: null,
      };
    }
    return {
      klasse: KANAALKLASSE.ONBEKEND,
      waarom: 'deze export draagt geen kanaalkolom, dus er is niets in het bestand dat zegt uit welk '
        + 'kanaal dit verkeer komt. Exporteer de kanaalgroepering mee om organisch te kunnen scheiden.',
      naam: null,
    };
  }
  const n = String(ruw ?? '').trim().toLowerCase();
  if (!n) {
    return {
      klasse: KANAALKLASSE.ONBEKEND,
      waarom: 'de kanaalkolom bestaat maar deze rij laat hem leeg',
      naam: null,
    };
  }
  if (ORGANISCHE_KANAALNAMEN.includes(n)) {
    return { klasse: KANAALKLASSE.ORGANISCH, waarom: null, naam: String(ruw).trim() };
  }
  if (NIET_ORGANISCHE_KANAALNAMEN.includes(n)) {
    return { klasse: KANAALKLASSE.NIET_ORGANISCH, waarom: null, naam: String(ruw).trim() };
  }
  return {
    klasse: KANAALKLASSE.ONBEKEND,
    waarom: `de kanaalnaam "${String(ruw).trim()}" staat in geen van de twee herkende lijsten. Er `
      + 'wordt niet geraden: vul ORGANISCHE_KANAALNAMEN of NIET_ORGANISCHE_KANAALNAMEN aan met de '
      + 'ECHTE naam uit uw interface.',
    naam: String(ruw).trim(),
  };
}

/* ================================================================ PROFIELEN ===
   De volgorde is betekenisvol, net als in `gsc-import.mjs`: het profiel dat
   NIET bruikbaar is staat vooraan, zodat een export die alleen zoektermen
   draagt niet als een pagina-export wordt gelezen. Een kolomnaam als
   "Pagina's" komt in beide interfaces voor en betekent niet overal hetzelfde.
   ========================================================================== */
export const PROFIELEN = Object.freeze([
  {
    naam: 'gsc-prestaties-zoekopdrachten',
    bron: 'SEARCH_CONSOLE',
    omschrijving: "Prestaties, tabblad Zoekopdrachten: zoektermen met klikken en vertoningen, ZONDER pagina.",
    bruikbaar: false,
    nodig: ['zoekterm'],
    verboden: ['pagina'],
    weigering:
      'Dit is het tabblad Zoekopdrachten. Het draagt zoektermen en geen landingspagina, dus er is '
      + 'geen pagina om een aanvraag aan te koppelen. Search Console geeft die koppeling ook niet: '
      + 'een zoekterm en een pagina staan in twee aparte tabbladen en de kruistabel zit niet in de '
      + "export. Gebruik het tabblad Pagina's voor de attributie; deze export is bruikbaar voor "
      + 'zoekintentie en NIET voor pagina-attributie. Het uitvoerpad voor zoekintentie is '
      + 'leesZoekintentie() in dit bestand, of op de opdrachtregel --zoekintentie.',
    /* DIE LAATSTE ZIN IS GEEN SIERAAD. Deze weigering noemde een uitvoerpad voor
       zoekintentie terwijl er geen functie bestond die zo'n export voor
       zoekintentie las — een belofte zonder pad. Verwijdert iemand
       leesZoekintentie(), dan hoort deze verwijzing mee te verdwijnen; de
       eigen toets houdt dat vast. */
    uitvoerpad: 'leesZoekintentie',
  },
  {
    naam: 'gsc-prestaties-paginas',
    bron: 'SEARCH_CONSOLE',
    omschrijving: "Prestaties, tabblad Pagina's: pagina met klikken, vertoningen, CTR en positie.",
    bruikbaar: true,
    nodig: ['pagina', 'vertoningen'],
    /* GEEN EXTRA EIS BOVEN pagina + vertoningen, en dat is bijgesteld na een
       eigen proef. De eerste versie eiste daarnaast minstens een van klikken,
       CTR of positie. Gevolg: een export uit het tabblad Pagina's waarin de
       eigenaar alleen vertoningen had aangevinkt, werd geweigerd als ONBEKENDE
       KOPREGEL — en dat is een onware reden, want de kopregel was volkomen
       herkenbaar.

       DE VEILIGHEID ZIT NIET IN DEZE EIS MAAR IN TWEE ANDERE SLOTEN:
       `normaliseerUrl()` weigert elke cel die geen URL of pad is, en de derde
       slotcontrole weigert de hele export zodra de paginakolom meer onleesbare
       dan leesbare waarden levert. Een overzichtsblad met tellingen in de
       kolom "Pagina's" loopt daarop vast met een reden die de lezer naar de
       juiste handeling stuurt. */
    minstens_een_van: [],
    verboden: ['sessies', 'gebruikers', 'weergaven'],
    afkapgrens: GSC_AFKAPGRENS,
    afkapgrens_herkomst: 'INFERRED — overgenomen uit GSC_AFKAPGRENS in scripts/seo/gsc-import.mjs',
  },
  {
    naam: 'ga4-landingspaginas',
    bron: 'GA4',
    omschrijving: 'GA4, bestemmings-/landingspagina met sessies, gebruikers of weergaven.',
    bruikbaar: true,
    nodig: ['pagina'],
    minstens_een_van: ['sessies', 'gebruikers', 'weergaven', 'betrokken_sessies', 'conversies', 'gebeurtenissen'],
    verboden: ['vertoningen'],
    afkapgrens: GA4_AFKAPGRENS,
    afkapgrens_herkomst: GA4_AFKAPGRENS_REDEN,
  },
]);

/** Welke logische velden zitten in deze kopregel, en in welke kolom? */
export function duidKopregel(kopcellen) {
  const kolomVan = {};
  kopcellen.forEach((cel, i) => {
    const n = normaliseerKop(cel);
    if (!n) return;
    for (const [veld, namen] of Object.entries(KOLOMNAMEN)) {
      if (namen.includes(n) && kolomVan[veld] === undefined) kolomVan[veld] = i;
    }
  });
  return kolomVan;
}

export function kiesProfiel(kolomVan) {
  for (const p of PROFIELEN) {
    const heeftNodig = p.nodig.every((v) => kolomVan[v] !== undefined);
    const heeftEen = !p.minstens_een_van?.length || p.minstens_een_van.some((v) => kolomVan[v] !== undefined);
    const geenVerbodene = (p.verboden || []).every((v) => kolomVan[v] === undefined);
    if (heeftNodig && heeftEen && geenVerbodene) return p;
  }
  return null;
}

/* ======================================================= DE AANLOOPREGELS ===
   Een GA4-CSV begint met commentaarregels die met `#` beginnen: de
   rapportnaam, de periode, de property. Dit is INFERRED gedrag — in deze
   sessie is geen echte GA4-export gelezen — maar het overslaan ervan kan NOOIT
   een stil verkeerde inlezing opleveren: er wordt daarna nog steeds een
   HERKENDE kopregel geëist, en zonder die kopregel weigert deze lezer.

   De overgeslagen regels worden WEL bewaard en teruggegeven, want ze dragen de
   periode van de export en dat is precies wat een lezer moet weten voordat hij
   een getal gebruikt.
   ========================================================================== */
export function splitsAanloop(rijen) {
  const aanloop = [];
  let i = 0;
  while (i < rijen.length) {
    const eerste = String(rijen[i][0] ?? '').trim();
    const leeg = rijen[i].every((c) => String(c ?? '').trim() === '');
    if (!eerste.startsWith('#') && !leeg) break;
    aanloop.push(rijen[i].join(' ').trim());
    i += 1;
  }
  return { aanloop, rest: rijen.slice(i) };
}

/* ============================================= RIJEN DIE GEEN PAGINA ZIJN ===
   Een export sluit vaak af met een totaalrij, en GA4 schrijft `(not set)` of
   `(other)` waar een dimensie ontbreekt. Die rijen zijn GEEN fout en ook geen
   pagina: zij worden apart geteld met hun letterlijke waarde erbij, zodat de
   derde slotcontrole ("meer onleesbare dan leesbare waarden") niet afgaat op
   iets wat we herkennen.

   INFERRED, en het staat hier als een KORTE lijst met opzet: alles wat niet in
   deze lijst staat en geen URL of pad is, wordt GEWEIGERD en niet stilgezwegen.
   ========================================================================== */
export const BEKENDE_NIET_PAGINAS = Object.freeze([
  'totaal', 'totals', 'total', 'totalen', 'eindtotaal', 'grand total',
  '(not set)', '(niet ingesteld)', '(other)', '(overig)', '(overige)',
]);

const isBekendeNietPagina = (ruw) => BEKENDE_NIET_PAGINAS.includes(
  String(ruw ?? '').trim().replace(/^["']|["']$/g, '').toLowerCase(),
);

/* ============================================================== DE MATEN ===
   De maten die OPTELBAAR zijn. Zij staan hier, BOVEN de lezer, omdat zowel de
   dubbeltelling binnen één export als de samenvoeging over meerdere exports
   deze lijst nodig heeft. Hier stond de lijst twee keer — één keer als
   `MATEN` en één keer als een letterlijke array in de dubbeltelling — en twee
   lijsten die hetzelfde moeten zijn, lopen op een dag uit elkaar.

   CTR EN POSITIE STAAN ER NIET IN: die zijn niet optelbaar en ook niet te
   gemiddelden zonder een positiesom. Zie de toelichting in de dubbeltelling. */
export const MATEN = Object.freeze([
  'klikken', 'vertoningen', 'sessies', 'gebruikers', 'weergaven',
  'betrokken_sessies', 'conversies', 'gebeurtenissen',
]);

/** Een lege matenrij: elke maat op null, want null betekent NIET GEMETEN. */
export function legeMaten() {
  return Object.fromEntries(MATEN.map((m) => [m, null]));
}

/**
 * Telt de maten van `rij` bij `doel` op. `null` blijft null zolang geen enkele
 * rij een getal leverde — dat onderscheid is het hele punt van deze lezer: een
 * kolom die er niet staat mag nergens als 0 verschijnen.
 */
export function telMatenOp(doel, rij) {
  for (const m of MATEN) {
    if (rij[m] === null || rij[m] === undefined) continue;
    doel[m] = (doel[m] ?? 0) + rij[m];
  }
  return doel;
}

/* ==================================================== DE EXPORT INLEZEN === */
/* ===================================================== HET BESTAND OPENEN ===
   ÉÉN plek waar een CSV van schijf komt, en niet twee. Deze stappen — bestaat
   het bestand, is het een ZIP, een BOM eraf, het scheidingsteken meten, de
   aanloopregels afsplitsen — gelden letterlijk gelijk voor de pagina-export en
   voor de zoektermexport. Toen `leesZoekintentie()` erbij kwam, stonden ze
   twee keer uitgeschreven, en §7 is daar duidelijk over: een tweede
   implementatie naast een bestaande wordt de zwakste, want zij erft geen
   verbetering.

   DE BOM GAAT ER OP BYTENIVEAU AF EN NIET MET EEN TEKEN IN EEN REGEX. Hier
   stond `.replace(/^<U+FEFF>/, '')` met dat teken LETTERLIJK in de reguliere
   expressie. Zo'n teken is in elke editor onzichtbaar en maakt het bestand voor
   sommige gereedschappen binair; een bytecontrole over de gewijzigde bestanden
   was de enige manier om hem te zien. De drie bytes EF BB BF zijn te lezen en
   doen exact hetzelfde.
   ========================================================================== */
export const BOM = Object.freeze([0xef, 0xbb, 0xbf]);

export function openCsv(pad, { zipHint }) {
  if (!existsSync(pad)) {
    return { ok: false, bestand: pad, weigering: `het bestand bestaat niet: ${pad}` };
  }
  let ruw = readFileSync(pad);

  /* EEN ZIP IS GEEN CSV, en de prestatie-export van Search Console is er een.
     Dezelfde weigering als in `gsc-import.mjs`, want het is dezelfde val. */
  if (ruw.length >= 2 && ruw[0] === 0x50 && ruw[1] === 0x4b) {
    return {
      ok: false,
      bestand: pad,
      weigering:
        'Dit is een ZIP-bestand. De Prestaties-export van Search Console is een ZIP met meerdere '
        + `CSV's erin. Pak hem uit en geef het bestand mee dat ${zipHint}.`,
    };
  }

  if (ruw.length >= 3 && BOM.every((b, i) => ruw[i] === b)) ruw = ruw.subarray(3);
  const tekst = ruw.toString('utf8');
  if (!tekst.trim()) return { ok: false, bestand: pad, weigering: 'het bestand is leeg' };

  /* Het scheidingsteken wordt gemeten op de eerste regel die GEEN aanloopregel
     is. Een GA4-aanloopregel als "# Start date: 20260101" bevat geen komma en
     zou de meting naar het verkeerde teken trekken. */
  const regels = tekst.split('\n');
  const eersteEcht = regels.find((r) => r.trim() !== '' && !r.trim().startsWith('#')) ?? regels[0];
  const { scheiding } = kiesScheiding(eersteEcht);

  const alleRijen = leesCsv(tekst, scheiding);
  if (!alleRijen.length) return { ok: false, bestand: pad, weigering: 'geen leesbare rijen gevonden' };

  const { aanloop, rest } = splitsAanloop(alleRijen);
  if (!rest.length) {
    return {
      ok: false,
      bestand: pad,
      aanloop,
      weigering: `het bestand bevat alleen aanloopregels (${aanloop.length}) en geen kopregel`,
    };
  }
  return { ok: true, bestand: pad, scheiding, aanloop, rest };
}

/**
 * Leest één prestatie-export.
 *
 * @param {string} pad        het CSV-bestand
 * @param {object} [opties]
 * @param {number|null} [opties.totaal]  het gezaghebbende totaal, als de
 *        eigenaar dat uit het overzicht van de interface heeft meegenomen
 * @returns {object} `{ok:true, ...}` of `{ok:false, weigering, kopregel}`
 */
export function leesPrestatieExport(pad, { totaal = null } = {}) {
  const geopend = openCsv(pad, { zipHint: "de pagina's bevat (meestal Pages.csv of Pagina's.csv)" });
  if (!geopend.ok) return geopend;
  const { scheiding, aanloop, rest } = geopend;

  const kopcellen = rest[0];
  const kolomVan = duidKopregel(kopcellen);
  const profiel = kiesProfiel(kolomVan);
  const kopregel = kopcellen.join(scheiding === '\t' ? ' | ' : scheiding);

  if (!profiel) {
    return {
      ok: false,
      bestand: pad,
      kopregel,
      aanloop,
      onbekende_kop: true,
      weigering:
        'de kopregel is niet herkend; er wordt niet geraden. Hieronder staat wat er stond en wat '
        + 'deze lezer wel herkent',
      herkende_profielen: PROFIELEN.map((p) => ({ naam: p.naam, bron: p.bron, omschrijving: p.omschrijving, bruikbaar: p.bruikbaar })),
      herkende_kolomnamen: KOLOMNAMEN,
    };
  }
  if (!profiel.bruikbaar) {
    return {
      ok: false, bestand: pad, profiel: profiel.naam, bron: profiel.bron, kopregel, aanloop,
      weigering: profiel.weigering,
    };
  }

  const paginas = [];
  const geweigerd = [];
  const overgeslagen = [];
  const gezien = new Map();
  const heeftKanaalkolom = kolomVan.kanaal !== undefined;

  for (let i = 1; i < rest.length; i += 1) {
    const r = rest[i];
    const cel = (veld) => (kolomVan[veld] === undefined ? null : (r[kolomVan[veld]] ?? null));
    const paginaRuw = cel('pagina');

    if (isBekendeNietPagina(paginaRuw)) {
      overgeslagen.push({ regel: i + 1, waarde: String(paginaRuw).trim(), waarom: 'herkende niet-paginarij (totaalrij of lege dimensie)' });
      continue;
    }

    const n = normaliseerUrl(paginaRuw);
    if (!n.ok) {
      geweigerd.push({ regel: i + 1, bestand: basename(pad), ruw: paginaRuw, fout: n.fout });
      continue;
    }

    /* `null` BETEKENT NIET IN DE EXPORT, nooit 0. Een kolom die er niet staat
       levert null; een kolom die er staat met een lege cel levert ook null,
       want `geheelGetal('')` geeft null. Dat onderscheid is het hele punt van
       deze lezer: een GA4-export zonder vertoningenkolom mag nergens als
       "0 vertoningen" verschijnen. */
    const maat = (veld, lezer) => (kolomVan[veld] === undefined ? null : lezer(cel(veld)));

    const rij = {
      url: n.url,
      sleutel: n.sleutel,
      pad: n.pad,
      query: n.query,
      ruwe_url: n.ruwe_url,
      buiten_hoofdhost: n.buiten_hoofdhost,
      had_afsluitende_streep: n.had_afsluitende_streep,
      had_html_extensie: n.had_html_extensie,
      klikken: maat('klikken', geheelGetal),
      vertoningen: maat('vertoningen', geheelGetal),
      ctr: maat('ctr', kommaGetal),
      positie: maat('positie', kommaGetal),
      sessies: maat('sessies', geheelGetal),
      gebruikers: maat('gebruikers', geheelGetal),
      weergaven: maat('weergaven', geheelGetal),
      betrokken_sessies: maat('betrokken_sessies', geheelGetal),
      conversies: maat('conversies', geheelGetal),
      gebeurtenissen: maat('gebeurtenissen', geheelGetal),
      kanaal: heeftKanaalkolom ? (String(cel('kanaal') ?? '').trim() || null) : null,
      datum: kolomVan.datum === undefined ? null : (String(cel('datum') ?? '').trim() || null),
      bronbestand: basename(pad),
      bronprofiel: profiel.naam,
      bronsysteem: profiel.bron,
    };
    const kk = kanaalklasse(rij.kanaal, { heeftKanaalkolom, bron: profiel.bron });
    rij.kanaalklasse = kk.klasse;
    rij.kanaalklasse_waarom = kk.waarom;

    /* Dubbele pagina's binnen één export zijn geen fout maar wel een feit:
       zij maken het verschil tussen "500 rijen" en "500 verschillende
       pagina's". Een export met een datumkolom heeft per definitie dubbele
       pagina's — dan worden de MATEN opgeteld en niet weggegooid, want anders
       verdwijnt het verkeer van alle dagen op één na.

       EN SINDS DEZE RONDE OOK PER KANAALKLASSE. Het totaal blijft wat het was:
       alle rijen van deze pagina opgeteld. Daarnaast houdt `per_kanaalklasse`
       dezelfde maten APART per klasse, zodat de samenvoeging organisch verkeer
       kan rapporteren zonder betaald, direct en referral erbij op te tellen.
       Hier werd het kanaal per rij gelezen en daarna weggegooid; het totaal
       stond dan onder een kop die organisch bezoek belooft. */
    let doel = gezien.get(n.url);
    if (!doel) {
      doel = {
        ...rij, rij_aantal: 0, per_kanaalklasse: {}, kanaalnamen: [], kanaalklasse_redenen: [],
      };
      /* De maten van de eerste rij worden NIET als beginwaarde overgenomen maar
         op null gezet en daarna opgeteld, precies zoals elke volgende rij. Twee
         paden naar hetzelfde getal is één pad te veel. */
      Object.assign(doel, legeMaten());
      /* DE RIJVELDEN DIE OP PAGINANIVEAU EEN HALVE WAARHEID ZOUDEN ZIJN. `kanaal`
         en `kanaalklasse` van de EERSTE rij op de hele pagina zetten, zou van
         een pagina met drie kanalen zeggen dat zij één kanaal heeft. Wat er wel
         staat is `kanaalnamen` (alle namen) en `per_kanaalklasse` (de maten per
         klasse). Datum idem: één datum op een pagina met 30 dagrijen leest als
         de periode van de hele rij. */
      delete doel.kanaal;
      delete doel.kanaalklasse;
      delete doel.kanaalklasse_waarom;
      delete doel.datum;
      gezien.set(n.url, doel);
      paginas.push(n.url);
    }
    doel.rij_aantal += 1;
    telMatenOp(doel, rij);
    if (!doel.per_kanaalklasse[kk.klasse]) doel.per_kanaalklasse[kk.klasse] = { rij_aantal: 0, ...legeMaten() };
    doel.per_kanaalklasse[kk.klasse].rij_aantal += 1;
    telMatenOp(doel.per_kanaalklasse[kk.klasse], rij);
    if (kk.naam && !doel.kanaalnamen.includes(kk.naam)) doel.kanaalnamen.push(kk.naam);
    if (kk.waarom && !doel.kanaalklasse_redenen.includes(kk.waarom)) doel.kanaalklasse_redenen.push(kk.waarom);

    /* CTR en positie worden NIET opgeteld en ook niet gemiddeld. Een
       gemiddelde van gemiddelden is fout zodra de dagen verschillende
       vertoningsaantallen hebben — dezelfde les die
       `intelligence/docs/R2-GSC-TOEGANG.md` §6 vastlegt bij positie_som.
       Bij meer dan één rij per pagina gaan ze daarom op null met een
       markering erbij. */
    if (doel.rij_aantal > 1) {
      doel.ctr = null;
      doel.positie = null;
      doel.ctr_positie_weggelaten =
        'deze pagina staat in meer dan één rij (bijvoorbeeld per dag of per kanaal). Een gemiddelde '
        + 'van gemiddelden is fout zodra de rijen verschillende vertoningsaantallen hebben, en de '
        + 'export draagt geen positiesom. CTR en positie zijn daarom weggelaten in plaats van '
        + 'verkeerd berekend.';
    }
  }

  const rijen = [...gezien.values()].sort((a, b) => a.url.localeCompare(b.url));

  /* DERDE SLOT — dezelfde regel als in `gsc-import.mjs`: de uitkomst moet zelf
     kloppen, niet alleen de kopregel. Leverde de kolom die wij voor de
     paginakolom hielden meer onleesbare dan leesbare waarden, dan hielden wij
     hem voor het verkeerde ding. Een halve reeks ziet er in een rapport uit
     als een volledige. */
  if (!rijen.length || geweigerd.length > rijen.length) {
    return {
      ok: false,
      bestand: pad,
      profiel: profiel.naam,
      bron: profiel.bron,
      kopregel,
      aanloop,
      weigering:
        `de kolom "${kopcellen[kolomVan.pagina]}" is als paginakolom gelezen, maar leverde `
        + `${rijen.length} leesbare en ${geweigerd.length} onleesbare waarden op`
        + `${geweigerd.length ? ` (eerste: ${geweigerd[0].fout})` : ''}. Dat is geen paginakolom.`,
    };
  }

  /* AFGEKAPT IS DE STANDAARD, en hij gaat alleen uit als er een gezaghebbend
     totaal is meegegeven dat GELIJK is aan het aantal pagina's, EN geen enkele
     pagina de afkapgrens van dit profiel raakt. Voor GA4 is die grens null;
     dan hangt het alleen aan het totaal. */
  const grens = profiel.afkapgrens;
  const raaktGrens = grens !== null && rijen.length >= grens;
  const afgekapt = raaktGrens || totaal === null || rijen.length !== totaal;
  const dekking = totaal ? Math.round((rijen.length / totaal) * 1000) / 10 : null;

  return {
    ok: true,
    bestand: pad,
    bestandsnaam: basename(pad),
    profiel: profiel.naam,
    bron: profiel.bron,
    scheiding: scheiding === '\t' ? 'tab' : scheiding,
    kopregel,
    aanloop,
    gevonden_kolommen: Object.fromEntries(
      Object.entries(kolomVan).map(([k, v]) => [k, kopcellen[v]]),
    ),
    rijen_in_bestand: rest.length - 1,
    aantal_paginas: rijen.length,
    rijen,
    overgeslagen,
    geweigerd,
    afgekapt,
    telling_label: afgekapt ? 'ONDERGRENS' : 'VOLLEDIG',
    afkapgrens: grens,
    afkapgrens_herkomst: profiel.afkapgrens_herkomst,
    gezaghebbend_totaal: totaal,
    dekking_procent: dekking,
    reden_label: afgekapt
      ? [
        raaktGrens
          ? `Het aantal pagina's (${rijen.length}) raakt de afkapgrens ${grens} van profiel ${profiel.naam}, dus er zijn pagina's die niet in deze export staan.`
          : null,
        totaal === null
          ? 'Er is geen gezaghebbend totaal meegegeven (--totaal), dus is niet vast te stellen hoe groot het deel is dat ontbreekt.'
          : (rijen.length !== totaal
            ? `Gezaghebbend totaal ${totaal}, ingelezen ${rijen.length}.`
            : null),
        grens === null ? `${GA4_AFKAPGRENS_REDEN.charAt(0).toUpperCase()}${GA4_AFKAPGRENS_REDEN.slice(1)}.` : null,
        'Elke telling uit deze export is daarom een ONDERGRENS.',
      ].filter(Boolean).join(' ')
      : `Het aantal pagina's (${rijen.length}) is gelijk aan het gezaghebbende totaal (${totaal})`
        + `${grens === null ? '' : ` en raakt de afkapgrens ${grens} niet`}. Deze export is volledig voor de meegegeven periode.`,
  };
}

/* =========================================================== DE SAMENVATTING ===
   Meerdere exports samen, met per pagina de hoogste gemeten waarde per maat.
   NIET de som: twee exports over dezelfde periode zouden dan dubbel tellen, en
   twee exports over verschillende periodes zijn niet op te tellen zonder dat
   de periode per rij bekend is. Het maximum is de veilige ondergrens, en dat
   is precies wat het label al zegt.

   EN DE KANAALKLASSE REIST MEE. Hier hield deze functie alleen MATEN, ctr,
   positie, bronnen en bronbestanden over; `kanaal` werd per rij gelezen en viel
   hier van tafel. Daarmee was ORGANISCH verkeer niet meer van betaald te
   scheiden, terwijl de kop van de samenvoeging dat wel belooft. `per_kanaalklasse`
   krijgt per klasse dezelfde maximum-regel als het totaal, want dezelfde reden
   geldt daar: twee exports zijn niet op te tellen.
   ========================================================================== */
export function voegExportsSamen(uitkomsten) {
  const bruikbaar = uitkomsten.filter((u) => u.ok);
  const perUrl = new Map();
  /* `Math.max` met null aan één kant: null betekent NIET GEMETEN en wordt
     daarom overgenomen zodra er één getal is, en blijft null zolang er geen
     getal is. `Math.max(null, 3)` zou 3 geven en `Math.max(null, -1)` zou 0
     geven — vandaar de expliciete null-tak en niet de rekenkundige. */
  const hoogste = (a, b) => (b === null || b === undefined ? a : (a === null ? b : Math.max(a, b)));
  for (const u of bruikbaar) {
    for (const r of u.rijen) {
      const bestaand = perUrl.get(r.url) || {
        url: r.url, pad: r.pad, bronnen: [], bronbestanden: [],
        ...legeMaten(),
        ctr: null, positie: null,
        per_kanaalklasse: {}, kanaalnamen: [], kanaalklasse_redenen: [],
      };
      for (const m of MATEN) bestaand[m] = hoogste(bestaand[m], r[m]);
      if (r.ctr !== null && bestaand.ctr === null) bestaand.ctr = r.ctr;
      if (r.positie !== null && bestaand.positie === null) bestaand.positie = r.positie;
      if (!bestaand.bronnen.includes(r.bronsysteem)) bestaand.bronnen.push(r.bronsysteem);
      if (!bestaand.bronbestanden.includes(r.bronbestand)) bestaand.bronbestanden.push(r.bronbestand);
      for (const [klasse, maten] of Object.entries(r.per_kanaalklasse || {})) {
        if (!bestaand.per_kanaalklasse[klasse]) bestaand.per_kanaalklasse[klasse] = legeMaten();
        for (const m of MATEN) {
          bestaand.per_kanaalklasse[klasse][m] = hoogste(bestaand.per_kanaalklasse[klasse][m], maten[m]);
        }
      }
      for (const naam of r.kanaalnamen || []) if (!bestaand.kanaalnamen.includes(naam)) bestaand.kanaalnamen.push(naam);
      for (const w of r.kanaalklasse_redenen || []) if (!bestaand.kanaalklasse_redenen.includes(w)) bestaand.kanaalklasse_redenen.push(w);
      perUrl.set(r.url, bestaand);
    }
  }
  return {
    exports: uitkomsten.map((u) => ({
      bestand: u.bestandsnaam || basename(u.bestand || '?'),
      ok: u.ok,
      profiel: u.profiel || null,
      bron: u.bron || null,
      aantal_paginas: u.aantal_paginas ?? 0,
      afgekapt: u.afgekapt ?? null,
      telling_label: u.telling_label || null,
      weigering: u.weigering || null,
    })),
    /* AFGEKAPT ALS ER ÉÉN AFGEKAPT IS. Een reeks waarvan één deel is afgekapt,
       is als geheel afgekapt; het tegendeel aannemen zou de ondergrens als
       totaal laten lezen. */
    afgekapt: bruikbaar.length === 0 ? true : bruikbaar.some((u) => u.afgekapt),
    telling_label: bruikbaar.length && !bruikbaar.some((u) => u.afgekapt) ? 'VOLLEDIG' : 'ONDERGRENS',
    aantal_paginas: perUrl.size,
    paginas: [...perUrl.values()].sort((a, b) => a.url.localeCompare(b.url)),
  };
}

/* ============================================================================
   HET UITVOERPAD VOOR HET TABBLAD ZOEKOPDRACHTEN — §54 "ZOEKINTENTIE"
   ----------------------------------------------------------------------------
   DE GEMETEN BEVINDING DIE DIT BESTANDSDEEL REPAREERT. Het profiel
   `gsc-prestaties-zoekopdrachten` werd hierboven HERKEND en met `bruikbaar:
   false` geweigerd, en de weigeringstekst zei zelf: "deze export is bruikbaar
   voor zoekintentie en NIET voor pagina-attributie". Er was daarna GEEN functie
   die zo'n export voor zoekintentie las. Een weigering die naar een uitvoerpad
   verwijst dat niet bestaat, is een belofte en geen pad.

   TWEE ASSEN, EN ZE RAKEN ELKAAR NIET. Search Console zet zoektermen en
   pagina's in twee aparte tabbladen en de kruistabel zit NIET in de export. Een
   zoekterm is dus niet aan een landingspagina te koppelen, en deze lezer doet
   dat ook niet: hij levert een intentieprofiel en geen attributie. Wie die twee
   zou samenvoegen, zou een koppeling verzinnen die de bron niet geeft.

   DE INTENTIESLEUTELS KOMEN UIT `scripts/rapport/intentie.mjs`. Dat is het
   bestaande vocabulaire van tien intenties waarmee de rapportagelaag al werkt
   en waarmee `aanvraag.intentie` wordt gevuld. Een tweede vocabulaire naast dat
   register zou de twee op een dag uit elkaar laten lopen — en §7 verbiedt dat
   met zoveel woorden. De SIGNAALWOORDEN staan in
   `data/seo/zoekintentie-signalen.json` en niet hier: een woordenlijst in code
   wordt niet aangevuld door wie een export in handen heeft.

   EEN ONBEKENDE TERM IS GEEN INTENTIE, EN EEN MEERDUIDIGE OOK NIET. Beide
   blijven buiten de intentietelling en hun aandeel staat in de dekking. Zonder
   die dekking leest een telling over een derde van de termen als een telling
   over alles.
   ========================================================================== */
export const SIGNALENPAD = resolve(
  dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'data', 'seo', 'zoekintentie-signalen.json',
);

export const ZOEKTERMSTAND = Object.freeze({
  TOEGEWEZEN: 'TOEGEWEZEN',
  MEERDUIDIG: 'MEERDUIDIG',
  ONGECLASSIFICEERD: 'ONGECLASSIFICEERD',
});

/**
 * Leest het signaalregister en WEIGERT elke sleutel die niet in INTENTIES
 * bestaat. Zonder die controle zou een typefout in het register een intentie
 * opleveren die de rapportagelaag niet kent, en dan telt deze lezer naar een
 * sleutel waar nooit een rapportage op volgt.
 */
export function leesSignaalregister(pad = SIGNALENPAD) {
  if (!existsSync(pad)) {
    return { ok: false, waarom: `het signaalregister ontbreekt: ${basename(pad)}`, signalen: new Map() };
  }
  let doc;
  try { doc = JSON.parse(readFileSync(pad, 'utf8')); } catch (e) {
    return { ok: false, waarom: `het signaalregister is niet te lezen: ${e.message}`, signalen: new Map() };
  }
  const ruw = doc?.signalen;
  if (!ruw || typeof ruw !== 'object') {
    return { ok: false, waarom: 'het signaalregister draagt geen object `signalen`', signalen: new Map() };
  }
  const onbekend = Object.keys(ruw).filter((k) => !Object.prototype.hasOwnProperty.call(INTENTIES, k));
  if (onbekend.length) {
    return {
      ok: false,
      waarom:
        `het signaalregister noemt ${onbekend.length} intentiesleutel(s) die niet in INTENTIES van `
        + `scripts/rapport/intentie.mjs bestaan: ${onbekend.join(', ')}. Er wordt geen tweede `
        + 'intentievocabulaire aangelegd; gebruik een bestaande sleutel of voeg hem daar toe.',
      signalen: new Map(),
    };
  }
  /* De woorden in kleine letters, één keer, hier. De vergelijking gebeurt
     verderop op een genormaliseerde term, dus beide kanten zijn hetzelfde
     bewerkt — anders mist 'VvE' de regel 'vve'. */
  const signalen = new Map(
    Object.entries(ruw).map(([k, lijst]) => [
      k, (Array.isArray(lijst) ? lijst : []).map((w) => String(w).trim().toLowerCase()).filter(Boolean),
    ]),
  );
  return { ok: true, signalen, bestand: basename(pad), aantal_sleutels: signalen.size };
}

/** Een zoekterm genormaliseerd: kleine letters, losse leestekens eruit, één spatie. */
export function normaliseerZoekterm(ruw) {
  return String(ruw ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * De intentie achter één zoekterm.
 *
 * @returns {{stand:string, intentie:string|null, kandidaten:string[], treffers:string[], waarom:string|null}}
 */
export function classificeerZoekterm(ruw, signalen) {
  const term = normaliseerZoekterm(ruw);
  if (!term) {
    return {
      stand: ZOEKTERMSTAND.ONGECLASSIFICEERD, intentie: null, kandidaten: [], treffers: [],
      waarom: 'de zoektermcel is leeg',
    };
  }
  const kandidaten = [];
  const treffers = [];
  for (const [sleutel, woorden] of signalen) {
    const raak = woorden.filter((w) => term.includes(w));
    if (!raak.length) continue;
    kandidaten.push(sleutel);
    for (const w of raak) if (!treffers.includes(w)) treffers.push(w);
  }
  if (!kandidaten.length) {
    return {
      stand: ZOEKTERMSTAND.ONGECLASSIFICEERD, intentie: null, kandidaten: [], treffers: [],
      waarom:
        `"${term}" draagt geen enkel signaalwoord uit data/seo/zoekintentie-signalen.json. Er wordt `
        + 'niet geraden: vul het register aan met de ECHTE term als deze vaak voorkomt.',
    };
  }
  if (kandidaten.length > 1) {
    return {
      stand: ZOEKTERMSTAND.MEERDUIDIG, intentie: null, kandidaten, treffers,
      waarom:
        `"${term}" draagt signaalwoorden van ${kandidaten.length} intenties (${kandidaten.join(', ')}; `
        + `woorden: ${treffers.join(', ')}). Een van de twee kiezen zou een voorkeur verzinnen die de `
        + 'zoekterm niet uitdrukt.',
    };
  }
  return {
    stand: ZOEKTERMSTAND.TOEGEWEZEN, intentie: kandidaten[0], kandidaten, treffers, waarom: null,
  };
}

/**
 * Leest een prestatie-export van het tabblad ZOEKOPDRACHTEN en levert een
 * intentieprofiel. Weigert elke andere export met de reden erbij — ook een
 * bruikbare pagina-export, want die draagt geen zoekterm.
 *
 * @param {string} pad
 * @param {object} [opties]
 * @param {number|null} [opties.totaal]      gezaghebbend totaal uit de interface
 * @param {string} [opties.signalenpad]      het signaalregister
 */
export function leesZoekintentie(pad, { totaal = null, signalenpad = SIGNALENPAD } = {}) {
  const register = leesSignaalregister(signalenpad);
  if (!register.ok) return { ok: false, bestand: pad, weigering: register.waarom };

  const geopend = openCsv(pad, { zipHint: 'de zoekopdrachten bevat (meestal Queries.csv of Zoekopdrachten.csv)' });
  if (!geopend.ok) return geopend;
  const { scheiding, aanloop, rest } = geopend;

  const kopcellen = rest[0];
  const kolomVan = duidKopregel(kopcellen);
  const kopregel = kopcellen.join(scheiding === '\t' ? ' | ' : scheiding);

  /* DE EIS IS OMGEKEERD AAN DIE VAN DE PAGINA-LEZER: een zoektermkolom MOET er
     zijn en een paginakolom mag er NIET zijn. Dat is dezelfde grens als het
     profiel `gsc-prestaties-zoekopdrachten` hierboven trekt, en hij staat hier
     niet nóg een keer uitgeschreven maar wordt uit dat profiel gelezen. */
  const profiel = PROFIELEN.find((p) => p.naam === 'gsc-prestaties-zoekopdrachten');
  const heeftNodig = profiel.nodig.every((v) => kolomVan[v] !== undefined);
  const geenVerbodene = profiel.verboden.every((v) => kolomVan[v] === undefined);
  if (!heeftNodig || !geenVerbodene) {
    return {
      ok: false,
      bestand: pad,
      kopregel,
      aanloop,
      weigering:
        'dit is geen export van het tabblad Zoekopdrachten. Deze lezer vraagt een zoektermkolom '
        + `(${profiel.nodig.join(', ')}) en verdraagt GEEN paginakolom (${profiel.verboden.join(', ')}); `
        + `gevonden kolommen: ${Object.keys(kolomVan).join(', ') || 'geen herkende'}. Een pagina-export `
        + 'hoort bij leesPrestatieExport(); een zoekterm en een pagina staan in twee aparte tabbladen '
        + 'en de kruistabel zit niet in de export.',
      herkende_kolomnamen: KOLOMNAMEN,
    };
  }

  const gezien = new Map();
  const overgeslagen = [];
  for (let i = 1; i < rest.length; i += 1) {
    const r = rest[i];
    const cel = (veld) => (kolomVan[veld] === undefined ? null : (r[kolomVan[veld]] ?? null));
    const termRuw = cel('zoekterm');
    if (isBekendeNietPagina(termRuw)) {
      overgeslagen.push({ regel: i + 1, waarde: String(termRuw).trim(), waarom: 'herkende niet-termrij (totaalrij of lege dimensie)' });
      continue;
    }
    const term = normaliseerZoekterm(termRuw);
    if (!term) {
      overgeslagen.push({ regel: i + 1, waarde: String(termRuw ?? ''), waarom: 'de zoektermcel is leeg' });
      continue;
    }
    const maat = (veld, lezer) => (kolomVan[veld] === undefined ? null : lezer(cel(veld)));
    const rij = {
      zoekterm: term,
      ruwe_zoekterm: String(termRuw).trim(),
      klikken: maat('klikken', geheelGetal),
      vertoningen: maat('vertoningen', geheelGetal),
      ctr: maat('ctr', kommaGetal),
      positie: maat('positie', kommaGetal),
    };
    const eerder = gezien.get(term);
    if (eerder) {
      eerder.rij_aantal += 1;
      telMatenOp(eerder, rij);
      eerder.ctr = null;
      eerder.positie = null;
      continue;
    }
    const doel = { ...rij, rij_aantal: 0, ...legeMaten() };
    telMatenOp(doel, rij);
    doel.rij_aantal = 1;
    Object.assign(doel, classificeerZoekterm(term, register.signalen));
    gezien.set(term, doel);
  }

  const termen = [...gezien.values()].sort((a, b) => (b.vertoningen ?? 0) - (a.vertoningen ?? 0) || a.zoekterm.localeCompare(b.zoekterm));
  if (!termen.length) {
    return {
      ok: false, bestand: pad, kopregel, aanloop, overgeslagen,
      weigering: `de kolom "${kopcellen[kolomVan.zoekterm]}" is als zoektermkolom gelezen en leverde geen enkele leesbare term op`,
    };
  }

  /* PER INTENTIE EEN TELLING, EN ALLEEN OVER DE TOEGEWEZEN TERMEN. De
     meerduidige en de ongeclassificeerde termen staan APART met hun aandeel;
     hen over de intenties verdelen zou precies de verdeling verzinnen waarvoor
     de term te weinig signaal gaf. */
  const perIntentie = new Map();
  for (const t of termen) {
    if (t.stand !== ZOEKTERMSTAND.TOEGEWEZEN) continue;
    if (!perIntentie.has(t.intentie)) {
      perIntentie.set(t.intentie, {
        intentie: t.intentie,
        label: INTENTIES[t.intentie].label,
        vraag: INTENTIES[t.intentie].vraag,
        termen: 0, voorbeelden: [], ...legeMaten(),
      });
    }
    const g = perIntentie.get(t.intentie);
    g.termen += 1;
    telMatenOp(g, t);
    if (g.voorbeelden.length < 5) g.voorbeelden.push(t.zoekterm);
  }

  const meerduidig = termen.filter((t) => t.stand === ZOEKTERMSTAND.MEERDUIDIG);
  const ongeclassificeerd = termen.filter((t) => t.stand === ZOEKTERMSTAND.ONGECLASSIFICEERD);
  const somVertoningen = (lijst) => lijst.reduce((s, t) => s + (t.vertoningen ?? 0), 0);
  const alleVertoningen = somVertoningen(termen);
  const deel = (n) => (alleVertoningen > 0 ? Math.round((n / alleVertoningen) * 1000) / 10 : null);

  const afgekapt = totaal === null || termen.length !== totaal || termen.length >= GSC_AFKAPGRENS;
  return {
    ok: true,
    bestand: pad,
    bestandsnaam: basename(pad),
    profiel: profiel.naam,
    bron: profiel.bron,
    /* WAT DEZE UITKOMST UITDRUKKELIJK NIET IS. Dit staat in de uitkomst en niet
       alleen in een commentaar, omdat een tabel met zoektermen naast een tabel
       met landingspagina's anders als één keten wordt gelezen. */
    is_geen_pagina_attributie:
      'een zoekterm is in deze export niet aan een landingspagina gekoppeld; Search Console zet die '
      + 'twee in aparte tabbladen en geeft de kruistabel niet. Gebruik leesPrestatieExport() op het '
      + "tabblad Pagina's voor attributie.",
    scheiding: scheiding === '\t' ? 'tab' : scheiding,
    kopregel,
    aanloop,
    signaalregister: { bestand: register.bestand, intentiesleutels: register.aantal_sleutels },
    gevonden_kolommen: Object.fromEntries(Object.entries(kolomVan).map(([k, v]) => [k, kopcellen[v]])),
    rijen_in_bestand: rest.length - 1,
    aantal_termen: termen.length,
    overgeslagen,
    afgekapt,
    telling_label: afgekapt ? 'ONDERGRENS' : 'VOLLEDIG',
    afkapgrens: GSC_AFKAPGRENS,
    afkapgrens_herkomst: 'INFERRED — overgenomen uit GSC_AFKAPGRENS in scripts/seo/gsc-import.mjs',
    gezaghebbend_totaal: totaal,
    dekking: {
      termen_toegewezen: termen.length - meerduidig.length - ongeclassificeerd.length,
      termen_meerduidig: meerduidig.length,
      termen_ongeclassificeerd: ongeclassificeerd.length,
      vertoningen_totaal: alleVertoningen,
      vertoningen_toegewezen_deel: deel(alleVertoningen - somVertoningen(meerduidig) - somVertoningen(ongeclassificeerd)),
      vertoningen_meerduidig_deel: deel(somVertoningen(meerduidig)),
      vertoningen_ongeclassificeerd_deel: deel(somVertoningen(ongeclassificeerd)),
      waarom_apart:
        'meerduidige en ongeclassificeerde termen worden NIET over de intenties verdeeld. Hun '
        + 'aandeel staat hierboven, zodat een intentietelling niet als een telling over alle '
        + 'zoekvraag wordt gelezen.',
    },
    intenties: [...perIntentie.values()].sort((a, b) => (b.vertoningen ?? 0) - (a.vertoningen ?? 0)),
    meerduidig: meerduidig.map((t) => ({ zoekterm: t.zoekterm, kandidaten: t.kandidaten, vertoningen: t.vertoningen, waarom: t.waarom })),
    ongeclassificeerd: ongeclassificeerd.map((t) => ({ zoekterm: t.zoekterm, vertoningen: t.vertoningen })),
    termen,
  };
}

/* ================================================================== CLI === */
function hulp() {
  console.log(`LEZER VOOR HISTORISCHE PRESTATIE-EXPORTS (Search Console + GA4)

  node scripts/seo/analytics/prestatie-export.mjs <export.csv> [meer.csv ...] [opties]

  --totaal <n>      gezaghebbend totaal voor deze export, uit het overzicht van
                    de interface waar hij uit komt
  --zoekintentie    lees de meegegeven bestanden als een export van het tabblad
                    ZOEKOPDRACHTEN en lever een intentieprofiel. Zonder deze
                    vlag wordt zo'n export geweigerd, want zij draagt geen
                    landingspagina en is dus onbruikbaar voor attributie.
  --json            de volledige uitkomst als JSON
  --help            deze tekst

HERKENDE PROFIELEN`);
  for (const p of PROFIELEN) {
    console.log(`\n  ${p.naam}  [${p.bron}]${p.bruikbaar ? '' : '  (herkend maar NIET bruikbaar)'}`);
    console.log(`    ${p.omschrijving}`);
    console.log(`    nodig: ${p.nodig.join(', ')}${p.minstens_een_van?.length ? ` + minstens een van: ${p.minstens_een_van.join(', ')}` : ''}`);
    if (p.verboden?.length) console.log(`    mag niet dragen: ${p.verboden.join(', ')}`);
    if (p.afkapgrens !== undefined) console.log(`    afkapgrens: ${p.afkapgrens === null ? 'NIET GEMETEN' : p.afkapgrens} — ${p.afkapgrens_herkomst}`);
  }
  console.log('\nHERKENDE KOLOMNAMEN — per naam de herkomst');
  console.log(`  GEMETEN op ${KOLOMHERKOMST.gemeten_op}: ${KOLOMHERKOMST.hoe}`);
  console.log(`  bewijs: ${KOLOMHERKOMST.bewijs}`);
  for (const [veld, namen] of Object.entries(KOLOMNAMEN)) {
    const gemerkt = namen.map((n) => (herkomstVanKolom(veld, n) === HERKOMST.GEMETEN ? `${n} [GEMETEN]` : n));
    console.log(`  ${veld.padEnd(18)} ${gemerkt.join(' · ')}`);
  }
  console.log(`\nWAT NIET IS GEMETEN\n  ${KOLOMHERKOMST.niet_gemeten.interface_kopregel}`);
  console.log(`  ${KOLOMHERKOMST.niet_gemeten.ga4}`);
  console.log('\nEen kopregel die hier niet in staat, wordt GEWEIGERD met de gevonden kopregel erbij.');
  console.log('Vul dan KOLOMNAMEN aan met de ECHTE naam; omzeilen mag niet.');
}

/* De uitvoer van het zoekintentieprofiel. Apart van de pagina-uitvoer, want het
   is een ANDERE as: geen landingspagina's, geen attributie, en daarom ook geen
   tabel die eruitziet als de attributietabel. */
function drukZoekintentie(bestanden, { totaal, alsJson }) {
  const uitkomsten = bestanden.map((b) => leesZoekintentie(b, { totaal }));
  if (alsJson) {
    console.log(JSON.stringify({ uitkomsten }, null, 2));
    process.exit(uitkomsten.every((u) => u.ok) ? 0 : 2);
  }
  console.log('='.repeat(78));
  console.log('ZOEKINTENTIE UIT HET TABBLAD ZOEKOPDRACHTEN — GEEN PAGINA-ATTRIBUTIE');
  console.log('='.repeat(78));
  for (const u of uitkomsten) {
    if (!u.ok) {
      console.error(`\nGEWEIGERD  ${basename(u.bestand)}`);
      console.error(`  ${u.weigering}`);
      if (u.kopregel) console.error(`  gevonden kopregel: ${u.kopregel}`);
      continue;
    }
    console.log(`\nINGELEZEN  ${u.bestandsnaam}   [${u.bron}]  profiel ${u.profiel}`);
    console.log(`  signaalregister    ${u.signaalregister.bestand} · ${u.signaalregister.intentiesleutels} intentiesleutel(s)`);
    console.log(`  termen             ${u.aantal_termen} (${u.rijen_in_bestand} rijen) · label ${u.telling_label}`);
    console.log(`  LET OP             ${u.is_geen_pagina_attributie}`);
    const d = u.dekking;
    console.log(`\n  DEKKING  toegewezen ${d.termen_toegewezen} term(en)${d.vertoningen_toegewezen_deel === null ? '' : ` = ${d.vertoningen_toegewezen_deel}% van de vertoningen`}`);
    console.log(`           meerduidig ${d.termen_meerduidig}${d.vertoningen_meerduidig_deel === null ? '' : ` = ${d.vertoningen_meerduidig_deel}%`}`);
    console.log(`           ongeclassificeerd ${d.termen_ongeclassificeerd}${d.vertoningen_ongeclassificeerd_deel === null ? '' : ` = ${d.vertoningen_ongeclassificeerd_deel}%`}`);
    console.log(`           ${d.waarom_apart}`);
    console.log(`\n  ${'intentie'.padEnd(30)}${'termen'.padStart(8)}${'vertoning.'.padStart(12)}${'klikken'.padStart(10)}   voorbeelden`);
    console.log(`  ${'-'.repeat(74)}`);
    for (const i of u.intenties) {
      console.log(
        `  ${i.label.slice(0, 29).padEnd(30)}${String(i.termen).padStart(8)}`
        + `${String(i.vertoningen ?? 'ONTBREEKT').padStart(12)}${String(i.klikken ?? 'ONTBREEKT').padStart(10)}   ${i.voorbeelden.slice(0, 2).join(' · ')}`,
      );
    }
    if (!u.intenties.length) console.log('  GEEN TOEGEWEZEN INTENTIE — geen enkele term droeg een signaalwoord');
    for (const m of u.meerduidig.slice(0, 10)) console.log(`\n  MEERDUIDIG  ${m.zoekterm} -> ${m.kandidaten.join(' | ')}`);
    if (u.ongeclassificeerd.length) {
      console.log(`\n  ONGECLASSIFICEERD (${u.ongeclassificeerd.length}): ${u.ongeclassificeerd.slice(0, 10).map((t) => t.zoekterm).join(' · ')}`);
      console.log('  Doen: vul data/seo/zoekintentie-signalen.json aan met de ECHTE termen hierboven.');
    }
  }
  process.exit(uitkomsten.every((u) => u.ok) ? 0 : 2);
}

function main() {
  const argv = process.argv.slice(2);
  const bestanden = [];
  let totaal = null;
  let alsJson = false;
  let alsZoekintentie = false;
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--help' || a === '-h') { hulp(); process.exit(0); }
    else if (a === '--totaal') totaal = geheelGetal(argv[++i]);
    else if (a === '--json') alsJson = true;
    else if (a === '--zoekintentie') alsZoekintentie = true;
    else if (a.startsWith('--')) { console.error(`onbekende optie: ${a}`); process.exit(2); }
    else bestanden.push(resolve(process.cwd(), a));
  }
  if (!bestanden.length) { hulp(); process.exit(2); }

  if (alsZoekintentie) { drukZoekintentie(bestanden, { totaal, alsJson }); return; }

  const uitkomsten = bestanden.map((b) => leesPrestatieExport(b, { totaal }));
  const samen = voegExportsSamen(uitkomsten);

  if (alsJson) {
    console.log(JSON.stringify({ uitkomsten, samen }, null, 2));
    process.exit(uitkomsten.every((u) => u.ok) ? 0 : 2);
  }

  console.log('='.repeat(78));
  console.log('HISTORISCHE PRESTATIE-EXPORTS');
  console.log('='.repeat(78));

  for (const u of uitkomsten) {
    if (!u.ok) {
      console.error(`\nGEWEIGERD  ${basename(u.bestand)}`);
      console.error(`  ${u.weigering}`);
      if (u.kopregel) console.error(`  gevonden kopregel: ${u.kopregel}`);
      if (u.aanloop?.length) console.error(`  aanloopregels: ${u.aanloop.length}`);
      if (u.onbekende_kop) {
        console.error('\n  Deze lezer herkent:');
        for (const p of PROFIELEN) console.error(`    · ${p.naam} [${p.bron}]${p.bruikbaar ? '' : ' (niet bruikbaar)'} — ${p.omschrijving}`);
        console.error('\n  Herkende kolomnamen:');
        for (const [veld, namen] of Object.entries(KOLOMNAMEN)) console.error(`    ${veld.padEnd(18)} ${namen.join(' · ')}`);
      }
      continue;
    }
    console.log(`\nINGELEZEN  ${u.bestandsnaam}`);
    console.log(`  profiel            ${u.profiel}  [${u.bron}]`);
    console.log(`  scheidingsteken    ${u.scheiding}`);
    console.log(`  kopregel           ${u.kopregel}`);
    if (u.aanloop.length) for (const a of u.aanloop) console.log(`  aanloop            ${a}`);
    console.log('  kolomtoewijzing');
    for (const [veld, naam] of Object.entries(u.gevonden_kolommen)) console.log(`    ${veld.padEnd(18)} <- "${naam}"`);
    console.log(`  rijen              ${u.rijen_in_bestand} in het bestand · ${u.aantal_paginas} pagina's · ${u.overgeslagen.length} herkend-niet-pagina · ${u.geweigerd.length} onleesbaar`);
    console.log(`  afgekapt           ${u.afgekapt ? 'JA' : 'NEE'} · label ${u.telling_label}`);
    console.log(`                     ${u.reden_label}`);
    for (const g of u.geweigerd.slice(0, 5)) console.log(`    regel ${g.regel}: ${g.fout}`);
    if (u.geweigerd.length > 5) console.log(`    ... en nog ${u.geweigerd.length - 5} onleesbare regels`);
  }

  console.log(`\n${'-'.repeat(78)}`);
  console.log(`samen              ${samen.aantal_paginas} verschillende pagina's · label ${samen.telling_label}`);
  console.log('Koppel deze pagina\'s aan de aanvragen in de opslag met:');
  console.log('  node scripts/seo/analytics/samenvoeging.mjs --opslag <pad> --export <export.csv>');
  process.exit(uitkomsten.every((u) => u.ok) ? 0 : 2);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
