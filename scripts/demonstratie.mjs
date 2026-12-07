#!/usr/bin/env node
/* ============================================================================
   DEMONSTRATIE — de hele commerciële keten, op de draaiende opstelling
   ----------------------------------------------------------------------------
     node scripts/demonstratie.mjs [--poort 4200] [--json] [--klant <sleutel>]

   §76 van de opdracht, letterlijk: "Lever een reproduceerbare demonstratie op
   van: Organische landingspagina → rapportageaanvraag → niveau 1 rapportage →
   commerciële lead → aanvullende gegevens → niveau 2 analyse → niveau 3
   businesscase → offertevoorbereiding. Gebruik meerdere representatieve
   klanttypen. Toon hoe Capacity Intelligence, Area Intelligence, Property
   Intelligence en Opportunity Intelligence gezamenlijk bijdragen aan de
   commerciële uitkomst."

   WAT DIT SCRIPT IS, EN WAT HET NIET IS.

   HET IS GEEN SCHERMOPNAME EN GEEN VERHAAL. Het start de echte opstelling,
   doorloopt de acht stappen over HTTP, en drukt per stap af wat er werkelijk
   is gebeurd — met de getallen erbij. Elke regel is een meting op dat moment.

   HET IS GEEN TOETS. Een toets zegt PASS of FAIL; deze demonstratie laat zien
   wat een klant en een verkoper te zien krijgen. Waar de keten iets niet kan,
   staat dat er met de reden — en dat is óók de demonstratie waard, want het is
   het verschil tussen deze rapportage en een die getallen verzint.

   DE SYNTHETISCHE INVOER IS HIER HET PUNT, en dat is precies anders dan in de
   rest van dit project. Niveau 2 vraagt gegevens die alleen een klant heeft:
   een jaarnota, kwartierdata, een aansluitwaarde. Die worden hier INGEVULD, en
   elke ingevulde waarde draagt in de uitvoer het woord SYNTHETISCH. Er wordt
   dus niets voorgewend: de dimensies en bedragen die eruit volgen zijn
   demonstratiewaarden en geen uitspraak over een echt pand.

   HET PRIJSREGISTER IS LEEG, en dat blijft zo. Vibe Energy heeft geen
   vastgestelde prijsstaffel; de rekenkern weigert daarom een bedrag. Deze
   demonstratie gebruikt `projectregister()` — de overlay die precies hiervoor
   bestaat — met projectprijzen die als zodanig in de uitvoer staan. Geen
   enkele prijs wordt als een prijs van Vibe Energy gepresenteerd.

   ER GAAT NIETS NAAR BUITEN. Mail en CRM staan in testmodus, de e-mailadressen
   staan op `.invalid` (RFC 2606, kan niet bestaan), en er wordt geen offerte
   verstuurd en geen CRM-deal aangemaakt.
   ========================================================================== */
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const vlag = (n, d) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };
const ALS_JSON = argv.includes('--json');
/* De vlag gaat voor, dan de omgeving, dan 4200. Zie de toelichting bij dezelfde
   sleutel in scripts/qa/negen-ingangen.mjs: `oplevering.mjs` roept beide
   scripts zonder vlag aan, en een bezette poort maakte daar een BLOKKERENDE
   meting rood op de omgeving in plaats van op een defect. Deze demonstratie
   weigert een vreemde opstelling nog steeds — zij meldt dat ook met zoveel
   woorden — dus verandert deze sleutel niets aan wat zij meet. */
const POORT = Number(vlag('poort', process.env.VIBE_DEMO_POORT || 4200));
const ALLEEN = vlag('klant', null);
const GEDULD_MS = Number(vlag('geduld', 180000));
const BASIS = `http://127.0.0.1:${POORT}`;

const uit = (s = '') => { if (!ALS_JSON) console.log(s); };
const nf = (n, d = 0) => (n === null || n === undefined
  ? '—'
  : new Intl.NumberFormat('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n));
const euro = (n) => (n === null || n === undefined ? '—' : `€ ${nf(Math.round(n))}`);

/* ============================================================================
   DE KLANTTYPEN
   ----------------------------------------------------------------------------
   VIER, en elk van de vier laat een ANDERE kant van de keten zien. Dat is de
   reden dat het er vier zijn en niet één met vier namen:

     · DE ONDERNEMER heeft één pand en kwartierdata. Hij loopt het volledige
       pad tot en met de offertevoorbereiding — Property, Capacity en
       Opportunity Intelligence samen.
     · DE VASTGOEDBEHEERDER heeft een objectlijst en GEEN kwartierdata, en dat
       is realistisch: hij beheert panden die hij niet gebruikt. Hij laat twee
       dingen zien: Portfolio Intelligence achter de beheersleutel, en waar de
       keten WEIGERT. Gemeten: `NIVEAUVEREISTEN[2]` eist `kwartierdata`, dus
       het dossier blijft op niveau 1 en de businesscase wordt geweigerd met de
       vraaglijst erbij. Een weigering die zegt wat er mist, is een
       vervolgstap; een getal verzinnen zou dat niet zijn.
     · DE PARKMANAGER vraagt een GEBIEDSrapportage. Hij laat Area Intelligence
       zien, en tegelijk de grens van §11: een gebiedsstand wordt nooit een
       uitspraak over één aansluiting.
     · DE VVE-BESTUURDER heeft één kleine collectieve aansluiting. Hij laat
       zien dat dezelfde keten ook op een kleine casus rond komt — en dat de
       uitkomst dan ook klein is.

   DE ADRESSEN ZIJN ECHTE ADRESSEN uit de BAG; dat moet, want de keten meet
   werkelijk op het pand. De CONTACTGEGEVENS zijn verzonnen en staan op
   `.invalid`.

   DEZE TABEL WORDT GEËXPORTEERD, en dat is geen nettigheid. De poort op de
   vereistennaad in `scripts/qa/negen-ingangen.mjs` legt elke opgave hieronder
   langs `valideer()` — dezelfde validatie als de schrijfroute. Zou zij haar
   eigen kopie van deze rijen dragen, dan meet zij haar kopie en niet wat deze
   demonstratie werkelijk verstuurt; dat is precies hoe twee weigerde
   veldvormen hier maanden onopgemerkt konden blijven.
   ========================================================================== */
export const KLANTEN = [
  {
    sleutel: 'ondernemer',
    /* De intentiesleutel komt uit INTENTIES in `scripts/rapport/intentie.mjs`;
       een sleutel die daar niet staat, draagt de lead als ONBEKEND. */
    intentie: 'netcongestieanalyse',
    rol_tekst: 'Ondernemer met één bedrijfspand',
    landingspagina: '/netcongestie',
    aanvraag: {
      straat: 'Utrechtseweg', huisnummer: 310, plaats: 'Arnhem',
      vastgoedtype: 'kantoorpand', rol: 'eigenaar',
    },
    kwalificatie: { heeft_zonnepanelen: false },
    volledigeKeten: true,
    /* DE SYNTHETISCHE GEGEVENS VAN NIVEAU 2. Elk van deze vijf is iets dat
       alleen de klant heeft; zij staan hier om de keten te kunnen doorlopen. */
    niveau2: [
      ['aansluiting', '3x80A'],
      ['transportvermogen_kw', 250],
      ['jaarverbruik_kwh', 480000],
      ['energiefacturen', { naam: 'jaarnota.pdf', bytes: 220000 }],
      ['kwartierdata', { naam: 'kwartier.csv', bytes: 1800000, regels: 35040 }],
    ],
    piek_kw: 310,
  },
  {
    sleutel: 'beheerder',
    /* De intentiesleutel komt uit INTENTIES in `scripts/rapport/intentie.mjs`;
       een sleutel die daar niet staat, draagt de lead als ONBEKEND. */
    intentie: 'portefeuillescan',
    rol_tekst: 'Vastgoedbeheerder met een portefeuille',
    landingspagina: '/energie-als-vastgoedopbrengst',
    aanvraag: {
      straat: 'Westblaak', huisnummer: 180, plaats: 'Rotterdam',
      vastgoedtype: 'kantoorpand', rol: 'beheerder',
    },
    kwalificatie: { heeft_zonnepanelen: false },
    volledigeKeten: true,
    /* GEEN KWARTIERDATA, met opzet, en de uitkomst daarvan is GEMETEN:
       `NIVEAUVEREISTEN[2]` eist `kwartierdata`, dus dit dossier haalt niveau 2
       niet en de businesscase wordt geweigerd — met de vraaglijst erbij. Dat
       is geen storing maar de poort van niveau 2 die doet wat zij moet doen.
       Een beheerder heeft die data vaak niet: hij beheert panden die hij niet
       zelf gebruikt. */
    niveau2: [
      ['aansluiting', '3x63A'],
      ['transportvermogen_kw', 160],
      ['jaarverbruik_kwh', 310000],
      ['energiefacturen', { naam: 'jaarnota-westblaak.pdf', bytes: 180000 }],
    ],
    piek_kw: null,
    portefeuille: [
      'straat,huisnummer,postcode,plaats,type',
      'Westblaak,180,3012KN,Rotterdam,kantoor',
      'Utrechtseweg,310,6812AR,Arnhem,kantoor',
      'Kerkstraat,1,5431BA,Cuijk,bedrijfspand',
      'Westblaak,180,3012KN,Rotterdam,kantoor',
    ].join('\n'),
  },
  {
    sleutel: 'parkmanager',
    /* De intentiesleutel komt uit INTENTIES in `scripts/rapport/intentie.mjs`;
       een sleutel die daar niet staat, draagt de lead als ONBEKEND. */
    intentie: 'bedrijventerreinrapportage',
    rol_tekst: 'Parkmanager van een bedrijventerrein',
    landingspagina: '/sectoren/bedrijventerreinen',
    aanvraag: { gemeente: 'Arnhem', vastgoedtype: 'gebied', rol: 'parkmanager' },
    kwalificatie: null,
    /* ══════════ DE GROND HIER WAS HALF VERLOPEN, 6 DECEMBER 2026 ════════════
       Hier stond geen volledige keten, met als grond: *"zonder dakoppervlak is
       er geen bovengrens voor zonnestroom en dus geen businesscase."*

       DE EERSTE HELFT KLOPT NOG EN IS OPZET. Bij entiteit `gebied` draaien
       `gebouwkenmerken` en `dak` niet — `modules.mjs` draagt
       `nietBijEntiteit: ['gebied','portefeuille']` — en §15 zegt dat een
       collectief niet van een irrelevante dakmodule mag AFHANGEN, niet dat er
       een dakoppervlak verzonnen mag worden. De daken op een bedrijventerrein
       zijn die van de DEELNEMERS; hun oppervlak staat per pand in de 3DBAG.

       DE TWEEDE HELFT — "dus geen businesscase" — IS WEERLEGD. De collectieve
       route levert een businesscase op batterij en peak shaving, zonder enige
       zonmaat. `COLLECTIEVE_NIVEAUVEREISTEN` vraagt daarvoor collectieve
       gegevens en geen pandgegevens: `collectieve_piek`, `collectief_transport`,
       `collectieve_opwek` en `deelnemersopgave`.

       WAT HIERONDER WORDT AANGELEVERD ZIJN DE CIJFERS VAN HET COLLECTIEF ZELF
       en niet die van een deelnemer. Een bedrijventerrein met een
       groepstransportovereenkomst heeft één gelijktijdige piek en één
       contractgrens — dat is precies de vorm die §15 bij naam noemt. Per
       deelnemer een aansluiting verzinnen zou §15 juist overtreden; dat gebeurt
       hier niet. Alle waarden zijn SYNTHETISCH, zoals bij elke andere reis in
       deze demonstratie. */
    volledigeKeten: true,
    /* ══════════ DE SLEUTELS KOMEN UIT GEGEVENSSLEUTELS EN NIET UIT DE
                  VEREISTENTABEL — EEN NAAD DIE MIJ ZES WEIGERINGEN KOSTTE ════
       Mijn eerste poging gebruikte de namen uit `COLLECTIEVE_NIVEAUVEREISTEN`
       in `scripts/rapport/collectief.mjs`: `collectieve_piek`,
       `collectief_transport`, `collectieve_opwek`, `deelnemersopgave`. Gemeten
       uitkomst: 0 van de 6 aangeleverd — alle zes geweigerd.

       DE ROUTE ACCEPTEERT ANDERE NAMEN. `GEGEVENSSLEUTELS` in
       `api/rapport/intern-niveaus.js` draagt 27 sleutels, waarvan tien
       collectief, en zij heten `gezamenlijke_piek_kw`,
       `collectief_transportvermogen_kw`, `collectieve_opwek_kwp` en
       `deelnemers`. De vereistentabel noemt dus GROEPEN en de route noemt
       VELDEN, en de twee lijsten delen geen enkele naam.

       Wie de vereistentabel leest om te weten wat hij moet aanleveren, krijgt
       namen die de route stil weigert. Hier staan de namen die de route
       werkelijk aanneemt.

       ══════════ DE NAAD IS OP 6 DECEMBER 2026 GEDICHT, EN NIET HIER ═════════
       De afbeelding van groep naar veld staat sindsdien op één plek:
       `sleutelsVoorVereiste()` en `vereistenaamAlsSleutel()` in
       `scripts/rapport/collectief.mjs`. Beide schrijfroutes antwoorden op een
       GROEPnaam nu met de velden die haar vervullen, in plaats van met
       'onbekend' en zevenentwintig sleutels erachter, en `GET /niveaus` draagt
       de vereistentabel MET die velden. Deze reis gebruikt daarom niet langer
       de kennis van wie het al wist: zij staat er als de uitkomst van wat de
       route zelf aanwijst.

       ══════════ EN TWEE VELDVORMEN WAREN NOG FOUT, GEMETEN ═════════════════
       Gemeten op 6 december 2026, vóór deze reparatie: 8 van de 10 opgaven
       aangenomen. `deelnemers` droeg per regel `aansluiting`, en
       `collectieve_laadinfrastructuur` droeg `locatie` en `punten` — drie
       namen die in geen enkele veldvorm staan. De validator antwoordde
       'regel 1 draagt onbekend veld …' en weigerde beide lijsten.

       HET GEVOLG WAS DE HELE REIS. `deelnemers` vervult `deelnemersopgave`, en
       die vereiste staat op niveau 2 ÉN op niveau 3. Zonder haar bleef dit
       dossier op niveau 1 (Gebiedsverkenning) staan, weigerde de
       businesscaseroute met HTTP 409 en kwam de reis niet verder dan stap 7 —
       terwijl de parkmanager alles had opgegeven wat een collectief kan
       opgeven. De veldvormen hieronder komen uit `COLLECTIEVE_GEGEVENS` in
       `scripts/rapport/collectief.mjs`:

         deelnemers                     naam, soort, eigen_aansluiting, doet_mee
         collectieve_laadinfrastructuur soort, aantal, vermogen_kw, gedeeld_met

       `eigen_aansluiting` IS EEN JA/NEE OVER HET BESTAAN van een aansluiting en
       niet haar capaciteit; §15 verbiedt het verzinnen van een individueel
       aansluitgegeven, en een maat per deelnemer staat hier dus niet. */
    /* EN DE WAARDEN KOMEN UIT DE KEUZELIJSTEN VAN `valideer()`, niet uit mijn
       hoofd. Mijn tweede poging gaf `true`, `false` en een vrije tekst mee, en
       de validator weigerde alle drie met de lijst erbij: `bestaat` /
       `in_aanvraag` / `niet_aanwezig` / `onbekend` voor de
       groepstransportovereenkomst, `aanwezig` / `in_aanbouw` / `niet_aanwezig`
       / `onbekend` voor de EMS-sturing, en vijf standen voor de zeggenschap.
       `deelnemers` en `collectieve_laadinfrastructuur` vragen een LIJST.

       DIE VALIDATOR IS GOED EN DE WEIGERINGEN WAREN JUIST — nagemeten:
       `collectieve_opwek_kwp: 0` en `collectieve_batterij_kwh: 0` komen er WEL
       door met `ok=true, leeg=false`. Nul wordt dus correct van leeg
       onderscheiden, en dat is precies het onderscheid dat de opdracht
       uitdrukkelijk eist. */
    niveau2: [
      ['deelnemers', [
        { naam: 'Deelnemer 1 (synthetisch)', soort: 'logistiek', eigen_aansluiting: true, doet_mee: true },
        { naam: 'Deelnemer 2 (synthetisch)', soort: 'productie', eigen_aansluiting: true, doet_mee: true },
      ]],
      ['gezamenlijk_verbruik_kwh', 4200000],
      ['gezamenlijke_piek_kw', 900],
      ['collectief_transportvermogen_kw', 750],
      ['groepstransportovereenkomst', 'bestaat'],
      ['collectieve_zeggenschap', 'parkmanagement_met_mandaat'],
      ['collectieve_opwek_kwp', 0],
      ['collectieve_batterij_kwh', 0],
      ['collectieve_laadinfrastructuur', [
        { soort: 'ac', aantal: 8, vermogen_kw: 22, gedeeld_met: 'alle deelnemers' },
      ]],
      ['gezamenlijke_ems_sturing', 'niet_aanwezig'],
    ],
    piek_kw: 900,
  },
  {
    sleutel: 'vve',
    /* De intentiesleutel komt uit INTENTIES in `scripts/rapport/intentie.mjs`;
       een sleutel die daar niet staat, draagt de lead als ONBEKEND. */
    intentie: 'vve-analyse',
    rol_tekst: 'VvE-bestuurder van een appartementencomplex',
    landingspagina: '/industrie-vve',
    aanvraag: {
      straat: 'Kerkstraat', huisnummer: 1, plaats: 'Cuijk',
      vastgoedtype: 'complex', rol: 'vve_bestuurder',
    },
    kwalificatie: { heeft_zonnepanelen: false },
    volledigeKeten: true,
    /* Een VvE heeft één collectieve aansluiting voor de algemene ruimten, en
       die is klein. De demonstratie laat daarmee zien dat dezelfde keten ook
       op een kleine casus een businesscase oplevert — en dat de uitkomst dan
       ook klein is. */
    niveau2: [
      ['aansluiting', '3x35A'],
      ['transportvermogen_kw', 24],
      ['jaarverbruik_kwh', 42000],
      ['energiefacturen', { naam: 'jaarnota-vve.pdf', bytes: 96000 }],
      ['kwartierdata', { naam: 'kwartier-vve.csv', bytes: 420000, regels: 35040 }],
    ],
    piek_kw: 31,
  },
  {
    /* ========================================================================
       DE WONINGCORPORATIE — het perspectief dat NIET was gemeten
       ------------------------------------------------------------------------
       FC §67 noemt acht perspectieven. Zeven ervan stonden in de commerciële
       acceptatie met een gemeten uitkomst; bij het vijfde — de
       woningcorporatie — stond letterlijk "NIET GEMETEN in de demonstratie".
       Dat is nu gemeten, en de uitkomst is een WEIGERING. Die weigering is het
       antwoord en niet het ontbreken van een antwoord.

       WAT ER GEMETEN WORDT. `corporatiebezit` staat in de publieke keuzelijst
       van de aanvraagreis en draagt in `contracten.mjs` entiteit
       `portefeuille`. De engine weigert een portefeuillerapportage zonder
       objectlijst, en de aanvraagreis kan er geen meesturen. Elke publieke
       aanvraag van dit type komt dus onvermijdelijk uit op ONVOLDOENDE_DATA —
       met de reden erbij. Dat is wat een corporatiebestuurder vandaag krijgt,
       en het hoort in de demonstratie te staan in plaats van buiten beeld.

       ER IS GEEN CORPORATIESPECIFIEKE LANDINGSPAGINA. Gemeten over de 4.700
       routes in `data/seo/routes.json`: geen enkele route noemt een
       woningcorporatie. Dit klanttype begint daarom op de vastgoedpagina, en
       dat gegeven is zelf een uitkomst van deze demonstratie.

       EN ER IS GEEN CORPORATIESPECIFIEKE MODULE — bijvoorbeeld een
       labelverdeling over het bezit als eigen uitkomst. Die ontbreekt in
       `scripts/rapport/`, buiten het eigendom van deze werkstroom, en wordt
       hier dus gemeld en niet gebouwd.
       ====================================================================== */
    sleutel: 'corporatie',
    intentie: 'portefeuillescan',
    rol_tekst: 'Woningcorporatie met bezit in de wijk',
    landingspagina: '/energie-als-vastgoedopbrengst',
    /* DE GEMEENTE STAAT ER EXPLICIET BIJ, en dat is geen opsmuk. Zonder haar
       strandt deze aanvraag op "er is geen gemeente vastgesteld en geen
       gemeente opgegeven" — een ANDERE blokkade dan de blokkade die dit
       klanttype hoort te laten zien. Bij entiteit `portefeuille` draaien de
       gebouwmodules niet, dus er is geen verblijfsobject waaruit de gemeente
       volgt. Mijn eerste versie liet dat weg en de uitvoer noemde toen een
       reden die de toelichting hierboven niet dekte. */
    /* ══════════ DEZE REIS STRANDDE OP EEN VERLOPEN PREMISSE ═════════════════
       Hier stond `volledigeKeten: false` met als grond: *"de publieke
       aanvraagreis verzamelt geen objectlijst (in_aanvraagreis: false), dus
       elke publieke aanvraag van dit type eindigt op ONVOLDOENDE_DATA."*

       DAT WAS WAAR TOEN HET WERD OPGESCHREVEN EN IS HET NIET MEER. Nagemeten
       op 6 december 2026 in `aanvraag/aanvraag.js`: de reis verzamelt
       `portefeuille_csv` én `portefeuille_naam`, en `corporatiebezit` staat in
       `TYPEN_GEBIED` — verhuisd uit `TYPEN_PAND`, omdat een portefeuille een
       gemeente vraagt en geen straatadres. `api/test/portefeuille-aanvraag.
       test.mjs` meet die route met 23 toetsen.

       EEN DEMONSTRATIE DIE EEN REIS LAAT STRANDEN OP EEN GEREPAREERDE GROND,
       is de vorm die deze opdracht administratieve schijnacceptatie noemt: de
       uitvoer zegt "weigering" en dat leest als een gemeten grens, terwijl het
       een niet-bijgewerkte aanname is. Deze reis loopt nu met een objectlijst,
       zoals een corporatiebestuurder hem vandaag werkelijk loopt.

       HET ADRES IS ERUIT en de gemeente blijft. Bij entiteit `portefeuille`
       draaien de gebouwmodules niet, dus volgt er uit een straatadres geen
       verblijfsobject; het adres betekende in het document niets. Dat is
       dezelfde correctie die het ingangenharnas heeft gemaakt. */
    aanvraag: {
      gemeente: 'Rotterdam',
      vastgoedtype: 'corporatiebezit', rol: 'eigenaar',
      /* DE LIJST REIST ALS TEKST, nooit als pad: `portefeuille_bestand` staat
         in VERBODEN_AANVRAAGVELDEN en wordt met 422 geweigerd. De inhoud komt
         uit `data/voorbeeld/` en is in zijn eigen kop als VERZONNEN gemerkt. */
      objectlijst: {
        bestand: 'data/voorbeeld/corporatiebezit-voorbeeld.csv',
        naam: 'objectlijst.csv',
      },
    },
    kwalificatie: null,
    volledigeKeten: true,
    /* ══════════ NIVEAU 2 BLIJFT LEEG, EN DAT IS EEN GEMETEN GRENS ═══════════
       De andere klanttypen dragen hier synthetische niveau-2-gegevens: één
       aansluiting, één transportvermogen, één jaarverbruik. Een VvE heeft dat
       — één collectieve aansluiting voor de algemene ruimten.

       EEN PORTEFEUILLE VAN TWINTIG OBJECTEN HEEFT DAT NIET. Er is geen enkele
       aansluiting die de portefeuille beschrijft; er zijn twintig aansluitingen
       met twintig transportvermogens. Hier één waarde invullen zou een
       portefeuillebusinesscase opleveren die over één pand gaat, en dat is de
       verwisseling waar `contracten.mjs` bij dit type uitdrukkelijk voor
       waarschuwt: *"dan zou dat document over de gemeente gaan en niet over het
       bezit van een corporatie."*

       DE REIS STOPT DAAROM OP STAP 7 met een reden die de ontbrekende velden
       bij naam noemt. Dat is iets anders dan waar zij vóór 6 december 2026
       stond — GESTRAND op ONVOLDOENDE_DATA bij stap 4, omdat de rapportage er
       helemaal niet kwam. Nu komt het document er, wordt de lead geregistreerd,
       en vraagt pas de businesscase gegevens die alleen de eigenaar heeft. */
    niveau2: [],
    piek_kw: null,
    waarom_niet_verder:
      'de portefeuillescan en de lead zijn er; de businesscase van niveau 3 vraagt per object een '
      + 'aansluiting en een transportvermogen, en een portefeuille heeft die niet als één waarde. '
      + 'Een enkele aansluiting invullen zou een businesscase over één pand opleveren en hem als '
      + 'portefeuillebusinesscase presenteren. De ontbrekende velden staan bij naam in de uitvoer; '
      + 'zij komen van de eigenaar en niet uit een register.',
  },
];

/* De projectprijzen van deze demonstratie. Zij vullen UITSLUITEND posten die
   in het register op ONTBREEKT staan; `projectregister()` weigert elke post
   die al een vastgestelde prijs draagt en elke interne post. */
const PROJECTPRIJZEN = {
  pv_investering_per_kwp: 620,
  onderhoud_pv_per_kwp_per_jaar: 9,
  verzekering_deel_van_investering_per_jaar: 0.004,
  elektriciteitstarief_afname_per_kwh: 0.19,
  teruglevertarief_per_kwh: 0.05,
  batterij_investering_per_kwh: 410,
  ems_investering_per_locatie: 8500,
  monitoring_per_locatie_per_jaar: 480,
};

/* ========================================================================== */
async function haal(pad, opties = {}) {
  try {
    const a = await fetch(`${BASIS}${pad}`, { signal: AbortSignal.timeout(30000), ...opties });
    const tekst = await a.text();
    let json = null;
    try { json = JSON.parse(tekst); } catch { /* geen json */ }
    return { status: a.status, json, tekst, bytes: Buffer.byteLength(tekst) };
  } catch (e) {
    return { status: 0, json: null, tekst: '', bytes: 0, fout: e.message };
  }
}

function omgeving() {
  const opslag = mkdtempSync(join(tmpdir(), 'vibe-demonstratie-'));
  mkdirSync(opslag, { recursive: true });
  return {
    ...process.env,
    RAPPORT_OPSLAG: opslag,
    MAIL_MODUS: 'test',
    CRM_MODUS: 'test',
    RAPPORT_MAX_PER_IP: '200',
    RAPPORT_MAX_PER_EMAIL: '40',
  };
}

async function wachtTotLuistert(ms = 30000) {
  const eind = Date.now() + ms;
  while (Date.now() < eind) {
    try {
      const a = await fetch(`${BASIS}/`, { signal: AbortSignal.timeout(2000) });
      if (a.status) return true;
    } catch { /* nog niet */ }
    await new Promise((k) => { setTimeout(k, 200); });
  }
  return false;
}

const AFGEROND = new Set(['GEREED', 'ONVOLDOENDE_DATA', 'MISLUKT']);

/* ============================================================================
   DE VIER INTELLIGENCELAGEN EN HUN MODULES
   ----------------------------------------------------------------------------
   Op modulehoogte, zodat de toets ernaast dezelfde tabel leest als de
   demonstratie. Een toets met een eigen kopie van deze lijst keurt een
   demonstratie goed die een laag is kwijtgeraakt.
   ========================================================================== */
export const LAGEN = [
  ['Area Intelligence', ['locatieprofiel', 'initiatieven'], 'waar het pand staat en wat er in het gebied speelt'],
  ['Property Intelligence', ['gebouwkenmerken', 'dak'], 'het pand zelf: bouwjaar, oppervlak, dak en opbrengstindicatie'],
  ['Capacity Intelligence', ['infrastructuur', 'netbeheerder'], 'wat de netbeheerder hier aanbiedt en waar het net knelt'],
  ['Opportunity Intelligence', ['kansen'], 'welke oplossingen hier kans maken, en waarom'],
];

/* De klassen die een CONCRETE kans dragen. Deze twee namen staan in
   `scripts/rapport/kansen/assen.mjs`; een derde naam hier zou een kans tonen
   die de bron niet zo noemt. */
export const DRAAGT_EEN_GESPREK = ['CONCREET', 'COLLECTIEF'];

/**
 * Het volledige rapportdocument uit de eigen wegwerpopslag.
 *
 * WAAROM VAN SCHIJF EN NIET VIA EEN ROUTE. De beheerroute geeft de META terug,
 * en die houdt per module alleen naam, sleutel, status en reden over — precies
 * de vier velden waarmee deze demonstratie `kansen=GEREED` afdrukte. De
 * kansen zelf, hun klasse, hun reden en hun signalen staan in `rapport.json`,
 * en er is geen interne route die dat document teruggeeft. De demonstratie
 * KENT haar eigen opslagmap, dus zij leest hem daar.
 */
export function leesRapportUitOpslag(opslagPad, id) {
  if (!opslagPad || !id) return null;
  const pad = join(opslagPad, id, 'rapport.json');
  if (!existsSync(pad)) return null;
  try { return JSON.parse(readFileSync(pad, 'utf8')); } catch { return null; }
}

/* ============================================================================
   DE COMMERCIËLE UITKOMST VAN DE VIER LAGEN SAMEN
   ----------------------------------------------------------------------------
   WAT HIER STOND, EN WAAROM DAT NIET GENOEG WAS. Deze demonstratie drukte voor
   Opportunity Intelligence één regel af: `kansen=GEREED`. Dat is een
   MODULESTAND en geen uitkomst. §76 vraagt te tonen hoe Capacity, Area,
   Property en Opportunity Intelligence GEZAMENLIJK aan de commerciële uitkomst
   bijdragen, en een stand zegt daar niets over: een module die gereed is kan
   twaalf kansen hebben opgeleverd waarvan er nul een gesprek dragen.
   Een parallelle dekkingsanalyse vond dat.
                                                                     ·
   WAT ER NU STAAT, in de keten waarin het ontstaat:
                                                                     ·
     bron → signaal → klasse van de kans → as van de lead
                                                                     ·
   · DE KLASSENVERDELING over alle kansen. Hij stond al wél in de uitvoer, maar
     pas bij stap 4 als één van de zes assen van de LEAD — `commerciele_relevantie`
     — en dus NA de laagregel die hem had moeten verklaren. Hij hoort op de
     plek waar de laag wordt getoond.
   · DE REDEN PER CONCRETE KANS. Die ontbrak volledig. Zij is het antwoord op
     "waarom denkt u dat dit hier kan", en zonder die zin is een klasse een
     bewering. `kans.waarom` is er juist voor gemaakt.
   · WELKE LAAG DE DOORSLAG GAF. Elke kans draagt haar signalen met `bron`; elke
     module draagt haar `bronnen`. Door die twee te verbinden staat er per
     concrete kans WELKE van de vier lagen het beslissende gegeven leverde —
     en dat is letterlijk wat §76 vraagt.
   · DE FINANCIËLE AS, apart en met de uitkomst erbij. In deze demonstratie
     meldt zij voor alle kansen GEEN_VERBRUIK. Dat is geen storing en ook geen
     succes: het is de gemeten stand, en zij hoort in de uitvoer te staan in
     plaats van weggelaten te worden.

   DEZE FUNCTIE REKENT NIETS UIT. Zij leest wat de kansenmodule al heeft
   vastgelegd en zet het naast de bronnen van de andere drie lagen. Zou zij een
   klasse zelf bepalen, dan was er een tweede beoordeling naast de bestaande —
   en die wordt onvermijdelijk de zwakste van de twee.
   ========================================================================== */
export function kansenuitkomst(rapport, { lagen = LAGEN } = {}) {
  const modules = rapport?.modules || [];
  const mod = modules.find((m) => m?.sleutel === 'kansen') || null;
  if (!mod) {
    return {
      beschikbaar: false,
      waarom: 'het rapportdocument is niet gelezen of draagt geen kansenmodule',
      modulestand: null,
    };
  }
  if (!Array.isArray(mod.kansen) || !mod.kansen.length) {
    return {
      beschikbaar: false,
      waarom: `de kansenmodule staat op ${mod.status} en draagt geen enkele kans`,
      modulestand: mod.status ?? null,
    };
  }

  /* WELKE BRON BIJ WELKE LAAG HOORT, uit de rapportage zelf. Een vaste tabel
     hier zou op de dag dat een module een bron bijkrijgt stil verouderen. */
  const laagVanBron = new Map();
  for (const [naam, sleutels] of lagen) {
    for (const m of modules.filter((x) => sleutels.includes(x?.sleutel))) {
      for (const b of (m.bronnen || [])) if (!laagVanBron.has(b)) laagVanBron.set(b, naam);
    }
  }

  const lagenVan = (kans) => {
    const uit = [];
    for (const s of (kans.signalen || [])) {
      /* `bron: null` is een EIGEN geval en geen onbekende laag: een
         sectorhypothese heeft met opzet geen bron. Die twee samenvallen zou
         een hypothese tot een gemeten bron promoveren. */
      if (!s?.bron) { if (!uit.includes('eigen hypothese')) uit.push('eigen hypothese'); continue; }
      const laag = laagVanBron.get(s.bron) || 'buiten de vier lagen';
      if (!uit.includes(laag)) uit.push(laag);
    }
    return uit;
  };

  const dragend = mod.kansen.filter((k) => DRAAGT_EEN_GESPREK.includes(k.klasse));
  return {
    beschikbaar: true,
    modulestand: mod.status ?? null,
    totaal: mod.kansen.length,
    telling: mod.telling || null,
    /* De lagen met hun bronnen, zoals die in DEZE rapportage staan. */
    bronnen_per_laag: Object.fromEntries(lagen.map(([naam, sleutels]) => [
      naam,
      [...new Set(modules.filter((m) => sleutels.includes(m?.sleutel)).flatMap((m) => m.bronnen || []))],
    ])),
    /* Elke kans die een gesprek draagt, met haar reden en haar herkomst. */
    dragende_kansen: dragend.map((k) => ({
      naam: k.naam,
      klasse: k.klasse,
      bewijs: k.bewijs,
      waarom: k.waarom,
      data: k.data?.tekst ?? null,
      financieel: k.financieel,
      lagen: lagenVan(k),
    })),
    /* En de kansen die er GEEN dragen, geteld per klasse met hun reden-soort.
       Een demonstratie die alleen de winnaars toont, is een verkooppraatje. */
    niet_dragend: mod.kansen
      .filter((k) => !DRAAGT_EEN_GESPREK.includes(k.klasse))
      .map((k) => ({ naam: k.naam, klasse: k.klasse, data: k.data?.tekst ?? null })),
  };
}

/** De uitkomst als regels voor de uitvoer. Geen eigen berekening. */
export function kansenregels(uitkomst) {
  if (!uitkomst?.beschikbaar) {
    return [
      `Opportunity Intelligence   GEEN UITKOMST GELEZEN — ${uitkomst?.waarom || 'onbekend'}`,
      '                           een modulestand alleen zegt niet wat er commercieel uit komt (§76)',
    ];
  }
  const t = uitkomst.telling || {};
  const verdeling = (naam, obj) => `${naam.padEnd(22)} ${Object.entries(obj || {})
    .map(([k, v]) => `${k} ${v}`).join(' · ') || '—'}`;
  const regels = [
    `DE COMMERCIËLE UITKOMST VAN DE VIER LAGEN SAMEN — ${uitkomst.totaal} oplossingen beoordeeld`,
    `  ${verdeling('klasse', t.perKlasse)}`,
    `  ${verdeling('bewijskracht', t.perBewijs)}`,
    `  ${verdeling('technisch', t.perTechnisch)}`,
    `  ${verdeling('financieel', t.perFinancieel)}`,
    `  ${verdeling('urgentie', t.perUrgentie)}`,
    `  ${verdeling('collectief', t.perCollectief)}`,
  ];
  if (!uitkomst.dragende_kansen.length) {
    regels.push('  GEEN enkele kans draagt een gesprek: geen van de oplossingen is CONCREET of COLLECTIEF.');
    regels.push('  Dat is de uitkomst en geen storing — zie de reden per oplossing in de bijlage.');
  }
  for (const k of uitkomst.dragende_kansen) {
    regels.push(`  · ${k.naam} — ${k.klasse}, bewijs ${k.bewijs}, financieel ${k.financieel}`);
    regels.push(`      waarom: ${String(k.waarom || '').slice(0, 150)}`);
    regels.push(`      beslissend gegeven uit: ${k.lagen.join(', ') || 'geen enkel signaal'}`
      + ` · gegevens ${k.data || '—'}`);
  }
  const perKlasse = {};
  for (const k of uitkomst.niet_dragend) perKlasse[k.klasse] = (perKlasse[k.klasse] || 0) + 1;
  if (uitkomst.niet_dragend.length) {
    regels.push(`  ${uitkomst.niet_dragend.length} oplossing(en) dragen GEEN gesprek: `
      + `${Object.entries(perKlasse).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
  }
  for (const [laag, bronnen] of Object.entries(uitkomst.bronnen_per_laag)) {
    regels.push(`  ${laag.padEnd(26)} levert: ${bronnen.length ? bronnen.join(', ').slice(0, 110) : 'geen bron in deze rapportage'}`);
  }
  regels.push('  De toerekening van een bron aan een laag komt uit de modules van DEZE rapportage;');
  regels.push('  een bron die twee lagen voeden, staat bij de eerste laag die hem noemt.');
  return regels;
}

/* ----------------------------------------------------------------------------
   DE ACHT STAPPEN VAN §76, voor één klanttype
-------------------------------------------------------------------------- */
async function keten(klant, sleutel, opslagPad = null) {
  const stappen = [];
  const stap = (nr, naam, uitkomst, bewijs, extra = {}) => {
    stappen.push({ nr, naam, uitkomst, bewijs, ...extra });
    uit(`    ${nr} · ${naam.padEnd(30)} ${uitkomst}`);
    uit(`        ${bewijs}`);
  };
  const beheerkop = sleutel ? { 'x-beheer-sleutel': sleutel, 'content-type': 'application/json' } : { 'content-type': 'application/json' };

  /* 1 · ORGANISCHE LANDINGSPAGINA */
  const pagina = await haal(klant.landingspagina);
  stap(1, 'organische landingspagina',
    pagina.status === 200 ? 'BEREIKT' : `HTTP ${pagina.status}`,
    `${klant.landingspagina} → ${pagina.status}, ${nf(pagina.bytes)} bytes`
    + (pagina.status === 200 && /aanvraag/.test(pagina.tekst) ? ', met een weg naar de aanvraag' : ''));

  /* 2 · RAPPORTAGEAANVRAAG — met de adresstap ervoor, want een meerduidig
     adres hoort eerst te worden opgelost. */
  let locatie = klant.aanvraag;
  if (klant.aanvraag.straat) {
    const a = await haal('/api/public/site/adres', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        straat: klant.aanvraag.straat, huisnummer: klant.aanvraag.huisnummer, plaats: klant.aanvraag.plaats,
      }),
    });
    const voorstel = a.json?.voorstel;
    const toev = a.json?.kandidaten?.find((k) => k.vbo_id === voorstel?.vbo_id)?.toevoeging;
    if (voorstel) locatie = { ...klant.aanvraag, ...voorstel, ...(toev ? { toevoeging: toev } : {}) };
    uit(`    · adresstap                       ${a.json?.uitkomst || a.status}`
      + `${a.json?.kandidaten?.length ? ` op ${a.json.kandidaten.length} kandidaten` : ''}`
      + `${voorstel?.vbo_id ? `, opgelost naar vbo ${voorstel.vbo_id}` : ''}`);
  }

  const merk = `demo-${klant.sleutel}-${Date.now().toString(36)}`;

  /* ==========================================================================
     DE OBJECTLIJST REIST ALS TEKST EN NOOIT ALS PAD
     --------------------------------------------------------------------------
     Een klanttype met entiteit `portefeuille` vraagt een objectlijst; die heeft
     alleen de eigenaar. De aanvraagreis verzamelt dat veld sinds 5 december
     2026, en deze demonstratie hoort de reis te lopen zoals een klant hem
     loopt — met de lijst erbij.

     `portefeuille_bestand` staat in VERBODEN_AANVRAAGVELDEN en wordt met 422
     geweigerd, dus gaat de INHOUD mee en niet de vindplaats. Het `objectlijst`-
     object zelf gaat er daarom UIT: zou het meespreiden, dan stuurt deze
     demonstratie een veld dat de route niet kent, en dat valt stil weg in
     plaats van op te vallen. */
  const { objectlijst, ...locatieZonderLijst } = locatie;
  let lijstvelden = {};
  if (objectlijst) {
    lijstvelden = {
      portefeuille_csv: readFileSync(resolve(WORTEL, objectlijst.bestand), 'utf8'),
      portefeuille_naam: objectlijst.naam,
    };
  }

  const aanvraag = await haal('/api/public/site/rapport', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'Idempotency-Key': merk },
    body: JSON.stringify({
      ...locatieZonderLijst,
      ...lijstvelden,
      naam: 'Demonstratie (synthetisch)',
      email: `${merk}@voorbeeld.invalid`,
      organisatie: 'Vibe Energy — demonstratie',
      /* ====================================================================
         DE HERKOMST GAAT MEE, en zonder dit toonde deze demonstratie de keten
         NIET.
         --------------------------------------------------------------------
         Stap 1 heet 'organische landingspagina' en stap 2 'rapportageaanvraag'
         — maar het aanvraaglichaam stuurde `herkomst_url`, `campagne` noch
         `intentie` mee. De twee stappen stonden dus NAAST elkaar in de uitvoer
         zonder dat er iets tussen zat: de attributieketen was precies op de
         plek waar zij begint niet aangesloten. Een parallelle meting van de
         attributielaag vond dat.

         `schoonAanvraag()` houdt deze drie met OPZET over — het zijn geen
         contactgegevens — en zij zijn de enige weg terug van een offerte naar
         de landingspagina waar de bezoeker binnenkwam. */
      herkomst_url: klant.landingspagina,
      campagne: 'demonstratie-76',
      ...(klant.intentie ? { intentie: klant.intentie } : {}),
      ...(klant.kwalificatie ? { kwalificatie: klant.kwalificatie } : {}),
    }),
  });
  const id = aanvraag.json?.rapport_id || null;
  stap(2, 'rapportageaanvraag', id ? 'AANGENOMEN' : `HTTP ${aanvraag.status}`,
    id ? `rapport ${id}, status ${aanvraag.json.status}`
      : `geweigerd: ${aanvraag.json?.fout || aanvraag.tekst.slice(0, 120)}`);
  if (!id) return { stappen, gestrand: 'de aanvraag werd niet aangenomen' };

  /* 3 · NIVEAU 1 RAPPORTAGE */
  const eind = Date.now() + GEDULD_MS;
  let publiek = null;
  while (Date.now() < eind) {
    publiek = await haal(`/api/public/site/rapport/${id}`);
    if (AFGEROND.has(publiek.json?.status)) break;
    await new Promise((k) => { setTimeout(k, 1000); });
  }
  const intern = sleutel ? await haal(`/api/intern/beheer/rapportage/${id}`, { headers: beheerkop }) : { json: null };
  const meta = intern.json?.rapportage || null;
  const modules = (meta?.modules || []);
  const gereed = modules.filter((m) => m.status === 'GEREED');
  const leeg = modules.filter((m) => m.status === 'LEEG');
  stap(3, 'niveau 1 rapportage', publiek.json?.status || 'onbekend',
    meta
      ? `${modules.length} modules — ${gereed.length} gereed, ${leeg.length} leeg; `
        + `PDF ${nf(meta.pdf_bytes)} bytes in ${nf(meta.duur_ms)} ms; dataversie ${meta.dataversie || '—'}`
      : `status ${publiek.json?.status}; geen interne meting (geen beheersleutel)`,
    { modules: modules.map((m) => ({ sleutel: m.sleutel, status: m.status })) });

  /* 3b · DE VIER INTELLIGENCELAGEN, zoals zij in DEZE rapportage bijdragen.
     §76 vraagt te tonen hoe zij GEZAMENLIJK aan de commerciële uitkomst
     bijdragen; dat is hier zichtbaar als: welke module van welke laag is
     gereed, en wat draagt zij bij. */
  const bijdrage = [];
  for (const [naam, sleutels, wat] of LAGEN) {
    const eigen = modules.filter((m) => sleutels.includes(m.sleutel));
    const standen = eigen.map((m) => `${m.sleutel}=${m.status}`).join(', ') || 'geen module in deze rapportage';
    bijdrage.push({ laag: naam, wat, standen });
    uit(`        ${naam.padEnd(26)} ${standen}`);
  }

  /* 3c · DE COMMERCIËLE UITKOMST, en waar zij op rust.
     Zie de kop van `kansenuitkomst()`: een modulestand is geen uitkomst. */
  const volRapport = leesRapportUitOpslag(opslagPad, id);
  const kansen = kansenuitkomst(volRapport);
  for (const regel of kansenregels(kansen)) uit(`        ${regel}`);

  /* ==========================================================================
     DE CONGESTIESTAND, MET HET VOORBEHOUD VAN §11 ERBIJ
     --------------------------------------------------------------------------
     EEN ONTBREKENDE STAND IS EEN STAND, en het weglaten ervan was een gat.
     Deze regels stonden achter `if (meta?.congestie)`. Gemeten op Utrechtseweg
     310 in Arnhem: `meta.congestie` is er NIET, dus de demonstratie drukte over
     netcongestie helemaal niets af — op een rapportage die via de
     landingspagina `/netcongestie` was aangevraagd. Een lezer ziet dan geen
     beperking staan en leest dat als "er is geen beperking". Dat is precies de
     verwarring die §11 verbiedt, en het is dezelfde val als de tweewaardige
     lezing hieronder: een afwezige waarde die als waarde leest.

     DE STAND WORDT DUS ALTIJD GENOEMD zodra er een interne meting is. Is er
     geen beheersleutel, dan is er niets gemeten en staat er ook niets — en dan
     zegt de regel dát.
     ====================================================================== */
  if (meta) {
    const c = meta.congestie || null;
    const stand = (b) => (b === null || b === undefined ? 'NIET VASTGESTELD' : (b ? 'BEPERKT' : 'ruimte'));
    uit(`        congestie (GEBIED)         ${c ? `vorm ${c.vorm}` : 'NIET VASTGESTELD — deze rapportage draagt geen gebiedsstand'}`
      + (c?.vorm === 'PER_RICHTING'
        /* DRIE standen en niet twee. `beperkt_afname` is `true`, `false` of
           `null`, en `null` betekent NIET VASTGESTELD. Een tweewaardige lezing
           (`b ? 'BEPERKT' : 'ruimte'`) maakte van "de bron zegt hier niets"
           een geruststelling, en dat is precies de fout die op 3 december 2026
           in `capaciteit/index.mjs` is gerepareerd. Wie hem hier laat staan,
           zet hem terug in de demonstratie die de directie leest. */
        ? `, afname ${stand(c.beperkt_afname)}, teruglevering ${stand(c.beperkt_teruglevering)}`
        : ''));
    uit('                                   dit is een GEBIEDSstand en geen uitspraak over deze aansluiting (§11)');
    if (!c) {
      uit('                                   NIET VASTGESTELD is geen uitspraak dat er ruimte is');
    }
  } else {
    uit('        congestie (GEBIED)         NIET GEMETEN — zonder beheersleutel is er geen interne meting');
  }

  if (publiek.json?.status !== 'GEREED') {
    /* EEN WEIGERING IS OOK EEN UITKOMST. Zij hoort te zeggen WAT er ontbreekt. */
    stap(4, 'commerciële lead', 'GEEN — de rapportage is niet gereed',
      `status ${publiek.json?.status}: ${meta?.waarom || publiek.json?.waarom || 'geen reden vastgelegd'}`);
    return { stappen, bijdrage, kansen, id, gestrand: `de rapportage kwam uit op ${publiek.json?.status}` };
  }

  /* 4 · COMMERCIËLE LEAD */
  const adapters = sleutel ? await haal('/api/intern/rapportage/testadapters', { headers: beheerkop }) : { json: null };
  const leads = adapters.json?.crm || [];
  const mails = adapters.json?.mail || [];
  const dezeLead = leads.find((l) => l.rapport_id === id) || leads.slice(-1)[0] || null;
  stap(4, 'commerciële lead', dezeLead ? 'AANGEMAAKT (testadapter)' : 'niet gemeten',
    dezeLead
      ? `${Object.keys(dezeLead.velden || {}).length} velden met herkomst, ${(dezeLead.signalen || []).length} signalen, `
        + `${Object.keys(dezeLead.assen || {}).length} kwalificatie-assen; `
        + `${mails.length} bericht(en) vastgelegd, NUL verzonden`
      : 'geen beheersleutel, dus de adapters zijn niet uitgelezen');

  /* DE ATTRIBUTIE EN DE ZES ASSEN, apart afgedrukt. De attributie is de schakel
     die een offerte aan een landingspagina bindt; staat er niets, dan is de
     keten open. De assen zijn de kwalificatie van §11, en die hoort zichtbaar
     te zijn op de plek waar een verkoper de lead opent. */
  if (dezeLead) {
    const h = dezeLead.velden?.herkomst_url?.waarde || null;
    uit(`        attributie: herkomst_url ${h ? `= ${h}` : 'ONTBREEKT — de keten is hier open'}`
      + `${dezeLead.velden?.campagne?.waarde ? `, campagne = ${dezeLead.velden.campagne.waarde}` : ''}`);
    for (const [naam, a] of Object.entries(dezeLead.assen || {})) {
      uit(`        as ${naam.padEnd(24)} ${JSON.stringify(a.waarde).slice(0, 58)}`);
    }
  }

  /* De portefeuillekant, als dit klanttype er een heeft. */
  if (klant.portefeuille && sleutel) {
    const p = await haal('/api/intern/beheer/portefeuille', {
      method: 'POST', headers: beheerkop, body: JSON.stringify({ csv: klant.portefeuille }),
    });
    const pf = p.json?.portefeuille || {};
    uit(`    · Portfolio Intelligence          HTTP ${p.status}`
      + `${pf.panden ? `, ${pf.panden.length} panden na ontdubbeling` : ''}`
      + `${p.json?.bewaard === false ? ', NIET bewaard' : ''}`);
    stappen.push({
      nr: '4b', naam: 'portefeuille (achter de sleutel)', uitkomst: `HTTP ${p.status}`,
      bewijs: `${klant.portefeuille.split('\n').length - 1} rijen aangeboden`
        + `${pf.panden ? `, ${pf.panden.length} unieke panden` : ''}; de lijst wordt verwerkt en niet opgeslagen`,
    });
  }

  if (!klant.volledigeKeten) {
    uit(`        STOPT HIER — ${klant.waarom_niet_verder || 'dit klanttype loopt de keten tot hier'}`);
    return { stappen, bijdrage, kansen, id, tot: 4, waarom_niet_verder: klant.waarom_niet_verder || null };
  }

  /* 5 · AANVULLENDE GEGEVENS — de uitnodiging én de levering */
  const uitnodiging = await haal(`/api/intern/beheer/niveaus/${id}/verzet`, {
    method: 'POST', headers: beheerkop,
    body: JSON.stringify({ naar: 'UITGENODIGD_VOOR_GEGEVENS', waarom: 'demonstratie', door: 'de demonstratie' }),
  });
  let geleverd = 0;
  for (const [k, v] of klant.niveau2) {
    const r = await haal(`/api/intern/beheer/niveaus/${id}/gegeven`, {
      method: 'POST', headers: beheerkop,
      body: JSON.stringify({ sleutel: k, waarde: v, door: 'de aanvrager (SYNTHETISCH)' }),
    });
    if (r.status === 200) geleverd += 1;
  }
  await haal(`/api/intern/beheer/niveaus/${id}/verzet`, {
    method: 'POST', headers: beheerkop,
    body: JSON.stringify({ naar: 'GEGEVENS_ONTVANGEN', door: 'de demonstratie' }),
  });
  const stand = await haal(`/api/intern/beheer/niveaus/${id}`, { headers: beheerkop });
  stap(5, 'aanvullende gegevens', `${geleverd}/${klant.niveau2.length} aangeleverd (SYNTHETISCH)`,
    `uitnodiging HTTP ${uitnodiging.status}; voortgang: ${stand.json?.stand?.voortgang?.tekst || '—'}; `
    + `nog nodig: ${(stand.json?.stand?.nog_nodig || []).length} gegeven(s)`);

  /* 6 · NIVEAU 2 ANALYSE */
  await haal(`/api/intern/beheer/niveaus/${id}/verzet`, {
    method: 'POST', headers: beheerkop,
    body: JSON.stringify({ naar: 'ANALYSE_GEREED', door: 'de demonstratie' }),
  });
  const naAnalyse = await haal(`/api/intern/beheer/niveaus/${id}`, { headers: beheerkop });
  stap(6, 'niveau 2 analyse', naAnalyse.json?.stand?.gesprek || `HTTP ${naAnalyse.status}`,
    `niveau ${naAnalyse.json?.stand?.niveau} — ${naAnalyse.json?.stand?.niveaulabel || '—'}`);

  /* 7 · NIVEAU 3 BUSINESSCASE. Eerst ZONDER projectprijzen, want die uitkomst
     is de eerlijke stand van het prijsregister; daarna MET, zodat de keten te
     volgen is. */
  const zonderPrijs = await haal(`/api/intern/beheer/niveaus/${id}/businesscase`
    + (klant.piek_kw ? `?piek_kw=${klant.piek_kw}` : ''), { headers: beheerkop });
  const bcZonder = zonderPrijs.json?.businesscase || null;
  uit(`    · businesscase ZONDER prijzen     niveau ${bcZonder?.niveau ?? '—'}, `
    + `financieel toonbaar: ${bcZonder?.financieel?.toonbaar === true ? 'ja' : 'NEE'}`);
  if (bcZonder?.financieel?.toonbaar === false) {
    uit(`                                       ${String(bcZonder.financieel.waarom || '').slice(0, 150)}`);
  }

  const metPrijs = await haal(`/api/intern/beheer/niveaus/${id}/businesscase`, {
    method: 'POST', headers: beheerkop,
    body: JSON.stringify({
      door: 'Demonstratie (synthetisch)',
      project: `demonstratie-${klant.sleutel}`,
      projectprijzen: PROJECTPRIJZEN,
      ...(klant.piek_kw ? { analyse: { piek_kw: klant.piek_kw } } : {}),
    }),
  });
  const bc = metPrijs.json?.businesscase || null;
  stap(7, 'niveau 3 businesscase', metPrijs.status === 200 ? 'VASTGELEGD' : `HTTP ${metPrijs.status}`,
    bc
      ? `investering ${euro(bc.investering)} · besparing ${euro(bc.besparing_per_jaar)}/jaar · `
        + `tvt ${nf(bc.terugverdientijd_jaar, 1)} jaar · NCW ${euro(bc.netto_contante_waarde)}`
      : `geweigerd: ${metPrijs.json?.waarom || '—'}`,
    { prijsbron: bc?.prijsbron || null, voorbehouden: bc?.voorbehouden || [] });
  if (bc?.prijsbron) uit(`        prijsbron: ${bc.prijsbron}`);
  for (const v of (bc?.voorbehouden || [])) {
    uit(`        voorbehoud ${v.vereiste}: ${String(v.voorbehoud).slice(0, 120)}…`);
  }

  if (metPrijs.status !== 200) {
    /* GEEN STORING MAAR EEN POORT. De weigering noemt het niveau en de
       vraaglijst; die tekst is de vervolgstap voor de verkoper. */
    return {
      stappen, bijdrage, kansen, id,
      geweigerd_bij: 'niveau 3 businesscase',
      waarom: metPrijs.json?.waarom || null,
      nog_nodig: (metPrijs.json?.nog_nodig || []).map((x) => x.sleutel || x),
    };
  }

  /* 8 · OFFERTEVOORBEREIDING — met de twee reviews, want §11 eist beide */
  for (const soort of ['technisch', 'financieel']) {
    await haal(`/api/intern/beheer/niveaus/${id}/review`, {
      method: 'POST', headers: beheerkop,
      body: JSON.stringify({
        soort, door: soort === 'technisch' ? 'T. Techniek (demonstratie)' : 'F. Financieel (demonstratie)',
        akkoord: true, bevinding: 'binnen de bandbreedte van de demonstratie',
      }),
    });
  }
  await haal(`/api/intern/beheer/niveaus/${id}/verzet`, {
    method: 'POST', headers: beheerkop,
    body: JSON.stringify({ naar: 'BUSINESSCASE_GEREED', door: 'de demonstratie' }),
  });
  const offerte = await haal(`/api/intern/beheer/niveaus/${id}/offerte`, {
    method: 'POST', headers: beheerkop,
    body: JSON.stringify({
      door: 'A. Accountmanager (demonstratie)',
      deal: { id: `DEMO-${klant.sleutel}`, naam: 'Demonstratiedeal' },
      project: `demonstratie-${klant.sleutel}`,
      projectprijzen: PROJECTPRIJZEN,
      ...(klant.piek_kw ? { analyse: { piek_kw: klant.piek_kw } } : {}),
    }),
  });
  const o = offerte.json?.overdracht || null;
  stap(8, 'offertevoorbereiding', offerte.status === 200 ? 'OVERDRACHT GEREED' : `HTTP ${offerte.status}`,
    o
      ? `${o.regels.length} offerteregels, controletotaal ${euro(o.controletotaal_excl)}; `
        + `goedkeuring door ${o.goedkeuring?.technisch?.door} en ${o.goedkeuring?.financieel?.door}; `
        + `VERSTUURD: ${offerte.json.verstuurd ? 'ja' : 'nee'} · IN CRM: ${offerte.json.in_crm ? 'ja' : 'nee'}`
        + `${offerte.json.vastgelegd ? ` · VASTGELEGD in het dossier, herkomst ${offerte.json.vastgelegd.herkomst_url || 'ONTBREEKT'}` : ' · NIET vastgelegd in het dossier'}`
      : `geweigerd: ${offerte.json?.waarom || '—'}`,
    { regels: (o?.regels || []).map((r) => ({ omschrijving: r.omschrijving, aantal: r.aantal, prijs_excl: r.prijs_excl })) });
  for (const r of (o?.regels || [])) {
    uit(`        · ${String(r.omschrijving).slice(0, 56).padEnd(56)} ${nf(r.aantal, 1).padStart(8)} ${String(r.eenheid || '').padEnd(6)} ${euro(r.prijs_excl).padStart(12)}`);
  }
  for (const n of (offerte.json?.niet_opgenomen || [])) {
    uit(`        niet opgenomen: ${typeof n === 'string' ? n : (n.wat || JSON.stringify(n))}`);
  }

  /* 9 · DE OPVOLGING — niet in de acht stappen van §76, maar wel de brug naar
     §12: welke opvolgacties staan er nu open voor deze lead. */
  const opvolging = await haal(`/api/intern/beheer/niveaus/${id}/opvolging`, { headers: beheerkop });
  const p = opvolging.json?.plan || {};
  uit(`    · opvolging (§12)                 ${(p.open || []).length} open, ${(p.wacht || []).length} wachtend, `
    + `${(p.geblokkeerd || []).length} geblokkeerd van ${opvolging.json?.acties ?? '—'} acties`);

  return { stappen, bijdrage, kansen, id, tot: 8 };
}

/* ========================================================================== */
async function hoofd() {
  uit('='.repeat(100));
  uit('VIBE ACQUISITION ENGINE — COMMERCIËLE DEMONSTRATIE (§76)');
  uit('='.repeat(100));
  uit('');
  uit('Alles hieronder is op dit moment gemeten op de draaiende opstelling. Mail en CRM');
  uit('staan in testmodus; er is niets verzonden, geen CRM-deal aangemaakt en geen');
  uit('offerte uitgegeven. De gegevens van niveau 2 zijn SYNTHETISCH — zij komen in het');
  uit('echt van de klant — en de prijzen zijn PROJECTPRIJZEN van deze demonstratie, geen');
  uit('prijzen van Vibe Energy.');
  uit('');

  const env = omgeving();
  const server = spawn('node', ['scripts/dev-server.mjs', '--poort', String(POORT)], {
    cwd: WORTEL, env, stdio: ['ignore', 'pipe', 'pipe'],
  });
  /* DE UITVOER VAN DE SERVER WORDT BEWAARD en niet weggegooid. Hij werd naar
     een pijp geschreven die niemand uitlas; viel de server om met EADDRINUSE,
     dan stond de reden in die pijp en zag niemand haar ooit. */
  let serverfout = '';
  server.stderr?.on('data', (d) => { serverfout = `${serverfout}${d}`.slice(-4000); });
  server.stdout?.on('data', (d) => { serverfout = `${serverfout}${d}`.slice(-4000); });
  const opruimen = () => { try { server.kill('SIGTERM'); } catch { /* al weg */ } };
  process.on('SIGINT', () => { opruimen(); process.exit(130); });

  try {
    if (!await wachtTotLuistert()) {
      uit('De opstelling luistert niet binnen 30 seconden. Er is niets gedemonstreerd.');
      if (serverfout.trim()) uit(`de server zei: ${serverfout.trim().slice(-600)}`);
      process.exitCode = 1;
      return;
    }
    const sleutelbestand = join(env.RAPPORT_OPSLAG, 'beheersleutel.txt');
    /* ======================================================================
       IS DE SERVER DIE ANTWOORDT ONZE EIGEN SERVER?
       ----------------------------------------------------------------------
       GEMETEN, EN DIT IS ÉÉN KEER ECHT GEBEURD. Op poort 4311 draaide een
       server van een ANDERE sessie op deze machine. `wachtTotLuistert()`
       vraagt `/` op en is tevreden met elke statuscode, dus de demonstratie
       ging door — tegen een vreemd proces. De uitkomst: stap 1 HTTP 404, stap
       2 HTTP 404, "beheersleutel ONTBREEKT", exitcode 0, en een samenvatting
       die meldde dat de keten tot stap 2 kwam. Een demonstratie die een ander
       proces demonstreert en met 0 afsluit, is erger dan een die niet start.

       HET BEWIJS IS HET SLEUTELBESTAND. `scripts/dev-server.mjs` schrijft zijn
       beheersleutel in `RAPPORT_OPSLAG`, en die map is deze ronde vers
       aangemaakt met `mkdtempSync` — geen ander proces kent haar naam. Staat
       het bestand er, dan is de server die het schreef de onze. Staat het er
       niet, dan is de opstelling niet de onze en stopt de demonstratie met een
       reden in plaats van met een lege keten.
       ==================================================================== */
    const tot = Date.now() + 30000;
    while (!existsSync(sleutelbestand) && Date.now() < tot && server.exitCode === null) {
      await new Promise((k) => { setTimeout(k, 200); });
    }
    if (!existsSync(sleutelbestand)) {
      uit(`DE OPSTELLING OP POORT ${POORT} IS NIET DE ONZE.`);
      uit('');
      uit(`Er antwoordt wel iets op ${BASIS}, maar onze eigen server heeft zijn beheersleutel`);
      uit('niet in de verse opslagmap van deze ronde geschreven. Twee mogelijkheden, en beide');
      uit('maken elke meting hieronder waardeloos:');
      uit(`  · de poort was al bezet en een ander proces antwoordt (kies een andere --poort);`);
      uit('  · onze server is omgevallen vóór hij de sleutel schreef.');
      uit(`eigen serverproces: ${server.exitCode === null ? 'draait nog' : `gestopt met code ${server.exitCode}`}`);
      if (serverfout.trim()) uit(`de server zei: ${serverfout.trim().slice(-800)}`);
      uit('');
      uit('ER IS NIETS GEDEMONSTREERD.');
      process.exitCode = 1;
      return;
    }
    const sleutel = readFileSync(sleutelbestand, 'utf8').trim() || null;
    uit(`opstelling     ${BASIS}   (opslag: ${env.RAPPORT_OPSLAG})`);
    uit(`beheersleutel  ${sleutel ? 'gelezen uit het sleutelbestand, niet afgedrukt' : 'ONTBREEKT — de interne stappen worden overgeslagen'}`);
    uit('');

    const uitkomsten = [];
    for (const klant of KLANTEN) {
      if (ALLEEN && klant.sleutel !== ALLEEN) continue;
      uit('-'.repeat(100));
      uit(`KLANTTYPE: ${klant.rol_tekst}`);
      uit('-'.repeat(100));
      const r = await keten(klant, sleutel, env.RAPPORT_OPSLAG);
      uitkomsten.push({ klant: klant.sleutel, rol: klant.rol_tekst, ...r });
      uit('');
    }

    uit('='.repeat(100));
    uit('SAMENVATTING');
    uit('='.repeat(100));
    for (const r of uitkomsten) {
      const laatste = r.stappen.filter((s) => typeof s.nr === 'number').slice(-1)[0];
      uit(`  ${r.rol.padEnd(46)} tot stap ${laatste?.nr ?? '—'} — ${laatste?.naam ?? '—'}`);
      if (r.gestrand) uit(`  ${' '.repeat(46)} gestrand: ${r.gestrand}`);
      if (r.geweigerd_bij) {
        uit(`  ${' '.repeat(46)} GEWEIGERD bij ${r.geweigerd_bij} — ${r.waarom}`);
        if (r.nog_nodig?.length) uit(`  ${' '.repeat(46)} nog nodig: ${r.nog_nodig.slice(0, 6).join(', ')}`);
      }
      if (r.waarom_niet_verder) uit(`  ${' '.repeat(46)} stopt hier: ${r.waarom_niet_verder}`);
    }
    uit('');
    uit('WAT DEZE DEMONSTRATIE NIET IS:');
    uit('  · geen levering aan een echte klant — niets verzonden, geen deal aangemaakt;');
    uit('  · geen prijsopgave van Vibe Energy — de prijsstaffel is niet vastgesteld en de');
    uit('    bedragen hierboven rusten op projectprijzen van deze demonstratie;');
    uit('  · geen uitspraak over een echte aansluiting — de congestiestand is een');
    uit('    GEBIEDSstand (§11);');
    uit('  · geen productiemeting — dit draait op één machine met adapters in testmodus.');

    if (ALS_JSON) {
      const pad = join(WORTEL, 'uitvoer', 'demonstratie', 'demonstratie.json');
      mkdirSync(dirname(pad), { recursive: true });
      writeFileSync(pad, `${JSON.stringify({ basis: BASIS, klanten: uitkomsten }, null, 2)}\n`);
      console.log(JSON.stringify({ geschreven: pad, klanten: uitkomsten }, null, 2));
    }
  } finally {
    opruimen();
  }
}

/* ============================================================================
   ALLEEN DRAAIEN ALS DIT HÉT SCRIPT IS
   ----------------------------------------------------------------------------
   `hoofd()` stond hier zonder voorwaarde, en daarmee startte een `import` van
   dit bestand de hele demonstratie: een server, vier klanttypen en vier PDF's.
   De toets ernaast kon de uitvoerfuncties dus niet aanroepen en las de BRONTEKST
   met een reguliere expressie — een toets die de code niet uitvoert, kan niet
   zien of zij werkt. Met deze voorwaarde is dit bestand zowel een script als
   een module, en verandert er voor de opdrachtregel niets.
   ========================================================================== */
const DIT_IS_HET_SCRIPT = process.argv[1]
  && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (DIT_IS_HET_SCRIPT) {
  hoofd().catch((e) => {
    console.error(`de demonstratie strandde: ${e?.stack || e}`);
    process.exit(1);
  });
}
