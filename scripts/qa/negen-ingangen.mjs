#!/usr/bin/env node
/* ============================================================================
   DE NEGEN COMMERCIËLE INGANGEN, END-TO-END OVER DE GEÏNTEGREERDE OPSTELLING
   ----------------------------------------------------------------------------
     node scripts/qa/negen-ingangen.mjs [--poort 4480] [--ingang /netcongestie]
                                        [--json] [--geen-ledger]

   WAAROM DIT BESTAAT. `scripts/qa/negen-oplossingen.mjs` (§18) meet of de
   SCHAKELS van de negen oplossingspagina's er zijn en op elkaar passen; zij
   draait geen server. `scripts/demonstratie.mjs` (§76) doorloopt de hele keten
   wél, maar langs VIER KLANTTYPEN — en die vier raken samen één van de negen
   ingangen. Acht ingangen waren dus nooit end-to-end doorlopen, en dat is
   precies wat §18 vraagt.

   Dit harnas doorloopt ALLE NEGEN, elk over de draaiende opstelling van
   `scripts/dev-server.mjs` — de statische site, de API, de uitgifteroute en
   het beheerscherm op één poort. Per ingang per stap wordt de uitkomst
   vastgelegd, met het bewijs erbij.

   ────────────────────── DE REISURL KOMT UIT EEN REGISTER ────────────────────
   Niet uit een lijst hier. Twee bronnen, in deze volgorde:

     1. DE PAGINA ZELF. Vijf van de negen dragen een `a[data-conversie]` naar
        `/aanvraag` met `van=` en `rapportagetype=`. Die knop wordt gekozen met
        `kiesConversieknop()` uit `scripts/browsertest/conversiekeuze.mjs` —
        dezelfde functie die de browserreis gebruikt, zodat er geen tweede
        definitie van "de knop die een bezoeker volgt" ontstaat.
     2. DE CONVERSIEMATRIX. De andere vier dragen een Calendly-knop, en
        `integreer-conversie.mjs` laat die met opzet staan: "een bewuste
        commerciële keuze; vervangen door een formulier is een besluit voor
        directie". `data/seo/conversie-integratie.json` houdt voor diezelfde
        pagina's het veld `zouZijn` bij: de volledige /aanvraag-URL die zij
        zouden hebben. Dat is de reis die er WEL is, en zij staat vastgelegd —
        zij wordt hier dus gelezen en niet verzonnen.

   EN DE GRENS WORDT GEMETEN EN NIET AANGENOMEN: per Calendly-knop wordt
   nagekeken of haar href een herkomstparameter draagt. Draagt zij die niet,
   dan is de omzet uit die ingang niet langs de pagina te herleiden — ook niet
   nadat dit harnas de reis heeft doorlopen, want het harnas zet de herkomst
   dan ZELF. Dat verschil staat per ingang in de uitvoer als `herkomst_bron`.

   ──────────────────────── WAT SYNTHETISCH IS, EN WAT NIET ───────────────────
   DE ADRESSEN ZIJN ECHT en komen uit de Basisregistratie; dat moet, want de
   keten meet op het pand. DE CONTACTGEGEVENS zijn verzonnen en staan op
   `.invalid` (RFC 2606, kan niet bestaan). DE GEGEVENS VAN NIVEAU 2 zijn
   SYNTHETISCH — jaarnota, kwartierdata en transportvermogen heeft alleen de
   klant — en DE PRIJZEN zijn projectprijzen van dit harnas en geen prijzen van
   Vibe Energy.

   MAIL EN CRM STAAN IN TESTMODUS. Nul berichten naar buiten, nul echte
   CRM-records; `scripts/dev-server.mjs` dwingt dat af en dit harnas zet het er
   nog een keer bovenop.

   ────────────────────────── DE LEDGER EN DE KOPPELING ───────────────────────
   Na een volledige ronde schrijft dit harnas `uitvoer/ingangen/dekking.json`:
   per rapportagetype de gemeten uitkomst van de reis. De §18-poort LEEST dat
   bestand, zodat haar dekkingsvraag de werkelijke dekking meet in plaats van
   alleen de brontekst van `demonstratie.mjs`.

   Het bestand is GEEN voorraad die in de repository staat (zie .gitignore: het
   draagt pandadressen). Zonder bestand valt de poort terug op de demonstratie
   en meldt zij haar dekkingsgat; met bestand leest zij de meting. Die
   koppeling is wat `scripts/qa/test/negen-ingangen.test.mjs` toetst — met
   voorraad en zonder — en niet de inhoud van één ronde.
   ========================================================================== */
import { spawn } from 'node:child_process';
import {
  mkdtempSync, mkdirSync, existsSync, readFileSync, writeFileSync, rmSync,
} from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

import { kiesConversieknop, contextGebreken } from '../browsertest/conversiekeuze.mjs';
/* WIE WEET WAT EEN AFSPRAKENBOEKER TERUGMELDT. Zie `afspraakknoppen()`
   hieronder: dit harnas las `van=` en dat is een parameter die Calendly
   aantoonbaar weggooit. De gemeten waarheid staat op één plek. */
import { herkomstUit, PLANNER_PAD } from '../seo/lib/boekingsherkomst.mjs';
/* DRIETALLIG, en daarom statisch: `niveau2Voor()` is synchroon en moet weten of
   dit klanttype een COLLECTIEVE entiteit is. `null` betekent NIET GEMETEN en
   houdt de individuele keten aan — zo staat het ook in `stand()`. */
import { isCollectief } from '../rapport/collectief.mjs';
/* De sleutels die de AANLEVERROUTE kent. `moduleverschillen()` legt de
   `nog_nodig` van een weigering hiertegen aan, en dat moet synchroon kunnen —
   gemeten dat een statische named import uit deze CJS-module werkt (27
   sleutels). Elders in dit bestand staat dezelfde set achter een
   `await import`; die aanroepen blijven zoals zij zijn. */
import { GEGEVENSSLEUTELS } from '../../api/rapport/niveaus.js';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '../..');

/** Waar de ledger staat die de §18-poort leest. */
export const DEKKINGSBESTAND = 'uitvoer/ingangen/dekking.json';
/** Het volledige journaal van een ronde; naast de ledger en niet erin. */
export const REIZENBESTAND = 'uitvoer/ingangen/reizen.json';

const lees = (pad) => JSON.parse(readFileSync(resolve(WORTEL, pad), 'utf8'));

/* ============================================================================
   DE STAPPEN VAN DE REIS
   ----------------------------------------------------------------------------
   Twaalf, en zij komen uit de opdracht: landingspagina → contextspecifieke CTA
   → adres of gebied → klanttype → rapportage → CRM-TESTlead → commerciële
   kwalificatie → aanvullende gegevens → individuele energieanalyse →
   businesscase → offertevoorbereiding. De aanvraagreis staat er als eigen stap
   bij, want de knop wijst naar een PAGINA en niet naar de API: wie die stap
   weglaat, meet de API en niet de reis.
   ========================================================================== */
export const STAPPEN = Object.freeze([
  ['landingspagina', 'de organische landingspagina van deze ingang'],
  ['contextspecifieke_cta', 'de knop die de reis start, en de context die zij meegeeft'],
  ['aanvraagreis', 'het formulier waar die knop naartoe wijst'],
  ['adres_of_gebied', 'de locatiestap: een pand uit de Basisregistratie of een gebied'],
  ['klanttype', 'vastgoedtype en rol — wie er beslist'],
  ['rapportage', 'de rapportage zelf: modules, PDF, dataversie'],
  /* TOEGEVOEGD OP 5 DECEMBER 2026, EN HIJ MEET MEER DAN ERVOOR.
     Een rapportage kan uitkomen op een VASTGELEGDE VRAAG in plaats van een
     document: de portefeuilleroute antwoordt "een rapportage over een
     portefeuille vraagt een objectlijst" en geeft in hetzelfde antwoord een
     ONDERTEKENDE aanleverroute mee. Dit harnas stopte daar, en liet daarmee de
     hele commerciële staart van die ingang ongemeten — terwijl de lead, de
     kwalificatie en de attributie er wél zijn. Deze stap levert aan wat er
     gevraagd wordt, over de publieke ondertekende route, en de reis gaat
     daarna verder. Voor elke ingang die een document krijgt, staat de stap op
     NIET_VAN_TOEPASSING. */
  ['gevraagde_aanlevering', 'wat de rapportage zelf opvraagt, aangeleverd over de ondertekende route'],
  ['crm_testlead', 'de lead in de CRM-TESTadapter; nul echte records'],
  ['commerciele_kwalificatie', 'de assen van §11 op die lead'],
  /* TOEGEVOEGD OP 5 DECEMBER 2026 — G-d28d3bd4.
     De opvolglaag bestond, had een plan, een grootboek en negen acties, en werd
     door GEEN ENKELE acceptatie over de WERKELIJKE keten gemeten: de
     demonstratie van §76 deed een GET op /opvolging en drukte drie aantallen
     af, en geen van de drie browserreizen raakte de laag. Dat is het verschil
     tussen "de laag is er" en "de laag doet iets": deze stap VOERT een actie
     UIT over de interne route en kijkt of de LEADFASE daarna werkelijk verder
     staat.

     EN DAT IS NIET THEORETISCH. Tot deze ronde woog `nietAls` van
     RAPPORTAGE_VERSTREKKING eerst de ONTVANGER en dan `geleverd`, en in de
     productiestand is er geen contact — `opslag.schoonAanvraag()` haalt het
     e-mailadres er bij het aanmaken uit. Daardoor bleef de leadstand op
     RAPPORTAGE_AANGEVRAAGD staan en waren de fasen van actie 2, 6 en 8
     onbereikbaar. Die reparatie staat in api/rapport/opvolging.js; deze stap is
     de meting die haar over de keten vasthoudt. */
  ['commerciele_opvolging', 'de opvolglaag: een actie werkelijk uitvoeren en de leadfase zien verzetten'],
  ['aanvullende_gegevens', 'de gegevens die alleen de klant heeft (SYNTHETISCH)'],
  ['individuele_energieanalyse', 'het niveau waarop het dossier na die gegevens uitkomt'],
  ['businesscase', 'de businesscase, met projectprijzen van dit harnas'],
  ['offertevoorbereiding', 'de overdracht naar de offerte, na twee goedkeuringen'],
]);

/** De sleutels van STAPPEN, als grendel op `stap()` — zie daar. */
export const STAPSLEUTELS = Object.freeze(new Set(STAPPEN.map(([s]) => s)));

/* ============================================================================
   DE VIER UITKOMSTEN VAN EEN STAP
   ----------------------------------------------------------------------------
   VIER EN NIET TWEE. `GEWEIGERD_MET_REDEN` is geen storing: het is de poort
   die doet wat zij moet doen, en de reden ernaast is de vervolgstap voor een
   verkoper. `NIET_VAN_TOEPASSING` is iets anders: de stap bestaat voor deze
   ingang niet (een gebiedsrapportage heeft geen pandadres). Alleen `MISLUKT`
   is een defect. Wie die drie samenvoegt, meldt storingen die er niet zijn —
   en dat is in deze repository al drie keer de reden geweest dat een poort
   werd genegeerd.
   ========================================================================== */
export const STAPUITKOMST = Object.freeze({
  GEHAALD: 'GEHAALD',
  GEWEIGERD_MET_REDEN: 'GEWEIGERD_MET_REDEN',
  NIET_VAN_TOEPASSING: 'NIET_VAN_TOEPASSING',
  MISLUKT: 'MISLUKT',
});

/* ============================================================================
   HET KLANTTYPE PER INGANG — MET DE GROND ERBIJ
   ----------------------------------------------------------------------------
   WAAROM DIT HIER STAAT EN NIET IN DE CLASSIFICATIE. Gemeten over
   `data/seo/paginaclassificatie.json`: van de negen oplossingspagina's dragen
   er TWEE een `vastgoedcontext` (/energy-hubs `gebied`,
   /verduurzaming-bedrijfspanden `bedrijfspand`) en dragen er ZEVEN niets. En
   van de negen conversielinks draagt er ÉÉN een `type=`-parameter
   (/verduurzaming-bedrijfspanden) plus één in de matrix (/energy-hubs
   `type=gebied`). Voor de overige zeven kiest de BEZOEKER het vastgoedtype in
   het formulier, en dan moet een harnas dat ook doen.

   Elke keuze draagt daarom `grond`: de h1 of de doelgroep van de pagina zelf.
   Dat is geen meting en het doet ook niet alsof: het is een representatief
   klanttype met een herleidbare reden, net zoals `demonstratie.mjs` er vier
   kiest. `keurKlanttypen()` meet wél wat eroverheen te meten valt — dat het
   vastgoedtype en de rol in de registers bestaan en in de aanvraagreis zijn
   toegestaan, en dat elke kwalificatiesleutel een bestaande vraag is.

   DE ADRESSEN ZIJN OP 5 DECEMBER 2026 GEMETEN tegen
   `POST /api/public/site/adres`: acht van de acht kwamen terug uit de
   Basisregistratie (vijf EXACT, drie AMBIGU met een voorstel). Een adres dat
   niet terugkomt, laat de locatiestap op `MISLUKT` staan en dat is dan ook de
   uitkomst — er wordt geen tweede adres achteraan gestuurd.
   ========================================================================== */
export const KLANTTYPEN = Object.freeze({
  '/systeem-zonnepanelen': {
    vastgoedtype: 'bedrijfspand',
    rol: 'eigenaar',
    locatie: { straat: 'Ratio', huisnummer: 16, plaats: 'Duiven' },
    grond: 'h1 "Een dak levert pas rendement als de opwek ook benut wordt" — de dakeigenaar beslist',
    kwalificatie: { heeft_zonnepanelen: false, meer_eigen_opwek: true },
    piek_kw: 180,
  },
  '/systeem-energieopslag': {
    vastgoedtype: 'bedrijfspand',
    rol: 'eigenaar',
    locatie: { straat: 'Hazenweg', huisnummer: 61, plaats: 'Hengelo' },
    grond: 'h1 "Batterijopslag voor bedrijven: peak shaving en meer vermogen uit uw huidige aansluiting." — één eigen aansluiting',
    kwalificatie: { heeft_zonnepanelen: false, netbeperking: true },
    piek_kw: 240,
  },
  '/netcongestie': {
    vastgoedtype: 'kantoorpand',
    rol: 'eigenaar',
    locatie: { straat: 'Utrechtseweg', huisnummer: 310, plaats: 'Arnhem' },
    grond: 'doelgroep in de classificatie: "bedrijven met een eigen zakelijke aansluiting"',
    kwalificatie: { heeft_zonnepanelen: false, netbeperking: true },
    piek_kw: 310,
  },
  '/vibe-control': {
    vastgoedtype: 'kantoorpand',
    rol: 'eigenaar',
    locatie: { straat: 'Westblaak', huisnummer: 180, plaats: 'Rotterdam' },
    grond: 'h1 "Eén systeem. Volledige controle." — orkestratie op één locatie',
    kwalificatie: { heeft_zonnepanelen: false, minder_netafhankelijk: true },
    piek_kw: 150,
  },
  '/microgrids': {
    vastgoedtype: 'industrie',
    rol: 'eigenaar',
    locatie: { straat: 'Schouwburgring', huisnummer: 1, plaats: 'Tilburg' },
    grond: 'h1 "Losse assets naast elkaar. Of één systeem dat zichzelf in balans houdt." — assets op één terrein',
    kwalificatie: { heeft_zonnepanelen: false, continuiteit_belangrijk: true },
    piek_kw: 420,
  },
  '/systeem-laadpalen': {
    vastgoedtype: 'logistiek',
    rol: 'eigenaar',
    locatie: { straat: 'Havenstraat', huisnummer: 1, plaats: 'Zaandam' },
    grond: 'doelgroep in de classificatie: "transportbedrijven en wagenparkbeheerders"',
    kwalificatie: { heeft_zonnepanelen: false, elektrificatie_wagenpark: true },
    piek_kw: 260,
  },
  '/laadplein': {
    vastgoedtype: 'bedrijfspand',
    rol: 'eigenaar',
    locatie: { straat: 'Hogeweyselaan', huisnummer: 227, plaats: 'Weesp' },
    grond: 'h1 "Meer laadpunten op uw terrein, binnen dezelfde aansluiting" — eigen terrein, eigen aansluiting',
    kwalificatie: { heeft_zonnepanelen: false, elektrificatie_wagenpark: true },
    piek_kw: 200,
  },
  '/verduurzaming-bedrijfspanden': {
    vastgoedtype: 'bedrijfspand',
    rol: 'eigenaar',
    locatie: { straat: 'Burchtstraat', huisnummer: 1, plaats: 'Nijmegen' },
    grond: 'de conversieknop van deze pagina draagt zelf `type=bedrijfspand`',
    kwalificatie: { heeft_zonnepanelen: false, energiekosten_verlagen: true },
    piek_kw: 120,
  },
  /* ══════════════ DE DRIE INGANGEN VAN §13, 5 DECEMBER 2026 ══════════════
     Gemeten vóór dit werk met `meetOverigeReizen()`: Klimaat, Solar carports
     en Vastgoedportefeuilles hadden geen van drieën een eigen ingang. Carport
     had nul routes en nul pagina's, klimaat één kennispagina, portefeuille
     drie pagina's van een ander paginatype. De drie pagina's bestaan nu, en
     daarmee loopt deze tabel weer gelijk met de classificatie. */
  '/klimaat-en-koeling': {
    vastgoedtype: 'bedrijfspand',
    rol: 'eigenaar',
    locatie: { straat: 'Keulsekade', huisnummer: 20, plaats: 'Utrecht' },
    grond: 'h1 "Koeling staat nooit stil. Uw aansluiting merkt dat als eerste." — een klimaatinstallatie '
      + 'hangt in elk bedrijfspand, en de pagina draagt geen vastgoedcontext: de bezoeker kiest het type zelf',
    /* De twee vragen die `INTENTIEVOORKEUR['ems-verkenning']` vooropzet
       (scripts/rapport/kwalificatie.mjs): energiekosten_verlagen en
       netbeperking. Dat is de contextspecifieke flow van déze ingang en geen
       keuze van dit harnas. */
    kwalificatie: { energiekosten_verlagen: true, netbeperking: true },
    piek_kw: 340,
  },
  '/solar-carports': {
    vastgoedtype: 'kantoorpand',
    rol: 'eigenaar',
    locatie: { straat: 'Laan van Vollenhove', huisnummer: 1, plaats: 'Zeist' },
    grond: 'h1 "Een tweede dak, boven de auto\'s die er toch al staan." — een carport staat op het '
      + 'parkeerterrein van een pand, en de pagina verwijst naar parkeren, automotive en kantoren',
    /* `INTENTIEVOORKEUR['zonpotentieel']` zet heeft_zonnepanelen en
       meer_eigen_opwek vooraan. */
    kwalificatie: { heeft_zonnepanelen: false, meer_eigen_opwek: true },
    piek_kw: 210,
  },
  '/vastgoedportefeuille': {
    /* GEMETEN KEUZE EN GEEN VOORKEUR. Van de dertien VASTGOEDTYPEN dragen er
       twee entiteit `portefeuille`: `portefeuille` (in_aanvraagreis: false) en
       `corporatiebezit`. Alleen de tweede kan een publieke reis kiezen, en de
       conversieknop van deze pagina draagt hem ook mee (`type=corporatiebezit`).
       Zou hier een pandtype staan, dan meet dit harnas een pandrapportage op
       een pagina die een portefeuillescan belooft. */
    vastgoedtype: 'corporatiebezit',
    rol: 'beheerder',
    /* ══════════ EEN GEMEENTE EN GEEN STRAATADRES — §29 ════════════════════
       Hier stond `{ straat: 'Kelvinbaan', huisnummer: 40, plaats: 'Nieuwegein' }`,
       en dat was precies de kunstmatige verplichting die §29 verbiedt: het
       harnas koos één pand voor een rapportage die over een hele portefeuille
       gaat, en dat adres betekende in het document niets. `corporatiebezit`
       draagt `entiteit: 'portefeuille'`, en de aanvraagreis vraagt voor dat type
       sinds 5 december 2026 een gemeente in plaats van een adres op te zoeken.
       Dit harnas loopt de reis nu zoals zij werkelijk is. */
    locatie: { gemeente: 'Nieuwegein' },
    /* DE OBJECTLIJST GAAT MEE IN DE AANVRAAG, want de route kan haar dragen.
       Zonder lijst eindigt deze ingang op een VASTGELEGDE VRAAG — dat was de
       stand tot deze ronde — en dan is er een lead maar geen portefeuillescan. */
    objectlijst: {
      bestand: 'data/voorbeeld/corporatiebezit-voorbeeld.csv',
      naam: 'objectlijst.csv',
    },
    grond: 'h1 "Een portefeuille is geen groot pand. Het is een rangorde."; de conversieknop van deze '
      + 'pagina draagt zelf `type=corporatiebezit`, het enige type in de aanvraagreis met entiteit portefeuille',
    /* `INTENTIEVOORKEUR['portefeuillescan']`: energiekosten_verlagen en
       uitbreidingsplannen staan daar vooraan. */
    kwalificatie: { energiekosten_verlagen: true, uitbreidingsplannen: true },
    /* GEEN PIEKVERMOGEN, en dat is §11. Een portefeuille heeft niet één
       aansluiting; een transportvermogen opgeven zou een uitspraak zijn over
       een aansluiting die niet bestaat. Het gegeven dat deze reis wél nodig
       heeft, is de objectlijst hieronder. */
    piek_kw: null,
    /* ══════════ EN DAAROM BLIJFT DEZE REIS OP NIVEAU 1 — 6 december 2026 ═════
       DE POORT VROEG HIEROM. `moduleverschillen()` meldde na haar reparatie
       dat de aanleverroute alle vijftien gevraagde gegevens KENT, en dat zij
       dit dus als een gebrek van het harnas las. Mechanisch is dat waar.
       Maar de reden dat zij hier ontbreken is dezelfde §11 van de regel
       hierboven, en die reden hoorde in de GEGEVENS te staan en niet als
       uitzondering in de poort — anders is zij geen poort meer. Een klanttype
       zonder dit veld blijft een gebrek.

       ───────── EN OP 7 DECEMBER IS DIE GROND NAGEMETEN, NIET GELEZEN ─────────
       De vorige versie van deze tekst zei: *"er is geen portefeuillebrede
       vereistenset waarlangs een portefeuille niveau 2 kan halen"*. Dat is
       weerlegd. Gemeten met alle 17 §8-gegevens aangeleverd en de modulestanden
       van een echte portefeuillerapportage: `hoogste_niveau` = 2. Niveau 2 is
       dus wél bereikbaar — alleen langs één opgegeven aansluiting, en dát is wat
       §11 verbiedt. Wat ONbereikbaar is, is niveau 3, en om een andere reden:
       `NIVEAUVEREISTEN[3]` eist `dakconstructie`, en de enige vervuller daarvan
       is de dakmodule, die bij entiteit portefeuille per constructie niet
       draait. Dat is dezelfde naad die §15 voor een gebied repareerde, hier
       ongerepareerd — zie de kop van scripts/rapport/collectief.mjs, die het
       zelf zegt en naar déze ingang verwijst.

       DE ONTHOUDING BLIJFT DUS STAAN, MAAR KOST NIETS. Opgeven van de verboden
       aansluitgegevens zou deze reis op niveau 2 brengen en niet op niveau 3; de
       offertevoorbereiding blijft er even onbereikbaar. `keurOnthouding()` meet
       dat elke ronde na, en weerlegt zij de grond, dan wordt de poort rood. */
    geen_niveau2_grond:
      'een portefeuille heeft niet één aansluiting, en §11 en §29 verbieden om er een op te geven: '
      + 'dat is de kunstmatige verplichting waarom het straatadres van deze ingang op 5 december 2026 '
      + 'is weggehaald. De aanleverroute kent `aansluiting` en `transportvermogen_kw` wél als sleutel, '
      + 'en GEMETEN OP 7 DECEMBER 2026 zou opgeven ervan deze ingang nog steeds geen niveau 3 '
      + 'brengen: met alle 17 §8-gegevens aangeleverd en de gemeten modulestanden van een '
      + 'portefeuillerapportage erbij komt `stand()` uit op niveau 2, en niveau 3 mist dan nog '
      + '`dakconstructie`. Die vereiste is bij deze entiteit onvervulbaar — haar enige vervuller is '
      + 'de dakmodule, en die draagt `nietBijEntiteit: [gebied, portefeuille]`. Een portefeuillebrede '
      + 'vereistenset bestaat niet: scripts/rapport/niveaus.mjs noemt het woord portefeuille nul keer. '
      + 'Die bouwen zou nieuwe architectuur zijn en valt buiten deze opdracht. Wat deze ingang WEL '
      + 'aanlevert is de objectlijst, en die draagt de gegevens per object.',
    /* WAT DEZE INGANG AANLEVERT ALS DE RAPPORTAGE EROM VRAAGT. Zie
       `AANLEVERBAAR` en stap 6b. Het bestand is het voorbeeldbestand van de
       repository en draagt in zijn eigen kop dat de gegevens VERZONNEN zijn. */
    aanlevering: {
      bestand: 'data/voorbeeld/corporatiebezit-voorbeeld.csv',
      soort: 'text/csv',
      naam: 'objectlijst.csv',
      waarom: 'een rapportage over een portefeuille vraagt een objectlijst; die heeft alleen de eigenaar',
    },
  },
  '/energy-hubs': {
    vastgoedtype: 'bedrijventerrein',
    rol: 'parkmanager',
    locatie: { gemeente: 'Arnhem' },
    grond: 'vastgoedcontext_entiteit `gebied` in de classificatie, en `type=gebied` in de conversiematrix; '
      + 'h1 "Eén energiecentrale voor meerdere gebouwen"',
    kwalificatie: { collectief_onderzoeken: true },
    /* DE COLLECTIEVE AANSLUITING, en niet die van één pand. Een energy hub is
       volgens de pagina "één energiecentrale voor meerdere gebouwen"; het
       vermogen hieronder is dus de GEZAMENLIJKE piek en geen uitspraak over
       een individuele aansluiting (§11). Hij staat er omdat zonder
       niveau-2-gegevens de businesscase wordt geweigerd op "u hebt niets
       aangeleverd" — en dat is een weigering over het HARNAS en niet over de
       ingang. Met gegevens meet de reis de echte grens van deze ingang. */
    piek_kw: 900,
  },
});

/* DE GEGEVENS VAN NIVEAU 2, SYNTHETISCH, PER VASTGOEDTYPE GESCHAALD.
   De sleutels die `NIVEAUVEREISTEN[2]` en `[3]` ontsluiten. De GETALLEN zijn
   geschaald naar de omvang van het klanttype, zodat twaalf reizen geen twaalf
   keer hetzelfde bedrag opleveren — een harnas waarin elke ingang hetzelfde
   antwoord geeft, is niet van een harnas te onderscheiden dat niets meet.

   ─────── DE ZESDE SLEUTEL, EN WAAROM HIJ ER OP 5 DECEMBER 2026 BIJ KWAM ─────
   Hier stonden VIJF sleutels, dezelfde vijf die `demonstratie.mjs` aanlevert,
   met als grond dat zij niveau 2 en 3 ontsluiten. GEMETEN over de echte
   opstelling bleek dat niet waar: /klimaat-en-koeling kwam met die vijf uit op
   NIVEAU 1 en een geweigerde businesscase, terwijl /vibe-control met exact
   dezelfde vijf op niveau 3 uitkwam. Hetzelfde rapportagetype, hetzelfde
   aantal gegevens, een ander niveau.

   HET VERSCHIL ZAT NIET IN DE GEGEVENS MAAR IN DE KWALIFICATIE.
   `NIVEAUVEREISTEN[3]` eist `bestaande_opwek`, en `stand()` in
   scripts/rapport/niveaus.mjs laat die vereiste vervullen door het gegeven
   `bestaande_zonnepanelen` — óf door voorkennis uit de kwalificatie, want
   `heeft_zonnepanelen: false` vult hem op nul. De klanttypen van
   /vibe-control en /systeem-zonnepanelen dragen die vraag; die van
   /klimaat-en-koeling niet, want `INTENTIEVOORKEUR['ems-verkenning']` zet
   andere vragen vooraan en een bezoeker krijgt er maar vier.

   Niveau 3 hing dus aan de vraag of de vragenlijst van déze ingang toevallig
   naar zonnepanelen vroeg. Dat is geen eigenschap van de keten maar van het
   harnas, en het maakte de uitkomst van negen reizen een gelukstreffer. De
   zesde sleutel haalt die afhankelijkheid weg: `bestaande_zonnepanelen` is
   een §8-gegeven dat de aanvrager zelf kan opgeven (het staat ook in de
   vraaglijst die de niveauroute teruggeeft), en het wordt nu voor elke ingang
   aangeleverd in plaats van voor sommige. */
export function niveau2Voor(klant) {
  if (klant.piek_kw === null) return [];
  const piek = klant.piek_kw;

  /* ══════════ EEN COLLECTIEVE ENTITEIT HEEFT GEEN AANSLUITING — §11 ═════════
     GEMETEN OP 6 DECEMBER 2026, EN HET KOSTTE DE DUURSTE REIS VAN DE TWAALF.
     /energy-hubs bleef op niveau 1 met een geweigerde businesscase en een
     NIET_VAN_TOEPASSING op de offertevoorbereiding. De weigering noemde
     `deelnemers`, `gezamenlijke_piek_kw`, `collectief_transportvermogen_kw` en
     `collectieve_opwek_kwp`, en alle vier staan in `GEGEVENSSLEUTELS` — de
     route KENT ze dus; dit harnas leverde ze alleen niet aan.

     `bedrijventerrein` meet `isCollectief` op `true`, en `stand()` leidt een
     collectieve aanvraag langs `COLLECTIEVE_NIVEAUVEREISTEN`. De zes
     pandsleutels hieronder ontsluiten die vereisten niet, en dat is geen
     omissie in de route: `aansluiting: '3x63A'` en `transportvermogen_kw` zijn
     uitspraken over ÉÉN aansluiting, en een bedrijventerrein heeft die niet.
     Precies de kunstmatige verplichting die §11 verbiedt, en die de
     /vastgoedportefeuille-ingang hierboven al om dezelfde reden weigert.

     DAAROM VERVANGEN EN NIET AANVULLEN. De collectieve opgaven zijn dezelfde
     tien die `demonstratie.mjs` werkelijk verstuurt — dat is de reis die op 5
     december van niveau 1 naar niveau 3 met offerteoverdracht ging — maar de
     GETALLEN zijn hier geschaald naar de omvang van dit klanttype, want een
     harnas waarin elke ingang hetzelfde antwoord geeft meet niets. De
     keuzelijstwaarden komen uit `valideer()` en niet uit mijn hoofd: vijf
     weigeringen op rij hebben dat gisteren bewezen. */
  if (isCollectief(klant.vastgoedtype) === true) {
    const deelnemers = Math.max(2, Math.round(piek / 300));
    return [
      ['deelnemers', Array.from({ length: deelnemers }, (_, i) => ({
        naam: `Deelnemer ${i + 1} (synthetisch)`,
        soort: i % 2 === 0 ? 'logistiek' : 'productie',
        eigen_aansluiting: true,
        doet_mee: true,
      }))],
      ['gezamenlijk_verbruik_kwh', Math.round(piek * 4700)],
      ['gezamenlijke_piek_kw', piek],
      ['collectief_transportvermogen_kw', Math.round(piek * 0.83)],
      ['groepstransportovereenkomst', 'bestaat'],
      ['collectieve_zeggenschap', 'parkmanagement_met_mandaat'],
      /* NUL IS GEMETEN EN NIET LEEG, en dat onderscheid is nagemeten: beide
         velden komen met 0 door `valideer()` met `ok: true, leeg: false`. */
      ['collectieve_opwek_kwp', klant.kwalificatie?.heeft_zonnepanelen === true ? Math.round(piek * 0.3) : 0],
      ['collectieve_batterij_kwh', 0],
      ['collectieve_laadinfrastructuur', [
        { soort: 'ac', aantal: Math.max(2, Math.round(piek / 110)), vermogen_kw: 22, gedeeld_met: 'alle deelnemers' },
      ]],
      ['gezamenlijke_ems_sturing', 'niet_aanwezig'],
    ];
  }

  const jaar = Math.round(piek * 1600);
  /* De bestaande opwek volgt de kwalificatie van dit klanttype en spreekt hem
     niet tegen: wie in het formulier zegt dat er geen panelen liggen, levert
     hier nul kWp aan. Nul is een GEMETEN waarde en geen lege: `valideer()`
     geeft er `ok: true` op. */
  const opwek = klant.kwalificatie?.heeft_zonnepanelen === true ? Math.round(piek * 0.3) : 0;
  return [
    ['aansluiting', piek > 300 ? 'grootverbruik_tot_1750kVA' : piek > 200 ? '3x80A' : '3x63A'],
    ['transportvermogen_kw', Math.round(piek * 0.8)],
    ['jaarverbruik_kwh', jaar],
    ['energiefacturen', { naam: 'jaarnota.pdf', bytes: 210000 }],
    ['kwartierdata', { naam: 'kwartier.csv', bytes: 1800000, regels: 35040 }],
    ['bestaande_zonnepanelen', opwek],
  ];
}

/* De projectprijzen van dit harnas — identiek aan die van `demonstratie.mjs`,
   en om dezelfde reden: het prijsregister van Vibe Energy is niet vastgesteld,
   `projectregister()` vult alleen posten die op ONTBREEKT staan, en elke prijs
   hieronder is een projectprijs van deze meting. */
export const PROJECTPRIJZEN = Object.freeze({
  pv_investering_per_kwp: 620,
  onderhoud_pv_per_kwp_per_jaar: 9,
  verzekering_deel_van_investering_per_jaar: 0.004,
  elektriciteitstarief_afname_per_kwh: 0.19,
  teruglevertarief_per_kwh: 0.05,
  batterij_investering_per_kwh: 410,
  ems_investering_per_locatie: 8500,
  monitoring_per_locatie_per_jaar: 480,
});

/* ============================================================================
   DE NEGEN INGANGEN — UIT DE CLASSIFICATIE, GEKOPPELD AAN DE KLANTTYPEN
   ----------------------------------------------------------------------------
   DE LIJST KOMT UIT `data/seo/paginaclassificatie.json`, dezelfde bron die de
   §18-poort gebruikt. Komt er een oplossingspagina bij, dan STRANDT dit harnas
   met een reden in plaats van haar stil over te slaan — want een harnas dat
   negen ingangen belooft en er acht doorloopt, is erger dan geen harnas.
   ========================================================================== */
export function ingangen({ klanttypen = KLANTTYPEN } = {}) {
  const k = lees('data/seo/paginaclassificatie.json');
  const lijst = k.paginas
    .filter((p) => p.paginatype === 'oplossing')
    .map((p) => ({
      url: p.url,
      route: p.url.replace(/^\//, ''),
      bestand: `${p.url.replace(/^\//, '')}.html`,
      rapportagetype: p.rapportagetype ?? null,
      vastgoedcontext: p.vastgoedcontext ?? null,
      h1: p.h1 ?? null,
      doelgroep: p.doelgroep ?? null,
    }))
    .sort((a, b) => a.url.localeCompare(b.url));

  const zonder = lijst.filter((o) => !klanttypen[o.url]).map((o) => o.url);
  const over = Object.keys(klanttypen).filter((u) => !lijst.some((o) => o.url === u));
  if (zonder.length || over.length) {
    throw new Error(
      'de klanttypetabel van dit harnas loopt niet gelijk met de classificatie. '
      + `Zonder klanttype: ${zonder.join(', ') || 'geen'}. `
      + `Een klanttype voor een pagina die geen oplossing (meer) is: ${over.join(', ') || 'geen'}. `
      + 'Werk KLANTTYPEN bij MET een grond uit de pagina zelf; een reis zonder klanttype is geen reis.',
    );
  }
  return lijst.map((o) => ({ ...o, klant: klanttypen[o.url] }));
}

/* ============================================================================
   KEUR DE KLANTTYPETABEL TEGEN DE REGISTERS
   ----------------------------------------------------------------------------
   Het KIEZEN van een klanttype is een keuze; dat de keuze BESTAAT is een
   meting. Deze functie doet het tweede: elk vastgoedtype staat in
   `VASTGOEDTYPEN` en is in de aanvraagreis toegestaan, elke rol staat in
   `ROLLEN`, en elke kwalificatiesleutel is een bestaande vraag. Zonder deze
   keuring zou een tikfout in de tabel pas negen reizen later opvallen, als een
   HTTP 400 die op een netwerkfout lijkt.
   ========================================================================== */
export async function keurKlanttypen({ klanttypen = KLANTTYPEN } = {}) {
  const { VASTGOEDTYPEN, ROLLEN } = await import('../rapport/contracten.mjs');
  const { VRAGEN } = await import('../rapport/kwalificatie.mjs');
  const vraagsleutels = new Set((VRAGEN || []).map((v) => v.sleutel));
  const gebreken = [];
  for (const [url, k] of Object.entries(klanttypen)) {
    const t = VASTGOEDTYPEN[k.vastgoedtype];
    if (!t) gebreken.push(`${url}: vastgoedtype '${k.vastgoedtype}' staat niet in VASTGOEDTYPEN`);
    else if (t.in_aanvraagreis === false) {
      gebreken.push(`${url}: vastgoedtype '${k.vastgoedtype}' is in_aanvraagreis: false — een publieke reis kan hem niet kiezen`);
    }
    if (!ROLLEN[k.rol]) gebreken.push(`${url}: rol '${k.rol}' staat niet in ROLLEN`);
    if (!k.grond || k.grond.length < 25) gebreken.push(`${url}: het klanttype draagt geen grond uit de pagina`);
    for (const s of Object.keys(k.kwalificatie || {})) {
      if (!vraagsleutels.has(s)) gebreken.push(`${url}: kwalificatiesleutel '${s}' is geen bestaande vraag`);
    }
  }
  return { ok: gebreken.length === 0, gebreken, gekeurd: Object.keys(klanttypen).length };
}

/* ============================================================================
   HOUDT EEN VASTGELEGDE ONTHOUDING STAND ONDER METING? — 7 DECEMBER 2026
   ----------------------------------------------------------------------------
   HET GEBREK DAT HIER WERD GEREPAREERD ZAT IN DE POORT ZELF. `geen_niveau2_grond`
   is sinds 6 december de uitweg waarlangs een klanttype gegevens MAG weglaten
   zonder dat `moduleverschillen()` een gebrek meldt. Maar de poort keurde die
   uitweg op de AANWEZIGHEID VAN EEN TEKENREEKS: een veld dat bestaat, met een
   lengte. Dat is een sonde die niet onwaar kan worden — precies de vorm die in
   deze boom al twee keer een reparatie heeft tegengehouden. Elke tekst had het
   gedaan, en een onware tekst dus ook.

   EN ER STOND EEN ONWARE IN. De grond van /vastgoedportefeuille beweerde: *"er
   is geen portefeuillebrede vereistenset waarlangs een portefeuille niveau 2
   kan halen"*. GEMETEN met alle zeventien §8-gegevens aangeleverd en de
   modulestanden van de ECHTE portefeuillerapportage erbij: `hoogste_niveau` komt
   uit op 2. Niveau 2 is dus wél bereikbaar; wat onbereikbaar is, is niveau 3 —
   en om een andere reden dan de grond noemde. De poort kon dat niet zien.

   ──────────────────── WAT DEZE FUNCTIE METEN MOET ───────────────────────────
   Niet "is er een grond" maar: ZOU HET HELPEN. Zij levert alles aan wat de
   aanleverroute voor DEZE entiteit kent — ook de gegevens die het klanttype met
   grond weglaat — en kijkt of niveau 3 dan binnen bereik komt.

     houdt_stand: false  met die gegevens HAALT deze entiteit niveau 3. De
                         onthouding kost de ingang dus haar niveau en is geen
                         grond maar een gebrek: zij moet opnieuw worden gewogen.
     houdt_stand: true   zelfs MET die gegevens blijft niveau 3 buiten bereik.
                         De onthouding kost niets, en de reden dat de ingang
                         blijft staan ligt niet bij de aangeleverde gegevens.
     houdt_stand: null   NIET GEMETEN. Geen leesbaar vastgoedtype, geen gemeten
                         modulelijst, of de proefwaarden zijn niet te bouwen.
                         Nooit een stille terugval op true.

   DIT IS EEN MEETOPSTELLING EN GEEN REIS. De §11-gegevens die hier worden
   aangeleverd (`aansluiting`, `transportvermogen_kw`) gaan nergens naartoe: er
   wordt geen route aangeroepen, geen dossier geschreven en geen rapportage
   gemaakt. De vraag is contrafeitelijk — "wat zou er gebeuren als" — en juist
   daarom mag zij gesteld worden zonder §11 te schenden. Zou het antwoord JA
   zijn, dan is dat een bevinding over de ingang en niet een reden om die
   gegevens alsnog op te geven.

   DE MODULESTANDEN KOMEN UIT DE REIS EN NIET UIT EEN REGEL HIER. `MODULES` in
   scripts/rapport/modules.mjs draagt `nietBijEntiteit` en `alleenBijEntiteit`, en
   `stelSamen()` in engine.mjs past die drie filters toe. Wie dat hier naschrijft,
   meet zijn eigen kopie van die selectie en niet de productieroute — dezelfde
   klasse fout als een toets die een andere weg neemt dan de echte reis. Daarom
   neemt deze functie de GEMETEN modulelijst van de rapportage van déze reis als
   invoer, en weigert zij te meten als die er niet is.
   ========================================================================== */
export async function keurOnthouding({
  vastgoedtype = null, modules = null, kwalificatie = null, doelniveau = 3,
} = {}) {
  const niet = (waarom) => ({
    houdt_stand: null, waarom, vastgoedtype, collectief: null,
    hoogste_niveau: null, mist_op_doelniveau: null, aangeleverd: null, van: null, gebreken: [],
  });

  const { VASTGOEDTYPEN } = await import('../rapport/contracten.mjs');
  if (!vastgoedtype || !Object.hasOwn(VASTGOEDTYPEN, vastgoedtype)) {
    return niet(`NIET GEMETEN: '${vastgoedtype}' staat niet in VASTGOEDTYPEN, dus is er geen `
      + 'gegevensset en geen vereistenset om langs te meten');
  }
  if (!Array.isArray(modules) || modules.length === 0) {
    return niet('NIET GEMETEN: er is geen gemeten modulelijst van de rapportage van deze reis. '
      + 'Zonder die lijst zou deze functie de moduleselectie van engine.mjs moeten naschrijven, en '
      + 'dan meet zij haar eigen kopie in plaats van de productieroute');
  }

  const { gegevensVoor, valideer, stand, VORM } = await import('../rapport/niveaus.mjs');
  const collectief = isCollectief(vastgoedtype);
  const set = gegevensVoor(collectief);

  /* DE PROEFWAARDE KOMT UIT DE POST ZELF — geen tabel met waarden in dit
     bestand. Een keuzelijstwaarde uit `keuzes`, een getal uit `bandbreedte`, een
     formaat uit `formaten`. Zo kan er geen tweede lijst ontstaan die uiteenloopt
     met de gegevensposten, en verplaatst een nieuwe post zich mee. */
  const proefwaarde = (g) => {
    if (g.vorm === VORM.GETAL) {
      const [onder, boven] = g.bandbreedte || [];
      const midden = Math.round((Number(onder) + Number(boven)) / 2);
      if (Number.isFinite(midden) && midden > 0) return midden;
      return Number.isFinite(Number(boven)) && Number(boven) > 0 ? Number(boven) : 1;
    }
    /* NEE EN NIET JA. Een ja/nee-post vervult zijn vereiste door GEANTWOORD te
       zijn; `false` is daar een gemeten waarde en geen lege — dat is in
       `valideer()` nagemeten. `true` zou hier bovendien een bewering over een
       installatie zijn die niemand heeft gemeten. */
    if (g.vorm === VORM.JA_NEE) return false;
    if (g.vorm === VORM.KEUZE) return (g.keuzes || [])[0] ?? null;
    /* EEN LEGE LIJST IS EEN ANTWOORD. `valideer()` geeft er `ok: true` op zonder
       `leeg`, dus vervult zij haar vereiste — en zij verzint geen deelnemer, geen
       voertuig en geen installatie die niet bestaat. */
    if (g.vorm === VORM.LIJST) return [];
    if (g.vorm === VORM.BESTAND) {
      const uit = { naam: `proef.${(g.formaten || [])[0] ?? 'pdf'}`, bytes: 1024 };
      if (Array.isArray(g.verwacht_regels) && g.verwacht_regels.length) {
        [uit.regels] = g.verwacht_regels;
      }
      return uit;
    }
    return null;
  };

  const aangeleverd = {};
  const gebreken = [];
  for (const g of set) {
    const w = proefwaarde(g);
    const v = valideer(g.sleutel, w);
    /* EEN PROEFWAARDE DIE DE ROUTE WEIGERT, OF DIE ALS LEEG LEEST, VERVULT
       NIETS — en dan zou deze functie `houdt_stand: true` melden om de verkeerde
       reden: niet omdat niveau 3 onbereikbaar is, maar omdat haar eigen invoer
       niet aankwam. Dat is een gebrek van dit instrument en het hoort luid te
       zijn, niet stil. */
    if (!v.ok) { gebreken.push(`${g.sleutel}: de route weigert de proefwaarde — ${v.waarom}`); continue; }
    if (v.leeg) { gebreken.push(`${g.sleutel}: de proefwaarde leest als LEEG en vervult dus niets`); continue; }
    aangeleverd[g.sleutel] = w;
  }
  if (gebreken.length) {
    return {
      ...niet(`NIET GEMETEN: ${gebreken.length} van de ${set.length} gegevensposten levert geen `
        + 'geldige proefwaarde op; dan zegt de uitkomst niets over het niveau'),
      gebreken,
    };
  }

  const s = stand({ aangeleverd, rapport: { vastgoedtype, modules }, kwalificatie, doelniveau });
  const doel = (s.haalbaar || []).find((h) => h.niveau === Number(doelniveau)) || null;
  const haalt = Number(s.hoogste_niveau) >= Number(doelniveau);
  return {
    houdt_stand: !haalt,
    vastgoedtype,
    collectief,
    aangeleverd: Object.keys(aangeleverd).length,
    van: set.length,
    hoogste_niveau: s.hoogste_niveau ?? null,
    mist_op_doelniveau: doel?.mist ?? null,
    gebreken: [],
    waarom: haalt
      ? `met alle ${set.length} gegevens die de aanleverroute voor entiteit `
        + `'${collectief === true ? 'collectief' : vastgoedtype}' kent, en met de gemeten modulestanden `
        + `van deze reis, komt dit dossier op niveau ${s.hoogste_niveau} — niveau ${doelniveau} IS dus `
        + 'bereikbaar. De onthouding kost deze ingang haar niveau en is daarmee geen grond maar een gebrek.'
      : `ook MET alle ${set.length} gegevens die de aanleverroute kent, en met de gemeten modulestanden `
        + `van deze reis, blijft dit dossier op niveau ${s.hoogste_niveau}. Voor niveau ${doelniveau} `
        + `ontbreekt dan nog: ${(doel?.mist || []).join(', ') || '(niets — zie hoogste_niveau)'}. `
        + 'Dat is geen gegeven dat de aanvrager kan aanleveren, dus kost de onthouding niets.',
  };
}

/* ============================================================================
   DE VEREISTENNAAD — ÉÉN VRAAG, IN DRIE RICHTINGEN GEMETEN
   ----------------------------------------------------------------------------
   HET GEMETEN DEFECT, 6 december 2026. De collectieve vereistentabel noemt
   GROEPEN (`deelnemersopgave`, `collectieve_piek`, …) en de schrijfroutes nemen
   VELDEN aan (`deelnemers`, `gezamenlijke_piek_kw`, …). Gemeten over beide
   lijsten: geen enkele groepnaam is ook een aanleversleutel. Wie de
   vereistentabel las om te weten wat hij moest aanleveren, kreeg zes
   weigeringen op rij — en het antwoord noemde alleen dat de naam onbekend was.

   EN HET KOSTTE DE DEMONSTRATIE HAAR LAATSTE TWEE STAPPEN. Dezelfde reis droeg
   twee LIJSTvelden met namen die in geen veldvorm staan (`aansluiting` bij een
   deelnemer, `locatie`/`punten` bij de laadinfrastructuur). Gemeten vóór de
   reparatie: 8 van de 10 opgaven aangenomen, dossier op niveau 1, HTTP 409 bij
   de businesscase, reis tot stap 7. Na de reparatie: 10 van de 10, niveau 3,
   offerteoverdracht gereed.

   ───────────────────── DRIE EIGENSCHAPPEN, GEEN ENKEL AANTAL ────────────────
   1. GEEN VEREISTE ZONDER VERVULLER. Een vereiste die geen enkel gegeven kan
      vervullen, is onbereikbaar — de vorm waarmee `dakconstructie` niveau 3
      blokkeerde.
   2. GEEN GROEPNAAM ZONDER WEGWIJZER. Elke naam uit de vereistentabel die de
      route NIET als sleutel kent, moet een wegwijzer opleveren die uitsluitend
      sleutels noemt die de route WEL kent. Daarmee meet deze poort de naad en
      niet het bestaan van twee lijsten: zodra een groepnaam ooit zelf een
      sleutel wordt, valt hij door de eerste helft van de vraag en niet door de
      tweede.
   3. GEEN OPGAVE DIE DE ROUTE WEIGERT. Elke rij die `demonstratie.mjs`
      werkelijk verstuurt, gaat hier langs dezelfde `valideer()` als de route.
      De rijen komen UIT dat bestand en staan hier niet in kopie.

   DE AANTALLEN WORDEN AFGEDRUKT EN NIET GETOETST. Veertien keer heeft in deze
   boom een vastgepind getal de reparatie tegengehouden die het moest bewaken.
   `gemeten` draagt de getallen voor de lezer; `gebreken` draagt de uitspraak.
   ========================================================================== */
export async function keurVereistennaad() {
  const { GEGEVENSSLEUTELS } = await import('../../api/rapport/niveaus.js');
  const { valideer } = await import('../rapport/niveaus.mjs');
  const {
    COLLECTIEVE_VEREISTEN, sleutelsVoorVereiste, vereistenZonderVervuller, vereistenaamAlsSleutel,
  } = await import('../rapport/collectief.mjs');
  /* DE RIJEN UIT DE DEMONSTRATIE ZELF. Een eigen kopie zou haar kopie meten. */
  const { KLANTEN } = await import('../demonstratie.mjs');

  const gebreken = [];

  /* 1 · geen vereiste zonder vervuller */
  for (const naam of vereistenZonderVervuller()) {
    gebreken.push(`vereiste '${naam}' heeft geen enkel gegeven dat haar vervult; zij is langs geen `
      + 'enkele opgave te halen');
  }

  /* 2 · geen groepnaam zonder wegwijzer, en de wegwijzer noemt bestaande sleutels */
  let groepenZonderSleutelnaam = 0;
  for (const naam of COLLECTIEVE_VEREISTEN) {
    if (GEGEVENSSLEUTELS.has(naam)) continue;
    groepenZonderSleutelnaam += 1;
    const wegwijzer = vereistenaamAlsSleutel(naam);
    if (!wegwijzer) {
      gebreken.push(`'${naam}' staat in de vereistentabel, is GEEN aanleversleutel, en levert geen `
        + 'wegwijzer op; de route weigert hem dan zonder te zeggen welk veld hem vervult');
      continue;
    }
    for (const s of wegwijzer.lever_in_plaats_daarvan) {
      if (!GEGEVENSSLEUTELS.has(s)) {
        gebreken.push(`de wegwijzer van '${naam}' verwijst naar '${s}', en dat is zelf geen sleutel `
          + 'die de schrijfroute aanneemt');
      }
    }
  }

  /* 3 · geen opgave in de demonstratie die de route weigert */
  let opgaven = 0;
  let geweigerd = 0;
  for (const klant of KLANTEN) {
    for (const [sleutel, waarde] of (klant.niveau2 || [])) {
      opgaven += 1;
      if (!GEGEVENSSLEUTELS.has(sleutel)) {
        geweigerd += 1;
        const wegwijzer = vereistenaamAlsSleutel(sleutel);
        gebreken.push(`de reis '${klant.sleutel}' levert '${sleutel}' aan, en de route kent die `
          + `sleutel niet${wegwijzer ? ` — lever ${wegwijzer.lever_in_plaats_daarvan.join(' of ')}` : ''}`);
        continue;
      }
      const v = valideer(sleutel, waarde);
      if (!v.ok) {
        geweigerd += 1;
        gebreken.push(`de reis '${klant.sleutel}' levert '${sleutel}' aan in een vorm die de `
          + `validatie weigert: ${v.waarom}`);
      } else if (v.leeg) {
        geweigerd += 1;
        gebreken.push(`de reis '${klant.sleutel}' levert '${sleutel}' LEEG aan; een leeg gegeven `
          + 'verandert niets en de route weigert hem');
      }
    }
  }

  return {
    ok: gebreken.length === 0,
    gebreken,
    gemeten: {
      vereisten: COLLECTIEVE_VEREISTEN.length,
      groepen_zonder_sleutelnaam: groepenZonderSleutelnaam,
      aanleversleutels: GEGEVENSSLEUTELS.size,
      opgaven_in_de_demonstratie: opgaven,
      opgaven_die_de_route_weigert: geweigerd,
      vereisten_met_hun_velden: Object.fromEntries(
        COLLECTIEVE_VEREISTEN.map((naam) => [naam, sleutelsVoorVereiste(naam) || []]),
      ),
    },
  };
}

/* ============================================================================
   DE CONVERSIEKNOPPEN UIT DE GESERVEERDE HTML
   ----------------------------------------------------------------------------
   Dezelfde afbakening als de browserreis: `a[data-conversie]`, in
   DOCUMENTORDE. De browser doet dat met `querySelectorAll`; hier gebeurt het
   met één reguliere expressie over de HTML die de opstelling teruggaf, en de
   uitkomst gaat daarna door `kiesConversieknop()` — precies dezelfde functie,
   zodat "de knop die een bezoeker volgt" één definitie houdt.
   ========================================================================== */
export function conversieknoppen(html) {
  const uit = [];
  for (const m of String(html).matchAll(/<a\s([^>]*\bdata-conversie=[^>]*)>/g)) {
    const attr = m[1];
    const pak = (naam) => {
      const t = new RegExp(`\\b${naam}="([^"]*)"`).exec(attr);
      return t ? t[1].replace(/&amp;/g, '&') : null;
    };
    uit.push({
      index: uit.length,
      href: pak('href'),
      type: pak('data-conversie'),
      origineel: pak('data-cta-origineel'),
      tekst: pak('data-cta-tekst-origineel'),
    });
  }
  return uit;
}

/* ============================================================================
   DE AFSPRAAKKNOPPEN — EN WAAROM `van=` HIER HET VERKEERDE VELD WAS
   ----------------------------------------------------------------------------
   DEZE MEETREGEL WAS AANTOONBAAR ONJUIST, en dat is op 5 december 2026
   gemeten in Calendly's eigen OpenAPI-schema (gedownload van
   developer.calendly.com/openapi/calendly-api.yaml, HTTP 200, 759.134 bytes).
   Het schema `InviteeTracking`, waarnaar het `Invitee`-object verwijst, draagt
   precies zes velden: utm_campaign, utm_source, utm_medium, utm_content,
   utm_term en salesforce_uuid. `van` staat er NIET bij.

   Deze functie las `van=` en zette daarop `draagt_herkomst: true`. Dat is
   tweemaal fout, en de tweede fout is de duurdere:

     VALS NEGATIEF  een knop met een utm_content die Calendly WEL terugmeldt,
                    werd als "zonder herkomst" gelezen. Na de reparatie van
                    deze ronde geldt dat voor alle veertig afspraakknoppen op
                    de site.
     VALS POSITIEF  een knop met `van=` werd als dragend gelezen, terwijl die
                    parameter in de boeking nooit aankomt. Een poort die groen
                    wordt op een parameter die de dienst weggooit, maakt elke
                    andere uitslag onbetrouwbaar.

   DE WAARHEID WOONT OP ÉÉN PLEK: `draagtHerkomst()` in
   scripts/seo/lib/boekingsherkomst.mjs, met de gemeten bron in zijn kop.
   Deze functie leent hem in plaats van een tweede regel te schrijven.

   DRIETALLIG, want `null` is hier een echte uitkomst: de href is wel absoluut
   en wel naar calendly, maar niet te lezen als URL. "Ik kon het niet lezen" is
   geen bewijs dat er geen herkomst op staat.
   ========================================================================== */
export function afspraakknoppen(html) {
  const uit = [];
  /* ══════════ EEN SONDE DIE NIET MEER KON AFGAAN ══════════════════════════
     Hier stond een patroon op de URL van de oude EXTERNE boeker. Sinds commit
     e8654306 de eigen planner op het plannerpad zette, staat die URL nergens
     meer in de HTML — gemeten: `grep -rl calendly --include='*.html' . | wc -l`
     geeft 0 — en dus vond deze lus NUL knoppen en meldde dit harnas stil dat
     er geen afspraakknoppen zijn. Een sonde die nul treffers heeft, keurt alles
     goed.

     Het patroon volgt nu `PLANNER_PAD` uit lib/boekingsherkomst.mjs, met
     dezelfde klassegrens als de pas daar: `class="ve-btn"` scheidt een
     afspraakKNOP van de contactverwijzing in de voetnavigatie. */
  const padInPatroon = PLANNER_PAD.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const AFSPRAAK = new RegExp(
    `<a\\s([^>]*?)href="(${padInPatroon}(?:[?#][^"]*)?)"([^>]*)>`, 'g',
  );
  for (const m of String(html).matchAll(AFSPRAAK)) {
    if (!/class="ve-btn[^"]*"/.test(m[1] + m[3])) continue;
    const href = m[2].replace(/&amp;/g, '&');
    const h = herkomstUit(href);
    uit.push({
      href,
      draagt_herkomst: h.draagt,
      bronpagina: h.bronpagina,
      campagne: h.campagne,
      rapportagetype: h.rapportagetype,
      /* DE REDEN HOORT ERBIJ. Een `false` zonder grond laat de lezer gokken of
         de parameter ontbreekt of de meting faalde. */
      grond: h.grond,
      /* Parameters die deze dienst aantoonbaar niet terugmeldt. Zij staan hier
         zodat een `van=` op zo'n link opvalt in plaats van stil goed te lijken. */
      vreemde_parameters: h.vreemde_parameters,
    });
  }
  return uit;
}

/* ============================================================================
   DE REISURL — UIT DE PAGINA, OF UIT DE CONVERSIEMATRIX
   ----------------------------------------------------------------------------
   Zie de kop. `herkomst_bron` is het veld dat het verschil vasthoudt:

     PAGINAKNOP              de bezoeker draagt de herkomst zelf mee
     CONVERSIEMATRIX_ZOUZIJN de pagina draagt haar niet; dit harnas gebruikt de
                             vastgelegde `zouZijn`-URL van het directiebesluit

   Een reis langs de tweede bron bewijst dat de KETEN werkt en NIET dat de
   attributie vanaf die pagina sluit. Dat onderscheid hoort in de uitvoer en
   niet in een voetnoot.
   ========================================================================== */
export function reisurl(ingang, html, matrix) {
  const knoppen = conversieknoppen(html);
  const keuze = kiesConversieknop(knoppen);
  const context = contextGebreken(knoppen, 'http://127.0.0.1');
  const afspraken = afspraakknoppen(html);

  if (keuze.ok && keuze.knop?.href) {
    return {
      herkomst_bron: 'PAGINAKNOP',
      url: keuze.knop.href,
      knop: keuze.knop,
      aantal_knoppen: keuze.aantal,
      waarom: keuze.waarom,
      contextgebreken: context.gebreken,
      afspraakknoppen: afspraken,
      uitzondering: null,
    };
  }

  /* ══════════ DE NEVENROUTE — DE TWEEDE BRON, EN ZIJ IS BETER DAN DE DERDE ══
     Toegevoegd op 5 december 2026 bij de samenvoeging. Twee pakketten liepen
     parallel: dit harnas las de pagina (`data-conversie`) en anders de
     `zouZijn` uit de conversiematrix. Het andere pakket gaf de vier
     Calendly-pagina's een NEVENROUTE — een tweede knop naar `/aanvraag` met de
     volledige context — en zette hun matrixstand van BEWUSTE_UITZONDERING naar
     NEVENROUTE_ONGEWIJZIGD. Die nieuwe stand draagt geen `zouZijn`, want er is
     geen hypothetische URL meer: de echte knop staat op de pagina.

     Gevolg bij het samenvoegen: vier van de negen ingangen hadden plotseling
     geen reis. Beide kanten waren juist; wat ontbrak was deze derde bron.

     WAAROM `data-conversie-neven` EN NIET `data-conversie`. Die twee namen zijn
     met opzet verschillend. `data-conversie` betekent "dit is de primaire
     aangesloten knop", en `integreer-conversie.mjs` herkent daarmee zijn eigen
     werk; een nevenroute zou dan als primaire aansluiting lezen en de pas zou
     de Calendly-knop alsnog gaan vervangen. De naam scheidt de twee gevallen.

     DEZE BRON IS BETER DAN DE MATRIX en slechter dan de primaire knop. Hij is
     een ECHTE knop op de pagina, dus de reis bestaat werkelijk — maar hij is
     niet de knop die een bezoeker als eerste ziet. Dat onderscheid staat in
     `herkomst_bron` en komt in de uitvoer terecht. */
  const neven = [...html.matchAll(/<a\s+[^>]*href="([^"]*\/aanvraag[^"]*)"[^>]*data-conversie-neven="([^"]*)"[^>]*>/g)]
    .map((m) => ({ href: m[1].replace(/&amp;/g, '&'), type: m[2] }));
  if (neven.length) {
    const eerste = neven[0];
    return {
      herkomst_bron: 'PAGINAKNOP_NEVENROUTE',
      url: eerste.href,
      knop: { href: eerste.href, rapportagetype: eerste.type },
      aantal_knoppen: neven.length,
      waarom: `${keuze.waarom}. Deze pagina draagt een NEVENROUTE: een tweede knop naar /aanvraag `
        + `met rapportagetype ${eerste.type}, naast een primaire knop die een afspraak boekt. De `
        + 'reis bestaat dus werkelijk en wordt langs die nevenroute gelopen; de primaire knop is '
        + 'onaangeroerd en welke van de twee primair hoort te zijn, is een commercieel besluit.',
      contextgebreken: context.gebreken,
      afspraakknoppen: afspraken,
      uitzondering: null,
    };
  }

  const rij = (matrix?.paginas || []).find((p) => p.url === ingang.url) || null;
  if (rij?.uitkomst === 'BEWUSTE_UITZONDERING' && rij.zouZijn) {
    return {
      herkomst_bron: 'CONVERSIEMATRIX_ZOUZIJN',
      url: rij.zouZijn,
      knop: null,
      aantal_knoppen: 0,
      waarom: `${keuze.waarom}. De conversiematrix houdt voor deze pagina de vastgelegde `
        + `zouZijn-URL bij; die wordt gevolgd. Reden van de uitzondering: ${rij.waarom}`,
      contextgebreken: [],
      afspraakknoppen: afspraken,
      uitzondering: rij.waarom,
    };
  }

  return {
    herkomst_bron: null,
    url: null,
    knop: null,
    aantal_knoppen: knoppen.length,
    waarom: `${keuze.waarom}. En de conversiematrix draagt voor ${ingang.url} geen vastgelegde `
      + 'zouZijn-URL, dus er is geen reis om te doorlopen.',
    contextgebreken: context.gebreken,
    afspraakknoppen: afspraken,
    uitzondering: null,
  };
}

/* ============================================================================
   DE DRIE INGANGEN VAN §13 — BESTAAN ZIJ, EN ZIJN ZIJ EEN INGANG?
   ----------------------------------------------------------------------------
   'Klimaat', 'Solar carports' en 'Vastgoedportefeuilles' staan in §29 tussen
   de negen commerciële ingangen, en §13 zegt dat het gebruikersreizenrapport
   voor precies deze drie GEEN zelfstandige ingang vond. Of zij er een hebben,
   is een meting en geen aanname — en het antwoord mag ook "nee" zijn.

   WAT ER EERST WERD GEMETEN, EN WAAROM DAT TE WEINIG WAS. Deze functie keek
   alleen of er een pagina van het type `oplossing` bestond met het woord in
   haar pad, titel, h1 of primaire intentie. Dat is de helft van de eis: §13
   vraagt een ingang MET EEN EIGEN CONTEXTSPECIFIEKE CONVERSIEFLOW. Een pagina
   zonder aangesloten knop is een artikel en geen ingang, en een poort die die
   twee als hetzelfde leest, meet niets — dat staat met zoveel woorden in de
   opdracht.

   DE EIGENSCHAP, NIET DE WAARDE. Er staat hier met opzet GEEN verwacht
   rapportagetype per naam en GEEN verwacht pad. Gemeten wordt:

     · is er een pagina van het type `oplossing` die dit onderwerp in haar
       eigen velden draagt (pad, titel, h1, primaire intentie — nooit de body,
       want `klimaatinstallaties` staat in de body van elf pagina's en dat
       maakt van geen van die elf een klimaatingang);
     · draagt die pagina een knop die naar de aanvraagreis wijst MET de
       herkomst van de pagina (`van=`) EN een rapportagetype;
     · en als de pagina een vastgoedcontext heeft, draagt die knop hem mee.

   Welk rapportagetype dat is, is informatie en geen eis. Wordt het morgen een
   ander type dat de reis beter bedient, dan hoort deze poort daar niet rood
   van te worden.

   DRIETALLIG. `eigen_ingang` is true, false of NULL, en null betekent NIET
   GEMETEN: de classificatie was niet te lezen. "Ik kon het register niet
   lezen" is geen bewijs dat de ingang er niet is.
   ========================================================================== */
export const OVERIGE_REIZEN = Object.freeze([
  { naam: 'Klimaat', woorden: ['klimaat', 'koeling', 'koellast'] },
  { naam: 'Solar carports', woorden: ['carport', 'zonnecarport'] },
  { naam: 'Vastgoedportefeuilles', woorden: ['portefeuille', 'vastgoedportefeuille'] },
]);

/** Draagt deze geclassificeerde pagina een contextspecifieke conversieweg? */
export function conversiewegVan(pagina) {
  const knoppen = (pagina?.cta_actueel || [])
    .map((c) => ({ tekst: c.tekst || '', href: String(c.href || '').replace(/&amp;/g, '&') }))
    .filter((c) => c.href.includes('/aanvraag'));
  const gebreken = [];
  const met = knoppen.filter((c) => {
    const p = new URLSearchParams(c.href.split('?')[1] || '');
    const mist = [];
    if (!String(p.get('van') || '').trim()) mist.push('van');
    if (!String(p.get('rapportagetype') || '').trim()) mist.push('rapportagetype');
    if (pagina.vastgoedcontext && !String(p.get('type') || '').trim()) mist.push('type');
    if (mist.length) gebreken.push(`${c.href.slice(0, 80)} mist ${mist.join(', ')}`);
    return mist.length === 0;
  });
  return {
    aantal_aanvraagknoppen: knoppen.length,
    contextspecifiek: met.length > 0,
    rapportagetypen: [...new Set(met.map((c) => new URLSearchParams(c.href.split('?')[1] || '').get('rapportagetype')))],
    gebreken,
  };
}

export function meetOverigeReizen({ namen = OVERIGE_REIZEN, klassbestand = 'data/seo/paginaclassificatie.json', routebestand = 'data/seo/routes.json' } = {}) {
  let klass = null;
  let routelijst = [];
  let onleesbaar = null;
  try {
    klass = lees(klassbestand);
    const routes = lees(routebestand);
    routelijst = (Array.isArray(routes) ? routes : routes.routes || [])
      .map((r) => String(typeof r === 'string' ? r : (r.pad || r.url || r.route || '')).toLowerCase());
  } catch (e) {
    onleesbaar = e.message;
  }

  return namen.map(({ naam, woorden }) => {
    if (!klass) {
      return {
        naam,
        woorden,
        /* NULL EN NIET FALSE. Zie de kop. */
        eigen_ingang: null,
        routes_met_dit_woord: null,
        paginas_met_dit_woord: null,
        oplossingspaginas: [],
        ingangen: [],
        andere_paginatypen: [],
        rapportagetypen: [],
        bewijs: `NIET GEMETEN: de registers waren niet te lezen (${onleesbaar})`,
      };
    }
    const inRoute = routelijst.filter((p) => woorden.some((w) => p.includes(w)));
    const treffers = klass.paginas.filter((p) => {
      const veld = `${p.url} ${p.titel || ''} ${p.h1 || ''} ${p.intentie_primair || ''}`.toLowerCase();
      return woorden.some((w) => veld.includes(w));
    });
    const oplossingen = treffers.filter((p) => p.paginatype === 'oplossing');
    const beoordeeld = oplossingen.map((p) => ({
      url: p.url,
      rapportagetype: p.rapportagetype ?? null,
      vastgoedcontext: p.vastgoedcontext ?? null,
      indexeerbaar: p.indexeerbaar === true,
      ...conversiewegVan(p),
    }));
    const ingangen = beoordeeld.filter((p) => p.contextspecifiek && p.indexeerbaar);
    return {
      naam,
      woorden,
      /* DE EIS VAN §13 IN ÉÉN VELD: een eigen, indexeerbare oplossingspagina
         met een contextspecifieke conversieweg. */
      eigen_ingang: ingangen.length > 0,
      routes_met_dit_woord: inRoute.length,
      paginas_met_dit_woord: treffers.length,
      oplossingspaginas: oplossingen.map((p) => p.url),
      ingangen,
      andere_paginatypen: [...new Set(treffers.filter((p) => p.paginatype !== 'oplossing').map((p) => `${p.url} (${p.paginatype})`))].slice(0, 6),
      rapportagetypen: [...new Set(ingangen.flatMap((p) => p.rapportagetypen).filter(Boolean))],
      bewijs: `gemeten over ${routelijst.length} routes in ${routebestand} en `
        + `${klass.paginas.length} pagina's in ${klassbestand}, op pad, titel, h1 en primaire `
        + 'intentie, en per oplossingspagina op de parameters van haar aanvraagknop',
    };
  });
}

/* ============================================================================
   DE DEKKING DIE DIT HARNAS HEEFT GEMETEN
   ----------------------------------------------------------------------------
   `leesDekking()` is de lezer die de §18-poort gebruikt. Zij geeft een Map op
   RAPPORTAGETYPE, want dat is de sleutel waarop §18 haar dekkingsvraag stelt.

   TWEE INGANGEN KUNNEN HETZELFDE TYPE DRAGEN (/microgrids en /vibe-control
   dragen beide `ems-verkenning`; /laadplein en /systeem-laadpalen beide
   `laadpleinanalyse`). Dan wint de VERSTE doorloop, dezelfde regel die
   `demonstratiedekking()` gebruikt — en de andere ingang blijft in `ingangen`
   staan, zodat de uitvoer kan laten zien wie er heeft gelopen.

   DE LEDGER KAN VEROUDEREN, en dat wordt GEMETEN en niet gehoopt: elke rij
   draagt de ingang-URL en het rapportagetype van het moment van meten. Wijkt
   het rapportagetype van de classificatie daar nu van af, dan is de rij
   VEROUDERD en telt zij niet mee. Een ledger die stil dekking belooft voor een
   pagina die inmiddels een ander product draagt, is erger dan geen ledger.
   ========================================================================== */
export function leesDekking({ bestand = DEKKINGSBESTAND, wortel = WORTEL } = {}) {
  const uit = new Map();
  /* PER INGANG ÉN PER TYPE, en dat is geen dubbeling. §18 stelt haar vraag per
     PAGINA; twee pagina's kunnen hetzelfde type dragen. Een lezer die alleen
     per type teruggeeft, antwoordt /systeem-laadpalen met de reis van
     /laadplein — hetzelfde product, maar een andere ingang en een ander adres.
     Met beide kaarten krijgt elke pagina haar EIGEN reis als die er is, en
     anders de verste reis op haar type. */
  const perIngang = new Map();
  const vervallen = [];
  const leeg = {
    aanwezig: false, bestand: null, gemeten_op: null, dekking: uit, perIngang, vervallen,
  };
  if (!bestand) return leeg;
  const pad = resolve(wortel, bestand);
  if (!existsSync(pad)) return { ...leeg, bestand: pad };

  let doc;
  try { doc = JSON.parse(readFileSync(pad, 'utf8')); } catch (e) {
    return { ...leeg, bestand: pad, onleesbaar: e.message };
  }

  /* De classificatie van NU, als ijkpunt tegen een verouderde rij. */
  let huidig = new Map();
  try {
    const k = JSON.parse(readFileSync(resolve(wortel, 'data/seo/paginaclassificatie.json'), 'utf8'));
    huidig = new Map(k.paginas.filter((p) => p.paginatype === 'oplossing').map((p) => [p.url, p.rapportagetype ?? null]));
  } catch { /* zonder ijkpunt wordt er niets afgekeurd, en dat staat in de uitkomst */ }

  for (const rij of (doc.ingangen || [])) {
    if (!rij?.rapportagetype) continue;
    if (huidig.size && huidig.has(rij.url) && huidig.get(rij.url) !== rij.rapportagetype) {
      vervallen.push({
        url: rij.url, gemeten_als: rij.rapportagetype, nu: huidig.get(rij.url),
        waarom: 'de classificatie draagt voor deze ingang een ander rapportagetype dan toen de reis '
          + 'werd gelopen; de gemeten uitkomst zegt dus niets over het product dat de pagina nu belooft',
      });
      continue;
    }
    const stand = {
      bron: 'HARNAS',
      ingang: rij.url,
      uitkomst: rij.uitkomst,
      volledig: rij.uitkomst === 'KETEN_VOLLEDIG_DOORLOPEN',
      businesscase: rij.businesscase === true,
      offerte: rij.offerte === true,
      niveau: rij.niveau ?? null,
      herkomst_bron: rij.herkomst_bron ?? null,
      waarom_niet_verder: rij.waarom_niet_verder ?? null,
      gemeten_op: doc.gemeten_op ?? null,
    };
    perIngang.set(rij.url, stand);
    const bestaand = uit.get(rij.rapportagetype);
    if (bestaand && bestaand.uitkomst === 'KETEN_VOLLEDIG_DOORLOPEN') continue;
    uit.set(rij.rapportagetype, stand);
  }
  return {
    aanwezig: true,
    bestand: pad,
    gemeten_op: doc.gemeten_op ?? null,
    dekking: uit,
    perIngang,
    vervallen,
  };
}

/* ============================================================================
   DE OPSTELLING
   ========================================================================== */
function omgeving(opslag) {
  return {
    ...process.env,
    RAPPORT_OPSLAG: opslag,
    MAIL_MODUS: 'test',
    CRM_MODUS: 'test',
    /* Negen reizen vanaf één IP met negen e-mailadressen: de standaardgrenzen
       zijn voor een bezoeker gemaakt en niet voor een harnas. */
    RAPPORT_MAX_PER_IP: '400',
    RAPPORT_MAX_PER_EMAIL: '40',
    RAPPORT_MAX_ADRES_PER_IP: '400',
  };
}

async function wachtTotLuistert(basis, ms = 30000) {
  const eind = Date.now() + ms;
  while (Date.now() < eind) {
    try {
      const a = await fetch(`${basis}/`, { signal: AbortSignal.timeout(2000) });
      if (a.status) return true;
    } catch { /* nog niet */ }
    await new Promise((k) => { setTimeout(k, 200); });
  }
  return false;
}

const AFGEROND = new Set(['GEREED', 'ONVOLDOENDE_DATA', 'MISLUKT']);

function maakHaal(basis) {
  return async function haal(pad, opties = {}) {
    try {
      const a = await fetch(`${basis}${pad}`, { signal: AbortSignal.timeout(60000), ...opties });
      const tekst = await a.text();
      let json = null;
      try { json = JSON.parse(tekst); } catch { /* geen json */ }
      return { status: a.status, json, tekst, bytes: Buffer.byteLength(tekst) };
    } catch (e) {
      return { status: 0, json: null, tekst: '', bytes: 0, fout: e.message };
    }
  };
}

/* ============================================================================
   DE REIS VAN ÉÉN INGANG
   ========================================================================== */
export async function doorloopIngang(ingang, ctx) {
  const { haal, beheerkop, matrix, meld, intenties } = ctx;
  const stappen = [];
  /* BEVINDINGEN ZIJN GEEN DEFECTEN EN GEEN NIETS. Een gemeten feit dat de reis
     niet tegenhoudt en ook niet is opgelost — een Calendly-knop zonder
     herkomstparameter, een rapportagetype dat de intentielaag niet kent —
     hoort in de uitvoer en niet in een commentaar. */
  const bevindingen = [];
  /* De modulestanden van de rapportage van DEZE reis. Zij staan hier en niet
     alleen in de stap, omdat de ronde ze na afloop over de negen reizen
     vergelijkt — zie `moduleverschillen()`. */
  let modulestanden = [];
  const stap = (sleutel, uitkomst, bewijs, extra = {}) => {
    /* EEN STAP DIE NIET IN `STAPPEN` STAAT, IS GEEN STAP. Zonder deze grendel
       zou een tikfout in een sleutel stil in de uitvoer en in de ledger landen
       zonder dat enige tabel hem kent — en dan belooft dit harnas twaalf
       stappen en legt het er elf vast. Hetzelfde voor een uitkomst buiten de
       vier: `STAPUITKOMST` bestaat juist om een weigering van een storing te
       onderscheiden, en een vijfde waarde zou aan beide kanten wegvallen. */
    if (!STAPSLEUTELS.has(sleutel)) {
      throw new Error(`stap '${sleutel}' staat niet in STAPPEN; voeg hem daar toe met een beschrijving`);
    }
    if (!Object.values(STAPUITKOMST).includes(uitkomst)) {
      throw new Error(`stap '${sleutel}' kreeg uitkomst '${uitkomst}', en die staat niet in STAPUITKOMST`);
    }
    const nr = stappen.length + 1;
    const rij = { nr, sleutel, uitkomst, bewijs, ...extra };
    stappen.push(rij);
    meld(`    ${String(nr).padStart(2)} ${sleutel.padEnd(28)} ${uitkomst}`);
    meld(`       ${bewijs}`);
    return rij;
  };
  const klaar = (uitkomst, extra = {}) => ({
    url: ingang.url,
    rapportagetype: ingang.rapportagetype,
    klanttype: `${ingang.klant.vastgoedtype}/${ingang.klant.rol}`,
    /* HET TYPE OOK APART, en niet alleen in de samengestelde naam hierboven.
       `keurOnthouding()` heeft het los nodig, en een poort die een typenaam uit
       een samengestelde tekenreeks moet terugsplitsen, leest bij de eerste rol
       met een schuine streep erin iets anders. */
    vastgoedtype: ingang.klant.vastgoedtype,
    klanttype_grond: ingang.klant.grond,
    /* DE VASTGELEGDE ONTHOUDING GAAT MEE NAAR DE POORT, zodat
       `moduleverschillen()` het verschil kan zien tussen "dit harnas is
       vergeten de gegevens aan te leveren" en "dit klanttype geeft ze met
       grond niet op". Geen veld betekent geen grond, en dan is een niveau dat
       blijft hangen gewoon een gebrek. */
    geen_niveau2_grond: ingang.klant.geen_niveau2_grond ?? null,
    stappen,
    bevindingen,
    modules: modulestanden,
    uitkomst,
    ...extra,
  });

  /* 1 · DE LANDINGSPAGINA, uit de draaiende opstelling en niet van schijf. */
  const pagina = await haal(ingang.url);
  if (pagina.status !== 200) {
    stap('landingspagina', STAPUITKOMST.MISLUKT,
      `${ingang.url} gaf HTTP ${pagina.status}${pagina.fout ? ` (${pagina.fout})` : ''}`);
    return klaar('GESTRAND', { gestrand: `de landingspagina gaf HTTP ${pagina.status}` });
  }
  stap('landingspagina', STAPUITKOMST.GEHAALD,
    `${ingang.url} → HTTP 200, ${pagina.bytes} bytes, rapportagetype ${ingang.rapportagetype}`);

  /* 2 · DE CONTEXTSPECIFIEKE CTA. */
  const reis = reisurl(ingang, pagina.tekst, matrix);
  if (!reis.url) {
    stap('contextspecifieke_cta', STAPUITKOMST.MISLUKT, reis.waarom, { herkomst_bron: null });
    return klaar('GESTRAND', { gestrand: 'er is geen reis vanaf deze ingang', waarom_niet_verder: reis.waarom });
  }
  /* `=== false` EN NIET `!a.draagt_herkomst`. Het veld is drietallig sinds de
     meetregel uit lib/boekingsherkomst.mjs komt; met `!` zou `null` — niet te
     lezen — als "zonder herkomst" worden geteld, en dat is een gat melden waar
     een onbekende staat. */
  const afspraakZonderHerkomst = reis.afspraakknoppen.filter((a) => a.draagt_herkomst === false).length;
  if (reis.herkomst_bron !== 'PAGINAKNOP') {
    bevindingen.push({
      soort: 'HERKOMST_NIET_DOOR_DE_PAGINA',
      wat: `de ${reis.afspraakknoppen.length} afspraakknop(pen) van ${ingang.url} dragen `
        + `${afspraakZonderHerkomst === reis.afspraakknoppen.length ? 'geen van alle' : `${afspraakZonderHerkomst} keer geen`} `
        + 'herkomstparameter; de omzet uit deze ingang is langs die knop niet aan de pagina toe te '
        + 'rekenen. Dit harnas volgt de vastgelegde zouZijn-URL van de conversiematrix en zet de '
        + 'herkomst dus ZELF — de reis bewijst dat de keten werkt en niet dat de attributie sluit.',
      waarom_blijft_het_zo: reis.uitzondering,
    });
  }
  stap('contextspecifieke_cta',
    reis.herkomst_bron === 'PAGINAKNOP' ? STAPUITKOMST.GEHAALD : STAPUITKOMST.GEWEIGERD_MET_REDEN,
    `${reis.herkomst_bron} → ${reis.url.slice(0, 120)}`
    + (reis.contextgebreken.length ? ` · ${reis.contextgebreken.length} knop(pen) missen context` : '')
    + (reis.afspraakknoppen.length
      ? ` · ${reis.afspraakknoppen.length} afspraakknop(pen), waarvan ${afspraakZonderHerkomst} ZONDER herkomstparameter`
      : ''),
    {
      herkomst_bron: reis.herkomst_bron,
      waarom: reis.waarom,
      uitzondering: reis.uitzondering,
      afspraakknoppen_zonder_herkomst: afspraakZonderHerkomst,
    });

  /* 3 · DE AANVRAAGREIS waar die knop naartoe wijst. */
  const reisPad = reis.url.startsWith('/') ? reis.url : `/${reis.url}`;
  const formulier = await haal(reisPad);
  const params = new URL(reisPad, 'http://127.0.0.1').searchParams;
  if (formulier.status !== 200) {
    stap('aanvraagreis', STAPUITKOMST.MISLUKT, `${reisPad} gaf HTTP ${formulier.status}`);
    return klaar('GESTRAND', { gestrand: `de aanvraagreis gaf HTTP ${formulier.status}` });
  }
  stap('aanvraagreis', STAPUITKOMST.GEHAALD,
    `${reisPad.split('?')[0]} → HTTP 200, ${formulier.bytes} bytes; de URL draagt `
    + `${[...params.keys()].join(', ')}`);

  /* 4 · ADRES OF GEBIED. */
  const klant = ingang.klant;
  let locatie = { ...klant.locatie };
  if (klant.locatie.straat) {
    const a = await haal('/api/public/site/adres', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(klant.locatie),
    });
    const treffer = a.json?.treffer || a.json?.voorstel || null;
    if (!treffer) {
      stap('adres_of_gebied', STAPUITKOMST.MISLUKT,
        `${klant.locatie.straat} ${klant.locatie.huisnummer}, ${klant.locatie.plaats} → `
        + `${a.json?.uitkomst || `HTTP ${a.status}`}: ${a.json?.waarom || 'geen treffer'}`);
      return klaar('GESTRAND', { gestrand: 'het adres kwam niet terug uit de Basisregistratie' });
    }
    const toev = a.json?.kandidaten?.find((k) => k.vbo_id === treffer.vbo_id)?.toevoeging;
    locatie = { ...klant.locatie, ...treffer, ...(toev ? { toevoeging: toev } : {}) };
    stap('adres_of_gebied', STAPUITKOMST.GEHAALD,
      `${a.json.uitkomst} op ${a.json?.kandidaten?.length ?? 0} kandidaten → vbo ${treffer.vbo_id}, `
      + `${treffer.postcode} ${treffer.plaats} (ECHT adres uit de Basisregistratie)`);
  } else {
    stap('adres_of_gebied', STAPUITKOMST.GEHAALD,
      `gebiedsroute: gemeente ${klant.locatie.gemeente}; deze ingang belooft een gebiedsrapportage en `
      + 'vraagt dus geen pandadres');
  }

  /* 5 · KLANTTYPE. */
  const typeUitUrl = params.get('type');
  stap('klanttype', STAPUITKOMST.GEHAALD,
    `vastgoedtype ${klant.vastgoedtype}, rol ${klant.rol}`
    + (typeUitUrl
      ? ` · de knop draagt zelf type=${typeUitUrl}`
      : ' · de knop draagt GEEN type; de bezoeker kiest het in het formulier, dit harnas dus ook')
    + ` · grond: ${klant.grond}`,
    { type_uit_url: typeUitUrl });

  /* 6 · DE RAPPORTAGE. De herkomst en de intentie komen uit de REISURL en niet
     uit de klanttypetabel: `van` wordt een pad, `rapportagetype` wordt de
     intentie. Dat is de afspraak die `aanvraag/aanvraag.js` uitvoert, en wat
     hier wordt gemeten is het GEVOLG — zie stap 8. */
  const van = params.get('van');
  const herkomstUrl = van ? (van.startsWith('/') ? van : `/${van}`) : null;
  const intentie = params.get('rapportagetype') || null;
  const merk = `ingang-${ingang.route.replace(/[^a-z0-9]+/gi, '-')}-${Date.now().toString(36)}`;
  const aanvraag = await haal('/api/public/site/rapport', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'Idempotency-Key': merk },
    body: JSON.stringify({
      ...locatie,
      vastgoedtype: klant.vastgoedtype,
      rol: klant.rol,
      naam: 'Negen ingangen (synthetisch)',
      email: `${merk}@voorbeeld.invalid`,
      organisatie: 'Vibe Energy — harnas negen ingangen',
      ...(herkomstUrl ? { herkomst_url: herkomstUrl } : {}),
      campagne: 'negen-ingangen',
      ...(intentie ? { intentie } : {}),
      ...(klant.kwalificatie ? { kwalificatie: klant.kwalificatie } : {}),
      /* ══════════ DE OBJECTLIJST, VOOR EEN INGANG DIE ER EEN VRAAGT ═════════
         Een rapportage over een portefeuille vraagt een objectlijst; die heeft
         alleen de eigenaar. Tot 5 december 2026 kon de publieke route dat veld
         niet dragen — `valideer()` liet het vallen — en kwam deze ingang dus
         altijd uit op ONVOLDOENDE_DATA met de vraag. Nu de route hem WEL draagt,
         hoort dit harnas de reis te lopen zoals een klant hem loopt: met de
         lijst erbij.

         DE INHOUD KOMT UIT `data/voorbeeld/` en is in zijn eigen kop als
         VERZONNEN gemarkeerd; er staat geen bestaand pand in. En hij reist als
         TEKST, nooit als pad: `portefeuille_bestand` staat in
         VERBODEN_AANVRAAGVELDEN en wordt met 422 geweigerd.

         DE AANLEVERSTAP BLIJFT ERNAAST STAAN en wordt niet overbodig: de
         ondertekende documentroute is ook bij een GEREDE rapportage open
         (`MAG_AANLEVEREN` = {GEREED, ONVOLDOENDE_DATA}), en zij is de enige
         plek waar dit harnas die route raakt. */
      ...(klant.objectlijst
        ? {
          portefeuille_csv: readFileSync(resolve(WORTEL, klant.objectlijst.bestand), 'utf8'),
          portefeuille_naam: klant.objectlijst.naam,
        }
        : {}),
    }),
  });
  const id = aanvraag.json?.rapport_id || null;
  if (!id) {
    stap('rapportage', STAPUITKOMST.MISLUKT,
      `de aanvraag werd geweigerd: HTTP ${aanvraag.status} — `
      + `${aanvraag.json?.fout || aanvraag.tekst.slice(0, 160)}`);
    return klaar('GESTRAND', { gestrand: 'de aanvraag werd niet aangenomen' });
  }

  let publiek = null;
  const eind = Date.now() + ctx.geduldMs;
  while (Date.now() < eind) {
    publiek = await haal(`/api/public/site/rapport/${id}`);
    if (AFGEROND.has(publiek.json?.status)) break;
    await new Promise((k) => { setTimeout(k, 1000); });
  }
  const intern = await haal(`/api/intern/beheer/rapportage/${id}`, { headers: beheerkop });
  const meta = intern.json?.rapportage || null;
  const modules = meta?.modules || [];
  const gereed = modules.filter((m) => m.status === 'GEREED').length;
  const waaromNietGereed = meta?.waarom || publiek.json?.waarom || null;
  /* ══════════════════ DE UITGANG IS DRIETALLIG EN NIET TWEETALLIG ═══════════
     EEN DOCUMENT · een VASTGELEGDE VRAAG · een STORING.

     De middelste bestond en werd hier als de derde behandeld. Gemeten op
     5 december 2026 op `vastgoedtype: corporatiebezit`: de publieke route gaf
     HTTP 202, de status kwam uit op ONVOLDOENDE_DATA met de reden "een
     rapportage over corporatiebezit vraagt een objectlijst, en die is er
     niet", en in hetzelfde antwoord stonden `vervolg` en `documenten` — twee
     ONDERTEKENDE verwijzingen waarmee de aanvrager kan aanleveren. De
     CRM-lead was er ook, met zes assen en de herkomst van de pagina erop.

     Dit harnas stopte op dat punt en meldde GESTOPT_MET_REDEN. Daarmee bleef
     de hele commerciële staart van die ingang ongemeten: de lead, de
     attributiekeuring, de aanvullende gegevens. Dat is geen strengere meting
     maar een kortere.

     DE VOORWAARDE IS SMAL, zodat een echte storing nog steeds stopt. Verder
     gaan mag alleen bij ONVOLDOENDE_DATA (niet bij MISLUKT), met een
     VASTGELEGDE reden, met een ondertekende aanleverroute in het antwoord, en
     met een klanttype dat zegt wat het aanlevert. Valt er één van die vier
     weg, dan gebeurt precies wat hier eerder gebeurde. */
  const vraag = {
    status: publiek.json?.status || null,
    waarom: waaromNietGereed,
    documenten: publiek.json?.documenten || null,
    vervolg: publiek.json?.vervolg || null,
  };
  const magVerder = vraag.status === 'ONVOLDOENDE_DATA'
    && Boolean(vraag.waarom) && Boolean(vraag.documenten) && Boolean(klant.aanlevering);
  if (publiek.json?.status !== 'GEREED' && !magVerder) {
    stap('rapportage', STAPUITKOMST.GEWEIGERD_MET_REDEN,
      `status ${vraag.status || 'onbekend'}: ${vraag.waarom || 'geen reden vastgelegd'}`,
      { rapport_id: id });
    return klaar('GESTOPT_MET_REDEN', {
      rapport_id: id,
      waarom_niet_verder: `de rapportage kwam uit op ${vraag.status}: `
        + `${vraag.waarom || 'geen reden vastgelegd'}`,
    });
  }
  modulestanden = modules.map((m) => ({ sleutel: m.sleutel, status: m.status }));
  if (magVerder) {
    stap('rapportage', STAPUITKOMST.GEWEIGERD_MET_REDEN,
      `${vraag.status} met een VASTGELEGDE VRAAG: ${vraag.waarom}. In hetzelfde antwoord staat een `
      + 'ondertekende aanleverroute, dus de reis is hier geen doodlopend pad',
      { rapport_id: id, vraag: vraag.waarom });
    bevindingen.push({
      soort: 'RAPPORTAGE_IS_EEN_VRAAG',
      wat: `de eerste rapportage van ${ingang.url} is geen document maar een vraag: ${vraag.waarom}. `
        + 'Het gevraagde gegeven heeft alleen de klant. '
        /* ════════ EEN HALVE CLAIM IS OP 6 DECEMBER 2026 WEGGEHAALD ══════════
           Hier stond: "de publieke aanvraagroute kan het niet dragen — `valideer()`
           in api/rapport/aanvraag.js neemt portefeuille_csv en portefeuille_naam
           niet over". Dat was waar op 5 december en is het niet meer: beide
           velden worden sinds 6 december overgenomen (api/rapport/aanvraag.js,
           na `leesObjectlijst`), en api/test/portefeuille-aanvraag.test.mjs
           levert er een werkelijk document mee op.

           Een bevinding die een GEREPAREERDE grond als gemeten grens laat
           lezen, is schadelijker dan geen bevinding: zij stuurt de volgende
           ronde naar een gat dat al dicht is. Wat WEL staat is de bytegrens, en
           die is een eigenschap van de publieke route en niet van dit veld. */
        + 'DE GRENS DIE ER NOG IS, is de omvang en niet het veld: de inhoud van een objectlijst in '
        + 'de aanvraagbody geeft HTTP 413 zodra zij de publieke JSON-grens van 8 kb overschrijdt. '
        + 'Het veld zelf wordt sinds 6 december 2026 wél overgenomen, en een aanvraag MET een lijst '
        + 'binnen die grens levert een document op.',
      waarom_blijft_het_zo: 'deze ingang levert in zijn eerste rapportage geen lijst mee, en dan is '
        + 'een vraag het juiste antwoord: zonder objectlijst is er geen portefeuille om over te '
        + 'rapporteren. De ondertekende documentroute voor een grotere lijst werkt wél en wordt in '
        + 'de volgende stap gemeten',
    });
  } else {
    stap('rapportage', STAPUITKOMST.GEHAALD,
      `GEREED — ${modules.length} modules, ${gereed} gereed; PDF ${meta?.pdf_bytes ?? '—'} bytes in `
      + `${meta?.duur_ms ?? '—'} ms; dataversie ${meta?.dataversie || '—'}; titel "${meta?.titel || '—'}"`,
      { rapport_id: id, modules: modules.map((m) => `${m.sleutel}=${m.status}`) });
  }

  /* 6b · WAT DE RAPPORTAGE ZELF OPVRAAGT, over de PUBLIEKE ondertekende route.
     Niet over een beheerroute: het punt is dat een KLANT dit kan. */
  if (!klant.aanlevering) {
    stap('gevraagde_aanlevering', STAPUITKOMST.NIET_VAN_TOEPASSING,
      'deze ingang kreeg een document en vraagt in de eerste rapportage niets op dat alleen de klant heeft');
  } else {
    const a = klant.aanlevering;
    const inhoud = readFileSync(resolve(WORTEL, a.bestand), 'utf8');
    const gezet = await haal(vraag.documenten, {
      method: 'POST',
      headers: { 'content-type': a.soort, 'x-bestandsnaam': a.naam },
      body: inhoud,
    });
    const lijst = await haal(vraag.documenten);
    const aantal = (lijst.json?.uploads || []).length;
    const upload = gezet.json?.upload || null;
    stap('gevraagde_aanlevering',
      gezet.status === 201 && upload ? STAPUITKOMST.GEHAALD : STAPUITKOMST.MISLUKT,
      upload
        ? `${a.naam} (${a.waarom}) over de ondertekende route: HTTP ${gezet.status}, ${upload.bytes} bytes, `
          + `${upload.regels ?? '—'} regels, ${aantal} document(en) in het dossier. De inhoud is `
          + 'VERZONNEN; zie de kop van het bestand zelf'
        : `de aanleverroute weigerde: HTTP ${gezet.status} — `
          + `${gezet.json?.waarom || gezet.json?.fout || gezet.tekst.slice(0, 160)}`,
      { bestand: a.bestand, bytes: upload?.bytes ?? null, regels: upload?.regels ?? null });
    if (!(gezet.status === 201 && upload)) {
      return klaar('GESTRAND', {
        rapport_id: id,
        gestrand: 'de rapportage vroeg een gegeven op en de ondertekende aanleverroute nam het niet aan',
      });
    }
  }

  /* 7 · DE CRM-TESTLEAD. */
  const adapters = await haal('/api/intern/rapportage/testadapters', { headers: beheerkop });
  const bevestigd = (adapters.json?.crm || []).filter((l) => l?.uitkomst?.ok === true);
  const lead = bevestigd.find((l) => l.rapport_id === id) || null;
  const afgekeurd = (adapters.json?.afgekeurd || []).filter((a) => a.rapport_id === id);
  if (!lead) {
    stap('crm_testlead', STAPUITKOMST.MISLUKT,
      afgekeurd.length
        ? `geen bevestigde lead; ${afgekeurd.length} poging(en) afgekeurd — ${afgekeurd.slice(-1)[0].waarom}`
        : `geen bevestigde lead voor rapport ${id} tussen de ${bevestigd.length} bevestigde registraties`);
    return klaar('GESTRAND', { rapport_id: id, gestrand: 'er kwam geen bevestigde CRM-testlead' });
  }
  const verzonden = (adapters.json?.mail || []).length;
  stap('crm_testlead', STAPUITKOMST.GEHAALD,
    `TESTADAPTER: ${Object.keys(lead.velden || {}).length} velden, ${(lead.signalen || []).length} signalen; `
    + `${verzonden} bericht(en) VASTGELEGD, NUL verzonden; nul echte CRM-records`,
    { lead_velden: Object.keys(lead.velden || {}).length });

  /* 8 · DE COMMERCIËLE KWALIFICATIE, en de attributie die erin hoort te staan.
     DIT IS DE MEETSTAP VAN DE HELE REIS: de knop BELOOFDE een herkomst en een
     rapportagetype; de lead moet ze DRAGEN. Twee onafhankelijk ontstane
     waarden naast elkaar, en geen tweede uitvoering van dezelfde regel. */
  const assen = lead.assen || {};
  const leadHerkomst = lead.velden?.herkomst_url?.waarde ?? null;
  const leadIntentie = assen.klantintentie?.waarde ?? null;
  const assenAantal = Object.keys(assen).length;
  const keuring = keurAttributie({
    herkomstBelofte: herkomstUrl,
    herkomstLead: leadHerkomst,
    intentieBelofte: intentie,
    intentieLead: leadIntentie,
    assenAantal,
    intenties,
  });

  /* DE INTENTIE WORDT TEGEN HET REGISTER GEMETEN EN NIET TEGEN DE KNOP ALLEEN.
     ----------------------------------------------------------------------------
     GEMETEN, EN DIT WAS EERST EEN VALSE ROOD. Dit harnas eiste dat de
     `klantintentie` van de lead gelijk was aan het `rapportagetype` van de knop.
     /verduurzaming-bedrijfspanden strandde daarop: de knop draagt
     `vastgoedenergieanalyse` en de lead `ONBEKEND`.

     Nagemeten in `scripts/rapport/intentie.mjs`: `INTENTIES` kent tien
     sleutels en `vastgoedenergieanalyse` is er geen van. `aanvraag/aanvraag.js`
     zegt daarover met zoveel woorden: "die staan met opzet niet in INTENTIES
     omdat zij geen smalle vraag hebben, en dan is 'geen intentie' het juiste
     antwoord." Mijn eis vroeg de keten dus iets wat het register niet kent.

     De eis is daarom: STAAT het rapportagetype in INTENTIES, dan MOET de lead
     hem dragen — dat is een echte attributiemeting. Staat hij er niet in, dan
     is ONBEKEND het juiste antwoord en wordt dat als BEVINDING vastgelegd: de
     lead van deze ingang draagt geen klantintentie, en dat is iets om te weten
     en geen defect om te melden. */
  const intentieBekend = keuring.intentie_in_register;
  if (!intentieBekend) {
    bevindingen.push({
      soort: 'RAPPORTAGETYPE_BUITEN_INTENTIES',
      wat: `de knop van ${ingang.url} draagt rapportagetype '${intentie}', en dat is geen sleutel in `
        + `INTENTIES (scripts/rapport/intentie.mjs kent ${Object.keys(intenties || {}).length} sleutels). `
        + `De lead draagt daarom klantintentie '${leadIntentie}': de intentielaag sorteert de kansen van `
        + 'deze ingang niet naar de vraag waarmee de bezoeker binnenkwam.',
      waarom_blijft_het_zo: 'aanvraag/aanvraag.js legt vast dat deze typen met opzet buiten INTENTIES '
        + "staan omdat zij geen smalle vraag hebben, en dat 'geen intentie' dan het juiste antwoord is",
    });
  }
  if (!keuring.ok) {
    stap('commerciele_kwalificatie', STAPUITKOMST.MISLUKT,
      `${assenAantal} assen; de knop beloofde van=${herkomstUrl} en rapportagetype=${intentie}, `
      + `de lead draagt herkomst_url=${leadHerkomst} en klantintentie=${leadIntentie}`,
      { assen: Object.keys(assen) });
    return klaar('GESTRAND', {
      rapport_id: id,
      gestrand: 'de context van de knop komt niet terug in de lead; de attributieketen is hier open',
    });
  }
  stap('commerciele_kwalificatie', STAPUITKOMST.GEHAALD,
    `${assenAantal} assen (${Object.keys(assen).join(', ')}); herkomst_url=${leadHerkomst} — gelijk aan `
    + `wat de knop meegaf. klantintentie=${leadIntentie}`
    + (intentieBekend
      ? ` — gelijk aan het rapportagetype van de knop`
      : ` — '${intentie}' staat met opzet niet in INTENTIES, dus ONBEKEND is hier het juiste antwoord`),
    { assen: Object.keys(assen), herkomst_url: leadHerkomst, klantintentie: leadIntentie, intentie_in_register: intentieBekend });

  /* ══════════════════ 8b · DE COMMERCIËLE OPVOLGING, UITGEVOERD ═════════════
     G-d28d3bd4. Niet "het plan bestaat" maar: een actie gaat af over de interne
     route, en de LEADFASE staat daarna verder. Dat laatste is het punt — een
     actie die zichzelf boekt terwijl de fase blijft staan, is geen opvolging.

     RAPPORTAGE_VERSTREKKING IS DE JUISTE ACTIE om dit op te meten: zij is de
     enige met twee CRM-fasen (RAPPORTAGE_GEGENEREERD en RAPPORTAGE_GELEVERD),
     en `volgendeStatussen()` staat maar één fase vooruit toe — dus zonder haar
     zijn de fasen van actie 2, 6 en 8 niet te bereiken.

     DRIE UITKOMSTEN EN NIET TWEE. Staat de actie niet open, dan is dat een
     GEWEIGERD_MET_REDEN met het bezwaar erbij en geen storing: het plan zegt
     dan waarom. Alleen een actie die afgaat zonder de fase te verzetten is een
     defect, want dat is precies de toestand die hier is gerepareerd.
     ======================================================================== */
  const opvolgpad = `/api/intern/beheer/niveaus/${id}/opvolging`;
  const planVoor = await haal(opvolgpad, { headers: beheerkop });
  const open = planVoor.json?.plan?.open || [];
  const geblokkeerd = planVoor.json?.plan?.geblokkeerd || [];
  const verstrekking = open.find((r) => r.actie === 'RAPPORTAGE_VERSTREKKING');
  if (!verstrekking) {
    const bezwaar = geblokkeerd.find((r) => r.actie === 'RAPPORTAGE_VERSTREKKING');
    stap('commerciele_opvolging', STAPUITKOMST.GEWEIGERD_MET_REDEN,
      `RAPPORTAGE_VERSTREKKING staat niet open: ${bezwaar?.waarom || 'geen bezwaar vastgelegd'}. `
      + `Het plan draagt ${open.length} open en ${geblokkeerd.length} geblokkeerde actie(s)`,
      { opvolging_uitgevoerd: false, opvolging_bezwaar: bezwaar?.waarom || null });
  } else {
    const gedaan = await haal(opvolgpad, {
      method: 'POST', headers: beheerkop,
      body: JSON.stringify({ actie: 'RAPPORTAGE_VERSTREKKING', door: 'Harnas negen ingangen (synthetisch)' }),
    });
    /* DE CRM-STAPPEN UIT HET ANTWOORD ZELF, en niet een tweede telling: elke
       stap draagt `naar`, `ok` en `waarom` — zie `doeCrm()`.

       HET PAD IS GEMETEN. `voerUit()` geeft `{ok, dossier, regel, uitkomst,
       boeking}` terug, en de route zet dát hele object onder `uitkomst`. De
       CRM-stappen staan dus op `uitkomst.boeking.crm` en niet op
       `uitkomst.crm` — die laatste las ik eerst, en toen meldde de stap HTTP
       200 met nul geboekte fasen op een keten die het goed deed.
       `boeking.crm` bestaat altijd (null of een lijst); `uitkomst.crm` is
       afwezig zodra de lijst leeg is, en afwezig leest te makkelijk als nul. */
    const crmstappen = gedaan.json?.uitkomst?.boeking?.crm || [];
    const geboekt = crmstappen.filter((s) => s.ok === true).map((s) => s.naar);
    const mislukt = crmstappen.filter((s) => s.ok !== true);
    const naStand = await haal(`/api/intern/beheer/niveaus/${id}`, { headers: beheerkop });
    if (gedaan.status !== 200 || !geboekt.length) {
      stap('commerciele_opvolging', STAPUITKOMST.MISLUKT,
        `de actie ging af (HTTP ${gedaan.status}) en verzette geen enkele leadfase`
        + `${mislukt.length ? `: ${mislukt.map((s) => `${s.naar} — ${s.waarom}`).join(' | ')}` : ''}`,
        { opvolging_uitgevoerd: false });
      return klaar('GESTRAND', {
        rapport_id: id,
        gestrand: 'de opvolglaag voerde een actie uit zonder de leadfase te verzetten; de '
          + 'commerciële staart staat hier stil',
      });
    }
    stap('commerciele_opvolging', STAPUITKOMST.GEHAALD,
      `RAPPORTAGE_VERSTREKKING UITGEVOERD — ${geboekt.length} leadfase(n) geboekt `
      + `(${geboekt.join(' → ')})${mislukt.length ? `; ${mislukt.length} niet geboekt` : ''}; `
      + `mail ${gedaan.json?.mailmodus || '—'}, crm ${gedaan.json?.crmmodus || '—'} — VASTGELEGD, `
      + `nul verzonden; gesprek staat nu op ${naStand.json?.stand?.gesprek || '—'}`,
      {
        opvolging_uitgevoerd: true,
        leadfasen_geboekt: geboekt,
        opvolging_mailmodus: gedaan.json?.mailmodus || null,
      });
  }

  /* 9 · AANVULLENDE GEGEVENS. */
  const niveau2 = niveau2Voor(klant);
  if (!niveau2.length) {
    stap('aanvullende_gegevens', STAPUITKOMST.NIET_VAN_TOEPASSING,
      'dit klanttype draagt geen piekvermogen en daarmee geen synthetische niveau-2-gegevens; '
      + 'een gebied en een portefeuille gaan niet over één aansluiting, en een transportvermogen '
      + 'opgeven zou een uitspraak zijn over een aansluiting die niet bestaat (§11)');
  } else {
    const uitnodiging = await haal(`/api/intern/beheer/niveaus/${id}/verzet`, {
      method: 'POST',
      headers: beheerkop,
      body: JSON.stringify({ naar: 'UITGENODIGD_VOOR_GEGEVENS', waarom: 'harnas negen ingangen', door: 'het harnas' }),
    });
    let geleverd = 0;
    const geweigerd = [];
    for (const [sleutel, waarde] of niveau2) {
      const r = await haal(`/api/intern/beheer/niveaus/${id}/gegeven`, {
        method: 'POST', headers: beheerkop,
        body: JSON.stringify({ sleutel, waarde, door: 'de aanvrager (SYNTHETISCH)' }),
      });
      if (r.status === 200) geleverd += 1;
      else geweigerd.push(`${sleutel}: HTTP ${r.status} ${r.json?.waarom || r.json?.fout || ''}`);
    }
    await haal(`/api/intern/beheer/niveaus/${id}/verzet`, {
      method: 'POST', headers: beheerkop,
      body: JSON.stringify({ naar: 'GEGEVENS_ONTVANGEN', door: 'het harnas' }),
    });
    const stand = await haal(`/api/intern/beheer/niveaus/${id}`, { headers: beheerkop });
    stap('aanvullende_gegevens',
      geleverd === niveau2.length ? STAPUITKOMST.GEHAALD : STAPUITKOMST.MISLUKT,
      `${geleverd}/${niveau2.length} aangeleverd (SYNTHETISCH); uitnodiging HTTP ${uitnodiging.status}; `
      + `voortgang: ${stand.json?.stand?.voortgang?.tekst || '—'}`
      + (geweigerd.length ? ` · geweigerd: ${geweigerd.join(' | ')}` : ''),
      { geleverd, van: niveau2.length });
  }

  /* 10 · DE INDIVIDUELE ENERGIEANALYSE. */
  await haal(`/api/intern/beheer/niveaus/${id}/verzet`, {
    method: 'POST', headers: beheerkop,
    body: JSON.stringify({ naar: 'ANALYSE_GEREED', door: 'het harnas' }),
  });
  const naAnalyse = await haal(`/api/intern/beheer/niveaus/${id}`, { headers: beheerkop });
  const niveau = naAnalyse.json?.stand?.niveau ?? null;
  stap('individuele_energieanalyse',
    niveau === null ? STAPUITKOMST.MISLUKT : STAPUITKOMST.GEHAALD,
    `niveau ${niveau ?? '—'} — ${naAnalyse.json?.stand?.niveaulabel || '—'}; `
    + `gesprek ${naAnalyse.json?.stand?.gesprek || '—'}; nog nodig: `
    + `${(naAnalyse.json?.stand?.nog_nodig || []).map((x) => x.sleutel || x).join(', ') || 'niets'}`,
    { niveau });

  /* 11 · DE BUSINESSCASE. Eerst zonder projectprijzen — dat is de eerlijke
     stand van het prijsregister — en daarna met. */
  const zonderPrijs = await haal(`/api/intern/beheer/niveaus/${id}/businesscase`
    + (klant.piek_kw ? `?piek_kw=${klant.piek_kw}` : ''), { headers: beheerkop });
  const metPrijs = await haal(`/api/intern/beheer/niveaus/${id}/businesscase`, {
    method: 'POST', headers: beheerkop,
    body: JSON.stringify({
      door: 'Harnas negen ingangen (synthetisch)',
      project: `ingang-${ingang.route}`,
      projectprijzen: PROJECTPRIJZEN,
      ...(klant.piek_kw ? { analyse: { piek_kw: klant.piek_kw } } : {}),
    }),
  });
  const bc = metPrijs.json?.businesscase || null;
  if (metPrijs.status !== 200 || !bc) {
    const waarom = metPrijs.json?.waarom || `HTTP ${metPrijs.status}`;
    const nogNodig = (metPrijs.json?.nog_nodig || []).map((x) => x.sleutel || x);
    stap('businesscase', STAPUITKOMST.GEWEIGERD_MET_REDEN,
      `${waarom}${nogNodig.length ? ` · nog nodig: ${nogNodig.join(', ')}` : ''}`,
      { geweigerd: true, nog_nodig: nogNodig });
    stap('offertevoorbereiding', STAPUITKOMST.NIET_VAN_TOEPASSING,
      'een offerte vraagt een bruikbare businesscase (naarOfferteregels in offerte/contract.mjs); '
      + 'zonder businesscase is er niets om over te dragen');
    return klaar('GESTOPT_MET_REDEN', {
      rapport_id: id,
      niveau,
      businesscase: false,
      offerte: false,
      waarom_niet_verder: `de businesscase is GEWEIGERD met een vastgelegde reden: ${waarom}`
        + `${nogNodig.length ? ` (nog nodig: ${nogNodig.join(', ')})` : ''}`,
    });
  }
  stap('businesscase', STAPUITKOMST.GEHAALD,
    `VASTGELEGD op niveau ${bc.niveau} — investering ${bc.investering ?? '—'}, besparing `
    + `${bc.besparing_per_jaar ?? '—'}/jaar, tvt ${bc.terugverdientijd_jaar ?? '—'} jaar, NCW `
    + `${bc.netto_contante_waarde ?? '—'}; prijsbron ${bc.prijsbron || '—'}; ZONDER projectprijzen was `
    + `financieel toonbaar: ${zonderPrijs.json?.businesscase?.financieel?.toonbaar === true ? 'ja' : 'NEE'}`,
    { businesscase: true, prijsbron: bc.prijsbron || null, voorbehouden: (bc.voorbehouden || []).length });

  /* 12 · DE OFFERTEVOORBEREIDING, met de twee menselijke goedkeuringen. */
  for (const soort of ['technisch', 'financieel']) {
    await haal(`/api/intern/beheer/niveaus/${id}/review`, {
      method: 'POST', headers: beheerkop,
      body: JSON.stringify({
        soort,
        door: soort === 'technisch' ? 'T. Techniek (harnas)' : 'F. Financieel (harnas)',
        akkoord: true,
        bevinding: 'binnen de bandbreedte van dit harnas',
      }),
    });
  }
  await haal(`/api/intern/beheer/niveaus/${id}/verzet`, {
    method: 'POST', headers: beheerkop,
    body: JSON.stringify({ naar: 'BUSINESSCASE_GEREED', door: 'het harnas' }),
  });
  const offerte = await haal(`/api/intern/beheer/niveaus/${id}/offerte`, {
    method: 'POST', headers: beheerkop,
    body: JSON.stringify({
      door: 'A. Accountmanager (harnas)',
      deal: { id: `INGANG-${ingang.route}`, naam: `Reis ${ingang.url}` },
      project: `ingang-${ingang.route}`,
      projectprijzen: PROJECTPRIJZEN,
      ...(klant.piek_kw ? { analyse: { piek_kw: klant.piek_kw } } : {}),
    }),
  });
  const o = offerte.json?.overdracht || null;
  if (offerte.status !== 200 || !o) {
    const waarom = offerte.json?.waarom || `HTTP ${offerte.status}`;
    stap('offertevoorbereiding', STAPUITKOMST.GEWEIGERD_MET_REDEN, waarom, { geweigerd: true });
    return klaar('GESTOPT_MET_REDEN', {
      rapport_id: id, niveau, businesscase: true, offerte: false,
      waarom_niet_verder: `de offerte-overdracht is GEWEIGERD met een vastgelegde reden: ${waarom}`,
    });
  }
  stap('offertevoorbereiding', STAPUITKOMST.GEHAALD,
    `OVERDRACHT GEREED — ${o.regels.length} offerteregels, controletotaal ${o.controletotaal_excl ?? '—'}; `
    + `goedkeuring door ${o.goedkeuring?.technisch?.door} en ${o.goedkeuring?.financieel?.door}; `
    + `VERSTUURD: ${offerte.json.verstuurd ? 'ja' : 'nee'} · IN CRM: ${offerte.json.in_crm ? 'ja' : 'nee'}; `
    + `vastgelegde herkomst ${offerte.json.vastgelegd?.herkomst_url || 'ONTBREEKT'}`,
    {
      offerte: true,
      regels: o.regels.length,
      controletotaal_excl: o.controletotaal_excl ?? null,
      vastgelegde_herkomst: offerte.json.vastgelegd?.herkomst_url || null,
    });

  return klaar('KETEN_VOLLEDIG_DOORLOPEN', {
    rapport_id: id, niveau, businesscase: true, offerte: true,
    herkomst_bron: reis.herkomst_bron,
  });
}

/* ============================================================================
   DE ATTRIBUTIEKEURING — DE MEETSTAP VAN DE HELE REIS
   ----------------------------------------------------------------------------
   De knop BELOOFT een herkomst en een rapportagetype; de lead moet ze DRAGEN.
   Twee waarden die onafhankelijk van elkaar zijn ontstaan — de een staat in de
   HTML van de pagina, de ander komt uit `naarLead()` — en hier naast elkaar
   gelegd. Dat is iets anders dan de regel van `aanvraag/aanvraag.js` nog een
   keer uitvoeren: dan zou dit harnas zijn eigen uitkomst goedkeuren.

   DEZE FUNCTIE STAAT APART ZODAT ZIJ TE TOETSEN IS ZONDER SERVER. Zij heeft
   zich één keer vergist en dat is precies de reden: zij eiste de intentie ook
   van typen die `INTENTIES` met opzet niet kent, en strandde daarop op
   /verduurzaming-bedrijfspanden. Zie de toelichting bij `intentie_in_register`.
   ========================================================================== */
export function keurAttributie({
  herkomstBelofte = null, herkomstLead = null,
  intentieBelofte = null, intentieLead = null,
  assenAantal = 0, intenties = {},
} = {}) {
  const herkomstKlopt = herkomstBelofte === null || herkomstLead === herkomstBelofte;
  /* STAAT HET TYPE IN HET REGISTER? `INTENTIES` kent tien sleutels.
     `vastgoedenergieanalyse`, `gebiedsrapportage` en `subsidieverkenning`
     staan er met opzet NIET in — `aanvraag/aanvraag.js` legt vast dat die
     "geen smalle vraag" hebben en dat 'geen intentie' dan het juiste antwoord
     is. Een eis die dat negeert, vraagt de keten iets wat zij niet kan weten. */
  const intentieInRegister = intentieBelofte === null || Boolean(intenties?.[intentieBelofte]);
  const intentieKlopt = intentieBelofte === null || !intentieInRegister
    || intentieLead === intentieBelofte;
  return {
    ok: herkomstKlopt && intentieKlopt && assenAantal > 0,
    herkomst_klopt: herkomstKlopt,
    intentie_klopt: intentieKlopt,
    intentie_in_register: intentieInRegister,
    assen_aanwezig: assenAantal > 0,
  };
}

/* ============================================================================
   WAAROM DE ENE REIS VERDER KOMT DAN DE ANDERE — GEMETEN, NIET BEWEERD
   ----------------------------------------------------------------------------
   Een reis die op niveau 1 blijft staan, krijgt van de niveauroute een
   `nog_nodig`-lijst terug. Die lijst noemt VRAAGVELDEN, en dat is hier
   misleidend: het harnas heeft de vijf kerngegevens wél aangeleverd. Wat
   werkelijk ontbreekt, is iets wat de AANVRAGER niet kan leveren — een module
   van de eerste rapportage die bij deze entiteit niet draait.

   Deze functie meet dat zonder een interne regel na te schrijven: zij
   vergelijkt de GEREDE modules van de reizen die niveau 3 haalden met die van
   de reizen die dat niet haalden. Wat bij ALLE geslaagde reizen gereed is en
   bij een gestrande reis ontbreekt, is de kandidaat-oorzaak — en dat is een
   waarneming over deze ronde, geen bewering over de code.
   ========================================================================== */
export function moduleverschillen(reizen, { kentDeRoute = null } = {}) {
  const gereedVan = (r) => new Set((r.modules || []).filter((m) => m.status === 'GEREED').map((m) => m.sleutel));
  const gehaald = reizen.filter((r) => (r.niveau ?? 0) >= 3 && (r.modules || []).length);
  const niet = reizen.filter((r) => (r.niveau ?? 0) < 3 && (r.modules || []).length);
  if (!gehaald.length || !niet.length) return [];

  /* ══════════ WAT DE ROUTE KENT, EN WAAROM DAT HIER EERST KOMT ══════════════
     DEZE FUNCTIE DEED OP 6 DECEMBER 2026 EEN VALSE BEVINDING, en dat is de
     duurste soort: zij meldde over /energy-hubs "wat hier ontbreekt kan de
     aanvrager niet leveren — het is een module die bij deze entiteit niet
     draait". De weigering noemde `deelnemers`, `gezamenlijke_piek_kw`,
     `collectief_transportvermogen_kw` en `collectieve_opwek_kwp`, en alle vier
     staan in `GEGEVENSSLEUTELS`. De aanvrager KON ze leveren; het harnas gaf
     ze niet mee. De moduleverschillen waren een CORRELATIE (`dak` en
     `gebouwkenmerken` draaien nu eenmaal niet op een gebied) en de functie las
     ze als oorzaak.

     Daarom kijkt zij nu eerst naar de `nog_nodig`-sleutels van de weigering
     zelf. Drie uitkomsten, en zij sluiten elkaar uit:

       DOOR_HET_HARNAS_NIET_AANGELEVERD  de route kent de sleutels wél, en dit
                                         klanttype geeft geen grond om ze weg te
                                         laten. Een gebrek van het harnas.
       VASTGELEGDE_ONTHOUDING            de route kent ze wél, maar dit
                                         klanttype legt VAST waarom het ze niet
                                         opgeeft. Zie hieronder.
       AANVRAGER_KAN_DIT_NIET_LEVEREN    de route kent ze niet. Pas dan mag de
                                         oude conclusie staan.
       OORZAAK_NIET_IN_DE_GEGEVENS       er is geen `nog_nodig`; dan zegt deze
                                         functie dat zij het niet weet.

     DE VIERDE UITKOMST KWAM UIT DE EERSTE METING NA DE REPARATIE, en dat is
     precies wat een herstelde poort hoort te doen. Zij meldde over
     /vastgoedportefeuille: "de weigering noemt 15 gegeven(s) waarvan de route
     15 WEL kent — een gebrek van DIT HARNAS". Mechanisch waar: `aansluiting`
     en `transportvermogen_kw` staan in `GEGEVENSSLEUTELS`. Maar een
     PORTEFEUILLE heeft niet één aansluiting, en §11 en §29 verbieden juist om
     er een op te geven: dat is de kunstmatige verplichting waarom het
     straatadres van deze ingang op 5 december is weggehaald. De aanleverroute
     kent geen portefeuillebrede vereistenset, en die bouwen zou nieuwe
     architectuur zijn — buiten deze opdracht.

     De onthouding mag dus, MAAR ZIJ MOET VASTLIGGEN. `geen_niveau2_grond` op
     het klanttype is de enige uitweg, en dat is met opzet een veld in de
     gegevens en geen uitzondering in deze functie: een klanttype zonder grond
     blijft een gebrek van het harnas, en de poort kan dus nog steeds rood.

     ══════ EN SINDS 7 DECEMBER 2026 MOET DIE GROND OOK STANDHOUDEN ═══════════
     Een veld dat bestaat met een tekst erin was nog geen meting: elke tekst
     haalde die drempel, en een ONWARE tekst dus ook. Er stond er een — zie de
     kop van `keurOnthouding()`. De reis draagt daarom nu naast de grond ook de
     UITKOMST van die keuring, drietallig, in `onthouding_keuring`:

       houdt_stand: true   zelfs met alle gegevens die de route kent, blijft
                           niveau 3 buiten bereik → de onthouding kost niets en
                           blijft VASTGELEGDE_ONTHOUDING.
       houdt_stand: false  met die gegevens HAALT deze entiteit niveau 3 → de
                           grond is weerlegd, en dit valt terug op
                           DOOR_HET_HARNAS_NIET_AANGELEVERD. Dát is het gebrek.
       null / geen veld    NIET GEMETEN. De onthouding blijft staan en de
                           uitspraak zegt dat zij niet is nagemeten — nooit een
                           stille terugval op "houdt stand".

     `kentDeRoute` is injecteerbaar zodat een toets beide takken kan meten
     zonder de route te hoeven draaien; `null` betekent NIET GEMETEN en dan
     valt zij terug op `GEGEVENSSLEUTELS` van de route zelf. */
  const nogNodigVan = (r) => {
    const stap = (r.stappen || []).find((s) => s.sleutel === 'businesscase' && Array.isArray(s.nog_nodig));
    return (stap?.nog_nodig || []).map((x) => x.sleutel || x);
  };
  const kent = kentDeRoute ?? ((s) => GEGEVENSSLEUTELS.has(s));

  /* De modules die bij ELKE geslaagde reis gereed zijn. Niet "bij een van de" —
     dan zou een module die één keer toevallig gereed was de oorzaak heten. */
  let overal = null;
  for (const r of gehaald) {
    const s = gereedVan(r);
    overal = overal === null ? s : new Set([...overal].filter((x) => s.has(x)));
  }
  return niet.map((r) => {
    const eigen = gereedVan(r);
    const mist = [...overal].filter((m) => !eigen.has(m));
    const nogNodig = nogNodigVan(r);
    const welBekend = nogNodig.filter((s) => kent(s));
    const nietBekend = nogNodig.filter((s) => !kent(s));

    /* DE SLEUTELS VAN DE WEIGERING GAAN VOOR DE MODULECORRELATIE. */
    const grond = r.geen_niveau2_grond || null;
    /* DRIETALLIG GELEZEN, en `undefined` is hier hetzelfde als `null`: geen
       keuring is NIET GEMETEN. Alleen een expliciete `false` weerlegt. */
    const keuring = r.onthouding_keuring ?? null;
    const standVanDeGrond = keuring === null || keuring.houdt_stand === null
      ? null : keuring.houdt_stand === true;
    const weerlegd = standVanDeGrond === false;
    const onthouding = grond && !weerlegd ? grond : null;
    const soort = nogNodig.length === 0
      ? 'OORZAAK_NIET_IN_DE_GEGEVENS'
      : welBekend.length
        ? (onthouding ? 'VASTGELEGDE_ONTHOUDING' : 'DOOR_HET_HARNAS_NIET_AANGELEVERD')
        : 'AANVRAGER_KAN_DIT_NIET_LEVEREN';

    const kop = `deze reis bleef op niveau ${r.niveau ?? '—'} staan`;
    const modulezin = mist.length
      ? ` Van de modules die bij alle ${gehaald.length} reizen die niveau 3 haalden GEREED zijn, `
        + `ontbreken hier: ${mist.join(', ')} — een CORRELATIE, en of dat de oorzaak is, zegt de `
        + 'regel hierboven.'
      : ' Zij draagt dezelfde gerede modules als de reizen die niveau 3 haalden.';

    const uitspraak = {
      DOOR_HET_HARNAS_NIET_AANGELEVERD:
        `${kop}, en de weigering noemt ${nogNodig.length} gegeven(s) waarvan de route `
        + `${welBekend.length} WEL kent: ${welBekend.join(', ')}. Dit is dus een gebrek van DIT HARNAS `
        + 'en geen grens van de ingang: de aanvrager kan deze gegevens aanleveren.'
        /* EEN WEERLEGDE GROND IS EEN ANDER GEBREK DAN EEN ONTBREKENDE, en wie
           dat niet leest, gaat de grond opnieuw opschrijven in plaats van hem
           te wegen. */
        + (weerlegd
          ? ' EN DE VASTGELEGDE GROND IS WEERLEGD, niet weggevallen: het klanttype draagt wél een '
            + `\`geen_niveau2_grond\`, maar nameten weerlegt hem — ${keuring.waarom}`
          : ''),
      AANVRAGER_KAN_DIT_NIET_LEVEREN:
        `${kop}, en geen van de ${nogNodig.length} gegeven(s) die de weigering noemt `
        + `(${nietBekend.join(', ')}) is een sleutel die de aanleverroute kent. Wat hier ontbreekt kan `
        + 'de aanvrager dus niet leveren.',
      VASTGELEGDE_ONTHOUDING:
        `${kop}, en dat is een VASTGELEGDE onthouding en geen gebrek: de route kent de `
        + `${welBekend.length} gevraagde gegeven(s), maar dit klanttype geeft ze met grond niet op — `
        + `${onthouding}`
        /* DRIETALLIG, OOK IN DE TEKST. `null` zegt hier NIET GEMETEN en doet niet
           alsof de grond is nagemeten. */
        + (standVanDeGrond === null
          ? ' DE GROND IS NIET NAGEMETEN: er is geen uitkomst van `keurOnthouding()` bij deze reis, '
            + 'dus staat er geen meting naast deze tekst.'
          : ` EN DIE GROND HOUDT STAND ONDER METING: ${keuring.waarom}`),
    };
    return {
      url: r.url,
      niveau: r.niveau ?? null,
      soort,
      nog_nodig: nogNodig,
      kent_de_route: welBekend,
      kent_de_route_niet: nietBekend,
      mist_modules: mist,
      /* DRIETALLIG NAAR BUITEN: true/false/null, waar `null` NIET GEMETEN is. */
      onthouding_houdt_stand: standVanDeGrond,
      onthouding_weerlegd: grond ? weerlegd : null,
      vergeleken_met: gehaald.map((g) => g.url),
      wat: (soort === 'OORZAAK_NIET_IN_DE_GEGEVENS'
        ? `${kop}, en er is geen vastgelegde \`nog_nodig\` bij de weigering. Deze functie kan de `
          + 'oorzaak dus niet in de gegevens aanwijzen en doet daar geen uitspraak over.'
        : uitspraak[soort]) + modulezin,
    };
  });
}

/* ============================================================================
   ALLE NEGEN, OVER ÉÉN OPSTELLING
   ========================================================================== */
export async function meetAlles({
  poort = 4480, alleen = null, stil = false, geduldMs = 180000, schrijfLedger = true,
} = {}) {
  const basis = `http://127.0.0.1:${poort}`;
  const meld = (s = '') => { if (!stil) console.log(s); };
  const opslag = mkdtempSync(join(tmpdir(), 'vibe-ingangen-'));
  const env = omgeving(opslag);
  const server = spawn('node', ['scripts/dev-server.mjs', '--poort', String(poort)], {
    cwd: WORTEL, env, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverfout = '';
  server.stderr?.on('data', (d) => { serverfout = `${serverfout}${d}`.slice(-4000); });
  server.stdout?.on('data', (d) => { serverfout = `${serverfout}${d}`.slice(-4000); });
  const opruimen = () => { try { server.kill('SIGTERM'); } catch { /* al weg */ } };
  process.on('SIGINT', () => { opruimen(); process.exit(130); });

  try {
    if (!await wachtTotLuistert(basis)) {
      opruimen();
      throw new Error(`de opstelling op ${basis} luistert niet binnen 30 seconden. `
        + `De server zei: ${serverfout.trim().slice(-400) || '(niets)'}`);
    }
    /* IS DE SERVER DIE ANTWOORDT ONZE EIGEN SERVER? Dezelfde controle als in
       `demonstratie.mjs`, en om dezelfde gemeten reden: op een bezette poort
       antwoordt een ander proces, en dan meet dit harnas negen keer niets en
       sluit het met 0 af. De opslagmap is deze ronde vers aangemaakt; alleen
       onze eigen server kent haar naam. */
    const sleutelbestand = join(opslag, 'beheersleutel.txt');
    const tot = Date.now() + 30000;
    while (!existsSync(sleutelbestand) && Date.now() < tot && server.exitCode === null) {
      await new Promise((k) => { setTimeout(k, 200); });
    }
    if (!existsSync(sleutelbestand)) {
      opruimen();
      throw new Error(
        `de opstelling op poort ${poort} is NIET de onze: er antwoordt wel iets, maar onze server `
        + 'heeft zijn beheersleutel niet in de verse opslagmap van deze ronde geschreven. Kies een '
        + `andere --poort. Eigen serverproces: ${server.exitCode === null ? 'draait nog' : `gestopt met code ${server.exitCode}`}. `
        + `De server zei: ${serverfout.trim().slice(-400) || '(niets)'}`,
      );
    }
    const sleutel = readFileSync(sleutelbestand, 'utf8').trim();
    const beheerkop = { 'x-beheer-sleutel': sleutel, 'content-type': 'application/json' };

    const keuring = await keurKlanttypen();
    if (!keuring.ok) {
      opruimen();
      throw new Error(`de klanttypetabel is niet geldig: ${keuring.gebreken.join(' | ')}`);
    }

    /* DE VEREISTENNAAD, VÓÓR DE NEGEN REIZEN. Zie de kop bij
       `keurVereistennaad()`: een groepnaam zonder wegwijzer of een opgave die de
       route weigert, is een defect dat de reizen zelf niet laat zien — de reis
       stopt dan met een nette reden op een niveau dat zij had kunnen halen. */
    const naad = await keurVereistennaad();
    if (!naad.ok) {
      opruimen();
      throw new Error(`de vereistennaad staat open: ${naad.gebreken.join(' | ')}`);
    }

    const matrix = lees('data/seo/conversie-integratie.json');
    /* HET INTENTIEREGISTER, uit de bron en niet uit een lijst hier; zie de
       toelichting bij stap 8. */
    const { INTENTIES } = await import('../rapport/intentie.mjs');
    const ctx = {
      haal: maakHaal(basis), beheerkop, matrix, meld, geduldMs, intenties: INTENTIES,
    };
    const lijst = ingangen().filter((o) => !alleen || o.url === alleen);

    meld('='.repeat(100));
    meld('DE NEGEN COMMERCIËLE INGANGEN — END-TO-END OVER DE GEÏNTEGREERDE OPSTELLING');
    meld('='.repeat(100));
    meld(`opstelling   ${basis} (website, API, uitgifte en beheer op één poort)`);
    meld(`opslag       ${opslag} (wegwerp, buiten de werkboom)`);
    meld('mail en CRM  TESTMODUS — nul berichten naar buiten, nul echte CRM-records');
    meld(`klanttypen   ${keuring.gekeurd} gekeurd tegen VASTGOEDTYPEN, ROLLEN en de kwalificatievragen`);
    meld(`vereistennaad ${naad.gemeten.groepen_zonder_sleutelnaam} van `
      + `${naad.gemeten.vereisten} collectieve vereisten heet anders dan haar veld; elk draagt een `
      + `wegwijzer. ${naad.gemeten.opgaven_in_de_demonstratie} opgaven gekeurd, `
      + `${naad.gemeten.opgaven_die_de_route_weigert} geweigerd`);
    meld('');

    const reizen = [];
    for (const ingang of lijst) {
      meld('-'.repeat(100));
      meld(`INGANG ${ingang.url}  →  ${ingang.rapportagetype}`);
      meld('-'.repeat(100));
      reizen.push(await doorloopIngang(ingang, ctx));
      meld('');
    }

    /* ══════════ DE VASTGELEGDE ONTHOUDINGEN NAMETEN — 7 DECEMBER 2026 ════════
       Hier en niet in `moduleverschillen()`, want die functie is synchroon en
       deze keuring leest de niveaulaag. De uitkomst reist als veld op de reis
       mee, zodat de poort hem drietallig kan lezen en een toets hem kan
       injecteren zonder de hele opstelling te draaien. */
    for (const r of reizen) {
      if (!r.geen_niveau2_grond) continue;
      r.onthouding_keuring = await keurOnthouding({
        vastgoedtype: r.vastgoedtype ?? null,
        modules: r.modules ?? null,
        kwalificatie: lijst.find((o) => o.url === r.url)?.klant?.kwalificatie ?? null,
      });
      meld(`onthouding   ${r.url}: grond ${r.onthouding_keuring.houdt_stand === null
        ? 'NIET GEMETEN' : (r.onthouding_keuring.houdt_stand ? 'HOUDT STAND' : 'WEERLEGD')} `
        + `— ${r.onthouding_keuring.waarom}`);
    }

    const overige = meetOverigeReizen();
    const uitkomst = {
      gemeten_op: new Date().toISOString(),
      basis,
      vereistennaad: naad,
      aantal: reizen.length,
      volledig: reizen.filter((r) => r.uitkomst === 'KETEN_VOLLEDIG_DOORLOPEN').length,
      gestopt_met_reden: reizen.filter((r) => r.uitkomst === 'GESTOPT_MET_REDEN').length,
      gestrand: reizen.filter((r) => r.uitkomst === 'GESTRAND').length,
      ingangen: reizen.map((r) => ({
        url: r.url,
        rapportagetype: r.rapportagetype,
        klanttype: r.klanttype,
        klanttype_grond: r.klanttype_grond,
        uitkomst: r.uitkomst,
        herkomst_bron: r.stappen.find((s) => s.sleutel === 'contextspecifieke_cta')?.herkomst_bron ?? null,
        niveau: r.niveau ?? null,
        businesscase: r.businesscase === true,
        offerte: r.offerte === true,
        waarom_niet_verder: r.waarom_niet_verder ?? null,
        gestrand: r.gestrand ?? null,
        bevindingen: r.bevindingen || [],
        stappen: r.stappen.map((s) => ({ nr: s.nr, sleutel: s.sleutel, uitkomst: s.uitkomst, bewijs: s.bewijs })),
      })),
      overige_genoemde_reizen: overige,
    };
    uitkomst.bevindingen = uitkomst.ingangen
      .flatMap((i) => i.bevindingen.map((b) => ({ url: i.url, ...b })));
    for (const v of moduleverschillen(reizen)) {
      uitkomst.bevindingen.push({
        url: v.url,
        soort: 'NIVEAU3_NIET_BEREIKT',
        wat: v.wat,
        waarom_blijft_het_zo: `vergeleken met de reizen die niveau 3 haalden: ${v.vergeleken_met.join(', ')}`,
      });
    }
    uitkomst.moduleverschillen = moduleverschillen(reizen);
    /* ══════════ EEN WEERLEGDE GROND IS EEN RODE UITKOMST ══════════════════════
       Geteld en niet aangenomen. `geen_niveau2_grond` is de enige uitweg uit een
       gebrek, en een ONWARE uitweg is erger dan geen uitweg: zij stuurt het werk
       de verkeerde kant op. Daarom staat hij naast `gestrand` in de exitcode van
       de CLI. Een onthouding die NIET is nagemeten telt hier niet mee — dat is
       NIET GEMETEN en staat apart. */
    uitkomst.onthoudingen = reizen
      .filter((r) => r.geen_niveau2_grond)
      .map((r) => ({
        url: r.url,
        vastgoedtype: r.vastgoedtype ?? null,
        houdt_stand: r.onthouding_keuring?.houdt_stand ?? null,
        hoogste_niveau_met_alle_gegevens: r.onthouding_keuring?.hoogste_niveau ?? null,
        mist_op_niveau_3: r.onthouding_keuring?.mist_op_doelniveau ?? null,
        waarom: r.onthouding_keuring?.waarom ?? null,
        gebreken: r.onthouding_keuring?.gebreken ?? [],
      }));
    uitkomst.onthoudingen_weerlegd = uitkomst.onthoudingen.filter((o) => o.houdt_stand === false).length;
    uitkomst.onthoudingen_niet_gemeten = uitkomst.onthoudingen.filter((o) => o.houdt_stand === null).length;

    if (schrijfLedger) {
      const ledgerpad = resolve(WORTEL, DEKKINGSBESTAND);
      mkdirSync(dirname(ledgerpad), { recursive: true });
      /* DE LEDGER DRAAGT GEEN ADRES EN GEEN CONTACT. Hij is er voor de
         §18-poort en die stelt haar vraag op rapportagetype; een pandadres in
         een bestand dat een poort leest, is een persoonsgegeven zonder doel. */
      writeFileSync(ledgerpad, `${JSON.stringify({
        _toelichting: 'De gemeten dekking per commerciële ingang. Gegenereerd door '
          + 'scripts/qa/negen-ingangen.mjs en gelezen door scripts/qa/negen-oplossingen.mjs. '
          + 'Draagt met opzet geen adres en geen contactgegeven.',
        gemeten_op: uitkomst.gemeten_op,
        aantal: uitkomst.aantal,
        ingangen: uitkomst.ingangen.map((i) => ({
          url: i.url,
          rapportagetype: i.rapportagetype,
          klanttype: i.klanttype,
          uitkomst: i.uitkomst,
          herkomst_bron: i.herkomst_bron,
          niveau: i.niveau,
          businesscase: i.businesscase,
          offerte: i.offerte,
          waarom_niet_verder: i.waarom_niet_verder,
        })),
      }, null, 2)}\n`);
      const journaalpad = resolve(WORTEL, REIZENBESTAND);
      writeFileSync(journaalpad, `${JSON.stringify(uitkomst, null, 2)}\n`);
      uitkomst.ledger = ledgerpad;
      uitkomst.journaal = journaalpad;
    }
    return uitkomst;
  } finally {
    opruimen();
    try { rmSync(opslag, { recursive: true, force: true }); } catch { /* laat staan */ }
  }
}

/* ================================================================== CLI === */
function regels(r) {
  const uit = [];
  uit.push('='.repeat(100));
  uit.push('SAMENVATTING — DE NEGEN INGANGEN');
  uit.push('='.repeat(100));
  uit.push(`  ${r.volledig} van ${r.aantal} doorlopen tot en met de offertevoorbereiding`);
  uit.push(`  ${r.gestopt_met_reden} gestopt met een VASTGELEGDE reden (een geaccepteerde uitkomst)`);
  uit.push(`  ${r.gestrand} GESTRAND zonder vastgelegde reden (dat is een defect)`);
  uit.push('');
  for (const i of r.ingangen) {
    uit.push(`${i.uitkomst.padEnd(26)} ${i.url.padEnd(31)} ${String(i.rapportagetype).padEnd(23)} `
      + `${i.klanttype.padEnd(26)} ${i.herkomst_bron || '—'}`);
    if (i.waarom_niet_verder) uit.push(`${' '.repeat(27)} stopt: ${i.waarom_niet_verder}`);
    if (i.gestrand) uit.push(`${' '.repeat(27)} GESTRAND: ${i.gestrand}`);
  }
  uit.push('');
  uit.push('-'.repeat(100));
  uit.push(`BEVINDINGEN — ${(r.bevindingen || []).length} gemeten feiten die de reis niet tegenhouden`);
  uit.push('-'.repeat(100));
  if (!(r.bevindingen || []).length) {
    uit.push('  GEEN. Geteld en niet aangenomen: deze lijst is leeg omdat er niets te melden was.');
  }
  for (const b of (r.bevindingen || [])) {
    uit.push(`  ${b.url} · ${b.soort}`);
    uit.push(`      ${b.wat}`);
    if (b.waarom_blijft_het_zo) uit.push(`      vastgelegde grond: ${b.waarom_blijft_het_zo}`);
  }
  uit.push('');
  uit.push('-'.repeat(100));
  uit.push(`VASTGELEGDE ONTHOUDINGEN — ${(r.onthoudingen || []).length} gegrond weggelaten gegevensset(s), nagemeten`);
  uit.push('-'.repeat(100));
  if (!(r.onthoudingen || []).length) {
    uit.push('  GEEN. Geen klanttype draagt een `geen_niveau2_grond`, dus is er geen onthouding te keuren.');
  }
  for (const o of (r.onthoudingen || [])) {
    const stand = o.houdt_stand === null ? 'NIET GEMETEN' : (o.houdt_stand ? 'HOUDT STAND' : 'WEERLEGD — DIT IS ROOD');
    uit.push(`  ${o.url} · ${o.vastgoedtype || '—'} · ${stand}`);
    uit.push(`      ${o.waarom || '(geen uitkomst)'}`);
    for (const g of (o.gebreken || [])) uit.push(`      instrumentgebrek: ${g}`);
  }
  uit.push('');
  uit.push('-'.repeat(100));
  uit.push('DE DRIE INGANGEN VAN §13 — BESTAAT ER EEN EIGEN, CONTEXTSPECIFIEKE INGANG?');
  uit.push('-'.repeat(100));
  for (const o of r.overige_genoemde_reizen) {
    /* DRIETALLIG, ook in de uitvoer: null is NIET GEMETEN en geen NEE. */
    const stand = o.eigen_ingang === null ? 'NIET GEMETEN' : (o.eigen_ingang ? 'JA' : 'NEE');
    uit.push(`${o.naam.padEnd(24)} eigen ingang: ${stand}`
      + ` · ${o.routes_met_dit_woord ?? '—'} route(s), ${o.paginas_met_dit_woord ?? '—'} pagina('s) met dit `
      + 'woord in pad, titel, h1 of primaire intentie');
    for (const i of o.ingangen || []) {
      uit.push(`${' '.repeat(24)} ingang ${i.url} → ${i.rapportagetype || '—'}`
        + `${i.vastgoedcontext ? ` (type=${i.vastgoedcontext})` : ''}`
        + ` · ${i.aantal_aanvraagknoppen} aanvraagknop(pen), contextspecifiek: ${i.contextspecifiek ? 'ja' : 'NEE'}`);
      for (const g of i.gebreken || []) uit.push(`${' '.repeat(26)} gebrek: ${g}`);
    }
    const zonder = (o.oplossingspaginas || []).filter((u) => !(o.ingangen || []).some((i) => i.url === u));
    if (zonder.length) uit.push(`${' '.repeat(24)} oplossingspagina ZONDER contextspecifieke knop: ${zonder.join(', ')}`);
    if (o.andere_paginatypen.length) uit.push(`${' '.repeat(24)} ander paginatype: ${o.andere_paginatypen.join(', ')}`);
  }
  if (r.ledger) {
    uit.push('');
    uit.push(`ledger   ${r.ledger}  (de §18-poort leest dit bestand)`);
    uit.push(`journaal ${r.journaal}`);
  }
  return uit;
}

const DIT_IS_HET_SCRIPT = process.argv[1]
  && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (DIT_IS_HET_SCRIPT) {
  const argv = process.argv.slice(2);
  const vlag = (n, d) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };
  const alsJson = argv.includes('--json');
  /* ════════ DE POORT MAG OOK UIT DE OMGEVING KOMEN — 7 december 2026 ════════
     GEMETEN GEBREK IN DE OPLEVERKETEN. `oplevering.mjs` roept dit script
     ZONDER vlag aan, dus gold hier altijd 4480. Op deze machine draaien
     tientallen werkbomen en vaak meerdere sessies; staat 4480 bezet door een
     ander, dan valt deze BLOKKERENDE meting op de omgeving en weigert de
     opleverketen een pakket te bouwen. Dat is vandaag werkelijk gebeurd: twee
     rode metingen, beide op een poort en geen van beide op een defect.

     DE VLAG BLIJFT VOORGAAN en de standaard blijft 4480, dus verandert geen
     bestaande aanroep. Wat erbij komt is één omgevingssleutel, zodat een
     ketenaanroep een vrije poort kan meegeven zonder dat dit harnas stil een
     andere opstelling gaat meten — het weigert een vreemde opstelling nog
     steeds, en dat is juist de waarde ervan. */
  const r = await meetAlles({
    poort: Number(vlag('poort', process.env.VIBE_QA_POORT || 4480)),
    alleen: vlag('ingang', null),
    stil: alsJson,
    geduldMs: Number(vlag('geduld', 180000)),
    schrijfLedger: !argv.includes('--geen-ledger'),
  });
  if (alsJson) console.log(JSON.stringify(r, null, 2));
  else for (const regel of regels(r)) console.log(regel);
  /* EEN GESTRANDE REIS BLOKKEERT, EN EEN WEERLEGDE ONTHOUDING OOK. Een reis die
     stopt met een vastgelegde reden is acceptatie — zie de kop van STAPUITKOMST.
     Maar een vastgelegde reden die onder nameten NIET standhoudt, is geen
     acceptatie: dan is de uitweg uit het gebrek zelf het gebrek. NIET GEMETEN
     blokkeert niet; dat is een derde uitkomst en geen rood. */
  if (r.gestrand > 0 || r.onthoudingen_weerlegd > 0) process.exitCode = 1;
}
