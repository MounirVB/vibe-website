#!/usr/bin/env node
/* ============================================================================
   PAGINACLASSIFICATIE — CONV-01
   ----------------------------------------------------------------------------
   Classificeert iedere publieke HTML-pagina in deze repository en schrijft het
   resultaat naar `data/seo/paginaclassificatie.json`.

   WAT DIT BESTAND IS
   De enige plek waar de classificatie wordt bepaald. Het JSON-bestand is
   uitvoer, geen invoer: wie een pagina anders wil classificeren wijzigt een
   tabel hier en draait het script opnieuw.

   DE REGEL WAAR ALLES AAN HANGT — GEEN VERZINSELS
   Elk veld komt uit de pagina zelf of uit een gemeten laag in deze
   repository. De toegestane bronnen zijn:

     1. de pagina:  <title>, de eerste <h1>, meta description, og:title,
                    og:description, meta robots, link canonical, het
                    schema.org-blok, de knoppen (`a.ve-btn`) en <form>;
     2. het pad:    de map- en bestandsnaam;
     3. data/geo/gemeenten.json, provincies.json, plaatsresolutie.json;
     4. data/seo/nationaal-doel.json  — veld `bezit`: de zoekintentie die de
                                        route in deze repo bezit;
     5. scripts/rapport/contracten.mjs — VASTGOEDTYPEN, AANVRAAGVELDEN;
     6. scripts/rapport/modules.mjs    — MODULES met hun entiteitsregels;
     7. scripts/seo/lib/conversiepropositie.mjs — PROPOSITIES.

   Een veld dat uit géén van die bronnen volgt, blijft leeg en krijgt een
   `*_grond`-regel die zegt waarom. Er staan geen zoekvolumes, rankings of
   geschatte doelgroepen in dit bestand, want die zijn hier niet te meten.

   DE REDACTIONELE KEUZES STAAN IN TABELLEN, NIET IN PROZA
   Welk conversieproduct bij een pagina hoort is een besluit, geen meting.
   Die besluiten staan in ROUTEBESLUITEN, één regel per route, elk met de
   `grond`: het citaat uit de pagina waarop het besluit rust. Zo is elk besluit
   terug te lezen en aan te vechten zonder de code te begrijpen.

   GEBRUIK
     node scripts/seo/classificeer.mjs              schrijft het JSON-bestand
     node scripts/seo/classificeer.mjs --controle   schrijft niets; meldt welke
                                                    pagina's sinds de laatste
                                                    run zijn bijgekomen,
                                                    verdwenen of veranderd.
                                                    Exitcode 1 bij verschil.
     node scripts/seo/classificeer.mjs --stil       geen voortgang op stdout
   ========================================================================== */

import { createHash } from 'node:crypto';
import { witteLijst } from '../witte-lijst.mjs';
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { MODULES } from '../rapport/modules.mjs';
import { VASTGOEDTYPEN, AANVRAAGVELDEN } from '../rapport/contracten.mjs';
import {
  PROPOSITIES, TERMIJN_HANDMATIG, BESTEMMING, PROPOSITIE_PER_RAPPORTAGETYPE,
} from './lib/conversiepropositie.mjs';
import {
  CONVERSIESTATUS, conversiestatusVan, implementatiestatusVan,
  publicatiestatusVan, productiestatusVan,
} from './lib/ctastatus.mjs';
/* WIE WEET WELKE PARAMETER EEN EXTERNE AGENDA TERUGMELDT. `lib/ctastatus.mjs`
   kent de site niet en een externe dienst al helemaal niet; die kennis zit in
   `lib/boekingsherkomst.mjs`, met de gemeten bron erbij. Daarom reist de
   functie als argument mee in plaats van dat één van de twee modules de ander
   gaat kennen. */
import { draagtHerkomst } from './lib/boekingsherkomst.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..');
export const UITVOERPAD = join(WORTEL, 'data', 'seo', 'paginaclassificatie.json');

/* ------------------------------------------------------------- AFBAKENING
   "Publiek" is: elke *.html in de repository, behalve onder deze mappen.
   api/ is server, uitvoer/ is gegenereerd rapportmateriaal, docs/ is intern,
   intelligence/, beheer/ en aanvraag/ zijn applicaties achter een grendel. */
export const UITGESLOTEN_MAPPEN = [
  'node_modules', 'api', 'uitvoer', 'docs', 'intelligence', 'beheer', 'aanvraag', '.git',
  /* `scripts` erbij, en de reden is gemeten: een nieuwe laag zette vier
     HTML-fixtures in `scripts/authority/test/fixtures/` — besluitteksten uit
     de Staatscourant waar een parser op getoetst wordt. De scan telde die als
     publieke pagina's en de poort 'elke publieke pagina heeft een
     classificatie' werd rood op bestanden die nooit worden uitgeleverd.

     Een .html onder `scripts/` is per definitie geen publieke pagina: dat is
     gereedschap of testmateriaal. De regel hoort hier en niet in de poort,
     want anders moet elke volgende laag die een fixture neerzet hem opnieuw
     ontdekken via een rood scherm. */
  'scripts',
];

/* ------------------------------------------------------------- PAGINATYPEN
   De vaste lijst. Een pagina krijgt er precies één. `overig` is geen
   vuilnisbak maar een uitspraak: deze pagina hoort in geen van de dertien
   andere groepen (de bedrijfspagina, de 404 en de zestien doorverwijsstubs). */
export const PAGINATYPEN = [
  'home', 'dienst', 'oplossing', 'sector', 'toepassing', 'regio', 'gemeente',
  'project', 'kennis', 'nieuws', 'juridisch', 'contact', 'overzicht', 'overig',
];

/* Het verschil tussen `dienst` en `oplossing`, omdat het anders willekeurig
   lijkt: `oplossing` beschrijft wat er geïnstalleerd of gebouwd wordt (een
   batterij, een laadplein, een hub); `dienst` beschrijft wat Vibe als werk
   verkoopt zonder dat er hardware aan hangt — in deze repo is dat alleen
   /energieadvies, dat meet en adviseert. */

/* --------------------------------------------------------- PRODUCTSLEUTELS
   De twaalf Vibe-oplossingen uit de opdracht. PRODUCTSIGNALEN bepaalt
   wanneer een pagina een product raakt. De signalen lezen ALLEEN de
   toegestane paginavelden (zie PAGINATEKST hieronder), nooit de body — zo kan
   een voorbeeldalinea geen product binnensmokkelen. */
export const PRODUCTSLEUTELS = [
  'zon', 'batterij', 'laden', 'ems', 'carport', 'klimaat', 'warmtepomp',
  'noodstroom', 'peakshaving', 'flexibiliteit', 'aansluiting', 'collectief',
];

/* GEËXPORTEERD OMDAT EEN TWEEDE LEZER DEZELFDE VRAAG STELT. De registers
   data/netbeheerders/transportvormen.json en data/subsidies/regelingen.json
   dragen sinds 5 december 2026 zelf een `relevante_oplossingen`-veld, en
   `scripts/seo/pseo/test/maatregelveld-herkomst.test.mjs` houdt vast dat een
   maatregel daar alleen mag staan als het signaal van DIT bestand op de
   gemeten brontekst van die rij vuurt. Zonder die band zou "wanneer raakt dit
   een product?" twee antwoorden hebben: een voor een pagina en een voor een
   register. */
export const PRODUCTSIGNALEN = {
  zon: /zonnepane|zonne-energie|zonnedak|\bpv\b|opwek|dakanalyse|teruglever|invoeding|\bpanelen\b|zonpotentieel|afregelverlies/i,
  /* `opslag` los is dubbelzinnig: de sector "opslag en distributie" bedoelt
     goederen, niet elektriciteit. Daarom de uitsluiting. */
  batterij: {
    treffer: /batterij|energieopslag|opslagsysteem|\baccu\b|state of health|degradatie|\bopslag\b/i,
    uitgesloten: /opslag[- ]en[- ]distributie|opslaganalyse/i,
  },
  laden: /laadp|laadinfra|laadpunt|laadanalyse|laadplan|laadbehoefte|\bladen\b|oplaad|wagenpark|\bvloot\b|bedrijfswagens|load balancing|snelladen|lastverdeling/i,
  ems: /\bems\b|energiemanagement|vibe\.control|stuurlaag|besturingslaag|regelstrategie|setpoint|energieprestatie|monitoring|inzetstrategie|inzetprofiel|\bsturing\b|gestuurd|aangestuurd|meetgegevens/i,
  carport: /carport|overkapping/i,
  klimaat: /klimaat|koeling|koellast|koelhuis|\bhvac\b|airco|ventilatie|verwarming|keukenprofiel|keukenpiek|\bkoelen\b/i,
  warmtepomp: /warmtepomp/i,
  noodstroom: /noodstroom|back-?upvoeding|\bups\b|kritische groepen|niet uitvallen/i,
  peakshaving: /peak.?shaving|piekafvlak|piekreduc|\bpiek|afkapgrens|kwartierpiek|kwartiersprofiel|gelijktijdigheid/i,
  flexibiliteit: /flexibiliteit|flexmarkt|flexinkomst|energiehandel|onbalans|day-?ahead|intraday|aggregator|balanceermarkt/i,
  aansluiting: /aansluiting|aansluitwaarde|aansluitcapaciteit|aansluitgegevens|transportvermogen|transportcapaciteit|netcongestie|netverzwaring|verzwar|netaansluiting|netbeheerder/i,
  collectief: /collectief|energy hub|energiehub|microgrid|\bvve\b|wooncomplex|woongebouw|parkmanagement|cable pooling|gedeelde opwek|gezamenlijk|portefeuillebreed|meerdere gebouwen/i,
};

/* ------------------------------------------------------------- GEOGRAFIE
   `naam` is altijd een naam die te controleren valt tegen een gemeten laag:
   een provincienaam uit provincies.json, een gemeentenaam uit gemeenten.json,
   of — bij niveau `land` — de naam uit het schema.org-veld areaServed van de
   pagina zelf.

   Niveau `plaats` betekent: de pagina gaat over een plaats die géén eigen
   gemeente is (Heelsum, Velp). `naam` noemt dan de gemeente waarin die plaats
   ligt volgens plaatsresolutie.json, en `plaats` noemt de plaats. Zo blijft
   `naam` controleerbaar zonder dat de pagina iets anders gaat beweren dan
   er staat. Niveau `terreinmaat` bestaat in de lijst maar komt nergens voor:
   er is geen pagina over één bedrijventerrein. */
export const GEOGRAFIENIVEAUS = ['land', 'provincie', 'gemeente', 'plaats', 'terrein', 'geen'];

/* --------------------------------------------------------- RAPPORTAGETYPEN
   De veertien conversieproducten uit §12 van de opdracht.

   `entiteit` is een van de vier entiteiten uit contracten.mjs en bepaalt
   welke modules de engine überhaupt toestaat. `modules` is de deelverzameling
   die bij DIT rapportagetype inhoudelijk hoort; de code controleert bij het
   laden dat elke genoemde module in modules.mjs bestaat én dat de entiteit
   hem toestaat, zodat deze tabel niet stil kan verlopen op de engine.

   `datavereisten` noemt wat er bekend moet zijn voordat het type iets kan
   leveren. Velden die in AANVRAAGVELDEN van contracten.mjs staan zijn via het
   aanvraagformulier te vragen; velden die daar níet in staan worden hieronder
   met `(niet in AANVRAAGVELDEN)` gemarkeerd en zijn dus een openstaand gat in
   het contract, geen aanname. */
export const RAPPORTAGETYPEN = witteLijst({
  netcongestieanalyse: {
    label: 'Netcongestieanalyse',
    entiteit: 'pand',
    modules: ['samenvatting', 'locatieprofiel', 'gebouwkenmerken', 'netbeheerder', 'oplossingen', 'praktijkcases', 'vervolgstappen'],
    datavereisten: ['straat', 'huisnummer', 'postcode', 'plaats', 'gemeente'],
  },
  gebiedsrapportage: {
    label: 'Gebiedsrapportage',
    entiteit: 'gebied',
    modules: ['samenvatting', 'locatieprofiel', 'netbeheerder', 'oplossingen', 'subsidies', 'praktijkcases', 'vervolgstappen'],
    datavereisten: ['gemeente'],
  },
  bedrijventerreinrapportage: {
    label: 'Bedrijventerreinrapportage',
    entiteit: 'gebied',
    /* DE LIJST IS OP 8 DECEMBER 2026 DE GEMETEN LIJST GEWORDEN. Hier stond
       `[samenvatting, locatieprofiel, netbeheerder, oplossingen, praktijkcases,
       vervolgstappen]` — zes namen, en `oplossingen` zat erbij terwijl de
       engine die module voor entiteit `gebied` niet levert. Gemeten met
       `--type bedrijventerrein --gemeente Bronckhorst --terrein "Molenenk
       1979" --geen-pdf`: twaalf modules, waarvan elf GEREED en `initiatieven`
       LEEG. Dit register noemt wat de bezoeker KRIJGT, dus staat de lege er
       niet in — en `terrein` wél, want dat is het hoofdstuk dat dit type
       onderscheidt van een gebiedsrapportage. */
    modules: ['samenvatting', 'locatieprofiel', 'gebied', 'terrein', 'kansen', 'subsidies',
      'infrastructuur', 'wetgeving', 'netbeheerder', 'praktijkcases', 'vervolgstappen'],
    /* DE NAAM IS GECORRIGEERD EN DE MARKERING IS DAARDOOR VERVALLEN. Hier
       stond `terreinnaam (niet in AANVRAAGVELDEN)`, en dat was op 6 december
       2026 nog letterlijk waar en inhoudelijk onjuist: de aanvraagreis
       verzamelt het terrein onder de naam `bedrijventerrein`, de publieke
       route neemt het over bij dit vastgoedtype en de lead draagt het. De
       markering pinde dus een SPELLING die nergens bestond, en poort
       G2_CONTRACT van de vlag `bedrijventerreinrapportage` bleef daarop
       falen terwijl het veld er was. `bedrijventerrein` staat nu in
       AANVRAAGVELDEN van contracten.mjs; de markering hoort er daarom af. */
    datavereisten: ['gemeente', 'bedrijventerrein'],
  },
  vastgoedenergieanalyse: {
    label: 'Vastgoedenergieanalyse',
    entiteit: 'pand',
    modules: ['samenvatting', 'locatieprofiel', 'gebouwkenmerken', 'dak', 'oplossingen', 'subsidies', 'netbeheerder', 'vervolgstappen'],
    datavereisten: ['straat', 'huisnummer', 'postcode', 'plaats', 'vastgoedtype'],
  },
  appartementenrapportage: {
    label: 'Appartementenrapportage',
    entiteit: 'verblijfsobject',
    modules: ['samenvatting', 'locatieprofiel', 'gebouwkenmerken', 'oplossingen', 'subsidies', 'vervolgstappen'],
    datavereisten: ['straat', 'huisnummer', 'toevoeging', 'postcode', 'plaats', 'vbo_id'],
  },
  'vve-analyse': {
    label: 'VvE-analyse',
    entiteit: 'pand',
    modules: ['samenvatting', 'locatieprofiel', 'gebouwkenmerken', 'dak', 'oplossingen', 'subsidies', 'netbeheerder', 'vervolgstappen'],
    datavereisten: ['straat', 'huisnummer', 'postcode', 'plaats', 'rol'],
  },
  portefeuillescan: {
    label: 'Portefeuillescan',
    entiteit: 'portefeuille',
    modules: ['samenvatting', 'locatieprofiel', 'portefeuille', 'oplossingen', 'subsidies', 'vervolgstappen'],
    datavereisten: ['portefeuille_naam', 'portefeuille_csv'],
  },
  batterijverkenning: {
    label: 'Batterijverkenning',
    entiteit: 'pand',
    modules: ['samenvatting', 'locatieprofiel', 'netbeheerder', 'oplossingen', 'subsidies', 'vervolgstappen'],
    datavereisten: ['straat', 'huisnummer', 'postcode', 'plaats', 'doelstelling'],
  },
  laadpleinanalyse: {
    label: 'Laadpleinanalyse',
    entiteit: 'pand',
    modules: ['samenvatting', 'locatieprofiel', 'gebouwkenmerken', 'netbeheerder', 'oplossingen', 'vervolgstappen'],
    datavereisten: ['straat', 'huisnummer', 'postcode', 'plaats', 'doelstelling'],
  },
  zonpotentieel: {
    label: 'Zonpotentieel',
    entiteit: 'pand',
    modules: ['samenvatting', 'locatieprofiel', 'gebouwkenmerken', 'dak', 'oplossingen', 'subsidies', 'vervolgstappen'],
    datavereisten: ['straat', 'huisnummer', 'postcode', 'plaats', 'pand_id'],
  },
  'ems-verkenning': {
    label: 'EMS-verkenning',
    entiteit: 'pand',
    modules: ['samenvatting', 'locatieprofiel', 'netbeheerder', 'oplossingen', 'vervolgstappen'],
    datavereisten: ['straat', 'huisnummer', 'postcode', 'plaats', 'doelstelling'],
  },
  subsidieverkenning: {
    label: 'Subsidieverkenning',
    entiteit: 'pand',
    modules: ['samenvatting', 'locatieprofiel', 'subsidies', 'oplossingen', 'vervolgstappen'],
    datavereisten: ['straat', 'huisnummer', 'postcode', 'plaats', 'vastgoedtype'],
  },
  elektrificatieanalyse: {
    label: 'Elektrificatieanalyse',
    entiteit: 'pand',
    modules: ['samenvatting', 'locatieprofiel', 'netbeheerder', 'oplossingen', 'vervolgstappen'],
    datavereisten: ['straat', 'huisnummer', 'postcode', 'plaats', 'doelstelling'],
  },
  'collectieve-verkenning': {
    label: 'Collectieve verkenning',
    entiteit: 'gebied',
    modules: ['samenvatting', 'locatieprofiel', 'netbeheerder', 'oplossingen', 'subsidies', 'praktijkcases', 'vervolgstappen'],
    datavereisten: ['gemeente', 'plaats'],
  },
});

/* --------------------------------------------------------- MODULE-ALIASSEN
   De modulesleutels hierboven zijn die van de opdracht. Eén ervan heet in
   scripts/rapport/modules.mjs inmiddels anders: `oplossingen` is daar op
   2026-11-30 omgedoopt naar `kansen` (de functie verhuisde van
   oplossingen.mjs naar module-kansen.mjs). modules.mjs is de bron van
   waarheid, dus deze tabel vertaalt ernaartoe in plaats van een eigen naam
   te bewaren. Staat de oude sleutel er nog, dan blijft die staan — zo werkt
   het script tegen beide versies.

   Vorm: naam in de opdracht → de namen die modules.mjs ervoor kan hebben,
   in volgorde van voorkeur. */
const MODULE_ALIASSEN = {
  oplossingen: ['oplossingen', 'kansen'],
};

/** De naam waaronder modules.mjs deze module werkelijk kent, of null. */
function moduleSleutel(naam) {
  const bekend = new Set(MODULES.map((m) => m.sleutel));
  for (const kandidaat of MODULE_ALIASSEN[naam] ?? [naam]) {
    if (bekend.has(kandidaat)) return kandidaat;
  }
  return null;
}

/* `PROPOSITIE_PER_RAPPORTAGETYPE` STOND HIER en woont nu in
   lib/conversiepropositie.mjs, bij de proposities zelf.

   GEMETEN REDEN. `scripts/seo/conversie.mjs` kende deze tabel niet en leidde
   de propositie af uit de ENTITEIT van de pagina. Voor netcongestieanalyse
   (entiteit `pand`) gaf dat `p=pandadvies` terwijl er een propositie
   `netcongestie` bestaat — met een eigen label EN met lead_type
   'netcongestie', een soort die het platform werkelijk accepteert. Een
   aanvraag voor een netcongestieanalyse kwam daardoor als `contact` in het
   CRM. Twee lagen, twee antwoorden op dezelfde vraag. */

/* ------------------------------------------------------------ ROUTEBESLUITEN
   Per nationale route: paginatype, conversieproduct, vastgoedcontext en de
   GROND — het citaat uit de pagina waarop het besluit rust. Regio-, gemeente-
   en projectpagina's staan hier niet; die volgen een regel (zie `regelBesluit`)
   omdat ze gegenereerd zijn en per stuk hetzelfde patroon hebben.

   Vorm: route → [paginatype, rapportagetype|null, vastgoedcontext|null, grond]
   De route is het pad zoals de site hem serveert, zonder beginstreep. */
const ROUTEBESLUITEN = {
  '': ['home', 'netcongestieanalyse', null,
    'h1 "Batterijopslag, zonnepanelen en laadpalen voor bedrijven met een volle netaansluiting." en de beschrijving "binnen uw bestaande aansluiting" maken de aansluiting het onderwerp'],

  /* Oplossingen en de ene dienst */
  energieadvies: ['dienst', 'netcongestieanalyse', null,
    'beschrijving: "Een energiescan meet het kwartiersprofiel, de aansluitwaarde en het transportvermogen" — exact de invoer van een netcongestieanalyse'],
  netcongestie: ['oplossing', 'netcongestieanalyse', null,
    'de pagina draagt zelf de knop "Vraag een netcongestieanalyse aan"'],
  laadplein: ['oplossing', 'laadpleinanalyse', null,
    'knop "Vraag een laadpleinontwerp aan"; h1 "Meer laadpunten op uw terrein, binnen dezelfde aansluiting"'],
  'systeem-energieopslag': ['oplossing', 'batterijverkenning', null,
    'knop "Vraag een opslaganalyse aan"; h1 "Batterijopslag voor bedrijven: peak shaving en meer vermogen uit uw huidige aansluiting."'],
  'systeem-zonnepanelen': ['oplossing', 'zonpotentieel', null,
    'knop "Vraag een dakanalyse aan"; h1 "Een dak levert pas rendement als de opwek ook benut wordt"'],
  'systeem-laadpalen': ['oplossing', 'laadpleinanalyse', null,
    'h1 "Meer laadpunten op het vermogen dat er al is"; de beschrijving noemt dynamische lastverdeling over laadpunten'],
  'vibe-control': ['oplossing', 'ems-verkenning', null,
    'beschrijving: "een besturingslaag die ingrijpt" over opslag, laden en gebouwinstallaties'],
  microgrids: ['oplossing', 'ems-verkenning', null,
    'beschrijving: "een samenhangend energiesysteem op één locatie" dat via "één regelaar" balanceert — één locatie, dus geen collectief'],
  'energy-hubs': ['oplossing', 'collectieve-verkenning', 'gebied',
    'beschrijving: "bundelt meerdere gebouwen, aansluitingen en assets" en "ruimte op gebiedsniveau, in plaats van per pand"'],
  'verduurzaming-bedrijfspanden': ['oplossing', 'vastgoedenergieanalyse', 'bedrijfspand',
    'knop "Vraag een energieprestatie-analyse aan"; titel "Bedrijfspand verduurzamen en label C"'],

  /* ══════════ DE DRIE INGANGEN VAN §13, TOEGEVOEGD OP 5 DECEMBER 2026 ══════
     De commerciële acceptatiepoort meldde negen geaccepteerde oplossingen,
     terwijl het gebruikersreizenrapport voor Klimaat, Solar carports en
     Vastgoedportefeuilles geen ZELFSTANDIGE ingang vond. Gemeten met
     `meetOverigeReizen()` uit scripts/qa/negen-ingangen.mjs op 5 december
     2026, vóór dit werk: alle drie `eigen_ingang: false`. Klimaat had één
     kennispagina (/kennis/klimaatinstallatie-en-koellast), carport nul routes
     en nul pagina's, portefeuille drie pagina's van een ander paginatype. Er
     was dus niets te KOPPELEN voor carport en klimaat; die inconsistentie is
     opgelost door de pagina's werkelijk te maken.

     HET RAPPORTAGETYPE IS PER INGANG GEMETEN EN NIET GEKOZEN OP GEVOEL.
     `INTENTIES` in scripts/rapport/intentie.mjs houdt per rapportagetype bij
     welke producten kern en rand zijn:

       ems-verkenning     rand: peakshaving, KLIMAAT, batterij
       zonpotentieel      rand: batterij, aansluiting, CARPORT
       portefeuillescan   kern: zon, aansluiting   (label "portefeuillescan")

     Elk van de drie ingangen landt dus op het rapportagetype dat haar product
     in het intentieregister al noemt, en elk van de drie heeft in
     `INTENTIEVOORKEUR` (scripts/rapport/kwalificatie.mjs) een eigen
     vragenlijst — dat is de contextspecifieke conversieflow die §13 eist, en
     geen tweede register. */
  'klimaat-en-koeling': ['oplossing', 'ems-verkenning', null,
    'h1 "Koeling staat nooit stil. Uw aansluiting merkt dat als eerste."; de beschrijving noemt '
    + 'koeling, ventilatie en verwarming als bodem onder de piek en vraagt wat sturing daaraan '
    + 'verandert. INTENTIES["ems-verkenning"].rand draagt het product `klimaat`, en '
    + '/kennis/klimaatinstallatie-en-koellast droeg dit rapportagetype al'],
  'solar-carports': ['oplossing', 'zonpotentieel', null,
    'h1 "Een tweede dak, boven de auto\'s die er toch al staan."; een carport is opwek, en '
    + 'INTENTIES["zonpotentieel"].rand draagt het product `carport`. Geen vastgoedcontext: een '
    + 'carport staat bij een kantoor, een hal en een winkel, en de bezoeker kiest het type zelf'],
  'vastgoedportefeuille': ['oplossing', 'portefeuillescan', 'corporatiebezit',
    'h1 "Een portefeuille is geen groot pand. Het is een rangorde."; de pagina gaat over de '
    + 'objectlijst en de rangorde daarover. GEMETEN grond voor de vastgoedcontext: van de dertien '
    + 'VASTGOEDTYPEN dragen `portefeuille` en `corporatiebezit` entiteit `portefeuille`, en '
    + '`portefeuille` staat op in_aanvraagreis: false. `corporatiebezit` is daarmee de enige keuze '
    + 'die de aanvraagreis kan voorstellen en die het BEZIT als onderwerp neemt in plaats van één '
    + 'pand; zonder deze context stelt de pagina een portefeuillescan voor en levert de reis een '
    + 'pandrapportage (zie de toelichting bij in_aanvraagreis in scripts/rapport/contracten.mjs)'],

  /* Sectorpagina's in de wortel (de oudere industrie-* reeks) */
  'industrie-logistiek': ['sector', 'elektrificatieanalyse', 'logistiek',
    'h1 "Klaar voor een elektrische vloot. Niet voor een grotere aansluiting."; beschrijving "Voor transportbedrijven en distributiecentra"'],
  'industrie-vastgoed': ['sector', 'vastgoedenergieanalyse', 'kantoorpand',
    'beschrijving "Voor eigenaren en assetmanagers van kantoren en portefeuilles: dak, aansluiting en parkeerterrein"'],
  'industrie-vve': ['sector', 'vve-analyse', 'vve',
    'h1 "Eén voorziening voor het hele complex"; beschrijving "Voor VvE-besturen en bewoners"'],
  'industrie-recreatie': ['sector', 'collectieve-verkenning', 'gebied',
    'beschrijving "Voor vakantieparken, resorts en recreatieondernemers: accommodaties, comfort en laden binnen de aansluiting die er al ligt" — meerdere objecten op één aansluiting'],
  'industrie-residentieel': ['sector', 'portefeuillescan', 'corporatiebezit',
    'h1 "Een hele portefeuille in één traject. Niet woning voor woning."; beschrijving "Voor woningcorporaties, beleggers en verhuurders"'],

  /* Sectorpagina's onder /sectoren */
  'sectoren/automotive': ['sector', 'laadpleinanalyse', 'bedrijfspand',
    'h1 "Uw aansluiting is ontworpen voor een showroom, niet voor een laadplein"; knop "Vraag een laadanalyse aan"'],
  'sectoren/bedrijventerreinen': ['sector', 'bedrijventerreinrapportage', 'bedrijventerrein',
    'knop "Vraag een terreinanalyse aan"; h1 "Eén terrein, één voedingsgebied, allemaal apart in de rij"'],
  'sectoren/bouw': ['sector', 'netcongestieanalyse', null,
    'h1 "De bouwplaats vraagt vermogen voordat er een aansluiting ligt." — vermogen zonder aansluiting; een bouwplaats is geen van de dertien vastgoedtypen'],
  'sectoren/gebiedsontwikkeling': ['sector', 'gebiedsrapportage', 'gebied',
    'h1 "Bij nieuwbouw is de aansluiting het eerste ontwerpbesluit."; knop "Laat uw plan op capaciteit toetsen"'],
  'sectoren/horeca': ['sector', 'netcongestieanalyse', 'bedrijfspand',
    'h1 "Twee keukenpieken per dag, en de gasten laden ertussendoor."; knop "Laat uw keukenprofiel doorrekenen" — de piek op de aansluiting is het onderwerp'],
  'sectoren/opslag-en-distributie': ['sector', 'vastgoedenergieanalyse', 'logistiek',
    'h1 "Een groot dak, een volle aansluiting en koeling die nooit stopt"; knop "Vraag een locatieanalyse aan"'],
  'sectoren/parkeren': ['sector', 'laadpleinanalyse', null,
    'beschrijving "Hoe bezettingsduur, sturing en opslag bepalen hoeveel laadpunten passen"; een parkeergarage is geen van de dertien vastgoedtypen'],
  'sectoren/productie-en-industrie': ['sector', 'netcongestieanalyse', 'industrie',
    'h1 "Een productielocatie piekt op aanloop, niet op jaarverbruik."; knop "Laat uw kwartiersprofiel doorrekenen"'],
  'sectoren/retail': ['sector', 'vastgoedenergieanalyse', 'winkelcentrum',
    'h1 "Koeling, licht en laden op één winkelaansluiting."; de beschrijving noemt winkels, winkelcentra en retailvastgoed'],
  'sectoren/transport-en-wagenparken': ['sector', 'elektrificatieanalyse', 'logistiek',
    'h1 "De hele vloot thuis, één nachtvenster, één aansluiting."; knop "Laat uw wagenpark doorrekenen"'],
  'sectoren/zorgvastgoed': ['sector', 'vastgoedenergieanalyse', null,
    'h1 "Zorgvastgoed: 24 uur belast, en een deel mag niet uitvallen"; zorgvastgoed is geen van de dertien vastgoedtypen'],

  /* Toepassingen */
  'toepassingen/batterij-slim-inzetten': ['toepassing', 'batterijverkenning', null,
    'h1 "De batterij staat er. De vraag is wat hij moet doen."; de beschrijving noemt vier taken die om dezelfde capaciteit vechten'],
  'toepassingen/bestaande-aansluiting-optimaliseren': ['toepassing', 'netcongestieanalyse', null,
    'knop "Laat uw aansluiting doorrekenen"; beschrijving "Drie dingen begrenzen uw aansluiting"'],
  'toepassingen/elektrificatie-bedrijfswagens': ['toepassing', 'elektrificatieanalyse', null,
    'h1 "Uw bedrijfswagens worden elektrisch. Uw aansluiting weet dat nog niet."'],
  'toepassingen/geen-extra-transportvermogen': ['toepassing', 'netcongestieanalyse', null,
    'h1 "Geen extra transportvermogen. De wachtrij is een feit, stilstand niet."'],
  'toepassingen/laden-met-beperkte-aansluiting': ['toepassing', 'laadpleinanalyse', null,
    'h1 "De aansluiting zit vol. De laadpunten kunnen er toch komen."; knop "Laat uw laadplan doorrekenen"'],
  'toepassingen/meerdere-locaties': ['toepassing', 'portefeuillescan', 'portefeuille',
    'h1 "Eén portefeuille. Per locatie een ander antwoord."; knop "Vraag een portefeuille-analyse aan"'],
  'toepassingen/netcongestie-bij-uitbreiding': ['toepassing', 'netcongestieanalyse', null,
    'h1 "De uitbreiding is getekend. Het net geeft geen extra vermogen."'],
  'toepassingen/pieken-in-verbruik': ['toepassing', 'netcongestieanalyse', null,
    'beschrijving "Eén hoog kwartier bepaalt uw transportkosten en uw ruimte op de aansluiting"'],
  'toepassingen/processen-sturen-met-ems': ['toepassing', 'ems-verkenning', null,
    'h1 "Uw processen laten meebewegen met de ruimte op de aansluiting"; knop "Laat uw lasten inventariseren"'],
  'toepassingen/terugleverbeperking': ['toepassing', 'zonpotentieel', null,
    'h1 "Uw dak produceert meer dan u mag terugleveren"; knop "Laat uw teruglevering doorrekenen"'],

  /* Kennisartikelen */
  'kennis/batterij-dimensioneren': ['kennis', 'batterijverkenning', null,
    'h1 "Hoeveel kW en hoeveel kWh heeft uw batterij nodig?"; knop "Laat uw batterijmaat doorrekenen"'],
  'kennis/batterijdegradatie': ['kennis', 'batterijverkenning', null,
    'h1 "Batterijdegradatie: waarom het inzetprofiel de levensduur bepaalt"; knop "Laat uw inzetprofiel doorrekenen"'],
  'kennis/batterijveiligheid': ['kennis', 'batterijverkenning', null,
    'h1 "Brandveiligheid van batterijopslag bij bedrijven"; knop "Laat de opstelplaats beoordelen"'],
  'kennis/businesscase-batterij': ['kennis', 'batterijverkenning', null,
    'h1 "Wat de businesscase van een batterij werkelijk bepaalt"; knop "Laat uw businesscase doorrekenen"'],
  'kennis/ems-energiemanagementsysteem': ['kennis', 'ems-verkenning', null,
    'h1 "Wat een energiemanagementsysteem meet, regelt en beslist"'],
  'kennis/energiehandel-en-flexibiliteit': ['kennis', 'ems-verkenning', null,
    'knop "Laat uw inzetstrategie doorrekenen"; de beschrijving gaat over deelname en aggregatie, niet over de maat van een batterij'],
  'kennis/energieprestatie-meten': ['kennis', 'ems-verkenning', null,
    'h1 "Energieprestatie meten: wat u vastlegt voordat u ingrijpt"; knop "Laat uw meetgegevens doorrekenen"'],
  'kennis/klimaatinstallatie-en-koellast': ['kennis', 'ems-verkenning', null,
    'h1 "Koellast, ventilatie en klimaat: de vlakke bodem onder uw piek"; knop "Laat uw koellast '
    + 'doorrekenen" — de pagina gaat over welke klimaatlasten te sturen zijn en welke groepen met '
    + 'opzet buiten de regeling blijven, en dat is de invoer van een EMS-verkenning'],
  'kennis/kw-versus-kwh': ['kennis', 'netcongestieanalyse', null,
    'beschrijving "bepaalt of u een probleem met uw aansluiting heeft of met uw energierekening"'],
  'kennis/laadinfrastructuur-dimensioneren': ['kennis', 'laadpleinanalyse', null,
    'h1 "Laadinfrastructuur dimensioneren: drie vragen bepalen het ontwerp"; knop "Laat uw laadbehoefte doorrekenen"'],
  'kennis/load-balancing': ['kennis', 'laadpleinanalyse', null,
    'knop "Laat uw laadplein doorrekenen"; de beschrijving gaat over verdeelstrategie en fasebalans'],
  'kennis/netaansluiting-aanvragen': ['kennis', 'netcongestieanalyse', null,
    'h1 "Een netaansluiting aanvragen of verzwaren"; knop "Laat uw aanvraag onderbouwen"'],
  /* DE LANDELIJKE DAKANALYSE — EEN GEBIEDSVRAAG EN GEEN PANDVRAAG.
     Deze pagina viel zonder rij op `paginatype: overig` met
     `rapportagetype: null`, en dan levert `conversieVoor()` null: een
     gepubliceerde pagina buiten de conversielaag. Dat is precies de val die
     het blok boven de pSEO-families beschrijft, en zij werd op 8 december 2026
     door `conversie.test.mjs` gevonden — de dag dat de pagina live ging.

     `gebiedsrapportage` EN NIET `zonpotentieel`, en dat is een inhoudelijke
     keuze met een grond. De pagina zegt met opzet NIETS over een individueel
     pand en NIETS over kWp; haar hele onderwerp is de som over een
     terreingrens. Een zonpotentieelrapport is per object en zou dus een
     andere vraag beantwoorden dan de pagina stelt.

     EN NIET `bedrijventerreinrapportage`, hoe goed die naam hier ook past: die
     vlag staat in data/seo/vlaggen.json UIT op G5_BELOFTE. Zou deze rij hem
     toch gebruiken, dan belooft de pagina een afbakening die de motor niet
     levert. Gaat die vlag aan, dan hoort deze rij mee te veranderen — net als
     de afleiding voor de 804 terreinpagina's. */
  'kennis/dakvlak-op-bedrijventerreinen': ['kennis', 'gebiedsrapportage', 'gebied',
    'h1 over het dakvlak op 3.586 bedrijventerreinen — een som over een terreingrens, dus een '
    + 'gebiedsvraag; bedrijventerreinrapportage staat UIT op G5_BELOFTE'],
  'kennis/netcongestie-uitgelegd': ['kennis', 'netcongestieanalyse', null,
    'h1 "Netcongestie: waar in het net de grens werkelijk zit"'],
  'kennis/normen-en-keuringen': ['kennis', null, null,
    'h1 "Keuringen, inspecties en het dossier van uw installatie"; knop "Laat uw dossier nalopen" — geen van de veertien conversieproducten levert een keuringsdossier'],
  'kennis/peak-shaving': ['kennis', 'netcongestieanalyse', null,
    'h1 "Peak shaving: de piek afvlakken in plaats van inkopen"; knop "Laat uw pieken doorrekenen"'],
  'kennis/subsidiemechanismen': ['kennis', 'subsidieverkenning', null,
    'h1 "Hoe een subsidieregeling werkt, en wanneer hij geld oplevert"; knop "Laat uw investering doorrekenen"'],
  /* EEN REGELING MET EEN EIGEN PAGINA. `_subsidiepaginas` in
     data/seo/nationaal-doel.json zegt dat routes onder /subsidies/<regeling>
     daar NIET vooraf worden vastgelegd, en noemt de voorwaarde waaronder zij
     er wél in komen: "een handmatig geverifieerd inhoudsbestand dat aantoont
     dat de regeling bestaat, met bron-URL en brondatum". Dat bestand is
     data/inhoud/subsidie/sprila.json; alle vijf claims daarin dragen
     bron_url https://www.rvo.nl/.../sprila-aanschaf met brondatum 2026-12-05.
     Het besluit staat hier en niet in nationaal-doel.json omdat dát register
     zichzelf uitdrukkelijk NIET de plek voor deze routes noemt.
     `kennis` en niet `overzicht`: de pagina behandelt één regeling met haar
     eigen cijfers en verwijst voor de rest naar de hub, zij somt geen
     regelingen op. Zonder dit besluit viel zij op paginatype `overig` met
     rapportagetype null — en dan levert conversieVoor() null en staat een
     commerciële landingspagina buiten de conversielaag. */
  'subsidies/sprila': ['kennis', 'subsidieverkenning', null,
    'h1 "SPRILA — subsidie voor private laadinfrastructuur en stationaire batterijen"; de pagina '
    + 'draagt de loketdata, het budget van 122,5 miljoen euro en de overtekening per categorie, '
    + 'en vraagt de lezer om zijn investering te laten doorrekenen'],
  'subsidies/flex-e': ['kennis', 'subsidieverkenning', null,
    'h1 "Flex-e — subsidie voor flexibiliteitsmaatregelen, en waar die regeling nu staat"; de '
    + 'pagina draagt de loketperiode, 40 procent tot 300.000 euro en een budget dat op 16 oktober '
    + '2026 op nul stond, en vraagt om de flexibiliteit zonder regeling door te rekenen'],
  'subsidies/svve': ['kennis', 'vve-analyse', null,
    'h1 "SVVE — de regeling voor verenigingen van eigenaars, en wat er van het budget over is"; de '
    + 'pagina draagt de budgetstand per 31 oktober 2026 met 42.886.348 euro nog beschikbaar. '
    + 'Rapportagetype `vve-analyse` en niet `subsidieverkenning`: de doelgroep is een VvE, een '
    + 'woonvereniging of een wooncooperatie, en dat is exact de entiteit van dat type'],
  'subsidies/dumava': ['kennis', 'vastgoedenergieanalyse', null,
    'h1 "DUMAVA — waarom een integraal project twee keer zo veel subsidie krijgt als een losse '
    + 'maatregel"; de pagina draagt de percentages 20/30/40 en het maximum van 1,5 miljoen euro. '
    + 'Rapportagetype `vastgoedenergieanalyse`: de regeling gaat over een GEBOUW en de vraag is wat '
    + 'daar integraal haalbaar is'],
  'subsidies/sde-plus-plus': ['kennis', 'zonpotentieel', null,
    'h1 "SDE++ — waarom dit geen subsidie op uw investering is maar op uw productie"; de pagina legt '
    + 'het verschil tussen exploitatie- en investeringssubsidie uit. Rapportagetype `zonpotentieel`: '
    + 'de vraag die vóór deze regeling komt is hoeveel een dak opwekt en hoeveel daarvan zelf wordt '
    + 'gebruikt'],
  'subsidies/eia': ['kennis', 'subsidieverkenning', null,
    'h1 "EIA — energie-investeringsaftrek: een aftrekpost van 40 procent, geen subsidie van 40 '
    + 'procent"; de pagina legt het verschil tussen aftrekpost en uitkering uit en benoemt vijf '
    + 'velden die op de bron niet stonden'],
  'kennis/terugleverbeperking': ['kennis', 'zonpotentieel', null,
    'h1 "Terugleverbeperking: wat u werkelijk kwijtraakt"; knop "Laat uw afregelverlies doorrekenen"'],
  'kennis/transportvermogen-versus-aansluitwaarde': ['kennis', 'netcongestieanalyse', null,
    'h1 "Drie grenzen op één aansluiting, en ze zijn niet hetzelfde"; knop "Laat uw aansluitgegevens doorrekenen"'],
  'kennis/warmtepomp-en-piekvermogen': ['kennis', 'elektrificatieanalyse', null,
    'h1 "Een warmtepomp verplaatst uw winterpiek van gas naar elektriciteit"; knop "Laat uw '
    + 'winterpiek doorrekenen" — de pagina gaat over wat een elektrificatiestap met het '
    + 'piekvermogen van de aansluiting doet, en dat is exact de vraag van een elektrificatieanalyse'],

  /* Overzichten en hubs */
  kennis: ['overzicht', 'netcongestieanalyse', null,
    'knop "Laat uw profiel doorrekenen"; h1 "Kennisbank: de begrippen, de grenzen en de rekenregels"'],
  sectoren: ['overzicht', 'netcongestieanalyse', null,
    'h1 "Elke sector loopt op een eigen manier tegen de aansluiting aan"; knop "Laat uw profiel doorrekenen"'],
  toepassingen: ['overzicht', 'netcongestieanalyse', null,
    'h1 "Welk probleem heeft u? Vermogen, energie of gelijktijdigheid."; knop "Laat uw knelpunt doorrekenen"'],
  regios: ['overzicht', 'gebiedsrapportage', 'gebied',
    'beschrijving "per provincie en gemeente, met de officiële cijfers over bedrijvigheid, bedrijventerreinen en netbeheerder per gebied"'],
  subsidies: ['overzicht', 'subsidieverkenning', null,
    'h1 "Subsidies en regelingen: wat een batterij wel en niet subsidiabel maakt"; knop "Laat uw investering doorrekenen"'],
  projecten: ['overzicht', null, null,
    'h1 "Opgeleverde projecten: batterijopslag, zonnepanelen en laadpalen bij bedrijven." — een bewijsoverzicht; de pagina vraagt geen gegevens over een locatie van de bezoeker'],
  nieuws: ['nieuws', null, null,
    'beschrijving "De eerste berichten verschijnen binnenkort" — een leeg nieuwsoverzicht zonder eigen datavraag'],

  /* Bedrijf, conversie, juridisch, foutpagina */
  'over-ons': ['overig', null, null,
    'h1 "Eén partij voor het hele energiesysteem." — een bedrijfspagina; nationaal-doel.json noemt het type "bedrijf", dat niet in de vaste paginatypelijst staat'],
  contact: ['contact', null, null,
    'h1 "Plan een gesprek." en het enige andere <form> op de site — dit is de bestemming van conversie, niet de bron van een rapportagevraag'],
  privacy: ['juridisch', null, null, 'titel "Privacyverklaring"'],
  'algemene-voorwaarden': ['juridisch', null, null, 'titel "Algemene voorwaarden"'],
  cookiebeleid: ['juridisch', null, null, 'titel "Cookiebeleid"'],
  404: ['overig', null, null,
    'h1 "Deze pagina bestaat niet (meer)." — een foutpagina zonder canonical'],
};

/* ---------------------------------------------------------- DOELGROEPEN
   Pagina's die hun lezer letterlijk benoemen beginnen de beschrijving met
   "Voor X:". Die vorm wordt geknipt in plaats van geraden. Daarna een
   signaaltabel voor pagina's die de lezer noemen zonder die vorm. Wat geen
   van beide oplevert blijft leeg mét reden. */
const DOELGROEP_LETTERLIJK = /\bVoor ([^:]{3,120}):/;

const DOELGROEPSIGNALEN = [
  [/dealerbedrijven|showroom/i, 'dealerbedrijven'],
  [/parkmanagement/i, 'parkmanagement en terreinbesturen'],
  [/\bvve\b|vve-bestuur/i, 'VvE-besturen'],
  [/woningcorporatie|verhuurder|belegger/i, 'woningcorporaties, beleggers en verhuurders'],
  [/zorginstelling|zorgvastgoed|thuiszorg/i, 'beheerders van zorgvastgoed'],
  [/hotel|restaurant|horeca|keukenprofiel/i, 'hotels, restaurants en andere horeca'],
  [/winkel|winkelcentra|retailvastgoed/i, 'winkels, winkelcentra en retailvastgoed'],
  [/distributiecentr|koelhuis|warehous/i, 'distributiecentra en koelhuizen'],
  [/maakindustrie|productielocatie|ploegwissel/i, 'maakindustrie en productielocaties'],
  [/bouwplaats|bouwvoorziening/i, 'aannemers en bouwplaatsorganisaties'],
  [/projectontwikkel|nieuwbouw|gebiedsontwikkeling/i, 'projectontwikkelaars en gebiedsontwikkelaars'],
  [/parkeergarage|parkeerterrein/i, 'exploitanten van parkeergarages en parkeerterreinen'],
  [/wagenpark|\bvloot\b|bedrijfswagens|transportbedrijf/i, 'transportbedrijven en wagenparkbeheerders'],
  [/portefeuille|assetmanager/i, 'vastgoedeigenaren en assetmanagers'],
  [/\bbedrijven\b|zakelijke|ondernemer/i, 'bedrijven met een eigen zakelijke aansluiting'],
];

/* De dominante bedrijfstak die de gemeentepagina's zelf in hun beschrijving
   noemen: "relatief veel handel", "gemengd profiel". Dat is geen schatting
   maar een gemeten CBS-afleiding die al in de pagina staat. */
const BEDRIJFSTAK_IN_BESCHRIJVING = /\b(relatief veel [a-zà-ÿ ,en]+?|gemengd profiel)\./i;

/* ------------------------------------------------------- VASTGOEDSIGNALEN
   Alleen gebruikt voor pagina's die niet in ROUTEBESLUITEN staan en geen
   regio zijn: de zestien projectpagina's. De sleutels zijn die van
   VASTGOEDTYPEN uit contracten.mjs; de code controleert dat bij het laden. */
const VASTGOEDSIGNALEN = [
  ['portefeuille', /woningportefeuille|portefeuille/i],
  ['kantoorpand', /kantoorpand|kantoren/i],
  ['bedrijfspand', /bedrijfspand|bedrijfsdak/i],
  ['complex', /wooncomplex|woongebouw|één complex|groot complex|woningen verduurzaamd/i],
  ['vve', /\bvve\b/i],
  ['logistiek', /distributiecentrum|logistiek/i],
  ['industrie', /maakindustrie|productielocatie/i],
  ['winkelcentrum', /winkelcentrum/i],
  ['supermarkt', /supermarkt/i],
  ['bedrijventerrein', /bedrijventerrein/i],
  ['gebied', /\bpark\b|accommodaties|vakantiepark|resort/i],
];

/* ============================================================================
   LEZEN
   ========================================================================== */

function leesJson(pad) {
  return JSON.parse(readFileSync(join(WORTEL, pad), 'utf8'));
}

/** Alle publieke HTML-pagina's, gesorteerd op repopad. */
export function zoekPaginas(wortel = WORTEL) {
  const uit = new Set(UITGESLOTEN_MAPPEN);
  const gevonden = [];
  (function loop(map) {
    for (const item of readdirSync(map, { withFileTypes: true })) {
      if (item.name.startsWith('.')) continue;
      const pad = join(map, item.name);
      if (item.isDirectory()) {
        if (uit.has(item.name)) continue;
        loop(pad);
      } else if (item.name.endsWith('.html')) {
        gevonden.push(relative(wortel, pad));
      }
    }
  })(wortel);
  return gevonden.sort();
}

const ontdoeTags = (s) => s.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

/* De entiteiten in HTML-attributen. Beperkt tot wat in deze repo voorkomt;
   een onbekende entiteit blijft letterlijk staan en valt dus op. */
const ENTITEITEN = { '&amp;': '&', '&quot;': '"', '&#39;': "'", '&lt;': '<', '&gt;': '>', '&nbsp;': ' ' };
const ontdoeEntiteiten = (s) => s.replace(/&(amp|quot|#39|lt|gt|nbsp);/g, (m) => ENTITEITEN[m]);
const schoon = (s) => (s == null ? null : ontdoeEntiteiten(ontdoeTags(s)) || null);

function eerste(html, re) {
  const m = html.match(re);
  return m ? schoon(m[1]) : null;
}

/** Alles wat uit één pagina te MÉTEN valt, zonder enige interpretatie. */
export function leesPagina(bestand, wortel = WORTEL) {
  const html = readFileSync(join(wortel, bestand), 'utf8');

  const knoppen = [...html.matchAll(/<a\b([^>]*class="[^"]*\bve-btn\b[^"]*"[^>]*)>([\s\S]*?)<\/a>/gi)]
    .map((m) => ({
      href: ontdoeEntiteiten((m[1].match(/href="([^"]*)"/) || [])[1] || ''),
      tekst: schoon(m[2]) || '',
    }))
    /* Dezelfde knop staat vaak twee keer op een pagina (boven en onder).
       Eén keer noteren is genoeg; de telling zou anders ruis zijn. */
    .filter((k, i, a) => a.findIndex((x) => x.href === k.href && x.tekst === k.tekst) === i);

  const schemaBlokken = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)]
    .map((m) => {
      try { return JSON.parse(m[1]); } catch { return null; }
    })
    .filter(Boolean);

  return {
    bestand,
    titel: eerste(html, /<title>([\s\S]*?)<\/title>/i),
    h1: eerste(html, /<h1[^>]*>([\s\S]*?)<\/h1>/i),
    beschrijving: eerste(html, /<meta name="description" content="([^"]*)"/i),
    og_titel: eerste(html, /<meta property="og:title" content="([^"]*)"/i),
    og_beschrijving: eerste(html, /<meta property="og:description" content="([^"]*)"/i),
    robots: eerste(html, /<meta name="robots" content="([^"]*)"/i),
    canonical: eerste(html, /<link rel="canonical" href="([^"]*)"/i),
    doorverwijzing: eerste(html, /<meta http-equiv="refresh" content="[^"]*url=([^"]*)"/i),
    heeft_formulier: /<form\b/i.test(html),
    knoppen,
    schema: schemaBlokken,
  };
}

/** Het pad zoals de site hem serveert. Gevalideerd tegen de canonical. */
export function urlVoor(bestand) {
  if (bestand === 'index.html') return '/';
  return `/${bestand.replace(/\.html$/, '')}`;
}

/* ============================================================================
   AFLEIDEN
   ========================================================================== */

/**
 * De velden waaruit signalen mogen worden gelezen — en geen andere. Elk veld
 * houdt zijn naam, zodat bij elk gevonden signaal te zeggen is waar het stond.
 * De body van de pagina zit er bewust NIET in: een voorbeeldalinea mag geen
 * product toekennen.
 *
 * @returns {{veld: string, tekst: string}[]}
 */
function paginavelden(p) {
  const velden = [
    ['titel', p.titel],
    ['h1', p.h1],
    ['beschrijving', p.beschrijving],
    ['og:title', p.og_titel],
    ['og:description', p.og_beschrijving],
    ['pad', p.bestand.replace(/[/.-]/g, ' ')],
  ];
  for (const k of p.knoppen) velden.push(['knoptekst', k.tekst]);
  for (const blok of p.schema) {
    for (const knoop of blok['@graph'] || [blok]) {
      for (const veld of ['name', 'description', 'headline']) {
        if (typeof knoop[veld] === 'string') velden.push([`schema.org ${knoop['@type']}.${veld}`, knoop[veld]]);
      }
    }
  }
  return velden.filter(([, t]) => t).map(([veld, tekst]) => ({ veld, tekst }));
}

/** Alle paginavelden als één string — voor signalen die geen herkomst nodig hebben. */
const alleTekst = (velden) => velden.map((v) => v.tekst).join(' · ');

/**
 * De producten die de pagina raakt, met per product het veld waarin het
 * signaal stond. De uitsluiting bij `batterij` bestaat omdat "opslag en
 * distributie" over goederen gaat, niet over elektriciteit.
 */
/**
 * Vuurt het signaal van deze productsleutel op deze tekst?
 *
 * Eén plek voor de twee vormen die `PRODUCTSIGNALEN` kent — een losse regexp
 * of een `{treffer, uitgesloten}`-paar — zodat een tweede lezer van de tabel
 * de uitsluiting niet kan vergeten.
 */
export function productsignaalVuurt(sleutel, tekst) {
  const sig = PRODUCTSIGNALEN[sleutel];
  if (!sig) return false;
  const treffer = sig instanceof RegExp ? sig : sig.treffer;
  if (!treffer.test(tekst)) return false;
  if (!(sig instanceof RegExp) && sig.uitgesloten.test(tekst)) return false;
  return true;
}

function productenVoor(velden) {
  const alles = alleTekst(velden);
  const raak = [];
  const herkomst = {};
  for (const sleutel of PRODUCTSLEUTELS) {
    const sig = PRODUCTSIGNALEN[sleutel];
    const treffer = sig instanceof RegExp ? sig : sig.treffer;
    if (!treffer.test(alles)) continue;
    if (!(sig instanceof RegExp) && sig.uitgesloten.test(alles)) continue;
    const bron = velden.find((v) => treffer.test(v.tekst)
      && (sig instanceof RegExp || !sig.uitgesloten.test(v.tekst)));
    raak.push(sleutel);
    herkomst[sleutel] = bron ? bron.veld : 'meerdere velden samen';
  }
  return { producten: raak, herkomst };
}

/** De naam die het schema.org-blok als verzorgingsgebied noemt, of null. */
function landUitSchema(p) {
  for (const blok of p.schema) {
    for (const knoop of blok['@graph'] || [blok]) {
      const geb = knoop.areaServed;
      if (geb && geb['@type'] === 'Country' && typeof geb.name === 'string') return geb.name;
    }
  }
  return null;
}

function doelgroepVoor(p, tekst, geografie, gemeentelijkeBedrijfstak) {
  if (geografie.niveau === 'gemeente' && geografie.naam && gemeentelijkeBedrijfstak) {
    return {
      doelgroep: `bedrijven in ${geografie.naam} — ${gemeentelijkeBedrijfstak}`,
      grond: 'de beschrijving van de pagina noemt het bedrijvigheidsprofiel van deze gemeente',
    };
  }
  if (geografie.niveau === 'gemeente' || geografie.niveau === 'provincie') {
    return {
      doelgroep: `bedrijven in ${geografie.naam}`,
      grond: 'h1 "Energie-infrastructuur voor bedrijven in ' + geografie.naam + '"',
    };
  }
  const letterlijk = (p.beschrijving || '').match(DOELGROEP_LETTERLIJK);
  if (letterlijk) {
    return { doelgroep: letterlijk[1].trim(), grond: 'de beschrijving begint met "Voor ...:" en benoemt de lezer zelf' };
  }
  for (const [re, naam] of DOELGROEPSIGNALEN) {
    if (re.test(tekst)) return { doelgroep: naam, grond: `signaal "${re.source.split('|')[0]}" in titel, h1, beschrijving of knoptekst` };
  }
  return { doelgroep: null, grond: 'titel, h1, beschrijving, knopteksten en schema.org benoemen geen lezer' };
}

/** Besluit voor pagina's die niet in ROUTEBESLUITEN staan: regio en project. */
function regelBesluit(bestand, p, tekst, producten, geo) {
  const delen = bestand.split('/');

  if (delen[0] === 'regios' && delen.length === 3) {
    return ['gemeente', 'gebiedsrapportage', 'gebied',
      `pad regios/<provincie>/<gemeente> en h1 "${p.h1}" — één gemeente als gebied`];
  }
  if (delen[0] === 'regios' && delen.length === 2) {
    return ['regio', 'gebiedsrapportage', 'gebied',
      `pad regios/<provincie> en h1 "${p.h1}" — één provincie als gebied`];
  }
  /* EEN BEDRIJVENTERREIN IS EEN GEBIED, en het rapportagetype is dat van een
     gebied en niet dat van een pand. Deze regel staat hier en niet in
     ROUTEBESLUITEN omdat er 863 van zijn: een handmatige rij per route zou een
     register opleveren dat bij elke selectieronde opnieuw moet worden getypt,
     en dat is precies wat §4 van de negende opdracht verbiedt.

     `gebiedsrapportage` en niet `bedrijventerreinrapportage`: die laatste vlag
     staat in data/seo/vlaggen.json UIT op G5_BELOFTE — er is geen
     terreinmodule en geen terreingrens, dus een rapportage die zich zo noemt
     belooft een afbakening die er niet is. Een gebiedsrapportage over de
     gemeente waarin het terrein ligt, is wél wat de motor levert. Zodra die
     vlag aangaat, hoort dit type mee te veranderen; `conversie.test.mjs`
     bewaakt de koppeling tussen vlag en type. */
  /* DE pSEO-FAMILIES, OP PAD. Zelfde grond als bij de bedrijventerreinen
     hieronder: er zijn er te veel voor een rij per route in ROUTEBESLUITEN, en
     een handmatige rij per publicatie is precies de afhankelijkheid die §6 van
     de tiende opdracht verbiedt.

     HET RAPPORTAGETYPE KOMT UIT `FAMILIE_RAPPORTAGETYPE` in
     scripts/seo/pseo/kandidaten.mjs en is hier niet opnieuw gekozen: die tabel
     draagt per familie het type MET de reden waarom dat type bij die belofte
     past. Gemeten op 7 december 2026: netbeheerder en transportvorm dragen
     `ems-verkenning`, verplichting `vastgoedenergieanalyse`. Wijkt deze
     afleiding daarvan af, dan belooft de pagina een andere rapportage dan de
     kandidaat waaruit zij is gegenereerd.

     ZONDER DEZE REGELS VIEL DE PAGINA OP `paginatype: overig` MET
     `rapportagetype: null`, en dan levert `conversieVoor()` null: een
     commerciële landingspagina buiten de conversielaag. Poort 13 en de
     conversietoets betrapten dat op zeven pagina's in één keer. */
  if (delen[0] === 'netbeheerders' && delen.length === 2) {
    return ['kennis', 'ems-verkenning', null,
      `pad netbeheerders/<netbeheerder> en h1 "${p.h1}" — de transportvormen van één `
      + 'netbeheerder; rapportagetype uit FAMILIE_RAPPORTAGETYPE.netbeheerder'];
  }
  if (delen[0] === 'transportvormen' && delen.length === 2) {
    return ['kennis', 'ems-verkenning', null,
      `pad transportvormen/<vorm> en h1 "${p.h1}" — één transportvorm of flexibiliteitsregeling; `
      + 'rapportagetype uit FAMILIE_RAPPORTAGETYPE.transportvorm'];
  }
  if (delen[0] === 'verplichtingen' && delen.length === 2) {
    /* DE DERDE WAARDE IS `vastgoedcontext` EN MOET EEN SLEUTEL IN
       VASTGOEDTYPEN ZIJN — niet een entiteitsoort. Hier stond `'pand'` en dat
       liet `classificeerAlles()` omvallen op
       `VASTGOEDTYPEN[vastgoedcontext].label` van undefined; de hele keten
       stopte bij classificeer. Een verplichtingenpagina meet geen vastgoedtype
       (zij geldt voor elk pand dat aan de criteria voldoet), dus hij blijft
       leeg — met de grond erbij, zoals elke andere lege waarde hier. */
    return ['kennis', 'vastgoedenergieanalyse', null,
      `pad verplichtingen/<verplichting> en h1 "${p.h1}" — één wettelijke verplichting met de `
      + 'grens uit de regeling; rapportagetype uit FAMILIE_RAPPORTAGETYPE.verplichting'];
  }
  if (delen[0] === 'bedrijventerreinen' && delen.length === 3) {
    /* ══ HET TYPE IS OP 8 DECEMBER 2026 VERZET, EN DE OUDE GROND IS VERVALLEN ══
       Hier stond `['gemeente', 'gebiedsrapportage', 'gebied', …]` met als
       grond: "`gebiedsrapportage` en niet `bedrijventerreinrapportage`: die
       laatste vlag staat in data/seo/vlaggen.json UIT op G5_BELOFTE — er is
       geen terreinmodule en geen terreingrens, dus een rapportage die zich zo
       noemt belooft een afbakening die er niet is."

       DIE TWEE ONTBREKENDE DINGEN ZIJN ER NU, en dat is gemeten en niet
       aangenomen: `scripts/rapport/module-terrein.mjs` levert een hoofdstuk
       over één terrein, met het IBIS-register, de terreingrens uit
       data/bedrijventerreinen/terreingrenzen.json, de panden binnen die grens
       en — waar gemeten — vier gescheiden oppervlakken. De engine laat de
       module alleen bij dit vastgoedtype draaien (`alleenBij`), dus de
       modulelijst van de twee typen loopt werkelijk uiteen.

       `vastgoedcontext: 'bedrijventerrein'` EN NIET MEER `'gebied'`. Dit veld
       wordt de parameter `type=`, en die kiest het vastgoedtype in de
       aanvraagreis. Met `gebied` kwam de bezoeker op een gemeentevraag en
       bleef het terreinveld verborgen — dan is de terreinnaam die deze pagina
       meestuurt nergens te laten landen. `bedrijventerrein` staat in
       `TYPEN_GEBIED` in aanvraag/aanvraag.js en in VASTGOEDTYPEN met
       `in_aanvraagreis` waar, dus is dit voorstel over te nemen.

       WAT DE PAGINA BELOOFT, HANGT NOG AAN DE VLAG en niet aan deze regel:
       staat `bedrijventerreinrapportage` uit, dan valt `conversieVoor()` terug
       op een propositie en bewaart hij dit type in `rapportagetype=`. */
    return ['gemeente', 'bedrijventerreinrapportage', 'bedrijventerrein',
      `pad bedrijventerreinen/<gemeente>/<terrein> en h1 "${p.h1}" — één bedrijventerrein, `
      + 'met de gemeente als bovenliggend gebied en de registernaam van het terrein erbij'];
  }
  if (/^project-/.test(delen[0]) && delen.length === 1) {
    /* Een projectpagina is bewijs. Zijn conversieproduct is het rapportage-
       type dat bij het beschreven systeem hoort, afgeleid uit de producten
       die in titel, h1 en beschrijving staan. */
    const vastgoed = VASTGOEDSIGNALEN.find(([, re]) => re.test(tekst))?.[0] ?? null;
    let type;
    if (vastgoed === 'portefeuille' || vastgoed === 'corporatiebezit') type = 'portefeuillescan';
    else if (vastgoed === 'gebied') type = 'collectieve-verkenning';
    else if (producten.includes('batterij')) type = 'netcongestieanalyse';
    else if (producten.includes('zon')) type = 'zonpotentieel';
    else type = 'netcongestieanalyse';
    const grond = `projectpagina; gemeten producten in titel, h1 en beschrijving: ${producten.join(', ') || 'geen'}`
      + (vastgoed ? `; vastgoedsignaal "${vastgoed}"` : '; geen vastgoedtype genoemd');
    return ['project', type, vastgoed, grond];
  }
  /* De zestien doorverwijsstubs: noindex plus een meta refresh naar hun
     opvolger. Ze dragen de intentie van een oude URL en converteren niet
     zelf — dat doet de opvolger. */
  if (p.doorverwijzing) {
    return ['overig', null, null,
      `noindex met meta refresh naar ${p.doorverwijzing} — een doorverwijsstub die een oude URL in leven houdt`];
  }
  return ['overig', null, null, 'geen routebesluit en geen regel van toepassing'];
}

/* ============================================================================
   ROUTE → HET EXACTE TERREIN, UIT TWEE BESTANDEN DIE AL BESTONDEN
   ----------------------------------------------------------------------------
   §3 van de dertiende opdracht: "Gebruik de exacte terreinidentificatie vanuit
   de landingspagina en niet uitsluitend de gemeentenaam." De pagina WEET welk
   terrein zij beschrijft — zij is eruit gegenereerd — maar de classificatie
   droeg daar niets van, en de conversieknop dus ook niet.

   TWEE BESTANDEN, EN GEEN DERDE WAARHEID:
     data/seo/terreinselectie.json     route → rin, voor alle 3.646 terreinen
     data/bedrijventerreinen/ibis-kenmerken.json   rin → de REGISTERNAAM

   DE NAAM EN NIET DE RIN GAAT MEE IN DE URL, en dat is een keuze met een
   meting eronder. `kiesTerrein()` in scripts/rapport/module-terrein.mjs zoekt
   op genormaliseerde naam binnen de gemeente, en weigert mét kandidatenlijst
   zodra een naam op meer dan één terrein past. Gemeten op 8 december 2026: van
   de 3.646 terreinen zitten er 6 in zo'n botsing (drie paren, in de gemeenten
   1966, 1978 en 0715). Die zes krijgen dus een eerlijke VRAAG en geen gok, en
   de overige 3.640 een exacte treffer. Een RIN in een zichtbaar tekstveld zou
   voor de bezoeker niets betekenen; een extra aanvraagveld voor de RIN zou een
   vijfde schakel aan de keten toevoegen voor die zes gevallen.

   BEIDE BESTANDEN ZIJN OPTIONEEL. Ontbreekt er één, dan draagt de pagina geen
   terreinnaam en staat dat zo in `geografie.terrein_grond` — nooit geraden, en
   nooit stil.
   ========================================================================== */
export function terreinenPerRoute(wortel = WORTEL) {
  const uit = new Map();
  const selectiepad = join(wortel, 'data', 'seo', 'terreinselectie.json');
  const ibispad = join(wortel, 'data', 'bedrijventerreinen', 'ibis-kenmerken.json');
  if (!existsSync(selectiepad) || !existsSync(ibispad)) return uit;
  try {
    const selectie = JSON.parse(readFileSync(selectiepad, 'utf8'));
    const ibis = JSON.parse(readFileSync(ibispad, 'utf8'));
    const naamPerRin = new Map();
    for (const rijen of Object.values(ibis.per_gemeente ?? {})) {
      for (const r of rijen) if (r?.rin != null) naamPerRin.set(String(r.rin), r.naam ?? null);
    }
    for (const t of selectie.terreinen ?? []) {
      if (!t?.route || t.rin == null) continue;
      const naam = naamPerRin.get(String(t.rin));
      if (!naam) continue;   // een route zonder registernaam draagt niets, en zegt dat
      uit.set(t.route, { naam, rin: String(t.rin) });
    }
  } catch { return new Map(); }
  return uit;
}

function geografieVoor(bestand, p, gemeenten, provincies, plaatsen, terreinen = new Map()) {
  const delen = bestand.split('/');

  if (delen[0] === 'regios' && delen.length === 3) {
    const slug = delen[2].replace(/\.html$/, '');
    const g = gemeenten.find((x) => x.slug === slug && x.provincie_slug === delen[1]);
    if (g) return { niveau: 'gemeente', naam: g.naam, plaats: null, bron: 'data/geo/gemeenten.json via de slug in het pad' };
    return { niveau: 'geen', naam: null, plaats: null, bron: null, grond: `slug "${slug}" staat niet in gemeenten.json` };
  }
  if (delen[0] === 'regios' && delen.length === 2) {
    const slug = delen[1].replace(/\.html$/, '');
    const pr = provincies.find((x) => x.slug === slug);
    if (pr) return { niveau: 'provincie', naam: pr.naam, plaats: null, bron: 'data/geo/provincies.json via de slug in het pad' };
    return { niveau: 'geen', naam: null, plaats: null, bron: null, grond: `slug "${slug}" staat niet in provincies.json` };
  }

  /* ══ EEN TERREINPAGINA LIGT IN EEN GEMEENTE, EN DAT STOND ER NIET ═════════
     GEMETEN OP 8 DECEMBER 2026 op /bedrijventerreinen/emmen/bargermeer. De
     classificatie zei `niveau: land, naam: Nederland, bron: schema.org
     areaServed op de pagina zelf` — de terugval, want er was geen padregel voor
     deze familie. Gevolg in de commerciële keten, en dat is waar het pijn doet:
     de conversieknop kreeg `intentie=zakelijke energie-infrastructuur in
     NEDERLAND` en GEEN `gebied`-parameter, terwijl de gemeentepagina van
     dezelfde gemeente `gebied=Emmen` meegeeft. Een bezoeker die op een
     terreinpagina klikt, kwam dus bij een aanvraagformulier dat niet wist uit
     welk gebied hij kwam.

     §11 van docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md vraagt
     de keten "Website → CTA → dynamische kwalificatie → persoonlijke
     rapportage" per familie te controleren. Dit is wat die controle vond.

     DE GEMEENTE KOMT UIT DE SLUG IN HET PAD, net als bij regios/: de route is
     `bedrijventerreinen/<gemeenteslug>/<terrein>` en `genereer-terreinen.mjs`
     bouwt die slug uit data/geo/gemeenten.json. Staat de slug daar niet, dan is
     dat een eigen uitkomst met de reden erbij en niet een stille terugval naar
     Nederland.

     WAAROM NIVEAU `gemeente` EN NIET `terrein`. De rapportage die deze pagina
     belooft wordt OPGEMAAKT over de gemeente: de rapportagemotor is op
     gemeentecode gesleuteld, en `gebied=<gemeente>` levert dus de rapportage
     die werkelijk gemaakt kan worden. `van=<route>` houdt bij vanaf welk
     terrein de bezoeker kwam.

     EN DAARNAAST REIST NU HET TERREIN ZELF MEE — dat ontbrak, en de oude grond
     hier is op 8 december 2026 achterhaald. Er stond: "Zou hier `terrein`
     staan met de terreinnaam, dan droeg de knop een gebied dat de motor niet
     kan opzoeken." Dat was waar zolang er geen terreinlaag bestond. §3 van de
     dertiende opdracht heeft die er gezet: `vulTerrein()` zoekt het terrein op
     met de gemeentecode ÉN de naam uit de aanvraag, en de terreinmodule maakt
     er een eigen hoofdstuk van.

     DE TWEE BLIJVEN GESCHEIDEN, en dat is precies wat de oude grond goed zag:
     `niveau` en `naam` houden de GEMEENTE — dat is het gebied waarover de
     rapportage wordt opgemaakt en wat in `gebied=` komt. Het terrein staat in
     een EIGEN veld, en vult in de aanvraagreis een eigen veld. Zou de
     terreinnaam in `geografie.naam` landen, dan zou `gebied=Bargermeer` de
     gemeentezoekopdracht laten mislukken — een gemeente met die naam bestaat
     niet. */
  if (delen[0] === 'bedrijventerreinen' && delen.length === 3) {
    const slug = delen[1];
    const route = bestand.replace(/\.html$/, '');
    const t = terreinen.get(route) ?? null;
    const g = gemeenten.find((x) => x.slug === slug);
    if (g) {
      return {
        niveau: 'gemeente',
        naam: g.naam,
        plaats: null,
        bron: 'data/geo/gemeenten.json via de gemeenteslug in het pad bedrijventerreinen/<gemeente>/<terrein>',
        terrein: t ? t.naam : null,
        terrein_rin: t ? t.rin : null,
        terrein_bron: t
          ? 'data/seo/terreinselectie.json (route → rin) en data/bedrijventerreinen/ibis-kenmerken.json (rin → registernaam)'
          : null,
        terrein_grond: t ? null : `route "${route}" staat niet in terreinselectie.json, of zijn rin niet in het IBIS-register`,
      };
    }
    return {
      niveau: 'geen',
      naam: null,
      plaats: null,
      bron: null,
      grond: `gemeenteslug "${slug}" uit het terreinpad staat niet in gemeenten.json`,
    };
  }

  /* Projectpagina's noemen hun plaats in de titel. plaatsresolutie.json zegt
     in welke gemeente die plaats ligt; die gemeente is de controleerbare
     naam. Langste plaatsnaam eerst, zodat "Hengelo" niet voor een langere
     naam wordt gekozen die hem bevat. */
  const inTitel = [...plaatsen]
    .sort((a, b) => b.plaats.length - a.plaats.length)
    .find((x) => x.status === 'OPGELOST' && new RegExp(`\\b${x.plaats.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(`${p.titel} ${p.h1} ${p.beschrijving}`));
  if (inTitel) {
    return {
      niveau: inTitel.plaats_is_gemeente ? 'gemeente' : 'plaats',
      naam: inTitel.gemeentenaam,
      plaats: inTitel.plaats,
      bron: 'plaatsnaam uit titel, h1 of beschrijving, opgelost via data/geo/plaatsresolutie.json',
    };
  }

  const land = landUitSchema(p);
  if (land) {
    return { niveau: 'land', naam: land, plaats: null, bron: 'schema.org areaServed op de pagina zelf' };
  }
  return {
    niveau: 'geen', naam: null, plaats: null, bron: null,
    grond: 'geen gemeente- of provincieslug in het pad, geen plaatsnaam uit plaatsresolutie.json in titel, h1 of beschrijving, en geen schema.org-blok met areaServed',
  };
}

/* ---------------------------------------------------------------- CONVERSIE
   Een conversieweg is een weg waarlangs een bezoeker zijn gegevens kan
   achterlaten. Gemeten op deze site zijn dat er precies drie: een <form> op
   de pagina zelf, een knop naar /energieadvies of /contact (de enige twee
   pagina's met een <form>), of de externe agenda. Een interne anker, een
   verwijzing naar /projecten of een stubdoorverwijzing is navigatie. */
/* `aanvraag` STOND HIER NIET IN, en dat heeft 14 pagina's verkeerd
   geclassificeerd. Gemeten op 30 november 2026: veertien pagina's met een
   aangesloten knop naar `/aanvraag?van=…` kregen
   `publicatiestatus: bestaand-zonder-conversieweg` — "geen enkele manier om
   gegevens achter te laten" — terwijl juist die pagina's de nieuwste en beste
   weg hadden. En de grond bij /sectoren noemde alleen `/contact`, omdat de
   aangesloten knop niet als conversieweg werd herkend.

   De bestemming is verzet in scripts/seo/lib/conversiepropositie.mjs; deze
   lijst volgt die. `energieadvies` en `contact` blijven erin staan: zij zijn
   de HISTORISCHE bestemmingen en de nulmeting moet ze kunnen herkennen. */
const CONVERSIEBESTEMMING = /^\/?(aanvraag|energieadvies|contact)(\/|\?|#|$)/;
const CONVERSIE_EXTERN = /^https:\/\/calendly\.com\//;

/* Dezelfde twee patronen in de vorm die lib/ctastatus.mjs verwacht. */
const BESTEMMINGSPATRONEN = [CONVERSIEBESTEMMING];

function conversieVoor(p) {
  const wegen = p.knoppen.filter((k) => CONVERSIEBESTEMMING.test(k.href) || CONVERSIE_EXTERN.test(k.href));
  return {
    heeft_weg: p.heeft_formulier || wegen.length > 0,
    wegen,
  };
}

function ctaGewenstVoor(rapportagetype, url) {
  if (!rapportagetype) {
    return {
      cta: null,
      grond: 'zonder rapportagetype is er geen aanvraag om te doen; een knop zou een product beloven dat deze pagina niet heeft',
    };
  }
  const soort = PROPOSITIE_PER_RAPPORTAGETYPE[rapportagetype];
  const prop = PROPOSITIES[soort];
  const route = url === '/' ? '' : url.replace(/^\//, '');
  return {
    cta: {
      label: prop.label,
      href: `/${BESTEMMING.route}?van=${encodeURIComponent(route)}&p=${prop.propositie}${BESTEMMING.anker}`,
      propositie: prop.propositie,
      lead_type: prop.lead_type,
      /* `automatisch` STOND HIER en is weg. Hij kwam uit `prop.automatisch`,
         stond daar vast op false, en `scripts/seo/conversie.mjs` leest
         intussen de vlag `_automatische_uitgifte` — die op true staat. Twee
         antwoorden op dezelfde vraag.

         Het hoort hier ook niet: of de uitgifte automatisch is, hangt aan een
         vlag in data/seo/vlaggen.json, en dat bestand is deels UIT deze
         classificatie afgeleid. De classificatie zou dan haar eigen afgeleide
         gaan lezen. Eén plek antwoordt: conversie.mjs. */
      automatisch_wordt_bepaald_in: 'scripts/seo/conversie.mjs, uit de vlag _automatische_uitgifte',
      reden: `Het rapportagetype ${rapportagetype} vraagt ${RAPPORTAGETYPEN[rapportagetype].entiteit}-gegevens, en de propositie "${prop.propositie}" landt op /${BESTEMMING.route} — de aanvraagreis, die de context meeneemt en het document zelf oplevert.`,
    },
    grond: `propositie "${soort}" uit scripts/seo/lib/conversiepropositie.mjs`,
  };
}

function ctaSecundairVoor(p, paginatype) {
  /* De tweede knop hoort bewijs of diepgang te zijn, niet een tweede
     aanvraag. Op deze site staat dat bewijs op /projecten. */
  const bestaand = p.knoppen.find((k) => /^\/?projecten(\?|#|$)/.test(k.href));
  if (bestaand) {
    return {
      href: '/projecten',
      label: bestaand.tekst,
      reden: 'Naast de aanvraag hoort één weg naar bewijs; deze knop staat er al en wijst naar de gerealiseerde projecten.',
    };
  }
  if (paginatype === 'juridisch' || paginatype === 'contact' || paginatype === 'overig') return null;
  return {
    href: '/projecten',
    label: 'Bekijk gerealiseerde projecten',
    reden: 'Deze pagina heeft geen tweede weg naar bewijs; /projecten is de enige bewijspagina op de site.',
  };
}

/* `publicatiestatusVoor()` STOND HIER, en hij is weg in plaats van aangepast.

   Hij leidde de publicatiestatus af uit de ACTUELE knoppen. Dat was de
   cirkel: na de integratie beschreef hij zijn eigen uitvoer. De regel woont
   nu in scripts/seo/lib/ctastatus.mjs als `publicatiestatusVan()` en leest de
   OORSPRONKELIJKE stand uit data/seo/cta-nulmeting.json.

   Hem hier laten staan 'voor het geval dat' zou twee implementaties van
   dezelfde regel opleveren, en dat is in deze ronde al drie keer de oorzaak
   van een stille afwijking geweest. */

/* ---------------------------------------------------------------- INTENTIE
   De primaire intentie komt, waar die vastligt, uit het veld `bezit` van
   data/seo/nationaal-doel.json: de zoekintentie die de route in deze repo
   bezit. Staat de route daar niet, dan wordt de intentie uit de titel
   afgeleid volgens een vaste vorm per paginatype. Nooit uit een schatting. */
function intentieVoor({ bestand, p, url, paginatype, geo, bezitPerRoute }) {
  const route = url === '/' ? '' : url.replace(/^\//, '');
  const bezit = bezitPerRoute.get(route);
  if (bezit) {
    const delen = bezit.split('/').map((s) => s.trim()).filter(Boolean);
    return {
      primair: delen[0],
      secundair: delen.slice(1),
      bron: 'data/seo/nationaal-doel.json, veld bezit',
    };
  }
  if (paginatype === 'gemeente' || paginatype === 'regio') {
    return {
      primair: `zakelijke energie-infrastructuur in ${geo.naam}`,
      secundair: ['netbeheerder in dit gebied', 'bedrijventerreinen en bedrijvigheid in dit gebied'],
      bron: 'titel "Zakelijke energie in <gebied>" en de h2-vragen over netbeheerder en bedrijvigheid',
    };
  }
  if (paginatype === 'project') {
    return {
      primair: `bewijs van een gerealiseerd systeem${geo.plaats ? ` in ${geo.plaats}` : ''}`,
      secundair: [],
      bron: 'h1 en beschrijving van de projectpagina',
    };
  }
  if (p.doorverwijzing) {
    /* De titel van een stub heeft de vorm "<oude intentie> — nu op <opvolger>". */
    const oud = (p.titel || '').split('—')[0].replace(/\|.*$/, '').trim();
    return {
      primair: oud || null,
      secundair: [],
      bron: 'de titel van de doorverwijsstub noemt de intentie van de oude URL',
    };
  }
  const kaal = (p.titel || '').replace(/\s*\|\s*Vibe Energy\s*$/, '').trim();
  return {
    primair: kaal || null,
    secundair: [],
    bron: 'de titel van de pagina; deze route staat niet in nationaal-doel.json',
  };
}

/* ============================================================================
   DE CLASSIFICATIE
   ========================================================================== */

/**
 * Controleert bij het laden dat de tabellen op de engine passen, en geeft per
 * rapportagetype de modulelijst terug in de namen die modules.mjs werkelijk
 * kent. Een tabel die niet op de engine past breekt hier hard, zodat een
 * naamswijziging in modules.mjs nooit stil een verkeerde modulelijst oplevert.
 *
 * @returns {Map<string,string[]>} rapportagetype → modulesleutels
 */
export function keurTabellen() {
  const bekend = new Map(MODULES.map((m) => [m.sleutel, m]));
  const opgelost = new Map();
  for (const [sleutel, def] of Object.entries(RAPPORTAGETYPEN)) {
    const lijst = [];
    for (const mod of def.modules) {
      const echt = moduleSleutel(mod);
      if (!echt) throw new Error(`rapportagetype ${sleutel}: module "${mod}" bestaat niet in scripts/rapport/modules.mjs (ook niet onder een alias)`);
      const m = bekend.get(echt);
      if (m.nietBijEntiteit?.includes(def.entiteit)) {
        throw new Error(`rapportagetype ${sleutel}: module "${echt}" is verboden bij entiteit ${def.entiteit}`);
      }
      if (m.alleenBijEntiteit && !m.alleenBijEntiteit.includes(def.entiteit)) {
        throw new Error(`rapportagetype ${sleutel}: module "${echt}" bestaat alleen bij ${m.alleenBijEntiteit.join('/')}`);
      }
      lijst.push(echt);
    }
    opgelost.set(sleutel, lijst);
    for (const veld of def.datavereisten) {
      const kaal = veld.replace(/\s*\(niet in AANVRAAGVELDEN\)$/, '');
      const gemarkeerd = veld !== kaal;
      const aanwezig = AANVRAAGVELDEN.includes(kaal);
      if (aanwezig === gemarkeerd) {
        throw new Error(`rapportagetype ${sleutel}: datavereiste "${veld}" is verkeerd gemarkeerd tegen AANVRAAGVELDEN`);
      }
    }
    if (!PROPOSITIE_PER_RAPPORTAGETYPE[sleutel]) throw new Error(`rapportagetype ${sleutel} heeft geen propositie`);
  }
  for (const [, [paginatype, rapportagetype, vastgoed]] of Object.entries(ROUTEBESLUITEN)) {
    if (!PAGINATYPEN.includes(paginatype)) throw new Error(`onbekend paginatype "${paginatype}" in ROUTEBESLUITEN`);
    if (rapportagetype && !RAPPORTAGETYPEN[rapportagetype]) throw new Error(`onbekend rapportagetype "${rapportagetype}" in ROUTEBESLUITEN`);
    if (vastgoed && !VASTGOEDTYPEN[vastgoed]) throw new Error(`onbekend vastgoedtype "${vastgoed}" in ROUTEBESLUITEN`);
  }
  for (const [sleutel] of VASTGOEDSIGNALEN) {
    if (!VASTGOEDTYPEN[sleutel]) throw new Error(`VASTGOEDSIGNALEN noemt "${sleutel}", dat niet in VASTGOEDTYPEN staat`);
  }
  return opgelost;
}

/** Een vingerafdruk over alles wat uit de pagina is GEMETEN. */
function vingerafdruk(p) {
  const kern = JSON.stringify([
    p.titel, p.h1, p.beschrijving, p.og_titel, p.og_beschrijving, p.robots,
    p.canonical, p.doorverwijzing, p.heeft_formulier,
    p.knoppen.map((k) => [k.href, k.tekst]),
  ]);
  return createHash('sha256').update(kern).digest('hex').slice(0, 16);
}

export function classificeerAlles(wortel = WORTEL) {
  /* ---- DE TWEE BESTANDEN DIE DEZE GENERATOR LEEST MAAR NOOIT SCHRIJFT ----

     cta-nulmeting.json      de historische CTA-stand. Zou deze generator hem
                             schrijven, dan was de cirkel terug.
     conversie-integratie.json  de uitslag van de integratiepas, met per
                             overgeslagen pagina de REDEN. Daarmee kan
                             `implementatiestatus` het verschil maken tussen
                             "nog niet gedaan" en "met opzet niet gedaan".

     Beide zijn OPTIONEEL. Ontbreken zij, dan wordt de oorspronkelijke stand
     ONBEKEND en de uitzondering null — nooit geraden. */
  const nulmeting = (() => {
    const pad = join(wortel, 'data', 'seo', 'cta-nulmeting.json');
    if (!existsSync(pad)) return new Map();
    try {
      const n = JSON.parse(readFileSync(pad, 'utf8'));
      return new Map((n.paginas || []).map((x) => [x.url, x]));
    } catch { return new Map(); }
  })();
  const uitzonderingen = (() => {
    const pad = join(wortel, 'data', 'seo', 'conversie-integratie.json');
    if (!existsSync(pad)) return new Map();
    try {
      const m = JSON.parse(readFileSync(pad, 'utf8'));
      return new Map((m.paginas || [])
        .filter((x) => x.uitkomst === 'BEWUSTE_UITZONDERING' || x.uitkomst === 'UITGEZONDERD')
        .map((x) => [x.url, x.waarom || null]));
    } catch { return new Map(); }
  })();

  const modulesPerType = keurTabellen();

  const gemeenten = leesJson('data/geo/gemeenten.json').gemeenten;
  const provincies = leesJson('data/geo/provincies.json').provincies;
  const plaatsen = leesJson('data/geo/plaatsresolutie.json').resoluties;
  const terreinen = terreinenPerRoute(wortel);
  const doel = leesJson('data/seo/nationaal-doel.json');
  const bezitPerRoute = new Map(
    [...doel.bestaand, ...doel.nieuw].filter((r) => r.bezit).map((r) => [r.route, r.bezit]),
  );

  const paginas = [];
  for (const bestand of zoekPaginas(wortel)) {
    const p = leesPagina(bestand, wortel);
    const url = urlVoor(bestand);
    const velden = paginavelden(p);
    const tekst = alleTekst(velden);
    const { producten, herkomst: productherkomst } = productenVoor(velden);
    const geo = geografieVoor(bestand, p, gemeenten, provincies, plaatsen, terreinen);

    const route = url === '/' ? '' : url.replace(/^\//, '');
    const besluit = ROUTEBESLUITEN[route] ?? regelBesluit(bestand, p, tekst, producten, geo);
    const [paginatype, rapportagetype, vastgoedcontext, besluitgrond] = besluit;

    const conversie = conversieVoor(p);
    const { cta: ctaGewenst, grond: ctaGrond } = ctaGewenstVoor(rapportagetype, url);
    const bedrijfstak = (p.beschrijving || '').match(BEDRIJFSTAK_IN_BESCHRIJVING)?.[1]?.trim() ?? null;
    const doelgroep = doelgroepVoor(p, tekst, geo, bedrijfstak);
    const intentie = intentieVoor({ bestand, p, url, paginatype, geo, bezitPerRoute });
    const def = rapportagetype ? RAPPORTAGETYPEN[rapportagetype] : null;

    /* ---- DE DRIE TIJDEN, en zij komen uit drie verschillende bronnen ----
       Zie lib/ctastatus.mjs voor waarom dit geen administratie is. */
    const nul = nulmeting.get(url) || null;
    const ctaActueel = p.knoppen.map((k) => ({ href: k.href, tekst: k.tekst }));

    const statusActueel = conversiestatusVan({
      knoppen: ctaActueel,
      heeftFormulier: p.heeft_formulier,
      bestemmingen: BESTEMMINGSPATRONEN,
      externPatroon: CONVERSIE_EXTERN,
      herkomstOpExtern: draagtHerkomst,
    });
    const statusOorspronkelijk = conversiestatusVan({
      knoppen: nul ? nul.cta_oorspronkelijk : null,
      heeftFormulier: nul ? nul.heeft_formulier_oorspronkelijk === true : false,
      bestemmingen: BESTEMMINGSPATRONEN,
      externPatroon: CONVERSIE_EXTERN,
      /* OOK OP DE NULMETING, en met opzet dezelfde functie: de nulmeting van
         5 december draagt veertig afspraakknoppen zonder herkomst. Zou hier
         geen functie staan, dan kwam die stand terug als "NIET GEMETEN" en
         was het verschil tussen vóór en ná deze ronde niet leesbaar. */
      herkomstOpExtern: draagtHerkomst,
    });
    const statusGewenst = ctaGewenst
      ? {
        status: CONVERSIESTATUS.MET_RAPPORTAGETYPE,
        grond: `de propositie "${ctaGewenst.propositie}" hoort met het rapportagetype naar ${ctaGewenst.href.split('?')[0]} te leiden`,
      }
      : {
        status: CONVERSIESTATUS.NIET_GEWENST,
        grond: ctaGrond,
      };
    const implementatie = implementatiestatusVan({
      actueel: statusActueel,
      gewenst: ctaGewenst,
      uitzondering: uitzonderingen.get(url) || null,
    });
    const status = publicatiestatusVan({
      oorspronkelijk: statusOorspronkelijk,
      gewenst: ctaGewenst,
      doorverwijzing: p.doorverwijzing,
    });
    const productie = productiestatusVan();

    /* De canonical hoort het pad te zijn dat de site serveert. Bij een
       doorverwijsstub hoort hij juist naar de OPVOLGER te wijzen, dus daar is
       een afwijking de bedoeling. Elke andere afwijking is een bevinding. */
    const canonicalPad = p.canonical ? (p.canonical.replace(/^https?:\/\/[^/]+/, '') || '/') : null;
    const canonicalKlopt = p.doorverwijzing ? null : canonicalPad === url;

    paginas.push({
      url,
      bestand,
      titel: p.titel,
      h1: p.h1,
      beschrijving: p.beschrijving,
      paginatype,
      paginatype_grond: besluitgrond,
      intentie_primair: intentie.primair,
      intentie_secundair: intentie.secundair,
      intentie_bron: intentie.bron,
      doelgroep: doelgroep.doelgroep,
      doelgroep_grond: doelgroep.grond,
      product: producten,
      product_herkomst: productherkomst,
      product_grond: producten.length
        ? 'per product staat in product_herkomst het paginaveld waarin het signaal gevonden is'
        : 'geen van de twaalf productsignalen komt voor in titel, h1, beschrijving, og-velden, pad, knopteksten of schema.org',
      /* DE VELDEN STAAN HIER ÉÉN VOOR ÉÉN, en dat is geen omslachtigheid maar
         een grens: wat `geografieVoor()` teruggeeft is niet automatisch wat in
         het register komt. Precies die grens kostte in deze ronde een halve
         meting — de terreinnaam werd netjes afgeleid en viel hier stil weg,
         omdat alleen de vijf bekende sleutels werden overgenomen. */
      geografie: {
        niveau: geo.niveau,
        naam: geo.naam,
        plaats: geo.plaats ?? null,
        bron: geo.bron ?? null,
        grond: geo.grond ?? null,
        terrein: geo.terrein ?? null,
        terrein_rin: geo.terrein_rin ?? null,
        terrein_bron: geo.terrein_bron ?? null,
        terrein_grond: geo.terrein_grond ?? null,
      },
      vastgoedcontext,
      vastgoedcontext_label: vastgoedcontext ? VASTGOEDTYPEN[vastgoedcontext].label : null,
      vastgoedcontext_entiteit: vastgoedcontext ? VASTGOEDTYPEN[vastgoedcontext].entiteit : null,
      /* ---------------- de drie CTA-standen ----------------
         `cta_huidig` heette dit veld, en die naam was het probleem: hij
         suggereerde één waarheid waar er drie tijden zijn. Zie
         scripts/seo/lib/ctastatus.mjs. */
      cta_oorspronkelijk: nul ? nul.cta_oorspronkelijk : null,
      cta_oorspronkelijk_herkomst: nul ? nul.herkomst : 'ONBEKEND',
      cta_oorspronkelijk_volledig: nul ? nul.volledig : false,
      cta_actueel: ctaActueel,
      cta_actueel_formulier: p.heeft_formulier,
      cta_gewenst: ctaGewenst,
      cta_gewenst_grond: ctaGrond,
      cta_secundair: ctaSecundairVoor(p, paginatype),

      /* ---------------- de zes statussen ---------------- */
      conversiestatus_oorspronkelijk: statusOorspronkelijk.status,
      conversiestatus_oorspronkelijk_grond: statusOorspronkelijk.grond,
      conversiestatus_actueel: statusActueel.status,
      conversiestatus_actueel_grond: statusActueel.grond,
      conversiestatus_gewenst: statusGewenst.status,
      conversiestatus_gewenst_grond: statusGewenst.grond,
      implementatiestatus: implementatie.status,
      implementatiestatus_grond: implementatie.grond,
      productiestatus: productie.status,
      productiestatus_grond: productie.grond,

      /* `conversieweg` blijft bestaan en betekent nog precies hetzelfde: is er
         ACTUEEL een weg. Vier modules in scripts/seo/pseo/ en twee poorten
         lezen dit veld; hem omdopen zou die stil breken zonder dat er iets
         aan de betekenis verandert. */
      conversieweg: conversie.heeft_weg,
      rapportagetype,
      rapportagetype_entiteit: def?.entiteit ?? null,
      modules: rapportagetype ? modulesPerType.get(rapportagetype) : [],
      modules_grond: def
        ? `de modulelijst van ${rapportagetype}, gecontroleerd tegen de entiteitsregels van MODULES in scripts/rapport/modules.mjs`
        : 'geen rapportagetype, dus geen modules',
      indexeerbaar: p.robots ? !/noindex/i.test(p.robots) : null,
      robots: p.robots,
      doorverwijzing_naar: p.doorverwijzing,
      canonical: p.canonical,
      canonical_klopt: canonicalKlopt,
      datavereisten: def?.datavereisten ?? [],
      datavereisten_grond: def
        ? 'de velden die het rapportagetype nodig heeft, gemeten tegen AANVRAAGVELDEN in scripts/rapport/contracten.mjs'
        : 'geen rapportagetype, dus geen datavraag',
      publicatiestatus: status.status,
      publicatiestatus_grond: status.grond,
      vingerafdruk: vingerafdruk(p),
    });
  }
  return paginas;
}

/* ============================================================================
   SAMENVATTING
   ========================================================================== */

function tel(rijen, fn) {
  const t = new Map();
  for (const r of rijen) {
    for (const k of [].concat(fn(r) ?? [])) {
      if (k === null || k === undefined) continue;
      t.set(k, (t.get(k) || 0) + 1);
    }
  }
  return Object.fromEntries([...t].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))));
}

export function maakSamenvatting(paginas) {
  const zonderWeg = paginas.filter((p) => !p.conversieweg);
  /* De doorverwijsstubs hebben geen conversieweg omdat ze niet horen te
     converteren. Zij tellen daarom wel in `zonder_conversieweg` (dat is een
     meting) maar niet in de publicatiestatus (dat is een beoordeling). Beide
     getallen staan hieronder, met het verschil benoemd, zodat 19 naast 4 geen
     raadsel is. */
  const zonderWegEchteInhoud = zonderWeg.filter((p) => !p.doorverwijzing_naar);
  return {
    aantal_paginas: paginas.length,
    per_paginatype: tel(paginas, (p) => p.paginatype),
    per_product: tel(paginas, (p) => p.product),
    zonder_product: paginas.filter((p) => p.product.length === 0).length,
    per_rapportagetype: tel(paginas, (p) => p.rapportagetype),
    zonder_rapportagetype: paginas.filter((p) => !p.rapportagetype).length,
    per_vastgoedcontext: tel(paginas, (p) => p.vastgoedcontext),
    zonder_vastgoedcontext: paginas.filter((p) => !p.vastgoedcontext).length,
    per_geografieniveau: tel(paginas, (p) => p.geografie.niveau),
    per_publicatiestatus: tel(paginas, (p) => p.publicatiestatus),
    zonder_conversieweg: zonderWeg.length,
    zonder_conversieweg_urls: zonderWeg.map((p) => p.url),
    _zonder_conversieweg_toelichting:
      'zonder_conversieweg telt elke pagina zonder <form> en zonder knop naar /energieadvies, '
      + '/contact of de agenda — inclusief de doorverwijsstubs, die niet horen te converteren. '
      + 'zonder_conversieweg_eigen_inhoud laat die stubs weg en is het getal dat telt voor de '
      + 'publicatiestatus bestaand-zonder-conversieweg.',
    zonder_conversieweg_eigen_inhoud: zonderWegEchteInhoud.length,
    zonder_conversieweg_eigen_inhoud_urls: zonderWegEchteInhoud.map((p) => p.url),
    niet_indexeerbaar: paginas.filter((p) => p.indexeerbaar === false).length,
    niet_indexeerbaar_urls: paginas.filter((p) => p.indexeerbaar === false).map((p) => p.url),
    zonder_robots: paginas.filter((p) => p.indexeerbaar === null).map((p) => p.url),
    doorverwijsstubs: paginas.filter((p) => p.doorverwijzing_naar).length,
    canonical_wijkt_af: paginas.filter((p) => p.canonical_klopt === false).map((p) => p.url),
    zonder_canonical: paginas.filter((p) => !p.canonical).map((p) => p.url),
    met_eigen_formulier: paginas.filter((p) => p.cta_huidig_formulier).map((p) => p.url),
  };
}

function bouwBestand(paginas) {
  const modulesPerType = keurTabellen();
  /* De legenda noemt de modulesleutels zoals modules.mjs ze NU kent, niet de
     namen uit de tabel hierboven — zie MODULE_ALIASSEN. */
  const rapportagetypenLegenda = Object.fromEntries(
    Object.entries(RAPPORTAGETYPEN).map(([k, v]) => [k, { ...v, modules: modulesPerType.get(k) }]),
  );
  return {
    _toelichting:
      'Classificatie van elke publieke HTML-pagina in deze repository. UITVOER van '
      + 'scripts/seo/classificeer.mjs — niet met de hand bijwerken; wijzig een tabel in dat script '
      + 'en draai het opnieuw. Elk veld komt uit de pagina zelf of uit een gemeten laag in deze '
      + 'repo; een leeg veld heeft een *_grond-regel die zegt waarom het leeg is.',
    _gegenereerd_door: 'scripts/seo/classificeer.mjs',
    _afbakening: {
      publiek: 'alle *.html in de repository',
      uitgesloten_mappen: UITGESLOTEN_MAPPEN.filter((m) => m !== '.git'),
      url_regel: 'index.html wordt /, elke andere pagina wordt het pad zonder .html — gecontroleerd tegen de canonical van de pagina',
    },
    _legenda: {
      paginatypen: PAGINATYPEN,
      productsleutels: PRODUCTSLEUTELS,
      geografieniveaus: GEOGRAFIENIVEAUS,
      vastgoedtypen: Object.fromEntries(Object.entries(VASTGOEDTYPEN).map(([k, v]) => [k, v.label])),
      modulesleutels: MODULES.map((m) => m.sleutel),
      rapportagetypen: rapportagetypenLegenda,
      proposities: Object.fromEntries(Object.entries(PROPOSITIES).map(([k, v]) => [k, { label: v.label, bestemming: BESTEMMING.route, lead_type: v.lead_type }])),
      publicatiestatussen: {
        bestaand: 'de pagina staat er en doet wat hij hoort te doen',
        'bestaand-te-verbeteren': 'de pagina heeft een conversieweg, maar die draagt niet de propositie die bij zijn rapportagetype hoort',
        'bestaand-zonder-conversieweg': 'geen formulier en geen knop naar /energieadvies, /contact of de agenda',
      },
      geografie_plaats:
        'Niveau "plaats" betekent: de pagina gaat over een plaats die geen eigen gemeente is. '
        + '"naam" noemt dan de gemeente waarin die plaats ligt volgens data/geo/plaatsresolutie.json, '
        + 'zodat de naam controleerbaar blijft; "plaats" noemt de plaats zoals de pagina hem noemt.',
    },
    samenvatting: maakSamenvatting(paginas),
    paginas,
  };
}

/* ============================================================================
   UITVOEREN
   ========================================================================== */

function controle(paginas) {
  if (!existsSync(UITVOERPAD)) {
    console.error(`CONTROLE: ${relative(WORTEL, UITVOERPAD)} bestaat niet — draai het script eerst zonder --controle.`);
    return 1;
  }
  const oud = JSON.parse(readFileSync(UITVOERPAD, 'utf8'));
  const oudPerUrl = new Map((oud.paginas || []).map((p) => [p.url, p]));
  const nieuwPerUrl = new Map(paginas.map((p) => [p.url, p]));

  const bijgekomen = paginas.filter((p) => !oudPerUrl.has(p.url)).map((p) => p.url);
  const verdwenen = [...oudPerUrl.keys()].filter((u) => !nieuwPerUrl.has(u));
  const veranderd = paginas
    .filter((p) => oudPerUrl.has(p.url) && oudPerUrl.get(p.url).vingerafdruk !== p.vingerafdruk)
    .map((p) => p.url);
  /* Een classificatie kan ook verschuiven zonder dat de HTML veranderde,
     bijvoorbeeld na een wijziging in een tabel hier. Dat is iets anders dan
     een veranderde pagina en wordt apart gemeld. */
  const herclassificeerd = paginas
    .filter((p) => {
      const o = oudPerUrl.get(p.url);
      if (!o || o.vingerafdruk !== p.vingerafdruk) return false;
      return o.paginatype !== p.paginatype || o.rapportagetype !== p.rapportagetype
        || o.publicatiestatus !== p.publicatiestatus
        || JSON.stringify(o.product) !== JSON.stringify(p.product)
        /* Ook de modulelijst: die volgt modules.mjs, dus een naamswijziging
           daar hoort hier op te vallen en niet stil mee te schuiven. */
        || JSON.stringify(o.modules) !== JSON.stringify(p.modules);
    })
    .map((p) => p.url);

  console.log(`CONTROLE tegen ${relative(WORTEL, UITVOERPAD)}`);
  console.log(`  pagina's nu        ${paginas.length}`);
  console.log(`  pagina's in bestand ${oud.paginas?.length ?? 0}`);
  for (const [naam, lijst] of [['BIJGEKOMEN', bijgekomen], ['VERDWENEN', verdwenen], ['VERANDERD', veranderd], ['HERGECLASSIFICEERD', herclassificeerd]]) {
    console.log(`  ${naam} ${lijst.length}`);
    for (const u of lijst.slice(0, 50)) console.log(`    ${u}`);
    if (lijst.length > 50) console.log(`    ... en ${lijst.length - 50} meer`);
  }
  const afwijking = bijgekomen.length + verdwenen.length + veranderd.length + herclassificeerd.length;
  console.log(afwijking === 0 ? 'CONTROLE = GELIJK' : `CONTROLE = ${afwijking} AFWIJKING(EN)`);
  return afwijking === 0 ? 0 : 1;
}

function hoofd(argv) {
  const stil = argv.includes('--stil');
  const paginas = classificeerAlles();

  if (argv.includes('--controle')) return controle(paginas);

  const bestand = bouwBestand(paginas);
  writeFileSync(UITVOERPAD, `${JSON.stringify(bestand, null, 2)}\n`, 'utf8');
  if (!stil) {
    const s = bestand.samenvatting;
    console.log(`${relative(WORTEL, UITVOERPAD)} geschreven — ${s.aantal_paginas} pagina's`);
    console.log('  per paginatype      ', JSON.stringify(s.per_paginatype));
    console.log('  per rapportagetype  ', JSON.stringify(s.per_rapportagetype));
    console.log(`  zonder conversieweg  ${s.zonder_conversieweg}`);
    console.log(`  niet indexeerbaar    ${s.niet_indexeerbaar}`);
  }
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exitCode = hoofd(process.argv.slice(2));
}
