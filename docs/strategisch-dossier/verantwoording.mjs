/* ============================================================================
   §5 — DE VOLLEDIGE VERANTWOORDING VAN DE 303 GATEN
   ----------------------------------------------------------------------------
   §5 vraagt per gat precies één van vijf uitkomsten, met bewijs:

     AANTOONBAAR_OPGELOST · DUBBEL · ZELF_UITVOERBAAR_OPEN ·
     EXTERN_GEBLOKKEERD · NIET_VAN_TOEPASSING

   en een zesde die deze ronde erbij hoort, omdat twaalf andere pakketten
   gelijktijdig aan dezelfde gaten werken: BELEGD_BIJ_ANDER_PAKKET.

   ─────────────────── WAAROM DIT GEEN DOCUMENT MAG ZIJN ──────────────────────
   Een classificatie in proza veroudert stil. Dat is in deze repository geen
   vermoeden: NET-01 en GEO-01 stonden op GEDEELTELIJK met een bewijsveld dat
   zei dat er werk lag, terwijl dat werk al gedaan was. Twee van de
   eenentwintig, in één ronde.

   Daarom draagt elke regel hier een SONDE: een machinale controle die bij het
   draaien wordt UITGEVOERD. Zegt de regel "opgelost" en zegt de sonde nee, dan
   is de classificatie rood — niet de code. Zegt de regel "open" en zegt de
   sonde dat het gat gedicht is, dan is zij óók rood. Dat tweede geval is het
   belangrijkste: het is precies hoe NET-01 en GEO-01 te laat werden gevonden.

   Een sonde kent drie uitkomsten: `true`, `false` en `null`. `null` betekent
   NIET GEMETEN — een sonde die niet kon draaien, bijvoorbeeld omdat git
   ontbreekt. Dat is niet hetzelfde als `false`, en het mag ook niet als `false`
   worden gelezen; een stille nul zou een onbekende stand in een uitspraak
   veranderen.

   ──────────────────────── VIER SOORTEN GROND ────────────────────────────────
   `grondsoort` zegt waar de grond VANDAAN komt, want dat bepaalt hoe stevig
   hij is. Gemeten op 5 december 2026 staat de verdeling op 60 · 196 · 33 · 14 —
   zij stond op 47 · 209 voordat `gaten/nameting.mjs` dertien terugmeldregels
   tegen de code legde en er acht weersprak:

     CODEMETING      — in deze sessie op de code of de artefacten gemeten, met
                       de sonde die die meting in elke run herhaalt.
     TERUGMELDKETEN  — afgeleid uit de terugmeldregisters: de ronde die het
                       cluster bezat heeft het NIET teruggemeld, en haar
                       integratiecommit staat in de historie. Dat is een
                       verwijzing naar een commit, en geen codemeting. DEZE
                       GROND IS DE ZWAKSTE VAN DE VIER, en hoe zwak is gemeten:
                       van dertien nagemeten regels weerspraken ACHT de keten.
                       Zie `gaten/nameting.mjs`; de 190 andere staan daar als
                       niet nagemeten geteld, en dat is geen uitspraak over hen.
     DOSSIER         — overgenomen uit `externe-blokkades.md`, dat de 33
                       niet-zelfstandige clusters één voor één aan §26 heeft
                       gelegd.
     REGISTER        — rechtstreeks uit `register.json`: de 14 gaten die bij
                       het ontdubbelen in een ander cluster zijn opgegaan
                       dragen hun eigen formulering, requirements, onderdeel en
                       §5-soort uit dat bestand.

   Deze module VERHOOGT GEEN ENKELE STATUS en schrijft niets weg. Een gat gaat
   dicht door de reparatie en de meting die erbij hoort, niet doordat hier een
   woord naast komt te staan.

   Draaien: node docs/strategisch-dossier/verantwoording.mjs [--json]
   ========================================================================== */

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zonderCommentaar, zonderTekenreeksen } from '../../scripts/qa/statisch.mjs';
import { CLUSTERS, REGISTER, indexeer, boekhouding, volledigCluster } from './gaten/herkomst.mjs';
/* ============================================================================
   DE NAMETING STAAT IN EEN EIGEN MODULE, EN ZIJ GAAT HIER VOOR
   ----------------------------------------------------------------------------
   `gaten/nameting.mjs` heeft twaalf gaten waarvan de uitkomst op de
   TERUGMELDKETEN rustte, in deze sessie tegen de code gelegd. Zeven van die
   twaalf weerspreken die keten. Haar regels gaan hieronder VOOR op de afleiding
   uit de rondes en voor op de twee tabellen in dit bestand: een codemeting
   verslaat een commitverwijzing, altijd.

   Zij staat in een eigen bestand omdat de afhankelijkheid één kant op moet
   lopen — nameting.mjs leest `herkomst.mjs` en de matrix, en weet van dit
   bestand niets. Haar twee sondesoorten worden hier BIJGESCHAKELD en niet
   nagebouwd.
   ========================================================================== */
import { NAMETING, SONDESOORTEN_EXTRA, UITKOMSTEN as NAMETINGUITKOMSTEN } from './gaten/nameting.mjs';
/* ============================================================================
   EN BOVEN DE NAMETING STAAT DE §11-RECONCILIATIE
   ----------------------------------------------------------------------------
   `gaten/reconciliatie.mjs` behandelt de 47 gaten die deze module als
   BELEGD_BIJ_ANDER_PAKKET afsloot. §11 van de activeringsopdracht is daar hard
   over — *"De status BELEGD_BIJ_ANDER_PAKKET is geen definitieve eindstatus"* —
   en de elf pakketten waarnaar zij waren doorgeschoven zijn samengevoegd. De
   vraag is dus niet meer wie het doet maar OF het is gebeurd.

   WAT DAT HIER VERANDERT, en het is meer dan een woord:

     · BELEGD IS GEEN EINDSTAND MEER. `eindstand_11` zegt per klasse of §11 haar
       als eindstand toestaat, en `belegd_is_geen_eindstand` wordt rood zodra een
       regel die stand nog draagt. Dat is een EIGENSCHAP: ook een klasse die
       later bijkomt, is geen eindstand totdat iemand haar die vlag geeft.
     · ACHT VAN DE 47 ZIJN VAN KLASSE VERANDERD, elk op een meting van 5
       december 2026. Twee van die acht stonden open terwijl zij gedicht waren,
       en hun sonde keek naar het bestand van vóór de reparatie.
     · DE OVERIGE 39 GAAN NAAR ZELF_UITVOERBAAR_OPEN. Hun eigen sonde meet het
       gebrek nog, dus is de functionaliteit niet geleverd; de overdracht
       vervalt maar het werk blijft staan.

   EN DAARMEE ZIJN ER TWEE EINDOORDELEN, want het zijn twee vragen. `verouderd()`
   gaat over de CLASSIFICATIES — een sonde die zijn regel tegenspreekt, een
   verwijzing naar niets, een overdracht naar een eigenaar die niet bestaat — en
   zet de exitcode om. `openstaandWerk()` gaat over de STAND VAN HET WERK en doet
   dat niet. Die grens is niet hier verzonnen: `scripts/oplevering.mjs` noemt
   deze meting blokkerend en schrijft erbij waarop, namelijk *"niet op het AANTAL
   open gaten, want dat is de stand van het werk"*.

   §32 — *"Geen algemene PASS wanneer zelfstandig oplosbare essentiële
   functionaliteit ontbreekt"* — wordt daarom afgedwongen door de poort die
   daarvoor is: criterium 1 en criterium 3 van `scripts/release/eindcriteria.mjs`
   lezen deze uitvoer en staan beide op NIET GEHAALD. Die twee signalen door
   elkaar halen zou rood laten zeggen dat er iets mis is zonder te zeggen wat —
   en dan is niet meer te zien welke van de twee is opgelost als het groen wordt.
   ========================================================================== */
import {
  HERCLASSIFICATIE, SONDE_ERBIJ, BELEGD_BIJ_OPLEVERING, EINDSTANDEN_11,
  SONDESOORTEN_EXTRA_11, isEindstand, grondVanOpheffing,
  BUITEN_DE_OVERDRACHT_MET_REDEN,
} from './gaten/reconciliatie.mjs';
/* De matrix wordt hier UITSLUITEND GELEZEN, voor de vraag welk requirement geen
   gat draagt. Deze module verzet geen status; de toets bewijst dat door op de
   code -- commentaar en tekenreeksen eruit -- te zoeken op een statuszetting. */
import { REQUIREMENTS } from './requirements.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/* ─────────────────────────────── de klassen ────────────────────────────── */

export const KLASSEN = {
  AANTOONBAAR_OPGELOST: {
    sleutel: 'AANTOONBAAR_OPGELOST',
    wat: 'het gat is gedicht en er is een commit of een toets die dat aanwijst',
    open: false,
    vraagt_bewijs: true,
  },
  DUBBEL: {
    sleutel: 'DUBBEL',
    wat: 'hetzelfde gat staat onder een ander id of in een ander cluster',
    open: false,
    vraagt_bewijs: true,
  },
  ZELF_UITVOERBAAR_OPEN: {
    sleutel: 'ZELF_UITVOERBAAR_OPEN',
    wat: 'het gat staat open, niemand anders is eigenaar, en het hoort hier gebouwd te worden',
    open: true,
    vraagt_bewijs: false,
  },
  EXTERN_GEBLOKKEERD: {
    sleutel: 'EXTERN_GEBLOKKEERD',
    wat: 'een externe toegang, een juridische toestemming of een bevoegd besluit ontbreekt aantoonbaar',
    open: true,
    vraagt_bewijs: true,
  },
  NIET_VAN_TOEPASSING: {
    sleutel: 'NIET_VAN_TOEPASSING',
    wat: 'de uitkomst is het juiste antwoord en verdwijnt niet door er werk in te stoppen',
    open: false,
    vraagt_bewijs: true,
  },
  BELEGD_BIJ_ANDER_PAKKET: {
    /* DE ZESDE, en zij staat er omdat de vijf van §5 haar niet dekken. Deze
       ronde draait dertien pakketten gelijktijdig. Een gat dat bij een ander
       pakket ligt is niet opgelost, niet dubbel, niet extern geblokkeerd en
       niet van de orde — en het hier als ZELF_UITVOERBAAR_OPEN opschrijven zou
       twee pakketten hetzelfde bestand laten aanraken.

       HAAR BEWIJS IS DE PAKKETNAAM, niet een commit: er is nog niets om naar
       te verwijzen. Daarom staat `vraagt_bewijs` hier op false en toetst
       `verantwoord()` in plaats daarvan of de genoemde pakketnaam bestaat. */
    sleutel: 'BELEGD_BIJ_ANDER_PAKKET',
    wat: 'het gat staat open en een ander pakket van deze ronde bezit het onderwerp',
    open: true,
    vraagt_bewijs: false,
  },
};

/* ============================================================================
   WELKE KLASSE §11 ALS EINDSTAND TOESTAAT — GESTEMPELD, NIET OPGESOMD
   ----------------------------------------------------------------------------
   §11 noemt vier eindstanden en BELEGD is er geen van. Die vlag wordt hier op
   elke klasse gezet in plaats van per klasse met de hand bijgeschreven, en dat
   is geen stijlkeuze: `EINDSTANDEN_11` staat in één bestand, dus kan er geen
   tweede lijst naast ontstaan die er anders over denkt. Een klasse die later
   bijkomt, krijgt de vlag NIET en is daarmee automatisch geen eindstand —
   liever een poort die te streng is dan een die stil een nieuwe uitgang opent.
   ========================================================================== */
for (const [sleutel, klasse] of Object.entries(KLASSEN)) {
  klasse.eindstand_11 = isEindstand(sleutel);
}

/** De dertien pakketten van deze ronde. `gaten-303` is dit pakket zelf. */
export const PAKKETTEN = Object.freeze([
  'negen-commerciele-ingangen',
  'geo-seo-datalaag',
  'rapportkwaliteit',
  'security-en-release',
  'feature-flags-en-dashboard',
  'initiatieven-en-subsidies',
  'scheduler-en-actualisatie',
  'authority',
  'browseracceptatie-en-firefox',
  'gemeentepaginas',
  'mutatieklassen',
  'directiebesluiten',
  'gaten-303',
]);

/** De vijf uitsluitingen van §26: hiermee mag een blokkade NIET worden onderbouwd. */
export const UITSLUITINGEN_26 = Object.freeze([
  { naam: 'omvangrijke reparatie', patroon: /omvangrijke reparatie|grote reparatie|te groot om/i },
  { naam: 'architectuurkeuze', patroon: /architectuurkeuze|architectuurbesluit/i },
  { naam: 'ontbrekende lokale implementatie', patroon: /ontbrekende lokale implementatie|nog niet gebouwd/i },
  { naam: 'veel gewijzigde bestanden', patroon: /veel bestanden|groot aantal bestanden/i },
  { naam: 'langdurige testsuite', patroon: /langdurige testsuite|trage suite|duurt te lang/i },
]);

/* ──────────────────────────────── de sondes ────────────────────────────── */

const bron = (pad) => (existsSync(resolve(WORTEL, pad)) ? readFileSync(resolve(WORTEL, pad), 'utf8') : null);

/** Uitslag per sha, zodat één git-aanroep per commit volstaat. */
const voorouders = new Map();

/** Een gevonden treffer, om een boomdoorloop vroeg te kunnen afbreken. */
class Gevonden extends Error {}

/**
 * De sondesoorten. Elk geeft `true`, `false` of `null`.
 *
 * CODE en CODE_STRIKT verschillen in hoeveel er wordt weggehaald, en dat
 * onderscheid is hier met reden:
 *
 *   · CODE haalt alleen COMMENTAAR weg. Een `case 'herverwerk':` is code, ook
 *     al staat de naam in een tekenreeks — de tekenreeks IS daar het gedrag.
 *   · CODE_STRIKT haalt commentaar EN tekenreeksen weg. Dat is wat je nodig
 *     hebt als de naam ook in een beschrijvend veld kan staan. De toets op
 *     `gedeeltelijk.mjs` werd op precies dat punt rood op zijn eigen
 *     bewijsmateriaal: de tekst "nul writeFileSync" las als een schrijfactie.
 */
export const SONDESOORTEN = {
  /* DE SOORTEN VAN DE NAMETING ERBIJ. Zij staan vooraan zodat een naam die
     hieronder ook bestaat, de versie van dit bestand houdt — een nameting mag
     een bestaande meting niet stil vervangen. */
  ...SONDESOORTEN_EXTRA,
  /* EN DE SOORT VAN DE §11-RECONCILIATIE. `SLEUTEL_ONTBREEKT` meet de
     AANWEZIGHEID van een omgevingsvariabele en nooit haar waarde; §18 verbiedt
     het tonen van een secret in een rapportage, en deze module drukt haar
     uitkomsten af. Ook hier bijgeschakeld en niet nagebouwd. */
  ...SONDESOORTEN_EXTRA_11,
  CODE: ({ pad, patroon }) => {
    const b = bron(pad);
    if (b === null) return false;
    return new RegExp(patroon).test(zonderCommentaar(b));
  },
  CODE_STRIKT: ({ pad, patroon }) => {
    const b = bron(pad);
    if (b === null) return false;
    return new RegExp(patroon).test(zonderTekenreeksen(zonderCommentaar(b)));
  },
  AFWEZIG_IN_CODE: ({ pad, patroon }) => {
    const b = bron(pad);
    if (b === null) return false;
    return !new RegExp(patroon).test(zonderCommentaar(b));
  },
  TEKST: ({ pad, patroon }) => {
    const b = bron(pad);
    if (b === null) return false;
    return new RegExp(patroon).test(b);
  },
  /* Voor een .md, .json of .xml: daar is "commentaar eruit" zinloos en soms
     schadelijk. `zonderCommentaar()` haalt `/* … *\/` weg, en dat kan in een
     document gewone tekst zijn. */
  AFWEZIG_IN_TEKST: ({ pad, patroon }) => {
    const b = bron(pad);
    if (b === null) return false;
    return !new RegExp(patroon).test(b);
  },
  /* ──────────────────── OVER DE UITGELEVERDE ARTEFACTEN ──────────────────
     Sommige gaten gaan niet over code maar over wat er in de 450 pagina's
     STAAT. "De parameter bestaat maar wordt nergens gevuld" is in de
     generator niet te meten — daar staat hij juist wél — maar in de
     uitgeleverde HTML wel. Deze sonde leest elke .html in de boom en geeft
     `true` zolang het patroon er NERGENS in staat: het gebrek bestaat nog. */
  AFWEZIG_IN_ARTEFACTEN: ({ patroon }) => {
    const re = new RegExp(patroon);
    const over = ['node_modules', '.git', 'uitvoer', 'intelligence', '.sync', 'coverage'];
    let gezien = 0;
    const zoek = (map) => {
      for (const item of readdirSync(map, { withFileTypes: true })) {
        if (item.name.startsWith('.')) continue;
        const pad = resolve(map, item.name);
        if (item.isDirectory()) { if (!over.includes(item.name)) zoek(pad); continue; }
        if (!item.name.endsWith('.html')) continue;
        gezien += 1;
        if (re.test(readFileSync(pad, 'utf8'))) throw new Gevonden();
      }
    };
    try {
      zoek(WORTEL);
    } catch (e) {
      if (e instanceof Gevonden) return false;
      throw e;
    }
    /* GEEN PAGINA GEZIEN IS NIET GEMETEN. Een boom zonder HTML zou anders als
       "het gebrek bestaat nog" lezen, en dat is een uitspraak over niets. */
    return gezien === 0 ? null : true;
  },
  BESTAAT: ({ pad }) => existsSync(resolve(WORTEL, pad)),
  /* De spiegel, en zij is niet overbodig. Een open gat van de vorm "deze module
     bestaat niet" heeft een sonde nodig die WAAR is zolang het gat er is. Met
     `BESTAAT` zou die regel altijd onwaar lezen en als tegenstrijdig worden
     gemeld — een poort die rood staat op een correcte stand. */
  BESTAAT_NIET: ({ pad }) => !existsSync(resolve(WORTEL, pad)),
  COMMIT: ({ sha }) => {
    /* ONTHOUDEN PER SHA. Tweehonderd regels verwijzen naar drie
       integratiecommits; zonder deze cache start dit script git tweehonderd
       keer en duurt de toets tien seconden in plaats van één. */
    if (voorouders.has(sha)) return voorouders.get(sha);
    let uit;
    try {
      execFileSync('git', ['merge-base', '--is-ancestor', sha, 'HEAD'], { cwd: WORTEL, stdio: 'ignore' });
      uit = true;
    } catch (e) {
      /* Een commit die GEEN voorouder is, is een gemeten onwaarheid. Maar een
         git dat niet draait of een boom zonder historie is NIET GEMETEN, en dat
         is een derde uitkomst. */
      uit = e && e.status === 1 ? false : null;
    }
    voorouders.set(sha, uit);
    return uit;
  },
};

export function draaiSonde(sonde) {
  if (!sonde) return null;
  const fn = SONDESOORTEN[sonde.soort];
  if (!fn) return null;
  try {
    return fn(sonde);
  } catch {
    return null;
  }
}

/* ───────────────────── de commits van de drie rondes ───────────────────── */

export const RONDECOMMITS = Object.freeze({
  1: { sha: '56f12613', wat: 'integratie: tien werkstromen, 68 clusters, en zes naden met dezelfde oorzaak' },
  2: { sha: '63144c97', wat: 'integratie ronde 2: 50 clusters erbij, en de API-bouwpoort ving een echte contractdrift' },
  3: { sha: '4c9fe8a3', wat: 'Ronde 3 binnen, en veertien naden dicht -- vijf toetsen waren ankers geworden' },
});

/* ============================================================================
   DE 33 NIET-ZELFSTANDIGE CLUSTERS — §26, één voor één
   ----------------------------------------------------------------------------
   `externe-blokkades.md` heeft deze 33 aan §26 gelegd en kwam op A 21 echt
   extern, B 6 met een lokale helft, C 6 geen gat. Die telling is hier
   overgenomen MET één gemeten afwijking, en die staat erbij:

   G-482ef1a1 (geen schrijfbevoegdheid op een echt CRM) staat in dat document
   TWEE keer — in A1 als ontbrekende accounttoegang en in C als permanente
   uitkomst. De telling 21/6/6 kan daarom alleen kloppen als hij in C wordt
   geteld. §26 vraagt de GEMETEN blokkade, en die is er: `CRM_MODUS=live` is
   verboden. Hij staat hier dus onder EXTERN_GEBLOKKEERD, waardoor A 22 wordt
   en C 4 — bij een ongewijzigd totaal van 33.
   ========================================================================== */

const EXTERN = (grond, sonde) => ({ klasse: 'EXTERN_GEBLOKKEERD', grond, grondsoort: 'DOSSIER', sonde });

export const NIET_ZELFSTANDIG = {
  /* A1 · ontbrekende sleutel of accounttoegang */
  'G-6c382d4b': EXTERN('de EP-Online-sleutel `RAPPORT_EP_ONLINE_SLEUTEL` is in het activeringsregister '
    + 'voorbereid en niet gezet; een sleutelaanvraag bij RVO is een handeling bij een externe partij',
  { soort: 'CODE', pad: 'scripts/activeringsdiensten.mjs', patroon: 'RAPPORT_EP_ONLINE_SLEUTEL' }),
  'G-af4edfb2': EXTERN('de maildienstsleutel ontbreekt: de mailadapter weigert zonder `RESEND_API_KEY` '
    + 'met `niet_geconfigureerd`, en het leadeindpunt is niet bereikbaar',
  { soort: 'CODE', pad: 'api/adapters/mail.js', patroon: 'RESEND_API_KEY' }),
  'G-928e2b06': EXTERN('het echte leadeindpunt staat op dashboard.vibeenergy.nl en heeft geen lees-, '
    + 'verwijder- of archiefroute; er is geen toegang',
  { soort: 'CODE', pad: 'api/adapters/crm.js', patroon: 'dashboard\\.vibeenergy\\.nl' }),
  /* ══════ DE GROND VAN DEZE REGEL IS OP 5 DECEMBER 2026 WEERLEGD ══════════
     Zij zei: "een export vraagt accounttoegang". Die toegang IS er, en zij is
     op die dag gebruikt: met de sleutel die al in de bestaande infrastructuur
     staat gaf `POST /webmasters/v3/sites/sc-domain:vibeenergy.nl/
     searchAnalytics/query` HTTP 200 en leverde 333 pagina's en 821 zoekvragen
     over 2026-11-05 t/m 2026-12-02.

     DAARMEE IS OOK HET GEVOLG WEERLEGD dat deze regel noemt — "§22's
     prioritering op commerciële zoekintentie kan niet op zoekdata rusten".
     Dat kan zij nu wel: de echte zoekvraag-export door
     `prestatie-export.mjs --zoekintentie` gehaald geeft 805 termen over negen
     intenties, met laadpleinanalyse als grootste vraagbak (91 termen, 2.207
     vertoningen) en 52,2% van de vertoningen ONGECLASSIFICEERD — dat laatste
     is zelf een bruikbare uitkomst: het signaalregister dekt minder dan de
     helft van de vraag.

     WAT ER OVERBLIJFT, en waarom deze regel toch OPEN blijft: `gsc_inventaris`
     in data/seo/historische-urls.json is een URL-INVENTARIS uit de
     INDEXERINGSexport, en dat is een ander artefact dan de prestatiedata. De
     route daarnaartoe is in deze sessie NIET gemeten — searchAnalytics is
     gemeten, urlInspection per URL niet — en zowel dat databestand als zijn
     importer (scripts/seo/gsc-import.mjs) liggen buiten het eigendom van dit
     pakket. EXTERN_GEBLOKKEERD zou nu een onware grond dragen, en dat is
     erger dan een open gat: de klasse gaat daarom naar ZELF_UITVOERBAAR_OPEN
     met de sonde die het resterende gebrek blijft meten. */
  'G-2ba3e154': {
    klasse: 'ZELF_UITVOERBAAR_OPEN',
    grondsoort: 'CODEMETING',
    toets: 'scripts/seo/analytics/test/int05-gsc-monitoring.test.mjs',
    grond: 'DE OUDE GROND IS WEERLEGD. Zij zei dat een GSC-export accounttoegang vraagt; die '
      + 'toegang staat er en is op 5 december 2026 gebruikt — searchAnalytics.query gaf HTTP 200 '
      + 'met 333 pagina\'s en 821 zoekvragen op sc-domain:vibeenergy.nl, vastgelegd in '
      + 'data/seo/analytics/gsc-meting.json. Het GEVOLG is daarmee ook weerlegd: de '
      + 'zoekintentieprioritering rust nu op echte zoekdata (805 termen over negen intenties, '
      + 'gelezen door prestatie-export.mjs --zoekintentie). WAT OVERBLIJFT is `gsc_inventaris`, en '
      + 'dat is de URL-inventaris uit de INDEXERINGSexport en niet de prestatiedata: dat bestand '
      + 'staat nog op NOT_AVAILABLE met 0 URL\'s. De route daarnaartoe (urlInspection per URL, of '
      + 'een download door een mens met property-toegang) is in deze sessie niet gemeten, en zowel '
      + 'data/seo/historische-urls.json als scripts/seo/gsc-import.mjs liggen buiten het eigendom '
      + 'van het pakket int05-gsc. Daarom open en niet extern: een blokkade claimen op een toegang '
      + 'die aantoonbaar werkt, zou de verkeerde handeling aanwijzen',
    sonde: { soort: 'TEKST', pad: 'data/seo/historische-urls.json', patroon: 'NOT_AVAILABLE' },
  },
  /* ══════ DE HELFT DIE EEN BESLUIT WAS, IS EEN METING GEWORDEN ════════════
     Deze regel droeg twee dingen onder één grond: het PROPERTYTYPE als
     openstaand eigenaarsbesluit, en de vraag of er een GA4-property achter de
     GTM-container hangt. Het eerste is op 5 december 2026 door de API zelf
     beantwoord: `GET /webmasters/v3/sites` geeft HTTP 200 met precies één
     property, `sc-domain:vibeenergy.nl`, machtiging `siteFullUser`. Er valt
     dus niets te kiezen — een domeinproperty is wat er IS, en dat is gemeten
     en geen besluit.

     DE REGEL BLIJFT EXTERN GEBLOKKEERD om wat er daarna nog staat, en dat is
     nu scherper te benoemen: de GA4-kant. Dezelfde sleutel levert voor
     analytics.readonly een token (HTTP 200) en `accountSummaries` geeft HTTP
     403 omdat de Analytics Admin API in het GCP-project uit staat. Zolang die
     API uit staat, is er geen enkele weg om vast te stellen of er een
     GA4-property achter de container hangt — en die schakelaar omzetten is een
     handeling in een account, niet in deze repository. */
  'G-d573064f': EXTERN('HET PROPERTYTYPE IS GEEN OPEN BESLUIT MEER: `GET /webmasters/v3/sites` gaf op '
    + '5 december 2026 HTTP 200 met precies één property, sc-domain:vibeenergy.nl, machtiging '
    + 'siteFullUser — een domeinproperty, gemeten in plaats van gekozen (vastgelegd in '
    + 'data/seo/analytics/gsc-meting.json en in data/infrastructuur/railway-productie.json). WAT '
    + 'OVERBLIJFT is de GA4-kant, en die is aantoonbaar geblokkeerd: dezelfde sleutel levert voor '
    + 'analytics.readonly HTTP 200 op het token en HTTP 403 op accountSummaries, met als reden dat '
    + 'analyticsadmin.googleapis.com in het GCP-project uit staat. Zolang die API uit staat is er '
    + 'geen weg om te meten of er een GA4-property achter de GTM-container hangt; die schakelaar '
    + 'omzetten is een handeling in een bestaand Vibe-account en staat geïsoleerd in '
    + 'DE_ENE_HANDELING in scripts/seo/analytics/ga4.mjs',
  /* DEZE SONDE MEET DE BLOKKADE ZELF EN NIET HAAR BESCHRIJVING, en dat was de
     tweede versie. De eerste zocht `export const DE_ENE_HANDELING` in ga4.mjs
     — dat meet of de ISOLATIE is opgeschreven, en die blijft staan ook nadat
     de schakelaar om is. Dan zou deze regel eeuwig 'nog geblokkeerd' melden.
     Nu leest zij de gemeten uitslag: zolang accountSummaries 403 geeft, staat
     de blokkade. Zet iemand de API aan en wordt de meting opnieuw gedraaid,
     dan wordt deze sonde onwaar en meldt de poort een TEGENSPRAAK — precies
     het signaal dat deze regel dan verouderd is. */
  { soort: 'TEKST', pad: 'data/infrastructuur/railway-productie.json', patroon: 'accountsummaries_status"?:\\s*403' }),
  'G-85313b6c': EXTERN('de rotatie zelf uitvoeren en de oude sleutel intrekken vraagt productiebevoegdheid; '
    + 'het runbook bestaat en de handeling is uitgesloten',
  { soort: 'BESTAAT', pad: 'scripts/release/rotatie.mjs' }),

  /* A1-afwijking · in het dossier ook onder C geteld */
  'G-482ef1a1': EXTERN('`CRM_MODUS=live` mag niet worden gezet, dus is er geen schrijfbevoegdheid op een '
    + 'echt CRM. Het dossier telt dit cluster óók in categorie C, met de grond dat de testadapter de '
    + 'voorgeschreven werkwijze is; de BLOKKADE is gemeten en daarom staat hij hier',
  { soort: 'CODE', pad: 'api/adapters/crm.js', patroon: 'CRM_MODUS' }),

  /* A2 · ontbrekende juridische toestemming — tien gemeten weigeringen in de code zelf */
  'G-fa98f951': EXTERN('openbare herpublicatie en SEO-pagina\'s met brongegevens van de Capaciteitskaart: '
    + '`COMMERCIELE_HERPUBLICATIE` en `SEO_PAGINA` staan op GEWEIGERD met de grond "GEEN TOESTEMMING GEMETEN"',
  { soort: 'CODE', pad: 'scripts/rapport/capaciteit/bron.mjs', patroon: 'GEWEIGERD' }),
  'G-73f10fd4': EXTERN('Capacity Intelligence op een openbare pSEO-pagina vraagt een herpublicatierecht dat '
    + 'niet is gemeten; de poort weigert met de voorwaarde "geen cijfer, geen kleur"',
  { soort: 'CODE', pad: 'scripts/rapport/capaciteit/bron.mjs', patroon: 'SEO_PAGINA' }),
  'G-e5dbf0c4': EXTERN('historische opslag en momentopname van de Capaciteitskaart staan beide op '
    + 'ONBEVESTIGD met de grond dat de bron er niets over zegt',
  { soort: 'CODE', pad: 'scripts/rapport/capaciteit/bron.mjs', patroon: 'ONBEVESTIGD' }),
  'G-83154abb': EXTERN('hergebruik van energielabels in een commercieel klantrapport: het registerrecord '
    + 'geeft geen open licentie, dus staat `ep_online.klantrapport` op false',
  { soort: 'CODE', pad: 'scripts/rapport/bronnen.mjs', patroon: 'klantrapport' }),
  'G-916e0009': EXTERN('de 28 gemeten subsidiebedragen mogen niet openbaar: er is geen licentieverklaring '
    + 'van RVO gemeten, dus staat `rvo_subsidies.publiek` op false',
  { soort: 'CODE', pad: 'scripts/rapport/bronnen.mjs', patroon: 'publiek' }),
  'G-88ac259d': EXTERN('openbare herpublicatie van de letterlijke voorwaardenteksten van zes netbeheerders '
    + 'vraagt toestemming van elk van hen; niet gemeten',
  { soort: 'BESTAAT', pad: 'data/netbeheerders/transportvormen.json' }),
  'G-ef0cf441': EXTERN('het transportvormenregister heeft geen post in `RECHTEN`, dus komt de licentiepoort '
    + 'op ONBEVESTIGD uit en kan het product niet op rechtmatig bewijs rusten',
  { soort: 'CODE_STRIKT', pad: 'scripts/authority/producten/licentiepoort.mjs', patroon: 'BUITEN_RECHTEN' }),
  'G-47eebacd': EXTERN('een `RECHTEN`-post voor dat register vaststellen is een directiebesluit over het '
    + 'gebruiksrecht; het registerbestand draagt op de wortel geen licentieveld',
  { soort: 'CODE_STRIKT', pad: 'scripts/authority/producten/licentiepoort.mjs', patroon: 'BUITEN_RECHTEN' }),
  'G-a1ef9e4d': EXTERN('het conceptbeleid definitief vaststellen als AVG-beleid is uitdrukkelijk verboden: '
    + 'neem geen definitieve juridische besluiten namens de directie',
  { soort: 'TEKST', pad: 'docs/RELEASE-VOORWAARDEN.md', patroon: 'V11' }),
  'G-b56f2cc8': EXTERN('een juridische beoordeling van het verplichtingenregister door een bevoegde partij '
    + 'ontbreekt; alle 13 verplichtingen dragen een niet-lege `niet_vastgesteld`',
  { soort: 'TEKST', pad: 'data/wetgeving/verplichtingen.json', patroon: 'niet_vastgesteld' }),

  /* A3 · structureel onbeschikbare externe bron */
  'G-ed41bc5e': EXTERN('TenneT is een leeg omhulsel: 0 van de 39 transportvormen noemt tennet en het enige '
    + 'informatierecord gaf HTTP 403, gemeten via curl en via fetch',
  { soort: 'TEKST', pad: 'data/netbeheerders/transportvormen.json', patroon: '403' }),
  'G-0a8beace': EXTERN('TenneT als bron is niet gemeten: het register meldt in `_niet_vastgesteld` dat '
    + 'tennet.eu op een gewone GET HTTP 403 geeft',
  { soort: 'TEKST', pad: 'data/netbeheerders/transportvormen.json', patroon: '_niet_vastgesteld' }),
  'G-b1341325': EXTERN('de leesbare wetsartikel-URL is niet machinaal te verifiëren: een WAF of '
    + 'JS-challenge staat ertussen, en het register zet zelf `leesbare_url_gemeten: false`',
  { soort: 'CODE_STRIKT', pad: 'scripts/authority/producten/wetgevingsmonitor.mjs', patroon: 'leesbare_url_gemeten' }),

  /* A4 · een besluit dat alleen de directie kan nemen */
  'G-fa3833fe': EXTERN('zestien van de 32 posten van de prijsstaffel staan op ONTBREEKT. Een bedrag is niet '
    + 'te meten, alleen vast te stellen; vier verplichte velden wachten op een besluit',
  { soort: 'TEKST', pad: 'data/prijzen/prijsstaffels.json', patroon: 'ONTBREEKT|goedkeuring' }),
  'G-a31824b2': EXTERN('de 349 hero-CTA\'s van de regio-as naar /aanvraag verleggen is een commercieel '
    + 'besluit over de conversieroute van een hele as, en is als zodanig vastgelegd',
  { soort: 'CODE', pad: 'scripts/seo/lib/conversiepropositie.mjs', patroon: 'aanvraag' }),

  /* B · gedeeltelijk extern; de lokale helft is belegd */
  'G-f8e45687': {
    klasse: 'BELEGD_BIJ_ANDER_PAKKET', pakket: 'scheduler-en-actualisatie', grondsoort: 'DOSSIER',
    grond: 'een back-up naar een EXTERNE bestemming vraagt een bestemming en een sleutel, maar de back-up '
      + 'naar een tweede LOKALE bestemming met de volledige herstelproef erop is zelfstandig uitvoerbaar; '
      + 'het dossier belegt die helft bij de automatiseringsstroom',
    sonde: { soort: 'BESTAAT', pad: 'scripts/release/opslagbackup.mjs' },
  },
  'G-9a4d5554': {
    klasse: 'BELEGD_BIJ_ANDER_PAKKET', pakket: 'browseracceptatie-en-firefox', grondsoort: 'DOSSIER',
    grond: 'de browserreis "Portefeuillerapportage" bestaat niet. Een reis SCHRIJVEN is lokaal werk en een '
      + 'vlag lokaal aanzetten ook; §26 sluit een ontbrekende lokale implementatie uit als blokkade',
    sonde: { soort: 'BESTAAT', pad: 'scripts/browsertest-twaalf.mjs' },
  },
  'G-302df785': {
    klasse: 'BELEGD_BIJ_ANDER_PAKKET', pakket: 'browseracceptatie-en-firefox', grondsoort: 'DOSSIER',
    grond: 'browseracceptatie van de niveauovergangen: het beheerscherm bestaat en de niveauroutes zitten '
      + 'erachter, dus is het ontbreken van de reis een ontbrekende lokale implementatie',
    sonde: { soort: 'BESTAAT', pad: 'beheer/index.html' },
  },
  'G-ed3998b7': {
    klasse: 'BELEGD_BIJ_ANDER_PAKKET', pakket: 'rapportkwaliteit', grondsoort: 'DOSSIER',
    grond: 'de visuele controle van elke PDF-pagina vraagt een mens, maar het VISUELE ARTEFACT van elke '
      + 'bladzijde is lokaal te maken — en zonder dat artefact kan die mens niet kijken',
    sonde: { soort: 'BESTAAT', pad: 'scripts/rapport/bladkeuring.mjs' },
  },
  'G-13b4726d': {
    klasse: 'BELEGD_BIJ_ANDER_PAKKET', pakket: 'rapportkwaliteit', grondsoort: 'DOSSIER',
    grond: 'een aangeleverde objectlijst wordt niet bewaard. De bewaartermijn en de grondslag zijn '
      + 'juridisch, maar de CODE die een versie bewaart, de termijn afdwingt en bij verval verwijdert is '
      + 'lokaal te bouwen en lokaal te toetsen',
    sonde: { soort: 'BESTAAT', pad: 'scripts/rapport/portefeuille.mjs' },
  },
  'G-acb771cd': {
    klasse: 'BELEGD_BIJ_ANDER_PAKKET', pakket: 'security-en-release', grondsoort: 'DOSSIER',
    grond: 'het beheerscherm in productie bereikbaar maken is een hostingbesluit, maar `railpack.json` '
      + 'sluit `beheer/**` uit en de drie varianten staan al vast; wat ontbreekt is een POORT die meet of '
      + 'de gekozen variant klopt vóór een uitrol, en dat is lokaal',
    sonde: { soort: 'BESTAAT', pad: 'scripts/release/beheerpoort.mjs' },
  },

  /* C · geen gat maar een permanente uitkomst */
  'G-0d4951e1': {
    klasse: 'NIET_VAN_TOEPASSING', grondsoort: 'DOSSIER',
    grond: 'het §18-kanaal SEO-pagina\'s staat op 0 gepubliceerd, en dat IS de naleving: §24 zegt '
      + 'letterlijk "publiceer niet zelfstandig". Nul gepubliceerd verdwijnt niet door er werk in te stoppen',
    sonde: { soort: 'CODE_STRIKT', pad: 'scripts/seo/pseo/besluit.mjs', patroon: 'WACHT_OP_VRIJGAVE' },
  },
  'G-18c03096': {
    klasse: 'NIET_VAN_TOEPASSING', grondsoort: 'DOSSIER',
    grond: 'de 8 goedgekeurde kandidaten staan op WACHT_OP_VRIJGAVE omdat publiceren een menselijk '
      + 'vrijgavemoment vraagt; het vrijgavescript staat met opzet buiten de keten',
    sonde: { soort: 'AFWEZIG_IN_CODE', pad: 'scripts/seo/bouw.mjs', patroon: 'vrijgeven-r31' },
  },
  'G-fa07b347': {
    klasse: 'NIET_VAN_TOEPASSING', grondsoort: 'DOSSIER',
    grond: 'welke lezing van het aantal geldt (78 kandidaten of 8 publicatiegerede pagina\'s) is met opzet '
      + 'bij een mens gelegd; het register toont beide lezingen en dat is het ontwerp',
    sonde: { soort: 'BESTAAT', pad: 'scripts/seo/pseo/test/besluit.test.mjs' },
  },
  'G-bfdb0d50': {
    klasse: 'NIET_VAN_TOEPASSING', grondsoort: 'DOSSIER',
    grond: 'het monitoringsplan DRAAIEN tegen echte antwoordmachines is een verboden verzoek aan een '
      + 'externe dienst; het PLAN als artefact is wel gemaakt en staat bij de geo-stroom',
    sonde: { soort: 'BESTAAT', pad: 'scripts/geo/monitoringsplan.mjs' },
  },

  /* en de dubbeling die het dossier zelf benoemt */
  'G-0adc9cb8': {
    klasse: 'DUBBEL', dubbel_met: 'G-fa3833fe', grondsoort: 'DOSSIER',
    grond: 'dezelfde ontbrekende beslissing als de prijsstaffel, hier vanuit §10 gezien: de '
      + 'prijsconfiguratie draagt geen goedkeuring omdat de staffel niet is vastgesteld. '
      + '`externe-blokkades.md` noemt dit zelf "dubbel met A4"',
    sonde: null,
  },
};

/* ============================================================================
   DE 53 CLUSTERS DIE AAN HET BEGIN VAN RONDE 3 OPEN STONDEN
   ----------------------------------------------------------------------------
   Dit is de set waar het om gaat, en de enige waar een bewijsveld werkelijk
   verouderd kan zijn: de rondes 1 en 2 hebben hun gaten gesloten en niet
   teruggemeld, maar deze 53 zijn teruggemeld met een reden — en daarna heeft
   ronde 3 er nog aan gewerkt.

   DERTIEN VAN DE 53 BLEKEN GEDICHT. Elk met een commit uit de historie en een
   sonde op de code die dat herhaalt. Twee bleken dubbel met een ander cluster
   uit dezelfde set. De overige 38 staan open, en 37 daarvan liggen bij een
   ander pakket van deze ronde.
   ========================================================================== */

const OPGELOST = (grond, sha, sonde) => ({
  klasse: 'AANTOONBAAR_OPGELOST', grond, grondsoort: 'CODEMETING', commit: sha, sonde,
});
/**
 * Belegd bij een ander pakket.
 *
 * DE GRONDSOORT HANGT AF VAN DE SONDE, en dat is geen formaliteit. Draagt de
 * regel een sonde, dan is de stand in deze sessie op de code gemeten en
 * beweegt hij mee zodra dat andere pakket het gat dicht. Draagt hij er geen,
 * dan komt de grond uit de terugmelding van ronde 3 — met bestand en regel
 * erbij, maar door MIJ niet nagemeten. Die twee mogen niet onder dezelfde naam
 * staan; dan zou de ene de stevigheid van de andere lenen.
 */
const BELEGD = (pakket, grond, sonde = null) => ({
  klasse: 'BELEGD_BIJ_ANDER_PAKKET', pakket, grond,
  grondsoort: sonde ? 'CODEMETING' : 'TERUGMELDKETEN',
  sonde,
});

export const RONDE3_SET = {
  /* ── gedicht, met commit en sonde ─────────────────────────────────────── */
  'G-231c2ac1': OPGELOST('"Gewonnen opdrachten" bestaat nu als eigen uitkomst: de gesprekstoestanden in '
    + 'api/rapport/niveaus.js dragen GEWONNEN met een opdrachtwaarde, in plaats van AFGEROND te hergebruiken',
  'b02827ee', { soort: 'CODE', pad: 'api/rapport/niveaus.js', patroon: 'GEWONNEN' }),

  'G-fb7b0dda': OPGELOST('het subsidieblad kent een peildatum en toont geen verlopen bedragen meer als '
    + 'actueel; de post() van de subsidiemodule draagt die datum',
  '6af9b23f', { soort: 'CODE', pad: 'scripts/rapport/module-subsidies.mjs', patroon: 'peildatum' }),

  'G-53984a03': OPGELOST('de bronafhankelijke actualisatiefrequentie uit BRONREGISTER stuurt de scheduler: '
    + 'scheduler.mjs leest dat register in code',
  '481f1ce6', { soort: 'CODE', pad: 'scripts/sync/scheduler/scheduler.mjs', patroon: 'BRONREGISTER' }),

  'G-d3bade66': OPGELOST('het register van transportvormen is gekoppeld aan de gemeten gebiedsstand: '
    + 'congestiegebiedUitspraak() bepaalt per vorm wat de gemeten stand voor dit gebied betekent, in plaats '
    + 'van alleen op gemeentecode te selecteren',
  'ae220b62', { soort: 'CODE_STRIKT', pad: 'scripts/rapport/netbeheerder-intelligence.mjs', patroon: 'congestiegebiedUitspraak' }),

  'G-d2420756': OPGELOST('de configuratienaad is dicht: de dienstentabel staat in een eigen module die '
    + 'scripts/activeer.mjs importeert, dus keurt de activeringsprocedure de namen die de adapter werkelijk leest',
  '21586106', { soort: 'CODE', pad: 'scripts/activeer.mjs', patroon: 'activeringsdiensten' }),

  'G-d0f3cdd4': OPGELOST('de herstelproef proeft de ECHTE opslagvorm: zij importeert actueleWaarde(), '
    + 'stageerVersie() en bevestigVersie() uit de opslagmodule van de scheduler zelf in plaats van een '
    + 'verzonnen vorm na te bouwen',
  'f8471133', { soort: 'CODE_STRIKT', pad: 'scripts/release/herstelproef.mjs', patroon: 'actueleWaarde' }),

  'G-e7252f1e': OPGELOST('de back-upstand in het dossier rust op de voorziening: releaseplan.md verwijst '
    + 'naar opslagbackup.mjs en niet meer naar een gradatie zonder meting',
  '50141656', { soort: 'TEKST', pad: 'docs/strategisch-dossier/releaseplan.md', patroon: 'opslagbackup' }),

  'G-463a1770': OPGELOST('"volledige herverwerking" bestaat als eigen modus: de CLI draagt het geval '
    + 'herverwerk en de scheduler boekt volledige_herverwerking in zijn verslag',
  '183804a8', { soort: 'CODE', pad: 'scripts/sync/scheduler/cli.mjs', patroon: "case 'herverwerk'" }),

  'G-4a0ba6e7': OPGELOST('een licentiewijziging is een eigen geval geworden met een publicatiepoort '
    + 'erachter: detectie.mjs draagt LICENTIE met de standen NIEUW, VERDWENEN en GEWIJZIGD',
  '569f46f4', { soort: 'CODE_STRIKT', pad: 'scripts/sync/scheduler/detectie.mjs', patroon: 'LICENTIEVELDEN' }),

  'G-4f197304': OPGELOST('de twee §63-mutatieklassen CTA-nulmeting en Conversie-integratie staan niet meer '
    + 'onder KLASSEN_63_ONGEDEKT; hun grond was een gelijktijdige meting en die is er',
  '7d195cd4', { soort: 'AFWEZIG_IN_CODE', pad: 'scripts/qa/mutatie-klassen-63.mjs', patroon: "KLASSEN_63_ONGEDEKT[\\s\\S]{0,9000}?'CTA-nulmeting'" }),

  'G-d9c5bd42': OPGELOST('een schedulercyclus kan de Authority-actualisatie niet meer overslaan en toch '
    + 'PASS heten: het verslag boekt authority_verversd uit de laag zelf',
  '183804a8', { soort: 'CODE_STRIKT', pad: 'scripts/sync/scheduler/scheduler.mjs', patroon: 'authority_verversd' }),

  'G-699bc068': OPGELOST('de ratel op de actualiteitsdatum stond op 35 pagina\'s zonder dateModified en '
    + 'staat nu op 1 — wat overblijft is de nieuwshub zonder artikelen, een gemeten lege staat',
  '4c9fe8a3', { soort: 'CODE', pad: 'scripts/seo/audit.mjs', patroon: 'RATEL_ZONDER_DATEMODIFIED\\s*=\\s*1\\b' }),

  'G-88b54e9d': {
    klasse: 'AANTOONBAAR_OPGELOST', grondsoort: 'CODEMETING', commit: null,
    toets: 'docs/strategisch-dossier/test/gradatiepoort.test.mjs',
    grond: 'de gradatieclaim van het eindrapport had geen meetlat. Die is in dit pakket gebouwd: '
      + 'gradatiepoort.mjs legt elke laag die in gradatie A staat tegen de requirements van die laag in de '
      + 'centrale matrix, en wordt rood zodra een laag een requirement onder LOKAAL_OPERATIONEEL draagt. '
      + 'Gemeten op 5 december: drie van de vijf lagen in A dragen zo\'n requirement (SEO-03 en SEO-04 '
      + 'GEDEELTELIJK, AUT-02 GEDEELTELIJK, AUTH-03 EXTERN_GEBLOKKEERD), en het eindrapport noemt die '
      + 'uitzonderingen nu bij naam',
    sonde: { soort: 'CODE_STRIKT', pad: 'docs/strategisch-dossier/gradatiepoort.mjs', patroon: 'GRADATIE_A' },
  },

  /* ── dubbel met een ander cluster uit dezelfde set ────────────────────── */
  'G-e7103e4c': {
    klasse: 'DUBBEL', dubbel_met: 'G-49693421', grondsoort: 'CODEMETING',
    grond: 'hetzelfde gat als G-49693421: een voorbeeld van de overgang tussen de drie rapportageniveaus. '
      + 'Beide clusters vragen een voorbeeldtaak met aangeleverde niveau-2-gegevens en noemen dezelfde '
      + 'bestanden (scripts/rapport/cli.mjs en api/rapport/intern-niveaus.js); twee lezers hebben hetzelfde '
      + 'gebrek in twee formuleringen opgeschreven',
    sonde: null,
  },
  'G-ef5a67d7': {
    klasse: 'DUBBEL', dubbel_met: 'G-bcde8858', grondsoort: 'CODEMETING',
    grond: 'hetzelfde gat als G-bcde8858: /subsidies presenteert verstreken deadlines in de tegenwoordige '
      + 'tijd en er is geen vervalpoort op die inhoud. G-bcde8858 schrijft het als §22-actualiteit, dit '
      + 'cluster als vervalpoort; het defect en het bestand zijn dezelfde',
    sonde: null,
  },

  /* ── open, en belegd bij een ander pakket ─────────────────────────────── */
  /* NAGEMETEN OP 5 DECEMBER 2026 EN SCHERPER GEWORDEN, MAAR NIET GEDICHT.
     De naad is nu in zijn kleinste meetbare vorm bekend: dezelfde Search
     Console-API wordt in deze repository via TWEE hosts aangeroepen —
     www.googleapis.com/webmasters/v3 (gemeten werkend) en
     searchconsole.googleapis.com/webmasters/v3 (intelligence/src/analytics/
     gsc.ts:113-114). `scripts/seo/analytics/gsc-api.mjs` noemt die tweede host
     bij bestand en regel in `BASIS`, en een toets wordt rood zodra die
     verwijzing niet meer klopt; daarmee kan het verschil niet ongemerkt
     groeien. Het SAMENVOEGEN is niet gedaan en de grond daarvoor is niet
     veranderd: de TypeScript-laag draagt een eigen schema met twee migraties,
     en één implementatie maken vraagt die migraties mee te nemen. */
  'G-bb39b86f': BELEGD('geo-seo-datalaag', 'twee parallelle analyticslagen die elkaar niet kennen: de '
    + 'TypeScript-laag onder intelligence/src/analytics en de mjs-laag onder scripts/seo/analytics. Beide '
    + 'bestaan nog; samenvoegen raakt een schema met twee migraties en is daarmee het onderwerp van de '
    + 'datalaag. NAGEMETEN OP 5 DECEMBER 2026: de naad is één basis-URL groot — '
    + 'intelligence/src/analytics/gsc.ts:113-114 roept searchconsole.googleapis.com/webmasters/v3 aan en '
    + 'de mjs-laag www.googleapis.com/webmasters/v3, en die laatste is gemeten werkend (HTTP 200 op '
    + 'token, sites en searchAnalytics.query). De tweede host staat nu MET bestand en regel in BASIS van '
    + 'scripts/seo/analytics/gsc-api.mjs, en scripts/seo/analytics/test/int05-gsc-monitoring.test.mjs '
    + 'wordt rood zodra die verwijzing onwaar wordt — het verschil kan dus niet meer ongemerkt groeien. '
    + 'WAT ER NOG NODIG IS om dit gat te dichten: één implementatie van de GSC-client waar beide lagen '
    + 'uit lezen, met de twee migraties van het TypeScript-schema erin meegenomen. Dat is in dit pakket '
    + 'niet gedaan omdat het de datalaag van intelligence/ herschrijft en §1 een tweede component naast '
    + 'een bestaande verbiedt — het samenvoegen hoort in één hand, niet in twee pakketten tegelijk',
  { soort: 'BESTAAT', pad: 'intelligence/src/analytics/gsc.ts' }),

  'G-e5e7a550': BELEGD('rapportkwaliteit', 'het type corporatiebezit staat in de publieke keuzelijst maar '
    + 'eindigt onvermijdelijk op ONVOLDOENDE_DATA: de aanvraagreis verzamelt geen objectlijst. Gemeten '
    + 'op 5 december: de aanvraagroute kent het woord corporatiebezit niet',
  { soort: 'AFWEZIG_IN_CODE', pad: 'api/rapport/aanvraag.js', patroon: 'corporatiebezit' }),

  'G-45e6ee0e': BELEGD('rapportkwaliteit', 'bij entiteit portefeuille draaien de modules van niveau 2, '
    + 'niveau 3 en de offertevoorbereiding niet: nietBijEntiteit zet ze uit, gemeten op 5 december',
  { soort: 'CODE', pad: 'scripts/rapport/modules.mjs', patroon: 'nietBijEntiteit[^\\n]*portefeuille' }),

  'G-1259d19d': BELEGD('rapportkwaliteit', 'er wordt geen rapportagedocument voor niveau 2 en niveau 3 '
    + 'gerenderd: businesscase() heeft geen renderende afnemer, en de renderlaag noemt haar niet',
  { soort: 'AFWEZIG_IN_CODE', pad: 'scripts/rapport/render.mjs', patroon: 'businesscase' }),

  'G-a1e5df68': BELEGD('negen-commerciele-ingangen', 'de publieke conversieflow kan geen '
    + 'portefeuillerapportage aanvragen: de aanvraagreis kent geen veld om de objectlijst aan te '
    + 'leveren. Gemeten: portefeuille_csv komt in de publieke aanvraagpagina niet voor',
  { soort: 'AFWEZIG_IN_CODE', pad: 'aanvraag/aanvraag.js', patroon: 'portefeuille_csv' }),

  'G-87978fa9': BELEGD('geo-seo-datalaag', 'de gebiedskansen van bedrijventerreinen en de objectkansen zijn '
    + 'twee registers zonder verbinding: de koppeling vraagt een terreinfeit in het feitenobject, en de '
    + 'engine die dat object bouwt kent het woord terrein niet',
  { soort: 'AFWEZIG_IN_CODE', pad: 'scripts/rapport/engine.mjs', patroon: 'terrein' }),

  'G-e24bb945': BELEGD('rapportkwaliteit', 'de vier uitkomsten van de financiële as worden nergens '
    + 'toegekend, want er is geen vastgestelde rendabiliteitsstaffel in deze boom'),

  /* HALF GEDICHT, en de grond is daarop aangepast. Het cluster heeft twee
     helften: het perspectief METEN en een corporatiespecifieke invulling
     BOUWEN. De eerste helft staat er: commerciele-acceptatie.md draagt een
     eigen paragraaf "De woningcorporatie". De tweede niet. Zou de grond hier
     nog "niet gemeten" zeggen, dan laat zij werk zien dat gedaan is. */
  'G-9630a74b': BELEGD('rapportkwaliteit', 'het perspectief Woningcorporatie van §67 IS gemeten -- '
    + 'commerciele-acceptatie.md draagt er een eigen paragraaf voor -- maar een corporatiespecifieke '
    + 'invulling (bijvoorbeeld een labelverdeling over het bezit als eigen uitkomst) bestaat niet',
  { soort: 'AFWEZIG_IN_CODE', pad: 'scripts/rapport/modules.mjs', patroon: 'labelverdeling' }),

  /* NAGEMETEN EN GEDICHT, terwijl de terugmelding van ronde 3 het tegendeel
     zei. Die terugmelding gaf als reden dat `beheer/**` in de verbodenlijst
     stond -- een EIGENDOMSvraag -- en keek niet naar de code. Gemeten op de
     commitdatum: vóór 899440c4 (4 december 09:48) kwam het woord `opvolging`
     nul keer in beheer/beheer.js voor; het ronde-3-register is om 10:26
     geschreven, dus was het al verouderd toen het werd opgeschreven.
     Dit is precies waarom een regel hier een sonde draagt. */
  'G-b6bdba8e': OPGELOST('het beheerscherm draagt een opvolgpaneel: beheer/beheer.js haalt '
    + '/niveaus/:id/opvolging op en rendert "Commerciële opvolging" met de open, wachtende en '
    + 'geblokkeerde acties plus een knop per actie. Gemeten: vóór deze commit nul voorkomens van '
    + '`opvolging` in dat bestand',
  '899440c4', { soort: 'CODE', pad: 'beheer/beheer.js', patroon: '/opvolging' }),

  'G-1940069e': BELEGD('geo-seo-datalaag', 'er is geen GA4-integratiecontract: geen Data API-client, geen '
    + 'methodenaam en geen testadapter. Een testadapter is lokaal werk en dus geen externe blokkade. '
    + 'Gemeten: er is geen clientmodule in de analyticsmap',
  { soort: 'BESTAAT_NIET', pad: 'scripts/seo/analytics/ga4.mjs' }),

  'G-28c7f5da': BELEGD('geo-seo-datalaag', 'vooraf berekende gebiedsprofielen bestaan voor 1 van de 10 door '
    + '§14 gevraagde entiteitssoorten'),

  'G-577352c5': BELEGD('rapportkwaliteit', 'de financiële buitendeur en de klantregel-witte-lijst hebben '
    + 'geen productieaanroeper: de juiste aanroeper is de laag die een klantdocument rendert, en die '
    + 'noemt maakKlantregel() niet',
  { soort: 'AFWEZIG_IN_CODE', pad: 'scripts/rapport/render.mjs', patroon: 'maakKlantregel' }),

  'G-2a00ccd8': BELEGD('rapportkwaliteit', 'de documentgeneratie wordt niet hergebruikt voor een '
    + 'offertedocument: de uitgiftelaag kent het woord offerte niet',
  { soort: 'AFWEZIG_IN_CODE', pad: 'scripts/rapport/uitgifte.mjs', patroon: 'offerte' }),

  'G-d66f1eae': BELEGD('mutatieklassen', 'de HTTP-toets stuurt zelf de defecte dealvorm en kijkt '
    + 'overdracht.deal nooit na, en er is geen offertemodule in de mutatieklassen',
  { soort: 'AFWEZIG_IN_CODE', pad: 'api/test/intern-niveaus.test.mjs', patroon: 'overdracht\\.deal' }),

  'G-13e0d5a5': BELEGD('geo-seo-datalaag', 'de lokale EP-Online-adapter bestaat niet: `adapter: null` staat '
    + 'in het integratiebeheer, en een lokale adapter met testantwoorden is zelfstandig uitvoerbaar',
  { soort: 'CODE', pad: 'scripts/rapport/integratiebeheer.mjs', patroon: 'adapter:\\s*null' }),

  'G-b1b4f005': BELEGD('browseracceptatie-en-firefox', 'er is geen browseracceptatie op de '
    + 'property-uitkomst; een reis start een eigen server en schrijft rapportopslag. Gemeten: het '
    + 'twaalf-reizenscript noemt de property-uitkomst niet',
  { soort: 'AFWEZIG_IN_CODE', pad: 'scripts/browsertest-twaalf.mjs', patroon: 'property' }),

  'G-bba68675': BELEGD('rapportkwaliteit', 'somPotentieel() heeft nul productie-aanroepers: de functie die '
    + 'het oorspronkelijke criterium "geen dakoppervlak twee keer toegerekend" afdwingt, wordt door de '
    + 'portefeuillelaag niet aangeroepen',
  { soort: 'AFWEZIG_IN_CODE', pad: 'scripts/rapport/portefeuille.mjs', patroon: 'somPotentieel' }),

  'G-0f9bad77': BELEGD('feature-flags-en-dashboard', 'drie van de twaalf niveau-1-producten staan in de '
    + 'conversielaag uit: bedrijventerrein, portefeuille en appartementen. Gemeten op 5 december: drie '
    + 'posten in het vlaggenbestand staan op aan:false',
  { soort: 'TEKST', pad: 'data/seo/vlaggen.json', patroon: '"aan":\\s*false' }),

  'G-49693421': BELEGD('rapportkwaliteit', 'er zijn geen voorbeelden van de overgang tussen de drie '
    + 'rapportageniveaus; een voorbeeld vraagt een dossier met aangeleverde niveau-2-gegevens'),

  'G-812de74b': BELEGD('rapportkwaliteit', 'geen toets in de bundels van NIV-01 raakt bedrijventerrein, '
    + 'vve, industrie, logistiek, supermarkt, winkelcentrum of corporatiebezit',
  { soort: 'AFWEZIG_IN_CODE', pad: 'scripts/rapport/test/rapport.test.mjs', patroon: 'bedrijventerrein' }),

  /* OOK GEDICHT, en ook met een terugmelding die achterliep. De configuratie
     van de interne route geeft `bedrijfsgrootte` sinds fbb62bc5 (4 december
     00:36) door, en de route geeft het subsidiebedrag terug. De koptekst in
     businesscase.mjs schrijft dat zelf in de verleden tijd: "was tot deze ronde
     niet eens TE berekenen". */
  'G-1b74a6e4': OPGELOST('de subsidieberekening is bereikbaar: de configuratie van de interne '
    + 'niveauroute geeft bedrijfsgrootte door uit de aanvraagbody, en het antwoord draagt het '
    + 'subsidiebedrag als eigen post (null zolang het niet is vastgesteld, en null is hier niet nul)',
  'fbb62bc5', { soort: 'CODE', pad: 'api/rapport/intern-niveaus.js', patroon: 'bedrijfsgrootte: body\\.bedrijfsgrootte' }),

  /* ── DE TECHNISCHE HELFT IS GEMETEN, DE BEOORDELING VRAAGT EEN LEZER ───────
     Dit gat had twee helften en de onderste is nu weg. Dat INIT-01 gevuld
     uitkomt was nergens gemeten; nu wel, met de gemeenten erbij. Wat overblijft
     is geen code en geen meting maar een OORDEEL over een klantdocument, en dat
     mag dit dossier niet namens de directie geven — §1 verbiedt de
     administratieve afsluiting en een groene toets is hier geen lezer.

     DE SONDE IS DAAROM VERLEGD. Zij las "INIT-01 komt in de acceptatie niet
     voor" en dat is gerepareerd. Zij leest nu de rest: zolang dat document de
     module als NIET BEOORDEELD IN DE GEVULDE TOESTAND noemt, staat het gat. */
  'G-c37d9474': EXTERN('er was geen reviewbewijs en geen commerciële acceptatie van de GEVULDE toestand '
    + 'van INIT-01, en ook niet de meting dat die toestand bestaat. DIE METING IS ER NU: zes van de 342 '
    + 'gemeenten dragen een gepubliceerd initiatief in data/initiatieven/initiatieven.json, en '
    + '`initiatievenVoor({ gemeentecode })` geeft daar status GEMETEN met treffers — Twenterand (1700, '
    + '2 publicaties), Veendam (0047, 2), Medemblik (0420, 2), Groningen (0014, 1), Tytsjerksteradiel '
    + '(0737, 1) en Gouda (0513, 1); een gemeente zonder initiatief geeft ONBEKEND. DAARMEE IS OOK DE '
    + 'LEGE METING VERKLAARD: de acceptatie liep op Utrechtseweg 310-B01, en dat adres ligt in ARNHEM '
    + '(0202) en niet in Utrecht — Arnhem draagt geen initiatief, dus was de lege module de JUISTE '
    + 'uitkomst voor dat adres en geen storing. De tabel staat in '
    + 'docs/strategisch-dossier/commerciele-acceptatie.md onder beperking 5. WAT RESTEERT IS GEEN WERK '
    + 'MAAR EEN OORDEEL: een rapportagerun op een adres in een van die zes gemeenten (dat raakt '
    + 'scripts/rapport/**, buiten dit pakket) en daarna een MENSELIJKE commerciële beoordeling van dat '
    + 'document. Of de module in gevulde toestand overtuigt, is een leesoordeel; de grond van dit gat '
    + 'zei dat al — "de beoordeling zelf vraagt een mens" — en dat is na deze meting nog waar',
  { soort: 'TEKST', pad: 'docs/strategisch-dossier/commerciele-acceptatie.md', patroon: 'niet beoordeeld in de gevulde toestand' }),

  'G-f5af85e1': BELEGD('security-en-release', 'er is geen deploymentconfiguratie voor de acquisitie-engine '
    + 'zelf: railpack.json gebruikt provider staticfile, dus api/, scripts/ en data/ gaan niet mee',
  { soort: 'TEKST', pad: 'railpack.json', patroon: 'staticfile' }),

  'G-7ec0f64f': BELEGD('scheduler-en-actualisatie', 'geen toets legt vast dat de capaciteitsvoorraad '
    + 'automatisch wordt ververst, terwijl het integratiebeheer dagelijkse verversing claimt'),

  'G-8585b073': BELEGD('browseracceptatie-en-firefox', 'er is geen browserreis voor het Dashboard terwijl '
    + '§64 die op desktop én mobiel eist. Gemeten: het twaalf-reizenscript navigeert niet naar het '
    + 'beheerscherm',
  { soort: 'AFWEZIG_IN_CODE', pad: 'scripts/browsertest-twaalf.mjs', patroon: '/beheer/' }),

  'G-d28d3bd4': BELEGD('negen-commerciele-ingangen', 'er is geen acceptatiemeting van de opvolging over de '
    + 'werkelijke keten. Gemeten op 5 december: de demonstratie doet nog uitsluitend een GET op '
    + '/opvolging en drukt drie aantallen af, en geen van de drie browserreizen raakt de opvolging',
  { soort: 'AFWEZIG_IN_CODE', pad: 'scripts/browsertest-twaalf.mjs', patroon: 'opvolging' }),

  'G-980d850b': BELEGD('feature-flags-en-dashboard', '"Volgende geplande synchronisatie" en '
    + '"Beveiligingsstatus" bestaan nergens als grootheid, terwijl §42 ze op het operationele dashboard '
    + 'vraagt. Gemeten: het woord beveilig komt in de dashboard-API niet voor',
  { soort: 'AFWEZIG_IN_CODE', pad: 'api/rapport/beheer.js', patroon: 'beveilig' }),

  /* HET MECHANISME IS GEBOUWD, DE INHOUD NIET GEREPAREERD, en de sonde meet de
     tweede helft. Gemeten op 5 december staat er drie keer letterlijk "Het
     loket is open tot 16 oktober 2026" op een pagina die op 5 december wordt
     gelezen. Deze sonde wordt onwaar zodra die zin verdwijnt, en dan hoort deze
     regel opnieuw te worden gewogen. */
  /* ── pakket seo-data, 5 december 2026 ─────────────────────────────────────
     DE INHOUD IS GEREPAREERD EN NIET OPNIEUW ERKEND. Het vervalmechanisme
     (poort 20) was al gebouwd; wat ontbrak was de inhoud eronder. De vijf
     verlopen loketuitspraken op /subsidies staan nu in de verleden tijd, met de
     loketstand uit data/subsidies/regelingen.json — een register dat op
     5 december 2026 bij RVO is nagelezen en dus niet is verzonnen. De vijf
     erkenningen in data/seo/vervaldata.json zijn daarbij WEGGEHAALD en niet
     verlengd: een erkenning die blijft staan terwijl de zin is herschreven,
     bewaakt een zin die niet bestaat (bevinding B2 van die poort).

     DE SONDE MEET DE REPARATIE EN NIET DE AFWEZIGHEID VAN DE OUDE ZIN. "de zin
     is weg" zou ook waar zijn als de hele alinea was geschrapt; "het loket is
     gesloten" staat er alleen als de stand werkelijk is opgeschreven. */
  'G-bcde8858': OPGELOST('/subsidies presenteerde drie gesloten loketten in de tegenwoordige tijd als open '
    + 'of aanstaand. De inhoud is hersteld uit data/subsidies/regelingen.json (gelezen 5 december 2026): '
    + 'Flex-e, SDE++ en DUMAVA staan in de verleden tijd met hun sluitingsdatum, SPRILA staat als het '
    + 'enige nog open loket met zijn einddatum, en de EIA draagt geen loketclaim meer maar haar '
    + 'meldtermijn. Poort 20 ging van 14 treffers met 5 verlopen (5 erkend) naar 2 treffers met 0 '
    + 'verlopen; de vijf erkenningen zijn uit het register gehaald in plaats van verlengd. Tegenproef: '
    + 'met één verlopen zin teruggezet faalt poort 20 met exitcode 1 en noemt hij haar blokkerend',
  /* ══════════ HET PATROON WAS TE LETTERLIJK, 6 DECEMBER 2026 ════════════════
     Hier stond `patroon: 'loket is gesloten'`, en de sonde gaf `false` terwijl
     de reparatie er wél stond. `verantwoording.mjs` werd daarop rood met
     `tegenstrijdig` — een regel die zich opgelost noemt met een sonde die het
     tegenspreekt — en dat is precies waar die controle voor is.

     DE OORZAAK WAS GEEN TERUGVAL MAAR EEN BETERE FORMULERING. Gemeten in
     subsidies.html: de pagina draagt *"loket is op 10 oktober 2026 gesloten"*
     en *"gesloten op 1 oktober 2026"*. Dat is de stand mét datum, dus méér dan
     de zin waarop de sonde wachtte — maar de woorden staan niet naast elkaar,
     dus matchte zij niet.

     HET PATROON IS DAAROM STRENGER GEMAAKT EN NIET ZWAKKER, en dat is het
     verschil met de instructie die deze controle zelf geeft ("verlaag de sonde
     niet"): het vraagt nu een sluiting MET een datum. De oude zin zonder datum
     zou er niet meer door komen. Gemeten: vier treffers. */
  '818ef707', {
    soort: 'TEKST',
    pad: 'subsidies.html',
    patroon: '(gesloten op \\d|is op [^;<]{0,40}gesloten)',
  }),

  /* ── DE RATEL IS GEEN TOLERANTIE MEER, MAAR DE AFWIJKING STAAT ER NOG ──────
     Dit gat is HALF gedicht en staat daarom open. Wat weg is: de twee getallen
     als tolerantie in de poortbody. Wat er nog staat: 339 pagina's die één
     titelskelet delen. De sonde is daarom VERPLAATST van de constante naar de
     erkenning zelf — zij leest waar als er nog een §23-afwijking met een
     hersteltermijn in het register staat, en dat is precies de rest. */
  'G-482f7456': BELEGD('gemeentepaginas', '339 van de 436 titels delen één skelet en 343 één H1-skelet: de '
    + 'plaatsnaamvervanging blijft op titel- en H1-niveau een afwijking. DE TOLERANTIE IS OP 5 DECEMBER '
    + '2026 WEL OPGEHEVEN: MAX_TITEL_SKELETTEN en MAX_H1_SKELETTEN stonden als losse getallen in de body '
    + 'van poort 18 en blokkeerden alleen wat er bovenuit kwam. De stand staat nu in '
    + 'data/seo/sjabloonuniciteit.json met een leesdatum en een hersteltermijn, en poort 18 dwingt drie '
    + 'dingen af in plaats van één: groeien blokkeert, een gemeten VERBETERING die niet wordt vastgezet '
    + 'blokkeert óók (de ratel kan alleen omlaag), en na herstel_voor blokkeert de afwijking alsnog. '
    + 'Alle drie zijn met een eigen proefregister aangetoond te blokkeren, en de ongewijzigde stand is '
    + 'groen met de afwijking bij naam in de uitslag. WAT OPENSTAAT is de inhoud: een eigen titel en H1 '
    + 'per gemeentepagina, gevoed door een gemeten lokaal feit. Dat verandert de titel van 339 '
    + 'gepubliceerde pagina\'s en vraagt een volledige ketenrun, en het raakt daarmee de regio-as '
    + 'waarvan in deze repository al is gemeten wat zij oplevert (349 pagina\'s, 29 klikken). De keuze '
    + 'tussen die as differentiëren of inkrimpen is een commercieel besluit en geen poortreparatie; het '
    + 'register noemt hem onder wat_het_oplossen_werkelijk_vraagt',
  { soort: 'TEKST', pad: 'data/seo/sjabloonuniciteit.json', patroon: 'herstel_voor' }),

  /* ── DE BATCH STAAT NU OP DE BESTAANDE POORTEN EN NIET MEER ERNAAST ────────
     audit.mjs draaide zijn twintig poorten bij het laden en sloot daarna het
     proces af; daardoor kón geen enkele andere module hem gebruiken, en dat is
     de oorzaak van de dubbelingen die dit gat beschrijft. */
  'G-fe1d023f': OPGELOST('de publicatiebatch liep niet door de bestaande publicatiepoorten maar zette '
    + 'eigen poorten ernaast. DE OORZAAK IS WEGGENOMEN: `poort()` in scripts/seo/audit.mjs registreerde '
    + 'zijn poorten door ze METEEN te draaien, en het bestand sloot af met process.exit() — importeren '
    + 'was dus onmogelijk. Nu registreert `poort()`, draait `draaiPoorten()` en staat de uitvoer achter '
    + 'een argv-grendel; de uitvoer van `node scripts/seo/audit.mjs` is byte-identiek aan die van vóór '
    + 'de wijziging. DAARMEE ZIJN TWEE ECHTE DUBBELINGEN OPGEHEVEN: de drie mobiele regels van poort 14 '
    + '(pseo/publicatiegereed.mjs droeg een kopie met een toets die de BRONCODE van audit.mjs als tekst '
    + 'las) en de drie drempels van poort 11 (pseo/overlap.mjs droeg 5, 0.6 en 0.85 een tweede keer). '
    + 'Beide komen nu uit audit.mjs zelf en de toetsen meten IDENTITEIT in plaats van gelijkenis. EN DE '
    + 'BATCH VERANTWOORDT ZICH PER POORT: pilot.mjs leest `poortnamen()` uit audit.mjs en legt elke '
    + 'geregistreerde poort naast POORTDEKKING — 2 GEDEELDE_DEFINITIE, 12 EIGEN_CONTROLE en 6 '
    + 'PAS_NA_VRIJGAVE, met per poort de reden. Een poort zonder rij maakt de uitslag NIET OK en een '
    + 'toets valt erop om, dus kan een nieuwe eis er niet stil langs. '
    + 'ONAFHANKELIJK NAGEMETEN OP 6 DECEMBER 2026, bij de samenvoeging en niet overgenomen uit het '
    + 'verslag van het pakket: scripts/seo/audit.mjs regel 91 laat `poort()` uitsluitend in de lijst '
    + 'duwen, `draaiPoorten()` is geëxporteerd op regel 107, en de enige process.exit() buiten een '
    + 'toelichting staat op regel 2651 achter een argv-grendel. scripts/seo/pseo/pilot.mjs importeert '
    + 'poortnamen uit ../audit.mjs op regel 113 en gebruikt het op regel 650. '
    + 'WAT DEZE REGEL NIET BEWEERT: dat de batch de twintig poorten ook UITVOERT. Zij leidt haar '
    + 'dekking af uit de echte poortnamen in plaats van uit een eigen lijst ernaast — dat is wat het '
    + 'gat vroeg — maar `draaiPoorten()` wordt door pilot.mjs niet aangeroepen. Het draaien van '
    + 'twintig poorten over 453 bestanden is het werk van `node scripts/seo/audit.mjs` en niet van '
    + 'een batchvoorbereiding; staat die scheiding ooit ter discussie, dan is dit de plek waar hij '
    + 'is opgeschreven',
  '818ef707', { soort: 'CODE', pad: 'scripts/seo/pseo/pilot.mjs', patroon: "from '\\.\\./audit\\.mjs'" }),

  'G-8abea20e': BELEGD('geo-seo-datalaag', 'de gebiedsprofielen voeden Commercial Intelligence niet. '
    + 'voorSeo() heeft inmiddels wél een SEO-aanroeper -- dat is in ronde 3 nagemeten -- maar de '
    + 'kwalificatielaag kent het gebiedsprofiel niet',
  { soort: 'AFWEZIG_IN_CODE', pad: 'scripts/rapport/kwalificatie.mjs', patroon: 'gebiedsprofiel' }),

  'G-4ceabb9d': BELEGD('negen-commerciele-ingangen', 'campagne-attributie bestaat als parameter en wordt '
    + 'nergens gevuld. Gemeten op 5 december: 0 van de uitgeleverde HTML-bestanden draagt campagne= in een '
    + 'conversielink, dus is dit gat NIET gedicht door de parameterherstelling van ronde 3',
  { soort: 'AFWEZIG_IN_ARTEFACTEN', patroon: 'campagne=' }),

  /* ── DE TWEEDE RENDERER IS WEG, EN DE TOETSEN STAAN NU OP DE ECHTE ─────────
     Niet de bestemming is verzet — die staat in conversiepropositie.mjs met de
     uitdrukkelijke grond dat 349 CTA's verleggen een commercieel besluit is —
     maar de dubbele RENDERER is verwijderd. */
  'G-94df4e71': OPGELOST('twee parallelle conversiepaden: naast `conversie()` in scripts/seo/lib/'
    + 'sjabloon.mjs, die de 400 pagina\'s op schijf heeft geschreven, droeg scripts/seo/conversie.mjs '
    + 'een eigen `conversieBlokHtml()` met dezelfde opmaak — `.ve-sec--xl` > `.ve-slot--dark` > '
    + '`.ve-h2`/`.ve-lead` en twee knoppen. Gemeten wie die tweede gebruikte: GEEN generator, alleen '
    + 'drie aanroepen in zijn eigen toetsbestand. Daarmee bewezen twee toetsen ("het blok draagt de '
    + 'klassen die vibe.css werkelijk heeft" en "het blok lekt geen HTML") iets over onbereikbare code, '
    + 'terwijl de renderer die het werk doet die uitspraken niet droeg — valse zekerheid en geen '
    + 'dekking. De functie is verwijderd, met haar nu ongebruikte `ic`- en `esc`-import, en de twee '
    + 'toetsen staan op `conversie()` met de generatorketen ervoor. Er is één toets bijgekomen die het '
    + 'ESCAPE-CONTRACT vastlegt: `conversie()` interpoleert verbatim en de aanroeper moet escapen; dat '
    + 'is gemeten in beide richtingen, zodat de volgende lezer het tegendeel niet aanneemt. En één die '
    + 'het blok op een bestand op schijf naslaat, zodat een groene renderer niet voor een gebouwde '
    + 'pagina kan doorgaan',
  '818ef707', { soort: 'AFWEZIG_IN_CODE', pad: 'scripts/seo/conversie.mjs', patroon: 'conversieBlokHtml' }),

  'G-9bb11325': BELEGD('feature-flags-en-dashboard', 'er is geen eigen vlag voor de conversieflow en voor '
    + 'de financiële laag: het vlaggenbestand draagt uitsluitend vlaggen per rapportagetype. Gemeten: '
    + 'geen sleutel met financ in de naam',
  { soort: 'AFWEZIG_IN_TEKST', pad: 'data/seo/vlaggen.json', patroon: 'financ' }),

  /* DE SONDE NOEMT DE SITEMAPGENERATOR EN NIET DE NAVIGATIE, en dat is geen
     willekeur. `publiekZonderVerwijzing()` in scripts/qa/statisch.mjs sluit een
     publiek wortelbestand uit zodra ENIG script zijn naam noemt — en dit
     bestand is een script. De eerste versie van deze sonde noemde de
     navigatiebundel bij naam en liet daarmee een echte bevinding wegvallen: de
     statische controle ging van vijf naar vier publieke bestanden zonder
     verwijzing, en scripts/qa/test/statisch.test.mjs ving dat.

     Dat is dezelfde val die in die controle zelf al twee keer is opgeschreven:
     een poort mag niet lezen wat hem beschrijft. Hier werkt zij andersom — mijn
     beschrijving werd gelezen door een andere poort — en de les is dezelfde:
     een verantwoording mag geen publiek wortelbestand bij naam noemen. */
  'G-384d9d78': BELEGD('authority', 'de Authority-bundel is nergens vanaf de website te bereiken; §27 '
    + 'vraagt integratie in de lokale website. Gemeten op 5 december: de sitemapgenerator noemt de '
    + 'bundel niet, dus staat zij in geen van de drie sitemaps',
  { soort: 'AFWEZIG_IN_CODE', pad: 'scripts/seo/sitemap.mjs', patroon: 'authority|bulletin' }),

  /* DIT GAT IS OP 5 DECEMBER 2026 GEDICHT DOOR HET PAKKET WAAR HET LAG, en de
     sonde heeft dat zelf gemeld: zij stond op AFWEZIG_IN_CODE voor
     `spawnSync|execSync` in invalidatie.mjs en werd onwaar. Dat is precies
     waarvoor een sonde op een BELEGD-regel bedoeld is — hij beweegt mee zodra
     het andere pakket levert — en de regel hoort dan van klasse te veranderen
     en niet van sonde. Zij staat daarom nu als CODE in plaats van
     AFWEZIG_IN_CODE: dezelfde meting, de andere kant op. */
  'G-0c0980a0': OPGELOST('de cache-invalidatie wordt uitgevoerd in plaats van gemeld: '
    + '`voerHerbouwUit()` in scripts/sync/invalidatie.mjs draait de herbouwstappen met `spawnSync`, '
    + 'hasht elk uitvoerbestand voor en na, zet terug wat een stap wegnam en stopt de keten per pad. '
    + 'De scheduler roept hem aan na de wijzigingsdetectie en journaliseert per stap; de '
    + 'productie-ingang `cli.mjs cyclus` zet de uitvoering aan. Gemeten: §35 regel 5 van DRAAIT_NIET '
    + 'naar DRAAIT, en scripts/sync/test/invalidatie.test.mjs 15/15 tegen 8/15 met de uitvoering uit',
  '9cb63e77', { soort: 'CODE', pad: 'scripts/sync/invalidatie.mjs', patroon: 'spawnSync' }),

  'G-f8af5d27': BELEGD('scheduler-en-actualisatie', 'vier bronnen met een actualisatieklok zijn niet op het '
    + 'synchronisatiemodel aangesloten en er is geen capaciteitstaak in het taakregister',
  { soort: 'AFWEZIG_IN_CODE', pad: 'scripts/sync/scheduler/taken.mjs', patroon: 'capaciteitskaart' }),

  'G-03325e4d': BELEGD('mutatieklassen', 'de mutatiedekking raakt alleen de prijspoort en niet de '
    + 'rekenkunde zelf: er is geen mutant op de terugverdientijdformule, de annuïteitenfactor, het '
    + 'eigengebruiksdeel of een dimensioneringsfactor',
  { soort: 'AFWEZIG_IN_CODE', pad: 'scripts/mutatieproef.mjs', patroon: 'terugverdien|annu' }),
};

/* ============================================================================
   DE NAMETING ALS REGEL — twaalf gaten met een codemeting in plaats van een
   commitverwijzing
   ----------------------------------------------------------------------------
   De uitkomst, het pakket en de sonde komen uit `gaten/nameting.mjs`; wat hier
   gebeurt is de omzetting naar de vorm van deze tabel. `grondsoort` is
   CODEMETING, want dat is wat zij is — en `nameting` draagt de uitkomst mee,
   zodat in de uitvoer te zien is WELKE regels op een nameting rusten en niet
   op een ronde die niets terugmeldde.
   ========================================================================== */
export const NAMETING_REGELS = Object.freeze(Object.fromEntries(
  Object.entries(NAMETING).map(([gat, r]) => [gat, {
    klasse: r.klasse,
    ...(r.pakket ? { pakket: r.pakket } : {}),
    commit: r.commit ?? null,
    ...(r.toets ? { toets: r.toets } : {}),
    grondsoort: 'CODEMETING',
    grond: r.grond,
    sonde: r.sonde,
    nameting: r.uitkomst,
  }]),
));

/* ============================================================================
   DE AFLEIDING
   ========================================================================== */

export function verantwoord() {
  const idx = indexeer();
  const boek = boekhouding();
  const ronde = new Map();
  boek.indexen.ronde1.forEach((i) => ronde.set(i, 1));
  boek.indexen.ronde2.forEach((i) => ronde.set(i, 2));
  boek.indexen.ronde3.forEach((i) => ronde.set(i, 3));

  const regels = [];
  const zonderRegel = [];

  CLUSTERS.forEach((c, i) => {
    const hoofd = c.leden[0];
    const vol = volledigCluster(i);
    /* DE NAMETING EERST. Een regel die in deze sessie op de code is gemeten,
       gaat voor op dezelfde regel uit een tabel of uit een ronde — anders zou
       de oudste grond winnen. */
    /* DE §11-HERCLASSIFICATIE STAAT BOVENAAN, en om dezelfde reden waarom de
       nameting boven een ronde staat: zij is van vandaag en de andere drie
       tabellen zijn van gisteren. De oude tabellen blijven ONGEWIJZIGD staan —
       hun aantallen worden elders getoetst tegen de boekhouding — zodat te zien
       blijft wat de vorige oplevering zei en wat deze meting daarvan maakt. */
    const expliciet = HERCLASSIFICATIE[hoofd]
      ?? NAMETING_REGELS[hoofd] ?? NIET_ZELFSTANDIG[hoofd] ?? RONDE3_SET[hoofd] ?? null;

    let regel = expliciet;

    /* ──────── EEN GAT KAN IN BEIDE TABELLEN STAAN, EN DAN RUST HET OP BEIDE ──
       De `??`-ketting hierboven KIEST, en dat is juist: de §11-regel gaat voor.
       Maar zij liet daarmee ook het MERK `nameting` vallen, en dat merk is geen
       classificatie — het zegt alleen dat deze regel op een nameting rust en
       niet op een ronde die niets terugmeldde.

       GEMETEN GEVOLG, op 6 december 2026 en op de eerste overlap die ooit
       bestond: G-daef74dd stond op GAT_STAAT_NOG in de nameting en is in het
       pakket `heroknop` gedicht, waarna hij een §11-regel kreeg. Hij verdween
       daarop uit `nagemeten` (12 in plaats van 13) en uit `per_nameting`, en de
       toets die de twee tellingen naast elkaar legt werd rood — op een regel die
       méér bewijs had gekregen in plaats van minder. Het merk gaat daarom mee. */
    if (HERCLASSIFICATIE[hoofd] && NAMETING_REGELS[hoofd]) {
      regel = { ...regel, nameting: NAMETING_REGELS[hoofd].nameting };
    }
    if (!regel) {
      const r = ronde.get(i);
      if (r === 1 || r === 2) {
        const rc = RONDECOMMITS[r];
        regel = {
          klasse: 'AANTOONBAAR_OPGELOST',
          grondsoort: 'TERUGMELDKETEN',
          commit: rc.sha,
          grond: `de werkstroom ${vol.stroom} heeft dit cluster in ronde ${r} NIET teruggemeld, terwijl zij `
            + `${boek[`teruggemeld_ronde${r === 1 ? 2 : 3}`]} andere clusters wél met reden terugmeldde. `
            + `Het bewijs is de integratiecommit van die ronde (${rc.sha}) en niet een codemeting; `
            + 'die onderscheiding staat in grondsoort',
          sonde: { soort: 'COMMIT', sha: rc.sha },
        };
      }
    }
    if (!regel) { zonderRegel.push(hoofd); return; }

    /* ──────── DE OVERDRACHT WORDT OPGEHEVEN, HET WERK BLIJFT STAAN ─────────
       Wat na de herclassificatie nog BELEGD is, kan dat niet blijven: §11 staat
       die stand niet meer toe en het pakket dat hem bezat bestaat niet meer als
       openstaande overdracht. De klasse gaat daarom naar ZELF_UITVOERBAAR_OPEN
       — een klasse die deze module al had, dus geen nieuwe component.

       WAT ER NIET GEBEURT is de grond vervangen. De inhoudelijke reden van dit
       gat is in een eerdere ronde op de code gemeten en staat in zijn eigen
       regel, met zijn eigen sonde eronder; die blijft staan en de §11-grond
       komt er NAAST. Een herclassificatie die de oude grond overschrijft, zou
       de meting weggooien waar zij op rust.

       `pakket` BLIJFT OOK STAAN, als `voormalig_pakket`. Zonder dat veld is na
       deze ronde niet meer te zien waar het gat heeft gelegen, en dan is de
       volgende lezer de herkomst kwijt van 39 regels. */
    if (regel.klasse === 'BELEGD_BIJ_ANDER_PAKKET') {
      const erbij = SONDE_ERBIJ[hoofd] ?? null;
      regel = {
        ...regel,
        klasse: 'ZELF_UITVOERBAAR_OPEN',
        voormalig_pakket: regel.pakket,
        pakket: undefined,
        grond: `${regel.grond}. §11: ${grondVanOpheffing(regel.pakket)}`
          + (erbij ? `. ${erbij.bijstelling}` : ''),
        /* EEN SONDE DIE ERBIJ KOMT, VERVANGT ER GEEN. Drie van de 47 droegen
           helemaal geen sonde; alleen daar wordt er een gezet. */
        sonde: regel.sonde ?? (erbij ? erbij.sonde : null),
        /* EN DAN IS DE GROND GEEN TERUGMELDING MEER. `grondsoort` zegt waar de
           grond vandaan komt, en de definitie bovenaan deze module is scherp:
           CODEMETING is "in deze sessie op de code gemeten, met de sonde die
           die meting in elke run herhaalt". Dat is precies wat deze drie
           regels nu hebben. Hen op TERUGMELDKETEN laten staan zou de zwakste
           grondsoort laten claimen wat zij niet meer is — en het onderscheid
           dat deze module maakt, bestaat juist om dat te voorkomen. */
        grondsoort: erbij ? 'CODEMETING' : regel.grondsoort,
      };
    }

    const uitslag = draaiSonde(regel.sonde);
    regels.push({
      gat: hoofd,
      cluster: i,
      stroom: vol.stroom,
      zelfstandig: c.zelfstandig,
      ronde: ronde.get(i) ?? null,
      wat: c.wat,
      requirements: vol.requirements_uit_leden,
      onderdelen: vol.onderdelen,
      soorten: vol.soorten,
      ...regel,
      sonde_uitslag: uitslag,
    });

    /* De overige leden van een cluster zijn dubbelingen van het hoofd. Dat is
       de ontdubbeling zelf, en zij wordt hier als klasse uitgeschreven zodat
       elk van de 303 een eigen regel heeft. */
    for (const lid of c.leden.slice(1)) {
      const g = idx.gatVan.get(lid);
      regels.push({
        gat: lid,
        cluster: i,
        stroom: vol.stroom,
        zelfstandig: c.zelfstandig,
        ronde: ronde.get(i) ?? null,
        wat: g.wat,
        requirements: g.requirements,
        onderdelen: g.onderdelen,
        soorten: [g.soort],
        klasse: 'DUBBEL',
        dubbel_met: hoofd,
        grondsoort: 'REGISTER',
        grond: `samengevoegd met ${hoofd} bij het ontdubbelen op betekenis. De eigen formulering, `
          + `requirements (${g.requirements.join(', ')}), onderdeel (${g.onderdelen.join(', ')}) en `
          + `§5-soort (${g.soort}) blijven in register.json staan en zijn hier overgenomen`,
        sonde: null,
        sonde_uitslag: null,
      });
    }
  });

  /* ────── EEN CONTROLE OVER DE VOLLEDIGE SET HOORT NIET IN `controleer()` ───
     `niet_gereconcilieerd` vraagt: staan alle 47 overgedragen gaten in deze
     verantwoording? Dat is alleen te beantwoorden met de HELE set in de hand,
     en `controleer()` wordt met opzet ook op kleine zelfgebouwde regelsets
     gedraaid — dat is de spiegel die bewijst dat de controles werkelijk iets
     vinden. Deze controle daar zetten maakte elke spiegeltoets rood op 47
     ontbrekende gaten die er niet in zaten omdat de toets ze niet aanbood.

     Hij staat daarom hier, naast `zonder_regel`, dat precies dezelfde
     eigenschap over dezelfde volledige set meet. */
  const nietGereconcilieerd = BELEGD_BIJ_OPLEVERING
    .filter((g) => !regels.some((r) => r.gat === g))
    .map((g) => `${g} stond op de overdracht van §11 en komt in deze verantwoording niet voor`);

  return {
    ...controleer(regels),
    ...dekking(),
    zonder_regel: zonderRegel,
    niet_gereconcilieerd: nietGereconcilieerd,
    regels,
  };
}

/* ============================================================================
   DE ANDERE KANT VAN DE DEKKING — welk requirement draagt GEEN gat?
   ----------------------------------------------------------------------------
   `scopedekking.md` zegt over de 303: *"Elk gat is aan een requirement-id
   gekoppeld; er is geen enkel gat dat buiten de bestaande matrix valt."* Dat is
   nagemeten en het klopt: alle requirement-id's in `register.json` bestaan.

   DE OMGEKEERDE RICHTING KLOPT NIET, en die is hier de belangrijke. Van de 63
   requirements worden er 54 door minstens één gat geraakt. Negen niet — en één
   van die negen stond op GEDEELTELIJK. Dat was ACC-06.

   Voor een requirement dat AF is, is "geen gat" het goede antwoord. Voor een
   requirement dat GEDEELTELIJK is, betekent het dat zijn diepte NIET in dit
   register staat, en dan hoort er bij te staan waar zij dan wél staat. Anders
   leest "303 gaten" als de volledige diepte van het openstaande werk terwijl er
   een requirement buiten valt.

   DE TABEL IS OP 5 DECEMBER 2026 LEEG GERAAKT, en dat is geen verslapping: het
   is de uitkomst. ACC-06 staat sinds die dag op LOKAAL_OPERATIONEEL, en een
   reden bij een requirement dat niet meer open is, is precies de veroudering
   die `verouderde_reden` moet vinden. Hij staat daarom niet stil weggehaald
   maar als VERVALLEN record hieronder — dezelfde behandeling die NET-01 in
   `gedeeltelijk.mjs` kreeg, zodat te zien blijft DAT de reden er was.
   ========================================================================== */

/**
 * Waarom een GEDEELTELIJK requirement geen enkel gat in het register draagt.
 *
 * LEEG IS HIER DE JUISTE STAND zolang elk GEDEELTELIJK requirement een gat
 * draagt; `open_zonder_gat_en_zonder_reden` zegt het zodra dat niet meer zo is.
 *
 * OP 5 DECEMBER 2026 KWAMEN ER DRIE REGELS BIJ, en zij hadden alle drie
 * dezelfde grond in een andere vorm. §35, §45 en §59 hadden een implementatie
 * én een poort maar geen requirement: `scripts/release/paragraafdekking.mjs`
 * meldde ze op ONTBREEKT. Hun registratie (AUT-05, SEC-06, PROD-06) is daarom
 * NA het gatenregister van §6 geschreven, en hun diepte staat per punt in hun
 * eigen poort. Een gat ernaast bijnummeren zou een tweede nummering zijn naast
 * een meting die al per punt uitvalt — precies de concurrerende backlog die §4
 * verbiedt, en de reden die ACC-06 hier eerder droeg.
 *
 * ER ZIJN ER TWEE VAN DE DRIE VERVALLEN, elk op een andere dag en geen van
 * beide door een bijwerking. AUT-05 ging op 5 december naar
 * LOKAAL_OPERATIONEEL — §35 staat sinds de herlegging van regel 11 op §10 op
 * DRAAIT 13/13 — en PROD-06 op 6 december, toen alle §59-onderdelen voorbereid
 * meten. Een requirement dat niet meer GEDEELTELIJK is, hoort hier niet te
 * staan. Deze poort meldde beide zelf, met `VEROUDERDE REDEN (1)`; de regels
 * zijn daarom weg en niet bijgewerkt. Dat onderscheid is de hele waarde van dit
 * register: een reden die blijft staan nadat zij niet meer geldt, leest als een
 * openstaande post.
 */
export const REQUIREMENT_ZONDER_GAT = {
  'SEC-06': 'de diepte staat in de twee standen van §45 zelf: `node scripts/release/'
    + 'classificatie.mjs` (2.980 gevolgde bestanden, 9 categorieën, 0 onbeoordeeld, 673 niet '
    + 'geschikt en gevolgd) en `node scripts/release/schonebranch.mjs` (2.307 toegelaten, 673 '
    + 'geweigerd, zes controles op GOED). Wat openstaat is geen gat in de code maar een '
    + 'ONTBREKENDE METING van één regel van §45 — of er bestaande private infrastructuur '
    + 'beschikbaar en toegestaan is — en dat is een antwoord van de directie, niet een genummerd '
    + 'defect',
  /* ==========================================================================
     PROD-06 STOND HIER, EN IS OP 6 DECEMBER 2026 VERVALLEN IN PLAATS VAN
     BIJGEWERKT — dezelfde weg die AUT-05 een dag eerder ging, en om dezelfde
     reden: dit register draagt uitsluitend requirements die OPEN staan. PROD-06
     staat op LOKAAL_OPERATIONEEL sinds alle §59-onderdelen voorbereid meten.
     Deze poort meldde dat zelf met `VEROUDERDE REDEN (1): PROD-06`, en dat is
     precies de waarde ervan: een reden die blijft staan nadat zij niet meer
     geldt, leest als een openstaande post.

     ZIJN OUDE REDEN PINDE OOK EEN AANTAL, en dat aantal is twee keer achter de
     werkelijkheid aan gelopen: zij zei "13 VOORBEREID en 3 NIET VOORBEREID"
     terwijl de poort op 5 december al één onderdeel open had en op 6 december
     geen. Dat is de vorm die §12 letterlijk verbiedt ("Gebruik geen vastgepinde
     aantallen die bij iedere nieuwe release handmatig aangepast moeten
     worden"). Wie dit register uitbreidt: noem het COMMANDO, nooit de uitkomst.
     ====================================================================== */
  /* ════════════════════════════════════════════════════════════════════════
     OPL-04 STOND HIER EN IS OP 6 DECEMBER 2026 WEGGEHAALD — DE DERDE
     ------------------------------------------------------------------------
     Zijn reden luidde: "de diepte van dit requirement staat IN deze
     verantwoording, en niet onder een eigen gatnummer. Het acceptatiecriterium
     is 'alle zelfstandig uitvoerbare taken verwijderd', en wat dat weerspreekt
     zijn de 39 regels die op ZELF_UITVOERBAAR_OPEN staan." Die 39 zijn nul —
     gemeten 0 ZELF_UITVOERBAAR_OPEN over 303 verantwoorde gaten — en OPL-04
     staat op LOKAAL_OPERATIONEEL.

     DEZE POORT MELDDE HET ZELF, binnen dezelfde ronde waarin ik de status
     omzette: `verouderde_reden` kwam uit op `['OPL-04']`. Dat is de derde keer
     na AUT-05 en PROD-06, en de regel blijft dezelfde: een reden bij een
     requirement dat niet meer open is, leest als een openstaande post. Zij
     gaat dus weg en wordt niet bijgewerkt — dat laatste zou het register laten
     meegroeien met de werkelijkheid in plaats van ernaar te kijken.
     ════════════════════════════════════════════════════════════════════════ */
};

/**
 * De redenen die zijn VERVALLEN, met de dag en de grond. Historie, geen eis:
 * `dekking()` gebruikt deze tabel niet, zij staat er zodat een weggevallen
 * reden niet stil weg is.
 */
export const VERVALLEN_ZONDER_GAT = {
  'ACC-06': 'VERVALLEN op 5 december 2026, toen ACC-06 van GEDEELTELIJK naar LOKAAL_OPERATIONEEL '
    + 'ging. De reden luidde: de diepte van dit requirement staat in een ANDER register — '
    + 'docs/strategisch-dossier/reviewbevindingen.md draagt de dertig kritieke bevindingen per stuk, '
    + 'en scripts/qa/reviewrol.mjs meet de dekking over de negentien gebieden van §66. De 28 '
    + 'dekkingsanalyses hebben daar geen eigen gat van gemaakt omdat die bevindingen al genummerd en '
    + 'gemeten waren; een tweede nummering ernaast zou een concurrerende backlog zijn. Die redenering '
    + 'is nog waar; wat verviel is de voorwaarde dat het requirement open staat',
};

export function dekking() {
  const geraakt = new Set(REGISTER.gaten.flatMap((g) => g.requirements));
  const zonderGat = REQUIREMENTS.filter((r) => !geraakt.has(r.id));
  const buitenMatrix = [...geraakt].filter((id) => !REQUIREMENTS.some((r) => r.id === id));
  const open = zonderGat.filter((r) => r.status === 'GEDEELTELIJK');
  return {
    requirements: REQUIREMENTS.length,
    requirements_met_gat: geraakt.size,
    requirements_zonder_gat: zonderGat.map((r) => `${r.id}:${r.status}`),
    gat_buiten_de_matrix: buitenMatrix,
    open_zonder_gat: open.map((r) => r.id),
    open_zonder_gat_en_zonder_reden: open
      .filter((r) => !REQUIREMENT_ZONDER_GAT[r.id])
      .map((r) => `${r.id} (${r.status})`),
    reden_zonder_grond: Object.entries(REQUIREMENT_ZONDER_GAT)
      .filter(([, grond]) => !grond || grond.length < 40)
      .map(([id]) => id),
    verouderde_reden: Object.keys(REQUIREMENT_ZONDER_GAT)
      .filter((id) => !open.some((r) => r.id === id)),
  };
}

/* ============================================================================
   DE CONTROLES DIE EEN VEROUDERDE CLASSIFICATIE VINDEN
   ----------------------------------------------------------------------------
   Zij staan apart van de afleiding zodat een toets ze op EIGEN regels kan
   draaien. Zonder die scheiding is alleen te toetsen dat de echte tabel schoon
   is, en dat bewijst niet dat de controle iets vindt — precies het soort poort
   dat niets meet.
   ========================================================================== */
export function controleer(regels) {
  const tegenstrijdig = regels.filter((r) => {
    /* ELKE SONDE IS ZO GEFORMULEERD DAT `true` BETEKENT: de regel staat nog.
       Voor een gedicht gat meet zij de reparatie; voor een open gat meet zij de
       nog aanwezige staat (met AFWEZIG_IN_CODE, dat `true` geeft zolang het
       gebrek er is). Daarmee is de controle één regel in plaats van een
       uitzondering per klasse — en belangrijker: ze slaat GEEN klasse over.

       Een eerdere versie keek alleen naar AANTOONBAAR_OPGELOST en de open
       klassen. Drie NIET_VAN_TOEPASSING-regels met een onwaar geworden sonde
       liepen daar stil door, en dat is precies het gedrag dat deze module hoort
       te vangen.

       `null` is NIET GEMETEN en nooit een tegenspraak: een sonde die niet kon
       draaien zegt niets over de regel. */
    return r.sonde_uitslag === false;
  });

  const zonderBewijs = regels.filter((r) => KLASSEN[r.klasse]?.vraagt_bewijs
    && !r.commit && !r.toets && !r.dubbel_met && !r.sonde);

  const onbekendPakket = regels.filter((r) => r.klasse === 'BELEGD_BIJ_ANDER_PAKKET'
    && !PAKKETTEN.includes(r.pakket));

  /* ══════════════════ §11 · TWEE SOORTEN ROOD, EN ZE MOETEN APART ══════════
     Beide lijsten hieronder komen uit `eindstand_11`, en toch zijn zij niet
     hetzelfde. Het verschil bepaalt of de EXITCODE omgaat, en `oplevering.mjs`
     schrijft die grens zelf op bij deze meting: zij blokkeert *"niet op het
     AANTAL open gaten, want dat is de stand van het werk, maar zodra een gat
     GEEN uitkomst heeft of zodra een sonde zijn eigen regel tegenspreekt."*

       BELEGD_BIJ_ANDER_PAKKET is VEROUDERING. De regel wijst naar een eigenaar
       die niet meer bestaat: de elf pakketten zijn samengevoegd. Dat is een
       administratieve inconsistentie en precies wat §11 verbiedt — *"geen
       openstaande overdrachten tussen pakketten"* — dus hoort zij in
       `FOUTLIJSTEN` en zet zij de exitcode om.

       ZELF_UITVOERBAAR_OPEN is OPENSTAAND WERK. De classificatie is juist, de
       sonde bevestigt haar, er is niets verouderd — het werk is alleen niet
       gedaan. Dat in dezelfde emmer gooien zou de exitcode van deze meting
       laten afhangen van de stand van het werk, en dan zegt rood niet meer
       WAT er mis is. Deze repository heeft die les als "rood is geen getal"
       opgeschreven.

     §32 BLIJFT DAARMEE GEDEKT, en door de poort die daarvoor is: criterium 3
     van `scripts/release/eindcriteria.mjs` ("Nul zelfstandig uitvoerbare
     openstaande gaten") leest `open`, `per_klasse` en trekt belegd en extern
     af. Zolang die 39 onder BELEGD stonden, kwam dat op nul uit en meldde hij
     GEHAALD; nu meet hij ze en meldt NIET GEHAALD. Die poort is niet gewijzigd.

     BEIDE LIJSTEN ZIJN EEN EIGENSCHAP EN GEEN AANTAL. Er staat geen 47, geen 39
     en geen plafond: zij vullen zich uit `eindstand_11`. Dicht iemand een gat,
     dan worden zij korter zonder dat hier iets wordt bijgewerkt. Een getal zou
     precies de reparatie tegenhouden die het moet bewaken — acht keer gebeurd. */
  const nogBelegd = regels.filter((r) => r.klasse === 'BELEGD_BIJ_ANDER_PAKKET');
  const openstaandWerkRegels = regels
    .filter((r) => !KLASSEN[r.klasse]?.eindstand_11 && r.klasse !== 'BELEGD_BIJ_ANDER_PAKKET');

  const dubbelZonderDoel = regels.filter((r) => r.klasse === 'DUBBEL'
    && !REGISTER.gaten.some((g) => g.id === r.dubbel_met));

  const dubbelKring = regels.filter((r) => {
    if (r.klasse !== 'DUBBEL') return false;
    const doel = regels.find((x) => x.gat === r.dubbel_met);
    return doel ? doel.klasse === 'DUBBEL' && doel.dubbel_met === r.gat : false;
  });

  const blokkadeMet26Grond = regels.filter((r) => r.klasse === 'EXTERN_GEBLOKKEERD'
    && UITSLUITINGEN_26.some((u) => u.patroon.test(r.grond)));

  const perKlasse = Object.create(null);
  for (const k of Object.keys(KLASSEN)) perKlasse[k] = 0;
  for (const r of regels) perKlasse[r.klasse] += 1;

  const perGrondsoort = Object.create(null);
  for (const r of regels) perGrondsoort[r.grondsoort] = (perGrondsoort[r.grondsoort] || 0) + 1;

  const perPakket = Object.create(null);
  for (const r of regels.filter((x) => x.klasse === 'BELEGD_BIJ_ANDER_PAKKET')) {
    perPakket[r.pakket] = (perPakket[r.pakket] || 0) + 1;
  }

  /* WELKE REGELS OP EEN NAMETING RUSTEN. Zonder dit getal is in deze uitvoer
     niet te zien dat er twaalf regels zijn die NIET uit een ronde komen maar
     uit een meting op de code — en juist dat onderscheid is de hele reden dat
     `gaten/nameting.mjs` bestaat. */
  const perNameting = Object.create(null);
  for (const k of Object.keys(NAMETINGUITKOMSTEN)) perNameting[k] = 0;
  for (const r of regels.filter((x) => x.nameting)) perNameting[r.nameting] += 1;

  return {
    gaten: REGISTER.gaten.length,
    verantwoord: regels.length,
    clusters: CLUSTERS.length,
    per_klasse: perKlasse,
    per_grondsoort: perGrondsoort,
    per_pakket: perPakket,
    per_nameting: perNameting,
    nagemeten: regels.filter((r) => r.nameting).length,
    open: regels.filter((r) => KLASSEN[r.klasse].open).length,
    sondes_gedraaid: regels.filter((r) => r.sonde).length,
    sondes_waar: regels.filter((r) => r.sonde_uitslag === true).length,
    sondes_onwaar: regels.filter((r) => r.sonde_uitslag === false).length,
    sondes_niet_gemeten: regels.filter((r) => r.sonde && r.sonde_uitslag === null).length,
    per_eindstand_11: {
      eindstand: regels.filter((r) => KLASSEN[r.klasse]?.eindstand_11).length,
      nog_belegd: nogBelegd.length,
      openstaand_werk: openstaandWerkRegels.length,
    },
    /* VEROUDERING — zet de exitcode om. */
    belegd_is_geen_eindstand: nogBelegd.map((r) => `${r.gat} → ${r.pakket}`),
    /* OPENSTAAND WERK — een uitslag, geen veroudering; staat NIET in FOUTLIJSTEN. */
    openstaand_werk: openstaandWerkRegels.map((r) => `${r.gat} (${r.klasse})`
      + `${r.voormalig_pakket ? ` — lag bij ${r.voormalig_pakket}` : ''}`),
    /* DEZELFDE UITZONDERING ALS AAN DE ANDERE KANT, en zij komt uit dezelfde
       lijst: `BUITEN_DE_OVERDRACHT_MET_REDEN` in reconciliatie.mjs. §11 staat
       ZELF_UITVOERBAAR_OPEN niet toe als eindstand, en die klasse is breder dan
       de 47 overdrachten — dus moet een gat dat nooit is overgedragen maar wél
       op die klasse stond, ook op een van de vier kunnen landen. Een id dat
       NIET in die lijst staat, maakt deze verantwoording nog steeds VEROUDERD;
       de controle is dus niet verzwakt maar van een aanmeldplicht voorzien. */
    buiten_de_overdracht: regels
      .filter((r) => HERCLASSIFICATIE[r.gat]
        && !BELEGD_BIJ_OPLEVERING.includes(r.gat)
        && !Object.hasOwn(BUITEN_DE_OVERDRACHT_MET_REDEN, r.gat))
      .map((r) => `${r.gat} is op §11 geherclassificeerd en stond niet op de overdracht`),
    buiten_de_overdracht_aangemeld: regels
      .filter((r) => Object.hasOwn(BUITEN_DE_OVERDRACHT_MET_REDEN, r.gat))
      .map((r) => `${r.gat}: ${BUITEN_DE_OVERDRACHT_MET_REDEN[r.gat]}`),
    tegenstrijdig: tegenstrijdig.map((r) => `${r.gat} (${r.klasse}): sonde zegt ${r.sonde_uitslag}`),
    zonder_bewijs: zonderBewijs.map((r) => `${r.gat} (${r.klasse})`),
    onbekend_pakket: onbekendPakket.map((r) => `${r.gat} → ${r.pakket}`),
    dubbel_zonder_doel: dubbelZonderDoel.map((r) => `${r.gat} → ${r.dubbel_met}`),
    dubbel_kring: dubbelKring.map((r) => `${r.gat} ↔ ${r.dubbel_met}`),
    blokkade_met_26_grond: blokkadeMet26Grond.map((r) => r.gat),
  };
}

/** De lijsten die de verantwoording VEROUDERD maken, in de orde van het verslag. */
export const FOUTLIJSTEN = Object.freeze([
  'zonder_regel', 'tegenstrijdig', 'zonder_bewijs', 'onbekend_pakket',
  'dubbel_zonder_doel', 'dubbel_kring', 'blokkade_met_26_grond',
  'gat_buiten_de_matrix', 'open_zonder_gat_en_zonder_reden', 'reden_zonder_grond',
  'verouderde_reden',
  /* De drie van §11 die VEROUDERING zijn. `openstaand_werk` staat hier met
     opzet NIET bij: zie de uitleg in `controleer()`. */
  'niet_gereconcilieerd', 'buiten_de_overdracht', 'belegd_is_geen_eindstand',
]);

export function verouderd(uitslag) {
  return FOUTLIJSTEN.some((k) => (uitslag[k] ?? []).length > 0);
}

/**
 * Staat er zelfstandig uitvoerbaar werk open? Een EIGEN vraag, met een eigen
 * antwoord en een eigen regel in de afdruk.
 *
 * Zij zet de exitcode NIET om, en dat is de grens die `oplevering.mjs` bij deze
 * meting beschrijft: blokkeren op het aantal open gaten zou de uitslag van een
 * classificatiecontrole laten afhangen van de stand van het werk. §32 — *"geen
 * algemene PASS wanneer zelfstandig oplosbare essentiële functionaliteit
 * ontbreekt"* — wordt afgedwongen door criterium 3 van
 * `scripts/release/eindcriteria.mjs`, dat deze uitvoer leest.
 */
export const WERKLIJSTEN = Object.freeze(['openstaand_werk']);

export function openstaandWerk(uitslag) {
  return WERKLIJSTEN.some((k) => (uitslag[k] ?? []).length > 0);
}

/* ───────────────────────────────── stand ───────────────────────────────── */

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const v = verantwoord();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(v, null, 2));
  } else {
    console.log(`§5 · ${v.verantwoord} van ${v.gaten} gaten verantwoord, over ${v.clusters} clusters\n`);
    for (const [k, n] of Object.entries(v.per_klasse)) {
      if (!n) continue;
      console.log(`  ${String(n).padStart(3)}  ${k.padEnd(26)} ${KLASSEN[k].wat}`);
    }
    console.log(`\n  ${v.open} gaten staan OPEN`);
    console.log('\nGROND — waar de grond vandaan komt');
    for (const [k, n] of Object.entries(v.per_grondsoort)) console.log(`  ${String(n).padStart(3)}  ${k}`);
    console.log(`\nNAMETING — ${v.nagemeten} regels rusten op een meting van 5 december en niet op een ronde`);
    for (const [k, n] of Object.entries(v.per_nameting)) {
      if (!n) continue;
      const tegen = NAMETINGUITKOMSTEN[k].weerspreekt_de_keten ? 'weerspreekt de keten' : 'bevestigt de keten';
      console.log(`  ${String(n).padStart(3)}  ${k.padEnd(22)} ${tegen}`);
    }
    console.log('\nSONDES — uitgevoerd in deze run, drietallig');
    console.log(`  ${v.sondes_waar} waar · ${v.sondes_onwaar} onwaar · ${v.sondes_niet_gemeten} NIET GEMETEN`);
    console.log('\nDEKKING — en de andere kant op: welk requirement draagt geen gat?');
    console.log(`  ${v.requirements_met_gat} van de ${v.requirements} requirements worden door minstens één gat geraakt`);
    console.log(`  ${v.requirements_zonder_gat.length} dragen er geen: ${v.requirements_zonder_gat.join('  ')}`);
    for (const id of v.open_zonder_gat) {
      console.log(`  ${id} staat OPEN en draagt geen gat — ${(REQUIREMENT_ZONDER_GAT[id] || 'ZONDER REDEN').slice(0, 120)}`);
    }
    console.log('\n§11 · DE VIER EINDSTANDEN, EN WAT ER BUITEN VALT');
    console.log(`  ${v.per_eindstand_11.eindstand} regels staan op een eindstand die §11 toestaat `
      + `(${Object.keys(EINDSTANDEN_11).join(', ')})`);
    console.log(`  ${v.per_eindstand_11.nog_belegd} regels staan nog op BELEGD — VEROUDERING: zij `
      + 'wijzen naar een eigenaar die niet meer bestaat');
    console.log(`  ${v.per_eindstand_11.openstaand_werk} regels staan op ZELF_UITVOERBAAR_OPEN — `
      + 'OPENSTAAND WERK: de classificatie klopt, het werk is niet gedaan');
    console.log('\nWAAR DE 47 OVERGEDRAGEN GATEN HEBBEN GELEGEN');
    const voormalig = Object.create(null);
    for (const r of v.regels.filter((x) => x.voormalig_pakket)) {
      voormalig[r.voormalig_pakket] = (voormalig[r.voormalig_pakket] || 0) + 1;
    }
    for (const [p, n] of Object.entries(voormalig).sort((a, b) => b[1] - a[1])) {
      console.log(`  ${String(n).padStart(3)}  ${p}`);
    }
    if (Object.keys(v.per_pakket).length) {
      console.log('\nNOG BELEGD BIJ EEN ANDER PAKKET — §11 staat dit niet meer toe');
      for (const [p, n] of Object.entries(v.per_pakket).sort((a, b) => b[1] - a[1])) {
        console.log(`  ${String(n).padStart(3)}  ${p}`);
      }
    }
    if (!v.per_klasse.ZELF_UITVOERBAAR_OPEN) {
      /* EEN LEGE KLASSE IS GEEN ONGEBRUIKTE KLASSE, en dat verschil hoort hier
         te staan. TWEE clusters vielen bij geen enkel pakket van deze ronde, en
         beide zijn hier gebouwd:

           G-88b54e9d — de gradatieclaim van het eindrapport had geen meetlat
                        (gradatiepoort.mjs);
           G-87cb2fd4 — queueherstel bestond alleen in een commentaarregel
                        (api/rapport/wachtrijstaat.js).

         Het tweede is niet via de klasse gevonden maar via de NAMETING: de
         terugmeldketen rekende hem als gesloten. Zou de klasse leeg zijn omdat
         niemand hem heeft gebruikt, dan zou dezelfde nul staan — dus zegt de
         regel welke van de twee het is. */
      console.log('\nZELF_UITVOERBAAR_OPEN is LEEG, en dat is een uitkomst en geen ongebruikte klasse:');
      console.log('  Twee clusters vielen bij geen pakket van deze ronde, en beide zijn hier gebouwd:');
      console.log('   · G-88b54e9d de gradatieclaim zonder meetlat — gradatiepoort.mjs');
      console.log('   · G-87cb2fd4 queueherstel (§60.8) — api/rapport/wachtrijstaat.js');
      console.log('  Het tweede is via de nameting gevonden; de keten rekende hem als gesloten.');
    } else {
      /* ──── EN NU IS DIE KLASSE NIET MEER LEEG, OP ÉÉN BESLUIT VAN §11 ──────
         Hierboven staat waarom een LEGE klasse geen ongebruikte klasse is. De
         omgekeerde lezing hoort er net zo hard bij: deze klasse is niet gevuld
         doordat er werk bij is gekomen, maar doordat §11 de uitgang BELEGD
         heeft gesloten. Hetzelfde openstaande werk stond er gisteren ook —
         het stond alleen onder een naam die als afsluiting las.

         Zonder deze regel zou een volgende lezer de sprong van 0 naar 39 als
         een verslechtering lezen in plaats van als het opheffen van een
         administratieve categorie. */
      console.log(`\nZELF_UITVOERBAAR_OPEN draagt ${v.per_klasse.ZELF_UITVOERBAAR_OPEN} regels, en dat is`);
      console.log('  GEEN nieuw werk: het zijn de overdrachten die §11 heeft opgeheven. Dezelfde gaten');
      console.log('  stonden in de vorige oplevering onder BELEGD_BIJ_ANDER_PAKKET — een stand die');
      console.log('  §11 uitdrukkelijk geen eindstatus noemt. De elf pakketten zijn samengevoegd, dus');
      console.log('  is er geen eigenaar meer om naar te verwijzen; de eigen sonde van elke regel is');
      console.log('  in deze run opnieuw uitgevoerd en meet het gebrek nog.');
      console.log('  Twee clusters vielen eerder bij geen pakket en zijn in de vorige ronde gebouwd:');
      console.log('   · G-88b54e9d de gradatieclaim zonder meetlat — gradatiepoort.mjs');
      console.log('   · G-87cb2fd4 queueherstel (§60.8) — api/rapport/wachtrijstaat.js');
    }
    for (const naam of [...FOUTLIJSTEN, ...WERKLIJSTEN]) {
      const lijst = v[naam] ?? [];
      if (!lijst.length) continue;
      console.log(`\n${naam.replace(/_/g, ' ').toUpperCase()} (${lijst.length}):`);
      for (const r of lijst) console.log(`   ${r}`);
    }
    /* TWEE EINDOORDELEN, want het zijn twee vragen. Eén regel die ze samenvat
       zou de lezer laten denken dat een verouderde classificatie en openstaand
       werk hetzelfde probleem zijn — en dan is niet meer te zien welke van de
       twee is opgelost als de regel groen wordt. */
    console.log(`\nEINDOORDEEL VERANTWOORDING = ${verouderd(v) ? 'VEROUDERD' : 'PASS'}`
      + '   (de classificaties zelf: sondes, bewijs, verwijzingen, overdrachten)');
    console.log(`§11 OPENSTAAND WERK      = ${openstaandWerk(v)
      ? `${v.per_eindstand_11.openstaand_werk} ZELFSTANDIG UITVOERBARE GATEN OPEN` : 'GEEN'}`
      + '   (de stand van het werk; criterium 3 van eindcriteria.mjs weegt dit)');
  }
  /* ALLEEN VEROUDERING ZET DE EXITCODE OM. `oplevering.mjs` noemt deze meting
     blokkerend en schrijft erbij waarop: niet op het aantal open gaten. */
  if (verouderd(v)) process.exitCode = 1;
}
