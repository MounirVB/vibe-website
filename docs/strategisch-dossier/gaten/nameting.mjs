/* ============================================================================
   DE NAMETING VAN DE TERUGMELDKETEN — §5, "meet, lees niet"
   ----------------------------------------------------------------------------
   `verantwoording.mjs` geeft elk van de 303 gaten een uitkomst. Voor 203 van de
   289 clusters rust die uitkomst op DE TERUGMELDKETEN: de werkstroom die het
   cluster bezat heeft het in ronde 1 of ronde 2 niet teruggemeld, en de
   integratiecommit van die ronde staat in de historie.

   DAT IS ÉÉN FEIT VOOR TWEEHONDERD REGELS. De sonde eronder is `COMMIT` op
   `56f12613` of `63144c97`, en die meet of die commit een voorouder van HEAD
   is. Dat is waar voor alle 203 tegelijk en zegt over een individueel gat
   niets. Een poort die voor tweehonderd regels hetzelfde globale feit meet, is
   de vorm die in deze repository twaalf keer de oorzaak was: hij staat groen en
   hij meet niets.

   DEZE MODULE MEET WEL, en zij meet twee dingen die apart moeten blijven:

     1 · DE NAMETING PER GAT (`NAMETING`). Twaalf gaten zijn op 5 december 2026
         met de hand tegen de code gelegd. Elk draagt een eigen sonde die in
         elke run draait. ZEVEN daarvan weerspreken de keten: de ronde heeft ze
         niet teruggemeld en het gat staat er nog. VIER bevestigen haar. ÉÉN is
         in dit pakket gebouwd.

     2 · DE ANKERS (`ankers()`). Mechanisch, over alle 203 clusters: welke
         bestanden noemt de toelichting van dit gat, en bestaan die nog in deze
         boom? Dat is geen uitspraak over het gat maar over de VERIFIEERBAARHEID
         van zijn grond. Een grond die een bestand noemt dat niet meer bestaat,
         is niet na te meten — en dan hoort daar NIET GEMETEN te staan en geen
         PASS.

   ───────────────────── WAAROM DE TWAALF GEEN STEEKPROEF ZIJN ─────────────────
   Zij zijn GESELECTEERD, en dat hoort erbij te staan. Een machinale zoektocht
   over de 203 toelichtingen koos de gaten waarvan de eigen tekst een naam of
   een term noemt die in de gevolgde code NIET voorkomt — dus de gaten met de
   hoogste kans dat de claim nog staat. Zeven van de twaalf bleken open; dat
   getal is GEEN schatting voor de 203 en mag niet als zodanig worden gelezen.
   De 191 andere clusters staan hieronder als `niet_nagemeten` geteld, met hun
   ankerstand erbij.

   ──────────────────────── DE CONVENTIE VAN DE SONDE ─────────────────────────
   Dezelfde als in `verantwoording.mjs`: `true` betekent DE REGEL STAAT NOG.
   Voor een open gat meet de sonde dus het nog aanwezige gebrek; voor een
   gedicht gat meet zij de reparatie. `null` is NIET GEMETEN en nooit een
   tegenspraak.

   Draaien: node docs/strategisch-dossier/gaten/nameting.mjs [--json]
   ========================================================================== */

import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

import { zonderCommentaar, zonderTekenreeksen } from '../../../scripts/qa/statisch.mjs';
import { CLUSTERS, REGISTER, boekhouding } from './herkomst.mjs';
import { REQUIREMENTS } from '../requirements.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

/* ============================================================================
   DE SONDESOORT DIE `verantwoording.mjs` NIET HAD
   ----------------------------------------------------------------------------
   Zij staat hier en niet daar omdat zij bij deze nameting hoort, en zij wordt
   daar bijgeschakeld in plaats van nagebouwd — een tweede implementatie naast
   een bestaande wordt de zwakste.

   EN ER HAD ER NOG ÉÉN GESTAAN, met een les erbij. De eerste versie van deze
   module droeg `AFWEZIG_IN_GEVOLGDE_CODE`: waar of een woord NERGENS in de
   gevolgde code staat. Daarmee zou G-fc15bbb3 (§28 Digitale PR) als open
   gelden, want het register schrijft dat `perslijst`, `mediaregister` en
   `publicatiekalender` nergens voorkomen.

   DIE SONDE ZEI ONWAAR, en zij had gelijk: `scripts/authority/pr/materialen.mjs`
   draagt `publicatiekalender()` als uitgevoerde functie sinds 5328519e, met 33
   groene toetsen. Mijn classificatie was de verouderde, niet de code. Zij is
   omgezet naar GAT_IS_GEDICHT en de sonde meet nu de functie in plaats van het
   woord — want een woord staat ook in een label, en dat is geen werkende laag.
   ========================================================================== */

export const SONDESOORTEN_EXTRA = {
  /* ──────────────── OVER DE REQUIREMENTMATRIX ZELF ──────────────────────
     §4 eist per requirement een reviewbewijs. Een regex over
     `requirements.mjs` kan dat niet per id zeggen — acht requirements dragen
     er wél een — dus leest deze sonde de matrix als DATA en kijkt per genoemd
     id. `true` zolang GEEN van de genoemde id's een reviewbewijs draagt. */
  REQUIREMENT_ZONDER_REVIEW: ({ ids }) => {
    const rijen = ids.map((id) => REQUIREMENTS.find((r) => r.id === id));
    if (rijen.some((r) => !r)) return null;
    return rijen.every((r) => !r.review);
  },
  /* ──────── WAT EEN REQUIREMENT NIET AANWIJST, is ook een meting ─────────
     Een gat van de vorm "de functionaliteit bestaat, maar de matrix verbindt
     haar niet aan dit requirement" gaat niet over code maar over de MATRIX.
     Deze sonde leest de implementatie-, toets- en bewijsvelden van één
     requirement en geeft `true` zolang het patroon er in geen van drieën
     staat. Een onbekend id is NIET GEMETEN. */
  REQUIREMENT_NOEMT_NIET: ({ id, patroon }) => {
    const r = REQUIREMENTS.find((x) => x.id === id);
    if (!r) return null;
    const velden = [...(r.implementatie || []), ...(r.test || []), String(r.bewijs || '')];
    const re = new RegExp(patroon);
    return !velden.some((v) => re.test(String(v)));
  },

  /* ══════════════════════════════════════════════════════════════════════════
     DE TWEE OMKERINGEN, EN WAAROM ZIJ MOETEN BESTAAN
     --------------------------------------------------------------------------
     DE CONVENTIE VAN `verantwoording.mjs` IS HARD: elke sonde is zo
     geformuleerd dat `true` betekent DE REGEL STAAT NOG. Voor een OPEN gat meet
     zij dus het gebrek, en voor een GEDICHT gat de REPARATIE.

     De twee sondes hierboven meten een gebrek in de matrix. Zij zijn de juiste
     vorm zolang het gat openstaat. Zodra hij is gedicht, slaan zij om naar
     `false` — en dan meldt `controleer()` de regel als TEGENSTRIJDIG en gaat de
     verantwoording op VEROUDERD. Dat is gemeten: op 5 december 2026 ging de
     poort daarop rood toen G-2ba05633 en G-a95b40d7 waren gerepareerd, en zij
     had gelijk.

     DE VERLEIDING WAS OM DE CONTROLE EEN UITZONDERING TE GEVEN. Dat zou de
     poort stiller maken en niet beter: één regel voor alle 303 is precies wat
     haar koptekst als winst noemt. De goede beweging is een sonde die de
     REPARATIE meet, en dat zijn deze twee. Zij lezen de matrix als DATA, langs
     dezelfde `REQUIREMENTS`-invoer als hun negatieve tegenhangers, zodat de
     twee niet uiteen kunnen lopen.

     ER STAAT GEEN AANTAL IN. `REQUIREMENT_MET_REVIEW` eist dat ELK genoemd id
     er een draagt — niet dat er vijf zijn. Groeit de SEC-reeks, dan blijft de
     eis dezelfde.
     ════════════════════════════════════════════════════════════════════════ */

  /** `true` zodra ELK genoemd requirement een reviewverwijzing draagt. */
  REQUIREMENT_MET_REVIEW: ({ ids }) => {
    const rijen = ids.map((id) => REQUIREMENTS.find((r) => r.id === id));
    if (rijen.some((r) => !r)) return null;
    return rijen.every((r) => typeof r.review === 'string' && r.review.length > 0);
  },

  /** `true` zodra het requirement het patroon WEL aanwijst. */
  REQUIREMENT_NOEMT: ({ id, patroon }) => {
    const r = REQUIREMENTS.find((x) => x.id === id);
    if (!r) return null;
    const velden = [...(r.implementatie || []), ...(r.test || []), String(r.bewijs || '')];
    const re = new RegExp(patroon);
    return velden.some((v) => re.test(String(v)));
  },
};

const lees = (pad) => (existsSync(resolve(WORTEL, pad)) ? readFileSync(resolve(WORTEL, pad), 'utf8') : null);

const BASISSONDES = {
  CODE: ({ pad, patroon }) => {
    const b = lees(pad);
    if (b === null) return false;
    return new RegExp(patroon).test(zonderCommentaar(b));
  },
  /* Commentaar ÉN tekenreeksen eruit. Dat is wat je nodig hebt zodra de naam
     ook in een beschrijvend veld kan staan — zie de kop hierboven. */
  CODE_STRIKT: ({ pad, patroon }) => {
    const b = lees(pad);
    if (b === null) return false;
    return new RegExp(patroon).test(zonderTekenreeksen(zonderCommentaar(b)));
  },
  AFWEZIG_IN_CODE: ({ pad, patroon }) => {
    const b = lees(pad);
    if (b === null) return false;
    return !new RegExp(patroon).test(zonderCommentaar(b));
  },
};

/** Draait een sonde van deze module. Alleen voor de eigen afdruk en toets. */
export function draaiEigenSonde(sonde) {
  if (!sonde) return null;
  const fn = SONDESOORTEN_EXTRA[sonde.soort] || BASISSONDES[sonde.soort] || null;
  if (!fn) return undefined; /* `undefined` = deze module kent de soort niet */
  try { return fn(sonde); } catch { return null; }
}

/* ============================================================================
   DE DRIE UITKOMSTEN VAN EEN NAMETING
   ========================================================================== */
export const UITKOMSTEN = {
  GAT_STAAT_NOG: {
    sleutel: 'GAT_STAAT_NOG',
    wat: 'de terugmeldketen rekende dit cluster als gesloten en het gebrek is in deze sessie '
      + 'opnieuw op de code gemeten',
    weerspreekt_de_keten: true,
  },
  GAT_IS_GEDICHT: {
    sleutel: 'GAT_IS_GEDICHT',
    wat: 'de terugmeldketen had gelijk, en er is nu een codemeting onder die regel in plaats van '
      + 'alleen een integratiecommit',
    weerspreekt_de_keten: false,
  },
  GEDICHT_IN_DIT_PAKKET: {
    sleutel: 'GEDICHT_IN_DIT_PAKKET',
    wat: 'het gat stond nog, viel bij geen ander pakket van deze ronde, en is hier gebouwd',
    weerspreekt_de_keten: true,
  },
};

/* ============================================================================
   DE TWAALF NAGEMETEN GATEN
   ----------------------------------------------------------------------------
   `klasse` en `pakket` zijn de uitkomst die `verantwoording.mjs` van deze
   nameting overneemt; `sonde` is de meting die haar in elke run herhaalt.

   DAT `klasse` HIER OP BELEGD_BIJ_ANDER_PAKKET KAN STAAN, is geen tegenspraak
   met §11 — dat die stand geen eindstatus is — en het is nuttig dat het blijft
   staan. Deze tabel is de NAMETING van 5 december 2026: zij legt vast wat er
   toen is gemeten, inclusief bij welk pakket het gat toen lag. De EINDSTAND
   wordt een laag hoger bepaald: `gaten/reconciliatie.mjs` heft de overdracht op
   en `verantwoording.mjs` zet de regel om naar ZELF_UITVOERBAAR_OPEN, met het
   oude pakket bewaard in `voormalig_pakket`. Hier BELEGD weghalen zou die
   herkomst wissen; de poort die op de eindstand let, leest de omgezette regels
   en niet deze tabel.
   ========================================================================== */
export const NAMETING = {
  /* ───────── gedicht in dit pakket ──────────────────────────────────────── */
  'G-87cb2fd4': {
    uitkomst: 'GEDICHT_IN_DIT_PAKKET',
    klasse: 'AANTOONBAAR_OPGELOST',
    toets: 'api/test/wachtrijherstel.test.mjs',
    grond: 'queueherstel (§60, post 8) bestond alleen in een commentaarregel: `herstelOnderbroken()` '
      + 'kwam nergens in de gevolgde code voor, de rij werd bij een herstart weggegooid en elke '
      + 'openstaande rapportage bleef tot het vervallen van haar link op IN_BEHANDELING staan. '
      + 'Gebouwd in dit pakket: `api/rapport/wachtrijstaat.js` bezit de vorm, het atomaire schrijven '
      + 'en het herstel; de rij krijgt een `volhard` mee en `maakRapportRoutes()` herstelt bij het '
      + 'opstarten. Alleen rapportages uit de bewaarde toestand gaan op MISLUKT, zodat een tweede '
      + 'proces op dezelfde opslag geen lopend werk doodverklaart. De herstelproef schrijft nu met '
      + '`bewaarStaat()` en leest met `leesStaat()` in plaats van een zelf verzonnen bestand',
    sonde: { soort: 'CODE', pad: 'api/rapport/index.js', patroon: 'herstelOnderbroken\\(' },
  },

  'G-2ba05633': {
    uitkomst: 'GEDICHT_IN_DIT_PAKKET',
    klasse: 'AANTOONBAAR_OPGELOST',
    toets: 'docs/strategisch-dossier/test/matrix.test.mjs',
    grond: 'reviewbewijs ontbrak in de matrix voor alle vijf Security-requirements. Nagemeten op '
      + '5 december 2026 op de matrix als data: SEC-01 tot en met SEC-05 droegen alle vijf '
      + '`review: undefined`, en 55 van de 63 requirements droegen er geen. §4 eist er per '
      + 'requirement een; de review WAS gedraaid (reviewbevindingen.md voert bevinding 3, 4 en 8c '
      + 'onder Security op) maar werd vanuit de matrix nergens aangewezen. '
      + 'GEDICHT IN DIT PAKKET: alle vijf dragen nu een `review` die naar het werkelijke verslag '
      + 'wijst — SEC-01 tot en met SEC-03 naar uitvoer/reviews-ronde3/21-security.md, SEC-04 naar '
      + '20-privacy.md, SEC-05 naar 00-eindreview.md. Elke verwijzing is tegen het verslag zelf '
      + 'gelegd: 21-security.md noemt secretaudit.mjs en geheimenscan.mjs in zijn gebiedsregel en '
      + 'meet elke /api/intern-route in BEIDE servers; 20-privacy.md is de review op §66; '
      + '00-eindreview.md voert de apexweigering als V8 op — de claim die SEC-05 heeft weerlegd. '
      + 'De sonde is omgedraaid naar REQUIREMENT_MET_REVIEW, want voor een gedicht gat hoort zij de '
      + 'reparatie te meten en niet het gebrek. Het ACCEPTATIEBEWIJS is een toets die zonder deze '
      + 'reparatie rood zou staan: docs/strategisch-dossier/test/matrix.test.mjs eist per '
      + 'SEC-requirement een verslag of een reden, en dat was op vijf van de zeven rijen geen van '
      + 'beide. Diezelfde bundel eist nu ook matrixbreed dat een genoemd reviewverslag BESTAAT — '
      + 'een verwijzing naar een verdwenen verslag leest als bewijs en is het niet',
    sonde: { soort: 'REQUIREMENT_MET_REVIEW', ids: ['SEC-01', 'SEC-02', 'SEC-03', 'SEC-04', 'SEC-05'] },
  },

  /* ───────── de keten rekende het als gesloten, en het gat staat nog ───── */
  'G-d9b84a50': {
    uitkomst: 'GEDICHT_IN_DIT_PAKKET',
    klasse: 'AANTOONBAAR_OPGELOST',
    toets: 'api/test/opvolgronde.test.mjs',
    /* ========================================================================
       DE AANJAGER IS GEBOUWD, EN DE OUDE SONDE WEES NAAR HET VERKEERDE BESTAND
       ------------------------------------------------------------------------
       De vorige nameting zei: "de toelichting van het gat wijst zelf de plaats
       aan: een taak in de bestaande scheduler". Die aanwijzing is NAGEMETEN en
       klopt niet. `scripts/sync/scheduler/taken.mjs` is een register van
       DATABRONNEN: elke ingang heeft `bron`, `dataset`, `entiteiten`, `ophalen`
       en `valideren`, en de scheduler doet er wijzigingsdetectie en
       versiebeheer op. Een opvolgronde haalt geen bron op en heeft geen
       dataset; haar daar inpassen levert een taak op waarvan de validatie niets
       kan zeggen en die het halve contract leeg laat.

       DE OUDE SONDE WAS DAARMEE NIET TE BEVREDIGEN ZONDER EEN MISFIT. Zij
       vroeg het woord `opvolg` in dat register. Dat is les B van deze opdracht
       van de andere kant: een sonde die een VINDPLAATS pint in plaats van een
       EIGENSCHAP, houdt de juiste reparatie tegen.

       WAT ER IS GEBOUWD: `api/rapport/opvolgronde.js` loopt langs de dossiers
       in de opslag en roept de BESTAANDE motor aan — geen tweede opvolgmotor.
       En de registratie staat in `maakRapportRoutes()`, naast het bestaande
       interval van `ruimVerlopenOp()`: dat is ook een klok in dit proces en ook
       geen databron. Dat is de precedent in deze repository zelf.
       ====================================================================== */
    grond: 'er was geen aanjager die de commerciële opvolging automatisch laat afgaan: `werkAf()` en '
      + '`maakOpvolgwachtrij()` kwamen buiten `api/rapport/opvolging.js` alleen in '
      + '`api/test/opvolging.test.mjs` voor — nul productie-aanroepers. Gevolg: de actie '
      + 'HERINNERING_GEGEVENS met een wachttijd van vijf dagen kon nooit afgaan. GEBOUWD IN DIT '
      + 'PAKKET: `api/rapport/opvolgronde.js` — de sweep over de GEREDE, niet-verlopen rapportages, '
      + 'die per dossier `plan()` en `werkAf()` aanroept en daarna de mailbacklog via '
      + '`mail.herkansAlles()` opruimt. Zij heeft drie grenzen: een droogloop die plant en niets '
      + 'uitvoert (§24), een weigering zonder adapters in plaats van per dossier een mislukking te '
      + 'boeken, en bewaren op schijf ALLEEN wanneer er werkelijk een boeking is — anders zet één '
      + 'ronde evenveel lege dossiers op schijf als er rapportages zijn. DE PRODUCTIE-AANROEPER staat '
      + 'in `maakRapportRoutes()`: een eigen interval (OPVOLGING_RONDE_MS, standaard 15 minuten, `0` '
      + 'zet hem uit) met een grendel tegen overlap, naast het bestaande interval van '
      + '`ruimVerlopenOp()`. GEMETEN OP DE PRODUCTIESTAND — geen contact in de opslag, `geleverd` '
      + 'gezet: één ronde brengt de lead van RAPPORTAGE_AANGEVRAAGD naar RAPPORTAGE_GELEVERD, een '
      + 'tweede ronde biedt niets opnieuw aan, en de interne leadtoewijzing is de enige actie die '
      + 'zonder adres doorgaat. 12 haken in api/test/opvolgronde.test.mjs, waarvan één op de CODE van '
      + 'api/rapport/index.js meet dat de aanroeper bestaat — een sweep met alleen een toets als '
      + 'aanroeper doet in productie niets',
    /* DE SONDE MEET DE EIGENSCHAP DIE HET GAT NOEMT — "nul productie-aanroepers"
       — en niet de vindplaats. `AFWEZIG_IN_CODE` is WAAR zolang het gebrek
       bestaat; `CODE` is waar zolang de reparatie staat. Hier het tweede, op de
       aanroep en met het commentaar eruit: de toelichting bij de registratie
       noemt het woord `opvolgronde` vaak. */
    sonde: { soort: 'CODE', pad: 'api/rapport/index.js', patroon: 'opvolgronde\\s*\\(' },
  },
  /* ══════════════ GEDICHT OP 6 DECEMBER 2026, EN DE SONDE HEEFT HET GEMELD ══
     Deze regel stond op GAT_STAAT_NOG met een sonde op de AANROEP
     `laatsteKnop(`. Die sonde werd op 6 december 2026 ONWAAR, en de poort van
     deze module zegt wat er dan moet gebeuren: bij `false` is GAT_STAAT_NOG
     niet meer de gemeten stand en hoort de regel opnieuw te worden gewogen.
     Dezelfde beweging als bij G-99a36e74 en G-634882c2: de regel verandert van
     KLASSE en de sonde meet dezelfde eigenschap de andere kant op.

     DE SONDE IS NIET VERLAAGD. Zij draagt HETZELFDE patroon — `laatsteKnop\s*\(`
     — en leest het nu met `AFWEZIG_IN_CODE`: waar zolang de pas die aanroep
     NIET meer doet. Er is geen tweede patroon bijgekomen en geen patroon
     weggehaald. De POSITIEVE kant van dezelfde reparatie staat in
     `reconciliatie.mjs`, op de functie die een REEKS knoppen herschrijft; die
     twee kunnen niet samen groen staan op een enkele herbenoeming.

     DE VOLLEDIGE GROND, met de tegenproef en beide uitslagen, staat in
     `reconciliatie.mjs`; die laag gaat hier bovendien voor. */
  'G-daef74dd': {
    uitkomst: 'GEDICHT_IN_DIT_PAKKET',
    klasse: 'AANTOONBAAR_OPGELOST',
    /* `pakket` IS ERUIT, en dat is geen verlies van herkomst. Dat veld zegt bij
       wie een gat BELEGD is; dit gat is niet meer belegd maar gebouwd, en de
       zeven andere GEDICHT_IN_DIT_PAKKET-regels dragen het daarom ook niet. Waar
       het heeft gelegen — `negen-commerciele-ingangen` — staat in de grond. */
    toets: 'scripts/seo/test/integratie-duurzaamheid.test.mjs',
    grond: 'de hero-CTA was niet aangesloten: `laatsteKnop()` in `scripts/seo/integreer-conversie.mjs` '
      + 'pakt met opzet alleen de LAATSTE primaire knop, en §21 vraagt beoordeling van de primaire én '
      + 'de secundaire CTA. Nagemeten op 5 december 2026: die functie staat er nog en is nog steeds '
      + 'de enige pas; de uitbreiding naar alle primaire knoppen is lokaal werk. Het ROUTEbesluit '
      + 'voor de 349 regiopagina\'s is een aparte post (G-a31824b2) en een directiebesluit. '
      + 'OPNIEUW GEMETEN OP 6 DECEMBER 2026, nu op de uitgeleverde pagina\'s in plaats van op de '
      + 'functie: 450 dragen een primaire knop, 394 dragen er meer dan één, en op 383 draagt de '
      + 'LAATSTE de conversieweg terwijl een EERDERE die niet draagt. Waar die eerdere knop heen '
      + 'wijst, is apart geteld: 349 keer /energieadvies, 20 keer /contact, 14 keer een ANKER op '
      + 'dezelfde pagina. Die laatste 14 zijn geen gebrek — een anker houdt de bezoeker op de '
      + 'pagina — dus gaat het gebrek over 369 pagina\'s. De negen commerciële ingangen horen er '
      + 'niet bij: hun eerste primaire knop wijst naar `#aanvragen` of naar de bewuste '
      + 'Calendly-uitzondering. Dit gat was BELEGD bij `negen-commerciele-ingangen`, dat de meting '
      + 'deed maar `scripts/seo/**` niet mocht wijzigen. '
      + 'GEDICHT OP 6 DECEMBER 2026 IN HET PAKKET `heroknop`: `laatsteKnop()` is weg en de pas gaat '
      + 'ELKE primaire knop langs die `magAansluiten()` goedkeurt. Nagemeten over dezelfde boom: de '
      + 'pas meldt 369 AANGESLOTEN waar hij er vóór de reparatie 399 ONGEWIJZIGD meldde, en op de '
      + 'uitgeleverde pagina\'s ging "beide primaire knoppen dragen de conversieweg" van 0 naar 369 '
      + 'terwijl de resterende 14 eerdere knoppen alle een ANKER op de eigen pagina zijn. De negen '
      + 'commerciële ingangen staan in de diff niet: `magAansluiten()` keurt een anker en een '
      + 'Calendly-bestemming niet goed',
    /* ══════════ DE SONDE DRAAGT HETZELFDE PATROON, DE ANDERE KANT OP ════════
       Zij stond op `CODE` met patroon `laatsteKnop\s*\(` — de AANROEP, met het
       commentaar eruit — en was daarmee waar zolang de pas op één knop per
       pagina werkte. Zij draagt NU HETZELFDE PATROON met `AFWEZIG_IN_CODE`:
       waar zolang die aanroep er niet meer is. Geen tweede patroon, geen
       verlaagde eis; dezelfde meting, de richting die bij de nieuwe klasse
       hoort.

       EN ZIJ STAAT NIET ALLEEN. Een sonde die alleen de AFWEZIGHEID van een
       naam meet, zou ook groen staan na een herbenoeming. De POSITIEVE helft —
       de functie die een REEKS knoppen herschrijft — staat in
       `reconciliatie.mjs`, en dat is de laag die in `verantwoording.mjs` vóór
       deze gaat. De twee zijn samen niet met een rename te bevredigen.

       WAAROM HIER GEEN ARTEFACTSONDE STAAT, en dat is een grens van deze laag
       en geen nalatigheid. De scherpste meting van dit gebrek is de uitgeleverde
       HTML — twee primaire knoppen die BEIDE een conversieweg dragen, een vorm
       die vóór de reparatie op geen enkele pagina voorkwam en erna op 369. Die
       soort (`AFWEZIG_IN_ARTEFACTEN`) woont in `verantwoording.mjs`, en deze
       module kent uitsluitend CODE, CODE_STRIKT en AFWEZIG_IN_CODE: zij meet
       code. Haar die soort hier geven kan alleen door de boomdoorloop te
       verdubbelen of door `verantwoording.mjs` te importeren — en dat laatste is
       een kring, want die module importeert deze. Die meting staat daarom in de
       toets `scripts/seo/test/integratie-duurzaamheid.test.mjs`, die haar over
       de hele boom uitvoert, en haar uitslag in de grond hierboven. */
    sonde: { soort: 'AFWEZIG_IN_CODE', pad: 'scripts/seo/integreer-conversie.mjs', patroon: 'laatsteKnop\\s*\\(' },
  },
  /* ══════════════ BEIDE HELFTEN GEDICHT, EN DE SONDE HEEFT HET GEMELD ══════
     Deze regel stond op GAT_STAAT_NOG met een sonde die het ADRES-EERST-patroon
     in `nietAls` opzocht. Die sonde werd op 5 december 2026 ONWAAR, en de poort
     van deze module zei precies wat er dan moet gebeuren: *"Bij `false` is de
     uitkomst GAT_STAAT_NOG niet meer de gemeten stand en hoort deze regel
     opnieuw te worden gewogen."* Dat is hier gedaan — dezelfde beweging als bij
     G-0c0980a0: de regel verandert van KLASSE en niet van sonde, en de sonde
     staat nu op het patroon van ná de reparatie. Dezelfde meting, de andere
     kant op.

     DE TWEE TOETSEN DIE DE REPARATIE TEGENHIELDEN, zijn meegegaan en niet
     weggehaald. De oude grond noemde ze bij naam als de reden dat dit gat bleef
     staan; `api/test/crm-naad.test.mjs` pinde het oude gedrag vast op een
     opstelling die `geleverd` WEL gezet had, zodat zijn eigen grond ("zonder
     adres is er geen levering") daar niet gold. Die toets meet nu beide standen
     apart. `api/test/intern-niveaus.test.mjs` bleek niet te breken: nagemeten
     101/101 over vijf ketensuites. */
  'G-99a36e74': {
    uitkomst: 'GEDICHT_IN_DIT_PAKKET',
    klasse: 'AANTOONBAAR_OPGELOST',
    toets: 'api/test/crm-naad.test.mjs',
    grond: 'de CRM-fasen van actie 2, 6 en 8 zijn in de productiestand bereikbaar. De oorzaak was '
      + 'de VOLGORDE van twee bezwaren in `nietAls` van RAPPORTAGE_VERSTREKKING: het adres werd '
      + 'eerst gewogen, en in de productiestand is er geen contact omdat `opslag.schoonAanvraag()` '
      + 'het e-mailadres bij het aanmaken weghaalt — wat zo hoort, want contactgegevens gaan naar '
      + 'het CRM en niet naar de rapportopslag. `geenOntvanger()` blokkeerde daardoor de HELE actie '
      + 'inclusief haar twee leadfasen, terwijl `geleverd` gevuld was; de leadstand bleef op '
      + 'RAPPORTAGE_AANGEVRAAGD en `volgendeStatussen()` staat maar één fase vooruit toe. '
      + '`geleverd` wordt nu EERST gewogen, en dat mag omdat het een feit is: api/rapport/index.js '
      + 'zet dat veld uitsluitend bij `mailUitkomst.ok`. Zonder levering én zonder adres blokkeert '
      + 'de hele actie nog steeds, en dat geval heeft zijn eigen toets. '
      + 'GEMETEN BEIDE KANTEN OP: api/test/crm-naad.test.mjs 50/50 met de reparatie en 49/50 met de '
      + 'oude volgorde terug; in een echte browserreis (/laadplein, desktop en mobiel, 17/17) '
      + 'boekt de actie "RAPPORTAGE_GEGENEREERD → RAPPORTAGE_GELEVERD" waar zij eerder afsloeg op '
      + '"er is geen e-mailadres bekend". De tweede helft van dit cluster — de 409 vóór het boeken, '
      + 'waardoor een tweede POST dezelfde mail opnieuw stuurde — was al gerepareerd; zie '
      + 'api/test/opvolging-grootboek-na-409.test.mjs',
    sonde: {
      soort: 'CODE',
      pad: 'api/rapport/opvolging.js',
      patroon: 'nietAls:\\s*\\(ctx\\)\\s*=>\\s*\\(ctx\\.geleverd',
    },
  },
  'G-a95b40d7': {
    uitkomst: 'GEDICHT_IN_DIT_PAKKET',
    klasse: 'AANTOONBAAR_OPGELOST',
    toets: 'scripts/release/test/opslagbackup.test.mjs',
    /* DIT GAT GING OVER DE MATRIX EN NIET OVER CODE, en de reden dat het eerst
       NIET hier zou worden gerepareerd was dat `requirements.mjs` de centrale
       matrix is en twee pakketten dezelfde rij laten aanraken precies is wat de
       werkstroomindeling moet voorkomen. DIE GROND IS VERVALLEN: de elf
       pakketten zijn samengevoegd, dus is er geen tweede pakket meer dat deze
       rij aanraakt, en §11 noemt BELEGD geen eindstatus.

       NAGEMETEN, EN ER IS MEER GEDREVEN DAN HET GAT ZEGT. De negen
       "Back-up en herstel"-clusters uit de terugmeldketen zijn alle negen
       nagelopen: zeven bleken gedicht (de ondergrens per onderdeel, de
       Capacity-vorm uit het product, de 342 profielen in plaats van 5, de
       dynamische §60-telling, opslagbackup.mjs, herstel-opslaglaag.test.mjs
       en rollback-git.test.mjs bestaan alle). Queueherstel stond nog open en
       is in de vorige ronde gebouwd. Dit was de negende. */
    grond: 'de matrix verbond de bestaande back-upketen niet aan §60. Nagemeten op 5 december 2026 '
      + 'op PROD-04 als data: `implementatie` noemde uitsluitend `herstelproef.mjs` en `test` '
      + 'uitsluitend `releasepoorten.test.mjs`, terwijl `scripts/release/opslagbackup.mjs`, '
      + '`test/herstel-opslaglaag.test.mjs`, `test/rollback-git.test.mjs` en de in CI getoetste '
      + 'PostgreSQL-keten onder `intelligence/src/ops/` alle bestaan. Het bewijsveld was óók '
      + 'verouderd: het zei "zeven onderdelen op HERSTELD 7/7" en "voert geen enkele git-handeling '
      + 'uit", terwijl de proef vandaag NEGEN onderdelen draait (alle PASS) en er een eigen '
      + 'rollback-git-toets naast staat. Een lezer van alleen PROD-04 concludeerde dat er minder is '
      + 'dan er is. GEDICHT IN DIT PAKKET: PROD-04 noemt nu vijf implementatielagen en acht '
      + 'toetsen, en het bewijsveld is vervangen door de meting van vandaag — HERSTELD 9/9, '
      + 'EINDOORDEEL PASS, negatieve proef GOED, plus 42/42 groen over de drie lokale back-uptoetsen '
      + 'die de rij niet noemde. Dat de intelligence-keten in CI wordt getoetst is in '
      + '.github/workflows/poort.yml gelezen en niet aangenomen; die vier TypeScript-toetsen zijn in '
      + 'deze sessie NIET GEDRAAID en staan als BESTAAND opgeschreven',
    sonde: {
      soort: 'REQUIREMENT_NOEMT',
      id: 'PROD-04',
      patroon: 'opslagbackup|ops/backup|rollback-git|herstel-opslaglaag',
    },
  },
  /* ══════════════════════════════════════════════════════════════════════════
     GEDICHT IN DE RAPPORTRONDE VAN 5 DECEMBER 2026
     --------------------------------------------------------------------------
     Deze twee stonden hier op GAT_STAAT_NOG met een sonde die het gebrek mat.
     Het gebrek is in het pakket `rapport` weggewerkt, dus meten die sondes nu
     `false` — en een sonde die zijn eigen regel tegenspreekt, hoort niet te
     blijven staan: `controleer()` in verantwoording.mjs maakt daar terecht rood
     op. Hun uitkomst gaat naar GEDICHT_IN_DIT_PAKKET en hun sonde meet de
     REPARATIE. De volledige grond, met de tegenproef en beide uitslagen, staat
     in `reconciliatie.mjs`; die laag gaat hier bovendien voor.
     ══════════════════════════════════════════════════════════════════════════ */
  'G-634882c2': {
    uitkomst: 'GEDICHT_IN_DIT_PAKKET',
    klasse: 'AANTOONBAAR_OPGELOST',
    toets: 'scripts/rapport/test/businesscase.test.mjs',
    grond: 'tien van de twintig onderwerpen van §8 niveau 3 werden niet gedimensioneerd of '
      + 'gewaardeerd. Nagemeten op 5 december 2026 waren dat er negen; na de rapportronde van '
      + 'dezelfde dag VIER. Twee reparaties, beide zonder nieuwe prijs: `investeringsindicatie()` '
      + 'geeft haar al berekende bedragen terug per §8-onderwerp (`per_onderwerp`), waardoor PV, '
      + 'batterij, Laadpleinontwerp, EMS en — via de vermogensbesparing — Peak shaving van '
      + 'GEDIMENSIONEERD naar GEWAARDEERD gaan; en `dimensioneerLaadbalancering()` rekent het '
      + 'gelijktijdige laadvermogen tegen het gecontracteerde transportvermogen, waarmee Dynamische '
      + 'load balancing van ONTBREEKT naar GEDIMENSIONEERD gaat. Wat overblijft — klimaat, carport, '
      + 'flexibiliteit — wacht op een prijspost en staat in `OPLOSSINGEN_ZONDER_REKENPAD` met de '
      + 'post die ervoor nodig is',
    sonde: {
      soort: 'CODE_STRIKT',
      pad: 'scripts/rapport/businesscase.mjs',
      patroon: 'export function dimensioneerLaadbalancering',
    },
  },
  'G-e24bb945': {
    uitkomst: 'GEDICHT_IN_DIT_PAKKET',
    klasse: 'AANTOONBAAR_OPGELOST',
    /* UIT DE RONDE-3-SET EN NIET UIT RONDE 1 OF 2. Deze regel stond al in
       `verantwoording.mjs`, met de grond uit de terugmelding van ronde 3 en
       zonder sonde. Dat is een andere grond dan "de ronde heeft niets
       teruggemeld", en daarom staat zij hier. */
    keten: 'RONDE3',
    toets: 'scripts/rapport/kansen/test/niveau2-naad.test.mjs',
    /* DE FORMULERING VAN HET GAT WAS AL ÉÉN KEER ONWAAR GEWORDEN terwijl de
       grond het niet was: het register zei dat de vier uitkomsten "nergens in
       de repository" voorkwamen, en zij stonden in `kansen/assen.mjs`. Wat er
       niet was, was de TOEKENNING. Die is er nu. */
    grond: 'de vier uitkomsten van de financiële as worden toegekend. Nagemeten op 5 december 2026 '
      + 'kende `financieleAs()` uitsluitend GEEN_VERBRUIK, GEEN_PRIJS en ONBEKEND toe; sinds de '
      + 'rapportronde van dezelfde dag kent `financieelOordeel()` in `kansen/matrix.mjs` '
      + 'FINANCIEEL.RENDABEL, WAARSCHIJNLIJK, MARGINAAL en NIET_RENDABEL toe. De grond waarop dit '
      + 'gat bleef staan — "er is geen vastgestelde rendabiliteitsstaffel om de andere vier aan te '
      + 'hangen" — is daarmee vervallen EN NIET OMZEILD: er komt geen staffel bij. Het oordeel rust '
      + 'op de netto contante waarde (die de disconteringsvoet al meerekent) en op de '
      + 'terugverdientijd tegen `AANNAMES.levensduurJaar`, twee grootheden die de rekenkern al '
      + 'oplevert. `businesscase()` is de productieaanroeper: het oordeel over het pakket staat in '
      + 'de uitkomst, met een marginaal oordeel per oplossing die een scenario isoleert',
    sonde: {
      soort: 'CODE_STRIKT',
      pad: 'scripts/rapport/kansen/matrix.mjs',
      patroon: 'FINANCIEEL\\.RENDABEL',
    },
  },

  /* ───────── de keten had gelijk, en nu staat er een codemeting onder ───── */
  'G-0a733e02': {
    uitkomst: 'GAT_IS_GEDICHT',
    klasse: 'AANTOONBAAR_OPGELOST',
    commit: null,
    grond: 'de ontbrekende-postenlijst in het 422-antwoord was altijd leeg omdat `watOntbreekt()` '
      + 'zonder argumenten werd aangeroepen. Nagemeten op 5 december 2026: de interne route geeft de '
      + 'invoer mee (`watOntbreekt({ invoer: … })`) en de code schrijft het verschil er zelf bij — '
      + 'zonder invoer 0 ontbrekende posten en `volledig: true`, met invoer 10 en `volledig: false`',
    sonde: {
      soort: 'CODE',
      pad: 'api/rapport/intern-niveaus.js',
      patroon: 'watOntbreekt\\(\\{\\s*invoer',
    },
  },
  'G-c937f6e6': {
    uitkomst: 'GAT_IS_GEDICHT',
    klasse: 'AANTOONBAAR_OPGELOST',
    commit: null,
    toets: 'scripts/rapport/test/kansenfiguur.test.mjs',
    grond: 'de Opportunity Matrix als figuur (§29) werd nergens gerenderd: `kansenMatrix()` had nul '
      + 'aanroepers buiten zijn eigen toets. Nagemeten op 5 december 2026: '
      + '`scripts/rapport/modules.mjs` importeert de functie en roept haar aan, en er is een eigen '
      + 'toets die de aansluiting vastlegt',
    sonde: { soort: 'CODE', pad: 'scripts/rapport/modules.mjs', patroon: 'svg = kansenMatrix\\(' },
  },
  'G-106269be': {
    uitkomst: 'GAT_IS_GEDICHT',
    klasse: 'AANTOONBAAR_OPGELOST',
    commit: null,
    grond: 'scenario\'s en gevoeligheidsanalyses waren vaste lijsten in de code. Nagemeten op '
      + '5 december 2026: `businesscase.mjs` draagt `SCENARIO_ASSEN` met de toegestane assen en hun '
      + 'grenzen, `keurScenarios()` die een meegegeven lijst keurt, en `SCENARIOS_STANDAARD` als '
      + 'STANDAARD in plaats van als enige mogelijkheid. Een lege lijst is daarbij een keuze en geen '
      + 'ontbrekende opgaaf',
    sonde: { soort: 'CODE', pad: 'scripts/rapport/businesscase.mjs', patroon: 'export function keurScenarios' },
  },
  'G-fc15bbb3': {
    uitkomst: 'GAT_IS_GEDICHT',
    klasse: 'AANTOONBAAR_OPGELOST',
    commit: '5328519e',
    toets: 'scripts/authority/test/pr.test.mjs',
    /* DIT WAS MIJN EIGEN VEROUDERDE CLASSIFICATIE, en zij stond er een uur.
       Ik had hem op GAT_STAAT_NOG gezet op grond van de tekst van het register
       — drie woorden die "nergens in de repo" zouden voorkomen — en de sonde
       zei onwaar. Gemeten: het PR-proces, de materialen en de doellijstvorm
       staan sinds 5328519e in `scripts/authority/pr/`, met 33 groene toetsen.
       Precies de fout die deze module hoort te vinden, hier op haar eigen
       regel. */
    grond: '§28 Digitale PR vroeg een herhaalbaar proces, concrete PR-materialen en doellijsten. '
      + 'Nagemeten op 5 december 2026: `scripts/authority/pr/proces.mjs` draagt de ONDERDELEN, de '
      + 'DOELLIJSTVORM en `keurDoellijstregel()`, en `materialen.mjs` draagt `kernbewering()`, '
      + '`citeerbareFeiten()`, `publicatiekalender()` en `bouwMaterialen()`. '
      + 'scripts/authority/test/pr.test.mjs is 33/33 groen. De formulering van het gat — de woorden '
      + 'perslijst, mediaregister en publicatiekalender komen nergens voor — is daarmee onwaar '
      + 'geworden; §28 verbiedt nog steeds de outreach zelf, en dat is geen gat',
    sonde: {
      soort: 'CODE_STRIKT',
      pad: 'scripts/authority/pr/materialen.mjs',
      patroon: 'export function publicatiekalender',
    },
  },
  'G-4c6b6f3e': {
    uitkomst: 'GAT_IS_GEDICHT',
    klasse: 'AANTOONBAAR_OPGELOST',
    commit: null,
    toets: 'scripts/rapport/zon/test/eenheid-van-rekenen.test.mjs',
    /* DE ANKERS VAN DE GROND ZIJN WEG, EN DAT IS HIER HET BEWIJS EN NIET HET
       PROBLEEM. De toelichting noemt `dakUit()` in businesscase.mjs:105-122;
       die functie bestaat nergens meer in de gevolgde code. Dat kon twee
       dingen betekenen — de reparatie heeft haar weggehaald, of de grond is
       onvindbaar geworden — en het register beslist: reviewbevindingen.md
       voert bevinding 15 op als OPGELOST met een toetssuite erbij. */
    grond: 'twee rekenpaden voor kWp: de offerte prijsde een ander vermogen dan de dakmodule gaf '
      + '(reviewbevinding 15). Nagemeten op 5 december 2026: `dakUit()` bestaat niet meer, '
      + 'businesscase.mjs leest het dakoppervlak uit het rekenkernveld in plaats van uit de gedrukte '
      + 'tekst, en reviewbevindingen.md voert bevinding 15 op als OPGELOST met de suite '
      + '"bevinding 15 · niveau 3 prijst het getal van de rapportage"',
    sonde: {
      soort: 'CODE',
      pad: 'scripts/rapport/zon/test/eenheid-van-rekenen.test.mjs',
      patroon: 'bevinding 15',
    },
  },
};

/* ============================================================================
   DE ANKERS — is de grond van een terugmeldregel nog na te meten?
   ----------------------------------------------------------------------------
   Elke toelichting in `register.json` noemt bestanden, vaak met regelnummers.
   Deze laag doet er precies één ding mee: bestaat dat bestand nog in deze boom?

   DRIE UITKOMSTEN, en de derde is de reden dat dit drietallig is:
     true  — minstens één genoemd pad bestaat; de grond is na te meten
     false — er zijn paden genoemd en GEEN ervan bestaat; de grond is in deze
             boom niet na te meten
     null  — de toelichting noemt geen enkel pad

   DE BASISNAAMROUTE. Een toelichting schrijft vaak `financieel/projectprijzen.mjs`
   of alleen `grafiek.mjs`. Een naam die in de boom PRECIES ÉÉN bestand aanwijst,
   geldt als dat bestand; wijst hij er twee aan, dan is hij onvindbaar en niet
   geraden. Dat is dezelfde regel als in `gedeeltelijk.mjs`: liever onvindbaar
   dan een gok die als meting leest.
   ========================================================================== */

const PADPATROON = /\b((?:[A-Za-z0-9_.-]+\/)*[A-Za-z0-9_.-]+\.(?:mjs|json|jsonl|tsx|ts|js|html|md|xml|css|sql|yml|yaml))/g;

let boomIndex = null;
function boom() {
  if (boomIndex !== null) return boomIndex;
  let paden = [];
  try {
    paden = execFileSync('git', ['ls-files'], { cwd: WORTEL, encoding: 'utf8' }).split('\n').filter(Boolean);
  } catch { /* geen git: de ankerlaag meldt NIET GEMETEN */ }
  const perBasis = new Map();
  for (const p of paden) {
    const b = basename(p);
    if (!perBasis.has(b)) perBasis.set(b, []);
    perBasis.get(b).push(p);
  }
  boomIndex = { paden: new Set(paden), perBasis, leeg: paden.length === 0 };
  return boomIndex;
}

/** Lost één genoemd pad op tegen de boom, of meldt waarom het niet lukt. */
export function losPadOp(genoemd) {
  const b = boom();
  if (b.leeg) return { ok: null, waarom: 'git ls-files gaf niets; de boom is niet gelezen' };
  if (b.paden.has(genoemd)) return { ok: true, pad: genoemd, hoe: 'volledig pad' };
  const kandidaten = b.perBasis.get(basename(genoemd)) || [];
  const staart = kandidaten.filter((k) => k === genoemd || k.endsWith(`/${genoemd}`));
  if (staart.length === 1) return { ok: true, pad: staart[0], hoe: 'staart van het pad' };
  if (kandidaten.length === 1) return { ok: true, pad: kandidaten[0], hoe: 'unieke basisnaam' };
  if (kandidaten.length > 1) {
    return { ok: false, waarom: `${basename(genoemd)} wijst ${kandidaten.length} bestanden aan` };
  }
  return { ok: false, waarom: `${genoemd} bestaat niet in deze boom` };
}

/**
 * De clusters waarvan de uitkomst op de terugmeldketen rust: alles wat in ronde
 * 1 of ronde 2 is gesloten. Die definitie staat in `herkomst.mjs` en niet in
 * `verantwoording.mjs`, zodat deze module niets van haar afnemer hoeft te weten.
 */
export function ketenclusters() {
  const boek = boekhouding();
  return [...new Set([...boek.indexen.ronde1, ...boek.indexen.ronde2])].sort((a, b) => a - b);
}

/**
 * Vijf clusters dragen GEEN enkel oplosbaar anker, elk met de gemeten reden.
 *
 * TWEE REDENEN, en zij zijn verschillend. Een pad onder `uitvoer/` is niet
 * gevolgd, dus bestaat het in een verse boom niet — dat is de val die deze week
 * is opgeschreven: een toets die zijn omgeving vastpint in plaats van een
 * koppeling. Een BASISNAAM die twee bestanden aanwijst is iets anders: het
 * bestand bestaat wel, maar de toelichting zegt niet welke van de twee, en
 * raden zou een gok als meting laten lezen.
 */
export const ZONDER_ANKER = {
  'G-f3da4a6e': 'het enige genoemde pad staat onder `uitvoer/`, en die map is niet gevolgd',
  'G-2ffa36ba': '`render.mjs` wijst twee gevolgde bestanden aan; raden zou een meting nabootsen',
  'G-67f05811': '`bronmeting.mjs` wijst twee gevolgde bestanden aan',
  'G-ef4ca162': '`licentiepoort.mjs` wijst twee gevolgde bestanden aan',
  'G-a3663d0b': '`cli.mjs` wijst vier gevolgde bestanden aan',
};

export function ankers() {
  const idx = new Map(REGISTER.gaten.map((g) => [g.id, g]));
  const rijen = [];
  for (const i of ketenclusters()) {
    const hoofd = CLUSTERS[i].leden[0];
    const g = idx.get(hoofd);
    const genoemd = [...new Set([...String(g?.toelichting || '').matchAll(PADPATROON)].map((m) => m[1]))];
    const aanwezig = [];
    const onvindbaar = [];
    let nietGelezen = false;
    for (const p of genoemd) {
      const u = losPadOp(p);
      if (u.ok === true) aanwezig.push(u.pad);
      else if (u.ok === false) onvindbaar.push(`${p} — ${u.waarom}`);
      else nietGelezen = true;
    }
    let stand;
    if (nietGelezen || !genoemd.length) stand = null;
    else stand = aanwezig.length > 0;
    rijen.push({
      gat: hoofd, cluster: i, genoemd, aanwezig, onvindbaar, stand,
    });
  }
  return rijen;
}

/* ============================================================================
   DE AFLEIDING EN DE CONTROLES
   ========================================================================== */
export function nameet() {
  const idx = new Map(REGISTER.gaten.map((g) => [g.id, g]));
  const boek = boekhouding();
  const keten = new Set(ketenclusters().map((i) => CLUSTERS[i].leden[0]));
  const ronde3 = new Set(boek.indexen.ronde3.map((i) => CLUSTERS[i].leden[0]));

  const rijen = Object.entries(NAMETING).map(([gat, r]) => ({
    gat,
    ...r,
    wat: idx.get(gat)?.wat ?? null,
    /* GEMETEN, niet verklaard: waar rustte de uitkomst van dit gat op? */
    gemeten_keten: keten.has(gat) ? 'RONDE1_2' : (ronde3.has(gat) ? 'RONDE3' : null),
    sonde_uitslag: draaiEigenSonde(r.sonde),
  }));

  const ank = ankers();
  const perStand = { na_te_meten: 0, niet_na_te_meten: 0, geen_anker: 0 };
  for (const a of ank) {
    if (a.stand === true) perStand.na_te_meten += 1;
    else if (a.stand === false) perStand.niet_na_te_meten += 1;
    else perStand.geen_anker += 1;
  }

  const perUitkomst = Object.create(null);
  for (const k of Object.keys(UITKOMSTEN)) perUitkomst[k] = 0;
  for (const r of rijen) perUitkomst[r.uitkomst] = (perUitkomst[r.uitkomst] ?? 0) + 1;

  /* ── de controles die deze nameting VEROUDERD maken ───────────────────── */

  /* Een sonde die onwaar is geworden: de uitkomst hierboven is niet meer de
     gemeten stand. Dat is precies waarvoor deze module bestaat. */
  const tegenstrijdig = rijen
    .filter((r) => r.sonde_uitslag === false)
    .map((r) => `${r.gat} (${r.uitkomst}): sonde zegt false`);

  /* Een regel zonder sonde zou een classificatie in proza zijn. */
  const zonderSonde = rijen.filter((r) => !r.sonde).map((r) => r.gat);

  /* Een soort die deze module niet kent, geeft `undefined` en geen meting. */
  const onbekendeSoort = rijen
    .filter((r) => r.sonde_uitslag === undefined)
    .map((r) => `${r.gat} → ${r.sonde?.soort}`);

  /* Een nagemeten gat dat niet bestaat, of dat op GEEN terugmeldregel rustte:
     dan meet deze module iets anders dan zij belooft. Een gat uit de ronde-3-set
     mag er wél bij staan — die regels dragen hun grond uit de terugmelding van
     ronde 3 — maar het moet er dan STAAN, want het is een andere grond. */
  const onbekendGat = rijen.filter((r) => !idx.has(r.gat)).map((r) => r.gat);
  const buiten_de_keten = rijen
    .filter((r) => r.gemeten_keten === null)
    .map((r) => r.gat);
  const ketendrift = rijen
    .filter((r) => (r.keten ?? 'RONDE1_2') !== r.gemeten_keten)
    .map((r) => `${r.gat}: verklaard ${r.keten ?? 'RONDE1_2'}, gemeten ${r.gemeten_keten}`);

  /* Een `GAT_STAAT_NOG` zonder pakket zou nergens belegd zijn. */
  const zonderPakket = rijen
    .filter((r) => r.klasse === 'BELEGD_BIJ_ANDER_PAKKET' && !r.pakket)
    .map((r) => r.gat);

  /* De verklaarde ankerloze clusters moeten de GEMETEN ankerloze clusters
     zijn. Verdwijnt er een bestand uit de boom, dan komt er een cluster bij en
     wordt deze lijst rood — en dat is het doel van deze laag. */
  const gemetenZonderAnker = ank.filter((a) => a.stand === false).map((a) => a.gat).sort();
  const verklaard = Object.keys(ZONDER_ANKER).sort();
  const ankerdrift = [
    ...gemetenZonderAnker.filter((g) => !verklaard.includes(g)).map((g) => `${g} heeft geen reden`),
    ...verklaard.filter((g) => !gemetenZonderAnker.includes(g)).map((g) => `${g} heeft nu wél een anker`),
  ];

  return {
    ketenclusters: keten.size,
    nagemeten: rijen.length,
    niet_nagemeten: keten.size - rijen.filter((r) => r.gemeten_keten === 'RONDE1_2').length,
    per_uitkomst: perUitkomst,
    weerspreekt_de_keten: rijen.filter((r) => UITKOMSTEN[r.uitkomst]?.weerspreekt_de_keten).length,
    sondes_waar: rijen.filter((r) => r.sonde_uitslag === true).length,
    sondes_onwaar: rijen.filter((r) => r.sonde_uitslag === false).length,
    sondes_niet_gemeten: rijen.filter((r) => r.sonde && r.sonde_uitslag === null).length,
    ankers: perStand,
    tegenstrijdig,
    zonder_sonde: zonderSonde,
    onbekende_soort: onbekendeSoort,
    onbekend_gat: onbekendGat,
    buiten_de_keten,
    ketendrift,
    zonder_pakket: zonderPakket,
    ankerdrift,
    rijen,
    ankerrijen: ank,
  };
}

export const FOUTLIJSTEN = Object.freeze([
  'tegenstrijdig', 'zonder_sonde', 'onbekende_soort', 'onbekend_gat',
  'buiten_de_keten', 'ketendrift', 'zonder_pakket', 'ankerdrift',
]);

export function verouderd(uitslag) {
  return FOUTLIJSTEN.some((k) => (uitslag[k] ?? []).length > 0);
}

/* ───────────────────────────────── stand ───────────────────────────────── */

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const u = nameet();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(u, null, 2));
  } else {
    console.log(`NAMETING · ${u.nagemeten} van de ${u.ketenclusters} terugmeldclusters zijn in deze `
      + 'sessie op de code nagemeten\n');
    for (const [k, n] of Object.entries(u.per_uitkomst)) {
      if (!n) continue;
      console.log(`  ${String(n).padStart(3)}  ${k.padEnd(22)} ${UITKOMSTEN[k].wat}`);
    }
    console.log(`\n  ${u.weerspreekt_de_keten} van de ${u.nagemeten} WEERSPREKEN de terugmeldketen`);
    console.log(`  ${u.niet_nagemeten} clusters zijn NIET nagemeten — dat is geen uitspraak over hen`);
    console.log('\nSONDES — uitgevoerd in deze run, drietallig');
    console.log(`  ${u.sondes_waar} waar · ${u.sondes_onwaar} onwaar · ${u.sondes_niet_gemeten} NIET GEMETEN`);
    console.log('\nANKERS — is de grond van een terugmeldregel in deze boom na te meten?');
    console.log(`  ${u.ankers.na_te_meten} met een bestaand bestand in de eigen toelichting`);
    console.log(`  ${u.ankers.niet_na_te_meten} noemen uitsluitend bestanden die hier niet bestaan`);
    console.log(`  ${u.ankers.geen_anker} noemen geen enkel bestand — NIET GEMETEN, geen nul`);
    for (const [gat, reden] of Object.entries(ZONDER_ANKER)) console.log(`     ${gat}  ${reden}`);
    console.log('\nPER GAT');
    for (const r of u.rijen) {
      const merk = UITKOMSTEN[r.uitkomst]?.weerspreekt_de_keten ? 'TEGEN' : 'eens ';
      const s = r.sonde_uitslag === true ? 'sonde waar' : r.sonde_uitslag === false ? 'SONDE ONWAAR' : 'niet gemeten';
      console.log(`  ${merk} ${r.gat}  ${r.uitkomst.padEnd(22)} ${(r.pakket || '').padEnd(28)} ${s}`);
    }
    for (const naam of FOUTLIJSTEN) {
      const lijst = u[naam] ?? [];
      if (!lijst.length) continue;
      console.log(`\n${naam.replace(/_/g, ' ').toUpperCase()} (${lijst.length}):`);
      for (const x of lijst) console.log(`   ${x}`);
    }
    console.log(`\nEINDOORDEEL NAMETING = ${verouderd(u) ? 'VEROUDERD' : 'PASS'}`);
  }
  if (verouderd(u)) process.exitCode = 1;
}
