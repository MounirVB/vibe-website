/* ============================================================================
   AUTHORITY ENGINE — WELKE BRONNEN BEREIKBAAR ZIJN, GEMETEN EN NIET GEHOOPT
   ----------------------------------------------------------------------------
   Dit bestand is het antwoord op één vraag: uit welke officiële bronnen kan dit
   product werkelijk oogsten? Niet welke er zouden moeten zijn — welke op
   30 november 2026 zijn AANGEROEPEN, met welke HTTP-code en met welke inhoud.

   WAAROM DIT EEN EIGEN BESTAND IS EN GEEN ALINEA IN EEN KOPCOMMENTAAR. Een
   bronnenlijst in prozavorm veroudert zonder dat iemand het merkt, en de fout
   die dan ontstaat is de ergste in dit product: een bron noemen die niet is
   aangeroepen. `magOogsten()` leest DEZE tabel, dus een bron die hier niet
   staat kan niet geoogst worden — ook niet per ongeluk, ook niet door een
   latere aanroeper die hem "even toevoegt".

   DE ACM-VRAAG UIT DE OPDRACHT, en het antwoord is NIET wat eerder in deze
   repository stond. `adapters/koop-sru.mjs` schrijft in zijn kop dat de ACM
   geen open-datakanaal heeft, met `acm.nl/nl/publicaties/open-data` → 404 en
   0 datasets op data.overheid.nl als onderbouwing. Die twee metingen heb ik
   herhaald en ze staan nog: 404 en 0.

   Maar `acm.nl/robots.txt` — in deze sessie opgehaald, HTTP 200 — noemt een
   tweede sitemap:

       Sitemap: https://www.acm.nl/sitemaps/diwoo-sitemaps-index/sitemap.xml

   Dat IS een bereikbare, machine-leesbare ingang: HTTP 200, application/xml,
   met `diwoo:`-metadata volgens de Woo-standaard (officiële titel, publisher
   met TOOI-identifier, informatiecategorie, creatiedatum, soort handeling). De
   bewering "de ACM heeft geen machine-leesbare ingang" is dus ONJUIST, en die
   correctie hoort hier te staan in plaats van stil te blijven.

   EN TOCH BOUWT DIT PRODUCT ER NIETS OMHEEN, om een gemeten reden en niet uit
   voorzichtigheid: die sitemap draagt TIEN documenten. Geteld, niet geschat.
   Hun categorieën zijn jaarplannen en jaarverslagen (4), onderzoeksrapporten
   (2), beschikkingen (1) en drie zonder categorie; hun onderwerpen zijn
   telecom, bol.com, luchtvaart, spoor en de Data Act. NUL ervan gaat over
   energie. Een oogstlaag op tien documenten zonder energie-inhoud is een lege
   lus met een mooie naam.

   Dat is de eerlijke uitkomst: de ingang bestaat, is bereikbaar, en is voor
   DIT product onbruikbaar. `bruikbaar: false` met `waarom` erbij — niet
   weggelaten, want een weggelaten bron leest als een niet-bestaande bron.
   ========================================================================== */
import { STATUS } from '../rapport/bronnen.mjs';
import { RELEVANTIEMETING } from './relevantie.mjs';

/** De dag waarop alles in dit bestand van de bron is gelezen. */
export const GEMETEN_OP = '2026-11-30';

/**
 * De uitkomst van een bereikbaarheidsmeting. ONGEMETEN is met opzet een eigen
 * waarde en niet `false`: "niet aangeroepen" en "aangeroepen en onbereikbaar"
 * zijn verschillende dingen, en ze door elkaar halen is precies hoe een
 * verzonnen bron in een bronnenlijst belandt.
 */
export const BEREIKBAARHEID = {
  BEREIKBAAR: 'BEREIKBAAR',
  ONBEREIKBAAR: 'ONBEREIKBAAR',
  ONGEMETEN: 'ONGEMETEN',
};

/* ---------------------------------------------------------------- DE TABEL
   Per post: wat is aangeroepen, wat kwam eruit, en mag dit product eruit
   oogsten. `verzoeken` is het aantal HTTP-verzoeken dat ik in deze sessie aan
   die host heb gedaan — een bron belasten is een keuze en hoort geteld te
   worden. */
export const BRONMETING = Object.freeze([
  {
    sleutel: 'koop_sru',
    naam: 'KOOP SRU — officiële publicaties (Staatscourant, Staatsblad, lokale bladen)',
    ingang: 'https://repository.overheid.nl/sru',
    bereikbaar: BEREIKBAARHEID.BEREIKBAAR,
    http: 200,
    machine_leesbaar: true,
    bruikbaar: true,
    verzoeken: 6,
    gemeten_op: GEMETEN_OP,
    waarom:
      'SRU 2.0 over CQL, zonder sleutel, application/xml. Zes vragen gesteld: 5.209 ACM-publicaties '
      + 'totaal, 977 met een energieterm in de titel, 3 ACM-energiepublicaties in september tot '
      + `november 2026, ${RELEVANTIEMETING.totaal} energiepublicaties van ALLE bronhouders in `
      + 'oktober en november 2026, en bij het ministerie in september tot november 184 publicaties '
      + 'zonder titelfilter tegen 1 met de energietermen. Die laatste twee zijn de meting waarop de '
      + 'titelterm in `oogst.mjs` rust: zonder die term haalt de oogst 184 stukken op, kapt af op de '
      + 'eerste pagina en mist de ene regeling die werkelijk geldt. Alle zes getallen zijn op '
      + `${GEMETEN_OP} opnieuw bij de bron opgevraagd, in 11 extra verzoeken die NIET in de 6 `
      + 'hierboven zitten; vijf gaven hetzelfde getal. Het vierde is een OPEN populatie die '
      + `nagroeit — eerder vastgelegd op 96, hermeten ${RELEVANTIEMETING.totaal} — en is daarom `
      + `herhaalbaar gemaakt met \`${RELEVANTIEMETING.hermeet_met}\`.`,
    /* DE HERMETING, apart van `verzoeken` omdat dat veld de kosten van de
       EERSTE meting draagt en een opgeteld getal niet meer te herleiden is.
       Alle zes tellingen hierboven zijn opnieuw opgevraagd; vijf gaven
       hetzelfde, en de vierde — de open populatie — gaf een hoger getal, wat
       de reden is dat die telling nu één keer in `RELEVANTIEMETING` staat met
       een hermeetcommando ernaast. */
    hermeting: Object.freeze({
      gedaan_op: '2026-11-30',
      verzoeken: 11,
      ongewijzigd: Object.freeze(['5.209 ACM totaal', '977 met energieterm', '3 ACM sep-nov',
        '184 ministerie zonder titelfilter', '1 ministerie met titelfilter']),
      gewijzigd:
        'de energiepublicaties van ALLE bronhouders over oktober en november: eerder vastgelegd op '
        + `96, nu ${RELEVANTIEMETING.totaal}. Twee keer opgevraagd, beide keren `
        + `${RELEVANTIEMETING.totaal}. Het venster t/m `
        + `${RELEVANTIEMETING.venster_gesloten_dag_eerder.tot} gaf `
        + `${RELEVANTIEMETING.venster_gesloten_dag_eerder.totaal}, dus de dagggrens verklaart het `
        + 'gat niet. De oorzaak van het verschil is NIET vastgesteld.',
      /* Twee van de elf verzoeken waren mijn eigen fout: de eerste poging bij
         het ministerie gebruikte de creatornaam "Ministerie van Klimaat en
         Groene Groei" en gaf 0. De naam in `oogst.mjs` is "Ministerie van
         Economische Zaken en Klimaat", en daarmee gaf dezelfde vraag 184 en 1.
         Dat staat hier omdat een telling van verzoeken die de misgrepen
         weglaat, de bron minder belast laat lijken dan hij is. */
      nota: 'tien verzoeken aan repository.overheid.nl plus één herhaling; twee ervan met een '
        + 'onjuiste creatornaam, zie het commentaar hierboven.',
    }),
    /* Dat de adapter bestaat is zelf een meting: dit product bouwt geen tweede
       SRU-cliënt. Zie `oogst.mjs`, die `zoekBesluiten()` aanroept. */
    adapter: 'scripts/rapport/adapters/koop-sru.mjs',
  },
  {
    sleutel: 'koop_frbr_tekst',
    naam: 'KOOP FRBR-repository — de besluittekst zelf (html-manifestatie)',
    ingang: 'https://repository.overheid.nl/frbr/officielepublicaties/...',
    bereikbaar: BEREIKBAARHEID.BEREIKBAAR,
    http: 200,
    machine_leesbaar: true,
    bruikbaar: true,
    verzoeken: 4,
    gemeten_op: GEMETEN_OP,
    waarom:
      'Vier besluitteksten opgehaald (stcrt-2026-31135, -35262, -35263, -37487), alle HTTP 200 en '
      + 'text/html, 8.854 tot 21.875 bytes. DIT IS DE BRON DIE HET PRODUCT MOGELIJK MAAKT: de '
      + 'SRU-respons draagt alleen metadata, en uit een titel valt geen doelgroep en geen '
      + 'ingangsdatum te lezen. Gemeten in stcrt-2026-35262: het ACM-kenmerk ACM/UIT/1123313 staat '
      + 'WEL in de tekst en NIET in de titel — de tekst dicht dus het gat dat de adapter meldt.',
    adapter: 'scripts/authority/oogst.mjs',
  },
  {
    sleutel: 'acm_diwoo',
    naam: 'ACM — DiWoo-sitemap (Woo-publicatieregister)',
    ingang: 'https://www.acm.nl/diwoo/sitemap.xml',
    bereikbaar: BEREIKBAARHEID.BEREIKBAAR,
    http: 200,
    machine_leesbaar: true,
    /* BEREIKBAAR ÉN ONBRUIKBAAR. Zie het kopcommentaar: tien documenten, nul
       over energie. */
    bruikbaar: false,
    verzoeken: 3,
    gemeten_op: GEMETEN_OP,
    inhoud: Object.freeze({
      documenten: 10,
      met_energie_onderwerp: 0,
      categorieen: Object.freeze({
        'jaarplannen en jaarverslagen': 4,
        onderzoeksrapporten: 2,
        beschikkingen: 1,
        'zonder informatiecategorie': 3,
      }),
    }),
    waarom:
      'Gevonden via acm.nl/robots.txt (HTTP 200), die naast de gewone sitemap een DiWoo-index '
      + 'noemt. Index en sitemap gaven beide HTTP 200 met application/xml en diwoo-metadata. De '
      + 'sitemap draagt 10 documenten: 4 jaarplannen/jaarverslagen, 2 onderzoeksrapporten, '
      + '1 beschikking en 3 zonder categorie, over telecom, bol.com, luchtvaart, spoor en de Data '
      + 'Act. NUL over energie. Bereikbaar, machine-leesbaar en voor dit product leeg.',
    nota:
      'De drie verzoeken van deze post zijn acm.nl/robots.txt, de DiWoo-index en de DiWoo-sitemap; '
      + 'robots.txt staat hieronder omdat die de ingang heeft opgeleverd. acm.nl/robots.txt zet '
      + 'Crawl-delay: 10 voor elke user-agent. Wie deze bron ooit WEL gaat oogsten, houdt die tien '
      + 'seconden aan; in deze sessie is dat gedaan.',
  },
  {
    sleutel: 'acm_open_data',
    naam: 'ACM — open-datapagina',
    ingang: 'https://www.acm.nl/nl/publicaties/open-data',
    bereikbaar: BEREIKBAARHEID.ONBEREIKBAAR,
    http: 404,
    machine_leesbaar: false,
    bruikbaar: false,
    verzoeken: 1,
    gemeten_op: GEMETEN_OP,
    waarom: 'HTTP 404, zonder omleiding. Deze pagina bestaat niet; de eerdere meting staat nog.',
  },
  {
    sleutel: 'data_overheid_acm',
    naam: 'data.overheid.nl — datasets van de ACM',
    ingang: 'https://data.overheid.nl/data/api/3/action/package_search?q=organization:autoriteit-consument-en-markt',
    bereikbaar: BEREIKBAARHEID.BEREIKBAAR,
    http: 200,
    machine_leesbaar: true,
    bruikbaar: false,
    verzoeken: 1,
    gemeten_op: GEMETEN_OP,
    waarom:
      'CKAN antwoordde HTTP 200 met success true en count 0. De ingang werkt; de ACM heeft er geen '
      + 'dataset staan. Een werkende ingang met nul records is iets anders dan een kapotte ingang, '
      + 'en dat onderscheid staat hier omdat het de volgende meting bepaalt.',
  },
  {
    sleutel: 'acm_nl_publicaties',
    naam: 'ACM — publicatiepagina\'s op acm.nl (schrapen)',
    ingang: 'https://www.acm.nl/nl/publicaties',
    bereikbaar: BEREIKBAARHEID.ONGEMETEN,
    http: null,
    machine_leesbaar: null,
    bruikbaar: false,
    verzoeken: 0,
    gemeten_op: GEMETEN_OP,
    waarom:
      'NIET AANGEROEPEN, en dat is een besluit en geen omissie. Schrapen zou technisch werken, maar '
      + 'op acm.nl is in deze sessie geen hergebruiksverklaring gelezen, en de ACM-besluiten die dit '
      + 'product nodig heeft staan óók in de Staatscourant, waarvan het CC0-recht vaststaat. Een '
      + 'tweede route naar hetzelfde materiaal met een onduidelijker recht is geen winst.',
  },
]);

/**
 * Het totaal aantal HTTP-verzoeken dat de METINGEN IN DEZE TABEL heeft gekost.
 *
 * Dit is NIET het aantal verzoeken dat een bulletinrun doet. Die run doet er
 * `aantal bronhouders` plus één per publicatie die de voorselectie haalt —
 * gemeten over september tot november 2026: 2 + 3 = 5. Het verschil staat hier
 * omdat "met 13 verzoeken gemeten" anders als "dit product belast de bron 13
 * keer per run" zou lezen.
 *
 * HERMETINGEN ZITTEN HIER NIET IN. Zij staan per post in `hermeting`, met hun
 * eigen datum en hun eigen aantal. Opgeteld zou dit veld niet meer te
 * herleiden zijn naar één meetmoment, en dat is precies wat het moet doen.
 */
export const VERZOEKEN_TOTAAL = BRONMETING.reduce((n, b) => n + b.verzoeken, 0);

/** De posten waaruit dit product mag oogsten. */
export function bruikbareBronnen() {
  return BRONMETING.filter((b) => b.bruikbaar);
}

/**
 * Mag er uit deze bron geoogst worden?
 *
 * DE POORT DIE DIT BESTAND TOT CODE MAAKT. Een onbekende sleutel is GEWEIGERD
 * en niet ONBEKEND: wie een bron aanroept die hier niet staat, roept een bron
 * aan die niemand heeft gemeten, en daar hoort geen oogst uit te komen.
 */
export function magOogsten(sleutel) {
  const post = BRONMETING.find((b) => b.sleutel === sleutel);
  if (!post) {
    return {
      mag: false,
      status: STATUS.GEWEIGERD,
      waarom:
        `${sleutel} staat niet in BRONMETING. Een bron die niet is gemeten, mag niet worden `
        + 'geoogst; meet hem eerst en schrijf de uitkomst in bronmeting.mjs.',
    };
  }
  if (!post.bruikbaar) {
    return { mag: false, status: STATUS.GEWEIGERD, waarom: post.waarom, post };
  }
  return { mag: true, status: STATUS.GEMETEN, post };
}

/**
 * De bronverantwoording zoals die onder het product hoort.
 *
 * Geeft ELKE post terug, ook de onbruikbare en de ongemeten. Dat is het punt:
 * een lezer die wil weten of de ACM zelf een ingang heeft, hoort hier te
 * kunnen lezen dat die bestaat, dat hij tien documenten draagt en dat er geen
 * energie in zit — in plaats van hem niet te zien en te denken dat hij niet
 * bestaat.
 */
export function bronverantwoording() {
  return {
    gemeten_op: GEMETEN_OP,
    verzoeken_totaal: VERZOEKEN_TOTAAL,
    posten: BRONMETING.map((b) => ({
      sleutel: b.sleutel,
      naam: b.naam,
      ingang: b.ingang,
      bereikbaar: b.bereikbaar,
      http: b.http,
      bruikbaar: b.bruikbaar,
      verzoeken: b.verzoeken,
      waarom: b.waarom,
    })),
  };
}
