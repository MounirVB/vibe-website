/* ============================================================================
   DE HERKOMST OP EEN AFSPRAAKKNOP — EEN URL-CONTRACT MET EEN EXTERNE DIENST
   ----------------------------------------------------------------------------
   WAT HIER FOUT WAS, EN HET WAS GEMETEN OP 5 DECEMBER 2026 OP COMMIT a536e1c1:

     grep -rho 'https://calendly.com[^"]*' --include='*.html' . | sort | uniq -c
       40  https://calendly.com/vibeenergy-sales/30min?hide_gdpr_banner=1

   Veertig afspraakknoppen op dertig pagina's, alle veertig letterlijk dezelfde
   URL, en geen van de veertig draagt één herkomstparameter. Een bezoeker die
   van /energy-hubs naar een afspraak gaat, komt bij sales aan zonder dat
   iemand weet waar hij vandaan kwam. De hele acquisitieketen die deze
   repository heeft gebouwd — zoekintentie, bronpagina, paginatype,
   rapportagetype — houdt op bij die knop.

   §14 van de opdracht noemt vier pagina's. Het zijn dertig.

   ──────────────────── WELKE PARAMETERS CALENDLY WERKELIJK TERUGGEEFT ─────────
   Dit is GEMETEN en niet aangenomen, want een parameter die de dienst negeert
   is geen attributie maar een langere URL. Gedownload op 5 december 2026:

     curl https://developer.calendly.com/openapi/calendly-api.yaml
       HTTP 200 · 759.134 bytes

   Daarin staat het schema `InviteeTracking` (regel 17452-17495), waarnaar het
   `Invitee`-object verwijst met `tracking: $ref InviteeTracking`. Het draagt
   precies ZES velden, alle zes verplicht in het antwoord:

     utm_campaign · utm_source · utm_medium · utm_content · utm_term
     salesforce_uuid

   Hetzelfde schema bestaat een tweede keer voor routeringsformulieren
   (`SubmissionTracking`, regel 16578-16621) met dezelfde zes.

   DE GEVOLGTREKKING DIE DAARUIT VOLGT, en zij bepaalt dit hele bestand: elke
   ANDERE parameter komt niet terug uit de boeking. `van=`, `rapportagetype=`,
   `paginatype=` en `intentie=` — de parameters die de eigen aanvraagreis leest
   — zijn op een Calendly-link dus aantoonbaar zinloos. Ze hier meesturen zou
   een attributie SUGGEREREN die niemand kan uitlezen, en dat is erger dan geen
   parameter: het maakt de meting onbetrouwbaar in plaats van leeg.

   `salesforce_uuid` wordt niet gebruikt: er is in deze repository geen
   Salesforce, en een veld vullen met iets wat geen Salesforce-record is, is
   precies het soort geloofwaardige onwaarheid dat later als feit wordt
   gelezen.

   ───────────────── VIJF SLOTEN, VIER DINGEN DIE §14 WIL BEWAREN ─────────────
   §14 eist dat zoekintentie, bronpagina, campagneparameters en commerciële
   context door de volledige keten bewaard blijven. Calendly geeft vijf
   bruikbare sloten terug. De afbeelding is daarom:

     utm_source   de eigen site, uit HOST in lib/paden.mjs — één bron, zodat
                  een domeinwijziging niet op twee plekken moet
     utm_medium   'website' — het kanaal. Vast, want deze links staan op de
                  eigen site; een advertentie die hier langskomt draagt zijn
                  eigen medium in de INKOMENDE querystring en overschrijft deze
     utm_content  de BRONPAGINA, in exact dezelfde spelling als de parameter
                  `van=` van de eigen aanvraagreis ('energy-hubs', 'index').
                  Dezelfde spelling is het punt: dan is een boeking uit
                  Calendly en een aanvraag uit de eigen keten op hetzelfde
                  veld te vergelijken zonder vertaaltabel
     utm_term     de ZOEKINTENTIE van de pagina. 'term' is bij elke andere
                  dienst het zoekwoordslot, dus dit is waar een analist hem
                  zoekt
     utm_campaign DRIE DINGEN KUNNEN HIER STAAN en daarom draagt de waarde een
                  PREFIX. Zonder prefix is 'netcongestieanalyse' niet te
                  onderscheiden van een campagnenaam die zo heet, en dan leest
                  een analist een advertentiecampagne waar een paginatype
                  staat. Met prefix:
                    campagne:<x>  een ECHTE campagneparameter, meegegeven door
                                  de aanroeper. Gaat altijd vóór: hij is de
                                  oorspronkelijke acquisitiebron
                    type:<x>      het rapportagetype van de pagina — de
                                  commerciële context die deze pagina draagt
                    pagina:<x>    het paginatype, wanneer er geen
                                  rapportagetype is
                  Is er geen van de drie, dan komt het slot er NIET: een leeg
                  campagneveld is informatie, een verzonnen campagnenaam niet.

   ───────────── DE INVARIANT DIE DE POPUP IN LEVEN HOUDT ─────────────────────
   `vibe/chrome.js` herkent een boekingsknop aan zijn bestemming en niet aan
   zijn tekst (dat was L-12, 28 elementen op 16 pagina's). Die herkenning doet
   een PREFIXVERGELIJKING. De verrijkte URL moet dus met de oorspronkelijke URL
   BEGINNEN, anders opent de Calendly-popup niet meer en navigeert elke knop
   weg van de site.

   Daarom VOEGT dit bestand toe en herschrijft het nooit: de basis blijft
   letterlijk staan, de utm-parameters komen erachter. `test/boekingsherkomst
   .test.mjs` pint die eigenschap, want zij breekt stil en op alle veertig
   knoppen tegelijk.

   WAT DIT BESTAND NIET WEET: de site. Geen bestand wordt gelezen, geen
   classificatie geraadpleegd, geen route genormaliseerd. De aanroeper levert
   de route aan — dezelfde keuze als in lib/ctastatus.mjs, en om dezelfde
   reden: twee lagen die elk hun eigen paden normaliseren, gaan op een dag
   uiteenlopen.
   ========================================================================== */
import { HOST } from './paden.mjs';

/** De vijf UTM-velden die Calendly terugmeldt in `Invitee.tracking`. */
export const CALENDLY_UTM = Object.freeze([
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term',
]);

/**
 * Het zesde veld uit `InviteeTracking`, met de reden dat het hier leeg blijft.
 * Het staat in de lijst zodat een lezer ziet dat het is gewogen en niet
 * vergeten.
 */
export const CALENDLY_NIET_GEBRUIKT = Object.freeze({
  salesforce_uuid: 'er is in deze repository geen Salesforce; een record-id verzinnen zou een '
    + 'verwijzing opleveren die naar niets wijst',
});

/** Alles wat Calendly terugmeldt, en dus alles wat er op zo'n link mag staan. */
export const CALENDLY_DOORGEEFVELDEN = Object.freeze([
  ...CALENDLY_UTM, ...Object.keys(CALENDLY_NIET_GEBRUIKT),
]);

/* De host zonder schema en zonder `www.`: dat is wat in een
   verkeersrapportage als bron leesbaar is. Uit HOST, zodat er één bron is. */
export const UTM_SOURCE = HOST.replace(/^https?:\/\//, '').replace(/^www\./, '');
export const UTM_MEDIUM = 'website';

/**
 * De lengte waarop een waarde wordt afgekapt.
 *
 * Zestig, en die grens is overgenomen van `MAXLENGTE` in scripts/seo/conversie
 * .mjs in plaats van zelf gekozen: de zoekintentie die hier in `utm_term`
 * belandt, is dezelfde waarde die daar in `intentie=` belandt. Twee
 * verschillende grenzen op één waarde betekent dat dezelfde pagina twee
 * verschillende intenties doorgeeft, afhankelijk van welke knop de bezoeker
 * neemt — en dat is niet te verklaren aan wie de cijfers leest.
 *
 * Calendly's schema noemt geen maximum (`type: [string, null]`), dus de grens
 * is hier niet een eis van de dienst maar een eis aan de leesbaarheid.
 */
export const MAXLENGTE_UTM = 60;

/** De drie soorten die in `utm_campaign` kunnen staan, in volgorde van voorrang. */
export const CAMPAGNESOORTEN = Object.freeze(['campagne', 'type', 'pagina']);

function kort(waarde) {
  const t = String(waarde == null ? '' : waarde).trim().replace(/\s+/g, ' ');
  if (!t) return null;
  return t.length <= MAXLENGTE_UTM ? t : t.slice(0, MAXLENGTE_UTM).trimEnd();
}

/**
 * De herkomstparameters voor één afspraakknop.
 *
 * @param {object} ctx
 * @param {string}  ctx.route           de bronpagina, in de spelling van `van=`
 *        ('energy-hubs', 'index'). Dit is het enige verplichte veld: zonder
 *        bronpagina is er geen herkomst en geeft deze functie `null`.
 * @param {string} [ctx.paginatype]     uit de paginaclassificatie
 * @param {string} [ctx.rapportagetype] uit de paginaclassificatie
 * @param {string} [ctx.zoekintentie]   `intentie_primair` uit de classificatie
 * @param {string} [ctx.campagne]       een ECHTE campagneparameter. Wordt
 *        nooit verzonnen; komt van de aanroeper (een advertentielink, een
 *        nieuwsbrief) en gaat vóór de twee andere soorten.
 * @returns {Record<string,string>|null} de parameters, of `null` wanneer er
 *        geen bronpagina is — dan valt er niets te attribueren en hoort er
 *        geen halve herkomst op de link te komen.
 */
export function boekingsherkomst(ctx = {}) {
  const route = kort(ctx.route);
  if (!route) return null;

  const prm = {};
  prm.utm_source = UTM_SOURCE;
  prm.utm_medium = UTM_MEDIUM;

  /* DE DRIE SOORTEN, EN DE VOORRANG IS NIET WILLEKEURIG. Een meegegeven
     campagne is de OORSPRONKELIJKE acquisitiebron; het rapportagetype en het
     paginatype zijn eigenschappen van de pagina waar hij toevallig landde.
     §14 vraagt de oorspronkelijke bron te bewaren, dus die gaat voor. */
  const campagne = kort(ctx.campagne);
  const rapportagetype = kort(ctx.rapportagetype);
  const paginatype = kort(ctx.paginatype);
  if (campagne) prm.utm_campaign = `campagne:${campagne}`;
  else if (rapportagetype) prm.utm_campaign = `type:${rapportagetype}`;
  else if (paginatype) prm.utm_campaign = `pagina:${paginatype}`;

  prm.utm_content = route;

  const zoekintentie = kort(ctx.zoekintentie);
  if (zoekintentie) prm.utm_term = zoekintentie;

  return prm;
}

/* ==========================================================================
   DE URL BOUWEN — TOEVOEGEN, NOOIT HERSCHRIJVEN
   ========================================================================== */

/** Alleen de utm-parameters eruit, met de rest van de URL letterlijk intact. */
export function zonderUtm(url) {
  const s = String(url || '');
  const q = s.indexOf('?');
  if (q === -1) return s;
  const anker = s.indexOf('#', q);
  const staart = anker === -1 ? '' : s.slice(anker);
  const vraag = s.slice(q + 1, anker === -1 ? undefined : anker);
  const over = vraag.split('&').filter((paar) => {
    const naam = decodeURIComponent(paar.split('=')[0] || '');
    return !CALENDLY_DOORGEEFVELDEN.includes(naam);
  });
  return s.slice(0, q) + (over.length ? `?${over.join('&')}` : '') + staart;
}

/**
 * De verrijkte boekings-URL.
 *
 * DE BASIS BLIJFT VOORAAN STAAN. Dat is geen opmaakvoorkeur maar de invariant
 * uit de kop van dit bestand: `vibe/chrome.js` herkent een boekingsknop met
 * een prefixvergelijking, dus een URL die niet met de oorspronkelijke begint,
 * opent de popup niet meer. Daarom worden bestaande utm-parameters eerst
 * weggehaald (idempotentie) en komen de nieuwe er ACHTER.
 *
 * @param {string} basis      de bestaande href, letterlijk zoals hij in de
 *        pagina staat. Zo blijft een afwijkend Calendly-event behouden.
 * @param {object|null} prm   de uitkomst van `boekingsherkomst()`
 * @returns {string} de URL. Zonder parameters komt de basis onveranderd terug.
 */
export function boekingsUrl(basis, prm) {
  const schoon = zonderUtm(basis);
  const paren = Object.entries(prm || {}).filter(([, v]) => v !== null && v !== undefined && v !== '');
  if (!paren.length) return schoon;

  const q = schoon.indexOf('?');
  const anker = schoon.indexOf('#');
  const knip = anker === -1 ? schoon.length : anker;
  const kop = schoon.slice(0, knip);
  const staart = anker === -1 ? '' : schoon.slice(anker);
  const scheiding = q === -1 || q >= knip ? '?' : '&';
  const query = paren
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return `${kop}${scheiding}${query}${staart}`;
}

/* ==========================================================================
   TERUGLEZEN — DE HELFT DIE HET BEWIJS LEVERT
   --------------------------------------------------------------------------
   Een link met een utm-parameter is NIET hetzelfde als een herkomst die
   teruggevonden kan worden. §14 vraagt het bewijs en niet de parameter, en een
   schrijver die zijn eigen werk niet kan terugLEZEN, levert dat bewijs niet.
   Daarom staat de leeskant hier naast de schrijfkant, in hetzelfde bestand:
   dan kan de een niet veranderen zonder de ander.
   ========================================================================== */

/** De querystring als gewone map, zonder aannames over welke sleutels erin staan. */
function queryVan(url) {
  const s = String(url || '');
  const q = s.indexOf('?');
  if (q === -1) return {};
  const anker = s.indexOf('#', q);
  const vraag = s.slice(q + 1, anker === -1 ? undefined : anker);
  const uit = {};
  for (const paar of vraag.split('&')) {
    if (!paar) continue;
    const i = paar.indexOf('=');
    const naam = decodeURIComponent(i === -1 ? paar : paar.slice(0, i));
    const waarde = i === -1 ? '' : decodeURIComponent(paar.slice(i + 1).replace(/\+/g, ' '));
    if (!(naam in uit)) uit[naam] = waarde;
  }
  return uit;
}

/**
 * De herkomst terug uit een URL.
 *
 * DRIETALLIG, en de derde stand is de belangrijkste: `draagt: null` betekent
 * NIET VAN TOEPASSING / NIET GEMETEN — de href is geen boekings-URL, of hij is
 * niet te lezen. "Ik kon het niet lezen" is geen bewijs dat er geen herkomst
 * op staat, en een poort die die twee gelijkstelt, meldt gaten die er niet
 * zijn.
 *
 * @param {string} url
 * @returns {{draagt: boolean|null, grond: string, bronpagina: string|null,
 *            campagne: string|null, rapportagetype: string|null,
 *            paginatype: string|null, zoekintentie: string|null,
 *            vreemde_parameters: string[]}}
 */
export function herkomstUit(url) {
  const leeg = {
    draagt: null,
    grond: '',
    bronpagina: null,
    campagne: null,
    rapportagetype: null,
    paginatype: null,
    zoekintentie: null,
    vreemde_parameters: [],
  };
  const s = String(url == null ? '' : url).trim();
  if (!s) return { ...leeg, grond: 'er is geen href om te lezen' };
  if (!isBoekingsUrl(s)) {
    return { ...leeg, grond: 'deze href is geen afspraakbestemming; de vraag is niet van toepassing' };
  }

  const q = queryVan(s);
  const uit = { ...leeg, vreemde_parameters: [] };

  /* VREEMDE PARAMETERS WORDEN GEMELD EN NIET GELEZEN. Een `van=` op een
     Calendly-link komt aantoonbaar niet terug uit de boeking (zie de kop);
     hem hier als herkomst lezen zou een attributie bevestigen die in de
     praktijk nergens aankomt. */
  for (const naam of Object.keys(q)) {
    if (naam === 'hide_gdpr_banner') continue;
    if (!CALENDLY_DOORGEEFVELDEN.includes(naam)) uit.vreemde_parameters.push(naam);
  }

  uit.bronpagina = q.utm_content || null;
  uit.zoekintentie = q.utm_term || null;

  const camp = q.utm_campaign || '';
  const i = camp.indexOf(':');
  const soort = i === -1 ? null : camp.slice(0, i);
  const waarde = i === -1 ? camp : camp.slice(i + 1);
  if (soort === 'campagne') uit.campagne = waarde || null;
  else if (soort === 'type') uit.rapportagetype = waarde || null;
  else if (soort === 'pagina') uit.paginatype = waarde || null;
  else if (camp) {
    /* GEEN PREFIX IS GEEN FOUT MAAR OOK GEEN SOORT. Een campagne die door
       iemand anders is gezet (een advertentieplatform) draagt deze prefix
       niet. Hij wordt als campagne gelezen — dat is wat utm_campaign bij elke
       andere dienst betekent — en de onbekende soort staat in de grond. */
    uit.campagne = camp;
  }

  /* DE BRONPAGINA IS DE EIS. Zonder haar weet niemand waar de bezoeker
     vandaan kwam, en dat is precies het gat van §14. De andere drie velden
     maken de herkomst rijker; zij maken hem niet aanwezig. */
  if (uit.bronpagina) {
    uit.draagt = true;
    uit.grond = `utm_content=${uit.bronpagina}`
      + (uit.campagne ? ` · campagne ${uit.campagne}` : '')
      + (uit.rapportagetype ? ` · rapportagetype ${uit.rapportagetype}` : '')
      + (uit.paginatype ? ` · paginatype ${uit.paginatype}` : '')
      + (uit.zoekintentie ? ` · zoekintentie ${uit.zoekintentie}` : '');
  } else {
    uit.draagt = false;
    uit.grond = 'de afspraakbestemming draagt geen utm_content, dus de bronpagina is bij de '
      + 'boeking niet terug te vinden'
      + (uit.vreemde_parameters.length
        ? `; wel ${uit.vreemde_parameters.length} parameter(s) die Calendly niet terugmeldt: `
          + uit.vreemde_parameters.join(', ')
        : '');
  }
  return uit;
}

/**
 * Is dit een afspraakbestemming?
 *
 * OP HOST EN NIET OP DE VOLLEDIGE URL, want de volledige URL is precies wat
 * deze laag verandert. De oude vergelijking in `vibe/chrome.js` keek naar de
 * hele string; dat werkt zolang de parameters erachter komen (en dat is de
 * invariant hierboven) maar het is geen bruikbare vraag voor een poort.
 */
export function isBoekingsUrl(url) {
  return /^https?:\/\/(www\.)?calendly\.com\//i.test(String(url || '').trim());
}

/** Draagt deze href herkomst? true / false / null, waar null NIET VAN TOEPASSING is. */
export function draagtHerkomst(url) {
  return herkomstUit(url).draagt;
}
