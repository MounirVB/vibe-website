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

   ───────────── DE INVARIANT DIE DE BESTEMMING IN LEVEN HOUDT ────────────────
   `vibe/chrome.js` herkent een boekingsknop aan zijn bestemming en niet aan
   zijn tekst (dat was L-12, 28 elementen op 16 pagina's).

   TOT 7 DECEMBER 2026 deed die herkenning een PREFIXVERGELIJKING op de hele
   URL, en daarmee hing de popup aan de vorm van de querystring. Die binding is
   met de externe dienst verdwenen — zie de dagtekening onderaan deze kop.

   WAT ERVOOR IN DE PLAATS GELDT en zwaarder weegt: de verrijking mag het PAD
   niet verleggen. Daarom VOEGT dit bestand toe en herschrijft het nooit: de
   basis blijft letterlijk staan, de utm-parameters komen erachter.
   `test/boekingsherkomst.test.mjs` toetst die eigenschap, want zij breekt stil
   en op alle knoppen tegelijk.

   WAT DIT BESTAND NIET WEET: de site. Geen bestand wordt gelezen, geen
   classificatie geraadpleegd, geen route genormaliseerd. De aanroeper levert
   de route aan — dezelfde keuze als in lib/ctastatus.mjs, en om dezelfde
   reden: twee lagen die elk hun eigen paden normaliseren, gaan op een dag
   uiteenlopen.

   ══ 7 DECEMBER 2026 · DE PLANNER IS NAAR BINNEN VERHUISD ════════════════════
   De externe dienst is er uit. `vibe/boeking.js` draait de planner nu op
   /contact, de boeking landt in het eigen platform en zet het moment met een
   Meet-link in de agenda van de adviseur. Gemeten op commit dce8c86d, in de
   werkboom van deze tak:

     grep -rl calendly --include='*.html' . | wc -l        ->  0
     grep -c 'var BOEKING' vibe/chrome.js                  ->  1   ('/contact')
     grep -o 'href="/contact[^"]*"' *.html | wc -l         ->  52
       waarvan met class="ve-btn" (een afspraakKNOP)       ->   4
       waarvan tekstlink in de terugvalnavigatie           ->  48

   DRIE DINGEN VERANDEREN HIERDOOR, EN ÉÉN NIET.

   1. DE BESTEMMING. `isBoekingsUrl()` herkent nu het INTERNE plannerpad. De
      externe vorm blijft hij óók herkennen, en dat is geen heimwee: de
      nulmeting van 5 december in data/seo/*-nulmeting draagt veertig externe
      afspraakknoppen, en `scripts/seo/classificeer.mjs` leest die stand met
      `draagtHerkomst()` terug. Zou deze functie de externe vorm afwijzen, dan
      kwam die nulmeting terug als `null` (NIET GEMETEN) en was het verschil
      tussen vóór en ná deze ronde niet meer leesbaar.

   2. DE PREFIXINVARIANT IS WEG. `vibe/chrome.js` bond een popup aan
      `href.indexOf(BOEKING) === 0`; die binding bestaat niet meer en een
      afspraakknop is gewone navigatie. Wat ervoor in de plaats komt en wél
      moet blijven gelden: de verrijking mag het PAD niet verleggen. Een URL
      waarvan het pad niet meer het plannerpad is, wijst de bezoeker naar een
      andere pagina — dat is erger dan een popup die niet opent.

   3. DE VIJF UTM-NAMEN BLIJVEN HET VERVOERMIDDEL. Zij zijn hier niet gekozen
      om Calendly te plezieren maar omdat `vibe/attributie.js` precies die
      namen uit de URL leest en in de bag zet die `vibe/boeking.js` met de
      boeking meestuurt (`utm_content` is daar de bronpagina). De namen staan
      daarom nog steeds in `CALENDLY_UTM`: zij zijn gemeten in het schema van
      die dienst, en dat de meting daar begon maakt haar niet onwaar.

   WAT NIET VERANDERT is de eis. De bronpagina moet bij de boeking terug te
   vinden zijn. Dat was de hele reden van §14 en het is dezelfde reden nu.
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

/**
 * Het pad van de EIGEN planner.
 *
 * DIT IS EEN TWEEDE PLEK MET DEZELFDE WAARDE, en die staat er bewust: een
 * ES-module kan `var BOEKING` uit een browserscript niet importeren. Daarom
 * leest `scripts/seo/test/boekingsherkomst.test.mjs` de constante UIT
 * `vibe/chrome.js` en vergelijkt hem met deze — dezelfde afspraak die daar al
 * voor `UTM_SOURCE`, `UTM_MEDIUM` en de vijf utm-namen geldt. Zonder die toets
 * kunnen de twee uiteenlopen en herkent deze laag de knoppen van de site niet
 * meer als afspraakknop.
 */
export const PLANNER_PAD = '/contact';

/** Het anker van de planner op die pagina. Alleen voor de leesbaarheid. */
export const PLANNER_ANKER = 'plan';

/* ============================================================================
   DE TEKST ONDER EEN AFSPRAAKKNOP — EN WAAROM ZIJ NODIG IS NAAST HET PAD
   ----------------------------------------------------------------------------
   `/contact` is sinds commit e8654306 TWEE dingen tegelijk: de pagina waar de
   eigen planner op staat, en de plek waar een gewone 'neem contact op'-
   verwijzing heen gaat. Voor de meetlaag maakt dat niets uit — `isBoekingsUrl()`
   vraagt alleen of een URL de planner BEREIKT. Voor de conversielaag maakt het
   alles uit: zij mag een generieke contactknop wél naar de aanvraagroute
   verleggen en de AFSPRAAKKNOP niet.

   GEMETEN WAT HET VERSCHIL KOSTTE, op 7 december 2026 na de samenvoeging.
   `scripts/seo/integreer-conversie.mjs` sloot de afspraakknop uit met een
   patroon op de DIENSTNAAM van de oude externe planner. Toen main die dienst
   verving door `/contact`, vond dat patroon niets meer, en stond `/contact` in
   de aansluitbare lijst als 'generiek contact'. Uitkomst, geteld over de
   uitgeleverde pagina's: op 26 pagina's was de knop 'Plan een gesprek'
   herschreven naar `/aanvraag?...`, met de oorspronkelijke bestemming nog
   netjes in `data-cta-origineel="/contact"`. De planner was van die pagina's
   verdwenen — de productiefunctie die §8 van de opdracht vraagt te BEHOUDEN,
   stilgezet door een uitsluiting die aan een vertrokken dienstnaam hing.

   DE REGEL IS TEGEN DE WERKELIJKHEID GEVALIDEERD en niet beredeneerd. De
   verzameling pagina's waar main `calendly` in `/contact` veranderde is 29;
   deze regel wijst er 26 aan plus de 3 die de conversiepas toch al uitzondert
   (/404, /over-ons, /projecten) — samen exact 29, met nul valse treffers. De
   elf andere omgezette `/contact`-knoppen dragen teksten als 'Laat uw profiel
   doorrekenen' en 'Vraag een opslaganalyse aan': die VRAGEN om de
   rapportageroute en horen omgezet te blijven.

   DEZE LIJST IS EEN TWEEDE PLEK MET DEZELFDE WAARDE, net als PLANNER_PAD
   hierboven, en met dezelfde bescherming: de toetsbundel leest de teksten die
   `vibe/chrome.js` onder zijn eigen afspraakknoppen zet en vergelijkt ze
   hiermee.
   ========================================================================== */
export const PLANNERKNOPTEKSTEN = Object.freeze(['Plan een gesprek']);

/**
 * Is dit de primaire afspraakknop naar de eigen planner?
 *
 * TWEE VOORWAARDEN, EN BEIDE NODIG. De bestemming moet de planner bereiken én
 * de tekst moet die van een afspraakknop zijn. Alleen de bestemming zou elke
 * contactverwijzing uitsluiten van de conversiepas; alleen de tekst zou een
 * knop met diezelfde woorden naar een ANDERE pagina uitsluiten.
 *
 * DE VERGELIJKING IS OP GENORMALISEERDE TEKST en niet op de ruwe inhoud: de
 * knop staat in de opmaak met inspringing en soms met een pijl-SVG erachter,
 * en die witruimte hoort geen verschil te maken.
 */
export function isAfspraakknop(href, tekst) {
  if (!isBoekingsUrl(href)) return false;
  const t = String(tekst == null ? '' : tekst).trim().replace(/\s+/g, ' ').toLowerCase();
  if (!t) return false;
  return PLANNERKNOPTEKSTEN.some((x) => x.toLowerCase() === t);
}

/* De historische EXTERNE bestemming. Zij staat hier alleen nog om de nulmeting
   van 5 december 2026 te kunnen LEZEN; poort 13 van scripts/seo/audit.mjs
   verbiedt haar actief in alles wat een bezoeker bereikt. */
const EXTERNE_PLANNER = /^https?:\/\/(www\.)?calendly\.com\//i;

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

  /* ══════════ `utm_campaign` DRAAGT ALLEEN NOG EEN ECHTE CAMPAGNE ══════════
     WAT HIER STOND, EN WAAROM HET WERKTE ZOLANG DE PLANNER EXTERN WAS. Drie
     soorten konden in dit ene veld staan — `campagne:`, `type:` en `pagina:` —
     met een prefix om ze te kunnen onderscheiden. Die multiplexing was een
     noodzaak van de oude externe boeker: die meldde precies vijf eigen
     trackingvelden terug en geen enkel veld van ons, dus moest alles wat wij
     wilden weten in die vijf passen. WIJ waren ook de enige lezer: de waarde
     kwam via de boeking bij ons terug en `herkomstUit()` pelde de prefix eraf.

     GEMETEN OP 7 DECEMBER 2026, EN DAARMEE VERVIEL DE NOODZAAK ÉN BEGON DE
     SCHADE. De planner draait op het EIGEN plannerpad, dus is de afspraaklink
     interne navigatie — en op die pagina leest `vibe/attributie.js` r94
     `utm_campaign` RUW uit de URL, met voorrang boven de schone waarde die de
     GTM-container bij binnenkomst in `sessionStorage` zet. Die bag gaat
     ongewijzigd naar de leadroute en belandt in het CRM als `utmCampaign`.
     Uitkomst: elke afspraak vanaf een pagina zonder echte campagne leverde een
     lead op met campagne `pagina:overig` of `type:netcongestieanalyse`, en een
     afspraak MET een advertentiecampagne leverde `campagne:netcongestie-q4` op
     terwijl de juiste waarde een regel verderop stond. Een marketingveld vol
     interne classificaties maakt de vraag 'welke advertentie leverde deze lead
     op' onbeantwoordbaar — precies wat §14 wil beantwoorden.

     WAT ER IN DE PLAATS KOMT: NIETS, en dat is het antwoord en geen gat. De
     BRONPAGINA — de eis van §14 — staat in `utm_content` en blijft daar. De
     zoekintentie staat in `utm_term`. Het rapportagetype en het paginatype zijn
     eigenschappen van de PAGINA; zij staan in data/seo/paginaclassificatie.json
     en zijn daar per bronpagina op te zoeken, dus ze op de link zetten voegde
     geen kennis toe en kostte het campagneveld. Een eigen parameter ervoor
     zetten zou ze uit het marketingveld halen en alsnog een tweede
     parameterwoordenboek op een afspraaklink zetten; blok 1 van de toetsbundel
     verbiedt dat met reden.

     `herkomstUit()` BLIJFT DE PREFIX LEZEN. De nulmeting van 5 december en de
     pagina's die nog niet opnieuw zijn gegenereerd dragen hem veertig keer;
     een lezer die hem niet meer kent, zou die stand als campagne `type:x`
     terugmelden. Lezen en schrijven zijn hier dus met opzet niet symmetrisch.
     ══════════════════════════════════════════════════════════════════════ */
  const campagne = kort(ctx.campagne);
  if (campagne) prm.utm_campaign = campagne;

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
 * DE BASIS BLIJFT VOORAAN STAAN, en sinds 7 december 2026 om een ANDERE reden
 * dan toen deze functie werd geschreven. Zij stond er voor de popupbinding van
 * `vibe/chrome.js` (`href.indexOf(BOEKING) === 0`); die binding is weg. Wat
 * blijft is zwaarder: het PAD mag niet verleggen. Een verrijking die de basis
 * herschrijft, stuurt de bezoeker naar een andere pagina dan de planner — en
 * dat is geen gemiste meting maar een gemiste afspraak. Daarom worden
 * bestaande utm-parameters eerst weggehaald (idempotentie) en komen de nieuwe
 * er ACHTER.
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
     afspraaklink komt aantoonbaar niet terug uit de boeking: `vibe/attributie
     .js` leest uitsluitend de vijf utm-velden, `gclid` en `fbclid` uit de URL,
     en wat daar niet in staat komt nooit in de bag die `vibe/boeking.js`
     meestuurt. Hem hier als herkomst lezen zou een attributie bevestigen die
     in de praktijk nergens aankomt.

     `hide_gdpr_banner` blijft overgeslagen: dat is de parameter van de oude
     externe vorm, en de nulmeting van 5 december draagt hem veertig keer. */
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
        ? `; wel ${uit.vreemde_parameters.length} parameter(s) die de boeking niet terugmeldt: `
          + uit.vreemde_parameters.join(', ')
        : '');
  }
  return uit;
}

/**
 * De bestemming als PAD, met de eigen host eraf.
 *
 * EEN AFSPRAAKKNOP KOMT IN DRIE VORMEN voor en alle drie wijzen naar dezelfde
 * pagina: `/contact` (de statische knoppen en wat `vibe/chrome.js` rendert),
 * `/contact?utm_content=…` (verrijkt) en de volledig uitgeschreven vorm met de
 * eigen host ervoor (een canonical, een sitemap, een gemeten href uit een
 * browserreis). Ze op de VOLLEDIGE string vergelijken zou de derde vorm laten
 * vallen, en dan meldt een poort een gat dat er niet is.
 *
 * `UTM_SOURCE` is hier de bron van de hostnaam, en niet een tweede literal:
 * die waarde komt zelf uit `HOST` in lib/paden.mjs.
 */
export function plannerPadVan(url) {
  const s = String(url == null ? '' : url).trim();
  if (!s) return '';
  const host = UTM_SOURCE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const zonderHost = s.replace(new RegExp(`^https?://(www\\.)?${host}`, 'i'), '');
  /* Een lege staart na de host is de wortel en niet een leeg antwoord. */
  if (zonderHost === '') return s === zonderHost ? '' : '/';
  return zonderHost;
}

/**
 * Is dit een afspraakbestemming?
 *
 * OP HET PAD EN NIET OP DE VOLLEDIGE URL, want de volledige URL is precies wat
 * deze laag verandert: de utm-parameters komen erachter. De oude vergelijking
 * in `vibe/chrome.js` keek naar de hele string; die binding bestaat niet meer
 * (zie de kop van dit bestand) en voor een poort was zij nooit een bruikbare
 * vraag.
 *
 * ANKERVAST OP HET SEGMENT. `/contactformulier` is een ANDERE pagina, en een
 * patroon zonder grens zou hem als planner lezen — precies de klasse fout die
 * poort 13 van audit.mjs met `data-boeking(?![-\w])` al een keer heeft
 * gemeten.
 */
export function isBoekingsUrl(url) {
  const s = String(url == null ? '' : url).trim();
  if (!s) return false;
  /* De historische externe vorm, uitsluitend om de nulmeting te kunnen lezen. */
  if (EXTERNE_PLANNER.test(s)) return true;
  const pad = plannerPadVan(s);
  if (!pad.startsWith(PLANNER_PAD)) return false;
  const staart = pad.slice(PLANNER_PAD.length);
  return staart === '' || staart[0] === '?' || staart[0] === '#' || staart[0] === '/';
}

/** Draagt deze href herkomst? true / false / null, waar null NIET VAN TOEPASSING is. */
export function draagtHerkomst(url) {
  return herkomstUit(url).draagt;
}
