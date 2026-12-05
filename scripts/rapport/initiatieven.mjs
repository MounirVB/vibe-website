/* ============================================================================
   LOCAL INITIATIVE INTELLIGENCE — OPENBARE INITIATIEVEN, MET ACHT POORTEN
   ----------------------------------------------------------------------------
   Een initiatief in deze laag is een PUBLIEK BEKENDGEMAAKT voornemen, plan of
   programma van een ander: een gemeente, een provincie, een vergunningaanvrager.
   Het is geen project van Vibe Energy. Die twee mogen nooit door elkaar lopen,
   en daarom staan ze in twee registers:

     scripts/projecten.json        het EIGEN projectregister — 16 opgeleverde
     data/bewijs/projecten-geo.json  projecten van Vibe, met gemeentecode
     data/initiatieven/initiatieven.json  dit register — werk van ANDEREN

   WAT HIER FOUT KAN GAAN, EN WAAROM ER ACHT POORTEN ZIJN. Een verzonnen energy
   hub in een klantrapportage is niet te herstellen: de lezer kan hem opzoeken,
   vindt niets, en alles eromheen is dan ook niet te vertrouwen. Even erg is de
   omgekeerde fout — suggereren dat Vibe bij het initiatief van iemand anders
   betrokken is. Dat is geen opschepperij maar een onjuiste bewering over een
   derde partij.

   DAAROM DRAAGT ELK INITIATIEF ZIJN EIGEN BRONTEKST. `brontekst` is de
   letterlijke tekst van de bekendmaking zoals de bron hem gaf. Alles wat dit
   bestand beweert — de status, de soort, de betrokken organisaties — moet
   LETTERLIJK in die tekst terug te vinden zijn, en de poorten toetsen dat ook
   werkelijk op de tekst in plaats van op een afspraak. Dat is het tegendeel van
   het vijfde-veld-lek in `authority/acm-besluiten.mjs`: daar is elk extra veld
   een plek waar een bewering zonder bron binnenkomt, hier IS het extra veld de
   bron zelf.

   DE ACHT POORTEN, elk met een negatieve test die bewijst dat hij afkeurt:

     I1  geen bron, geen URL, of een URL buiten de CC0-keten
     I2  een status zonder bewijswoord in de brontekst
     I3  vibe_betrokken zonder record in het eigen projectregister
     I4  een suggestie dat Vibe erbij hoort — de naam of de eerste persoon
     I5  een organisatienaam die niet in de brontekst voorkomt
     I6  uitvoeringstaal bij een initiatief dat niet in uitvoering is
     I7  een veld, soort, status of oplossingssleutel die niet bestaat
     I8  een dekking die niet bij de locatie past

   WAT DE BRON WEL EN NIET GEEFT — GEMETEN OP 30 NOVEMBER 2026.
   `adapters/koop-sru.mjs` schrijft dat de SRU-respons geen `dcterms:abstract`
   draagt. Dat is gemeten aan STAATSCOURANTrecords van de ACM en het klopt daar.
   Voor het GEMEENTEBLAD geldt het niet: van de acht vastgelegde energiehub-
   records dragen vier wél een `dcterms:abstract`, en de records dragen
   bovendien `overheidwetgeving:organisatietype`, `ligtInGemeente`,
   `provincienaam`, `activiteit` en `geometrielabel`. Geen van die zes velden
   wordt door `ontleed()` in die adapter gelezen, omdat die functie op de
   ACM-set is gebouwd.

   DAAROM STAAT HIER `ontleedInitiatieven()` EN IS DIE ADAPTER NIET AANGEPAST.
   `ontleed()` levert de basis; de zes extra velden worden hier uit hetzelfde
   XML-antwoord gelezen, met de IDENTIEKE recordsplitsing en een harde
   lengtecontrole erop. Die controle is geen netheid: wie twee lijsten naast
   elkaar legt en ze aan elkaar rijgt, schuift alles één op zodra er één record
   verschilt — en dan staat er een gemeentenaam bij het verkeerde initiatief.

   DIT IS EEN REGISTER EN GEEN PUBLICATIE. Er staat hier niets dat rendert of
   uitgeeft. Een machinaal afgeleid initiatief is een KANDIDAAT: de naam is de
   ongewijzigde titel van de bekendmaking, de initiatiefnemer staat niet in het
   record, en `redactie` zegt per initiatief wat een mens nog moet lezen.
   ========================================================================== */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { plat, zinRond } from './taalpoorten.mjs';
import { OPLOSSINGEN, HERKOMSTKLASSE } from './contracten.mjs';
import { STATUS } from './bronnen.mjs';
import { zoekBesluiten } from './adapters/koop-sru.mjs';
import { BRONHOSTS } from '../authority/acm-besluiten.mjs';
/* DE AANSLUITING OP DE ENTITEITENLAAG — INIT-01. Zie de kop van
   `initiatieven-entiteiten.mjs` voor de gemeten grond: tot 5 december 2026
   koppelde dit bestand aan een gebied via een NAAM, en de entiteitenlaag onder
   `gebieden/` was niet aangesloten. */
import {
  gemeenteEntiteit, provincieEntiteit, entiteitVoorInitiatief, entiteitVoorVraag,
  hoortBij, platteEntiteit, ZEKERHEID, RICHTING,
} from './initiatieven-entiteiten.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const INITIATIEVENPAD = join(HIER, '..', '..', 'data', 'initiatieven', 'initiatieven.json');
const GEMEENTENPAD = join(HIER, '..', '..', 'data', 'geo', 'gemeenten.json');
const PROJECTENPAD = join(HIER, '..', 'projecten.json');
const PROJECTENGEOPAD = join(HIER, '..', '..', 'data', 'bewijs', 'projecten-geo.json');

/* ------------------------------------------------------------------ SOORTEN
   De elf uit de opdracht, letterlijk en niet uitgebreid. Een twaalfde soort
   bedenken is hetzelfde als een initiatief bedenken: dan past er plots iets in
   het register waarvoor geen enkele afleidingsregel bestaat. */
export const SOORTEN = Object.freeze([
  'energy-hub',
  'collectief-project',
  'netuitbreiding',
  'bedrijventerrein-verduurzaming',
  'gemeentelijk-programma',
  'warmteprogramma',
  'laadinfrastructuur',
  'elektrificatie',
  'aanbesteding',
  'vastgoedontwikkeling',
  'regionaal-programma',
]);

/* ------------------------------------------------------------------ STATUS
   De acht uit de opdracht. `RANG` is de mate van voortgang, en die bestaat
   alleen om in de SAFE richting te kunnen vallen: zie `leidStatusAf`. */
export const INITIATIEFSTATUS = Object.freeze({
  AANGEKONDIGD: 'AANGEKONDIGD',
  IN_ONDERZOEK: 'IN_ONDERZOEK',
  IN_VOORBEREIDING: 'IN_VOORBEREIDING',
  IN_UITVOERING: 'IN_UITVOERING',
  OPERATIONEEL: 'OPERATIONEEL',
  AFGEROND: 'AFGEROND',
  BEEINDIGD: 'BEEINDIGD',
  ONBEKEND: 'ONBEKEND',
});

export const STATUSRANG = Object.freeze({
  AANGEKONDIGD: 1,
  IN_ONDERZOEK: 2,
  IN_VOORBEREIDING: 3,
  IN_UITVOERING: 4,
  OPERATIONEEL: 5,
  AFGEROND: 6,
});

/** De statussen waarbij er werkelijk iets staat of draait. */
export const UITVOERENDE_STATUSSEN = Object.freeze(['IN_UITVOERING', 'OPERATIONEEL', 'AFGEROND']);

/* ------------------------------------------------------------- STATUSLABELS
   Klantvriendelijke tekst per status. De eis is scherper dan hij klinkt:
   AANGEKONDIGD moet HOORBAAR anders klinken dan OPERATIONEEL, want een lezer
   die "energy hub Twenterand" ziet staan, leest standaard "die is er".

   GEEN ONTKENNING IN DEZE LABELS. "Aangekondigd — nog niet in gebruik" zou
   voor de hand liggen en is precies de val die in `taalpoorten.mjs` gemeten
   is: een poort die op woorden zoekt, vindt "in gebruik" en keurt zijn eigen
   label af; een lezer die snel kijkt, leest hetzelfde. De labels van de
   niet-uitvoerende statussen bevatten daarom GEEN enkel uitvoeringswoord, ook
   niet ontkend. */
export const STATUSLABEL = Object.freeze({
  AANGEKONDIGD: 'Aangekondigd — de bron maakt een voornemen bekend',
  IN_ONDERZOEK: 'In onderzoek — er loopt een verkenning of een haalbaarheidsstudie',
  IN_VOORBEREIDING: 'In voorbereiding — er loopt een procedure of besluitvorming',
  IN_UITVOERING: 'In uitvoering — de werkzaamheden zijn volgens de bron begonnen',
  OPERATIONEEL: 'Operationeel — volgens de bron in bedrijf',
  AFGEROND: 'Afgerond — volgens de bron opgeleverd',
  BEEINDIGD: 'Beëindigd — volgens de bron gestopt, ingetrokken of geweigerd',
  /* NEUTRAAL GEFORMULEERD, en dat is een correctie. Hier stond "de
     bekendmaking zegt er niets over". Dat klopt bij een vergunningtitel zonder
     statuswoord, maar niet bij een subsidieregeling: daar staat juist véél,
     alleen niets over een project. Deze formulering dekt beide. */
  ONBEKEND: 'Stand van zaken onbekend — niet vast te stellen uit deze bekendmaking',
});

/**
 * De klantvriendelijke tekst bij een status.
 *
 * Een onbekende status geeft het ONBEKEND-label en niet de sleutel zelf: een
 * ruwe sleutel in een klantdocument (`IN_VOORBEREIDING`) is lelijk, maar een
 * ONGELDIGE sleutel die als tekst wordt afgedrukt, is een stille fout die
 * niemand opmerkt. Poort I7 keurt zo'n status af; dit label houdt het document
 * ondertussen leesbaar.
 */
export function statusLabel(status) {
  return STATUSLABEL[status] || STATUSLABEL.ONBEKEND;
}

/* ------------------------------------------------------- DE STATUSWOORDEN
   GEMETEN TAAL, geen bedachte taal. Elke vorm hieronder komt uit de twaalf
   vastgelegde bekendmakingen of uit de vaste formuleringen die de
   Bekendmakingswet voorschrijft. Wat er niet staat, leidt niets af.

   DRIE WOORDEN DIE HIER MET OPZET NIET STAAN:

     `in werking`    — `overheidwetgeving:inwerkingtredingsdatum` gaat over het
                       BESLUIT, niet over een installatie. "De regeling treedt
                       in werking op 8 april 2026" zou een subsidieregeling tot
                       een draaiende energy hub maken.
     `kennisgeving`  — en `bekendmaking`. Dat is het soort PUBLICATIE, niet de
                       stand van het initiatief. Van de twaalf records beginnen
                       er vier mee; wie het als status leest, krijgt bij
                       "Kennisgeving aanvraag omgevingsvergunning" twee
                       botsende statussen uit één eenduidige zin.
     `oprichten`     — staat in de vergunningtitel als de AANGEVRAAGDE
                       handeling ("oprichten Energiehub Twenterand"), niet als
                       een handeling die al gebeurt. */
export const STATUSWOORDEN = Object.freeze({
  AANGEKONDIGD: Object.freeze([
    'voornemen', 'voorgenomen', 'aangekondigd', 'intentieovereenkomst',
    'intentieverklaring', 'is van plan', 'wil realiseren',
  ]),
  IN_ONDERZOEK: Object.freeze([
    'haalbaarheidsstudie', 'haalbaarheidsstudies', 'haalbaarheidsonderzoek',
    'verkenning', 'verkennend onderzoek', 'quickscan', 'onderzoek naar',
  ]),
  IN_VOORBEREIDING: Object.freeze([
    'ontwerp', 'concept', 'inzage', 'terinzagelegging', 'ter inzage',
    'ontvangen aanvraag', 'ingediende aanvraag', 'aanvraag', 'aangevraagd',
    'verleend', 'verleende', 'vastgesteld', 'voorbereidingsbesluit',
    'ontwerpbesluit', 'openstelling', 'openstellingsbesluit',
    'start participatie', 'participatieplan', 'zienswijze', 'zienswijzen',
  ]),
  IN_UITVOERING: Object.freeze([
    'in uitvoering', 'aanleg', 'start bouw', 'gestart met de bouw',
    'werkzaamheden', 'bouwwerkzaamheden', 'realisatie gestart',
  ]),
  /* OPERATIONEEL IS DE ZWAARSTE BEWERING IN DIT BESTAND en heeft daarom de
     kortste lijst. Alleen formuleringen die over een werkend systeem gaan —
     niet over een geldend besluit. */
  OPERATIONEEL: Object.freeze([
    'operationeel', 'in bedrijf genomen', 'in bedrijf gesteld',
    'in gebruik genomen', 'officieel geopend', 'in exploitatie',
  ]),
  AFGEROND: Object.freeze([
    'afgerond', 'opgeleverd', 'oplevering', 'gereedgekomen', 'voltooid',
  ]),
  BEEINDIGD: Object.freeze([
    'ingetrokken', 'intrekking', 'geweigerd', 'weigering',
    'buiten behandeling gesteld', 'beeindigd', 'beëindigd', 'stopgezet',
    'niet doorgezet', 'afgewezen',
  ]),
});

/* De woorden die UITVOERING suggereren, voor poort I6 en voor de toets op de
   labels. Ruimer dan `STATUSWOORDEN.IN_UITVOERING`, want hier gaat het niet om
   afleiden maar om tegenhouden: ook "draait", "levert" en "actief" doen een
   lezer denken dat er iets staat. */
export const UITVOERINGSWOORDEN = Object.freeze([
  'operationeel', 'in bedrijf', 'in gebruik', 'in exploitatie', 'in uitvoering',
  'gerealiseerd', 'realiseert', 'aangelegd', 'gebouwd', 'opgeleverd',
  'oplevering', 'draait', 'draaien', 'levert stroom', 'levert energie',
  'actief', 'actieve', 'geopend', 'gereed', 'gerede', 'voorziet', 'bedient',
]);

/* GEMETEN FOUT, en de belangrijkste correctie in dit bestand. Poort I6 liet
   "Gerealiseerde energy hub Veendam" bij status IN_VOORBEREIDING passeren. De
   lijst bevat `gerealiseerd`, de tekst zei `gerealiseerde`, en een exacte
   woordgrens staat tussen de twee. Eén verbogen vorm en de poort is stil —
   precies op de bewering die hij moet tegenhouden.

   Nederlands verbuigt het voltooid deelwoord bijna altijd (`gerealiseerde`,
   `aangelegde`, `opgeleverde`), dus elke vorm opsommen is een lijst die een
   keer achterloopt. De poort staat daarom een achtervoegsel van hoogstens drie
   letters toe. Dat kan te veel vangen, en dat is de goede kant: een poort die
   te veel tegenhoudt, levert een mens een vraag op; een poort die te weinig
   tegenhoudt, levert een lezer een onwaarheid op. */
const MAX_ACHTERVOEGSEL = 3;

/* De ontkenningen die een treffer binnen DEZELFDE ZIN onschadelijk maken. Niet
   in de omgeving zoeken maar in de zin — de gemeten correctie uit
   `taalpoorten.mjs`: een ontkenning hoort bij de bewering die zij ontkent. */
const ONTKENNING = /\b(?:niet|nog niet|geen|zonder|nimmer)\b/;

/* ------------------------------------------------------------------ DEKKING
   Waarvoor een initiatief GELDT. Dit is het veld dat voorkomt dat een
   provinciale subsidieregeling als lokale werkelijkheid leest. */
export const DEKKINGSNIVEAUS = Object.freeze([
  'TERREIN', 'GEMEENTE', 'REGIO', 'PROVINCIE', 'LANDELIJK', 'ONBEKEND',
]);

/* ------------------------------------------------------------------- VELDEN
   De gesloten veldenlijst. Een onbekend veld wordt geweigerd en niet
   meegedragen; zie poort I7. */
export const INITIATIEFVELDEN = Object.freeze([
  'sleutel', 'naam', 'soort', 'locatie', 'betrokken_organisaties',
  'geografische_dekking', 'status', 'publicatiedatum', 'laatste_actualisatie',
  'bron', 'relevante_oplossingen', 'potentiele_doelgroep',
  'mogelijke_vervolgstap', 'vibe_betrokken', 'vibe_project_slug',
  /* DE DRIE BEWIJSVELDEN. Zonder deze drie is geen enkele poort te toetsen op
     de tekst, en dan toetsen ze alleen hun eigen invoer. */
  'brontekst', 'status_bewijs', 'soort_bewijs',
  /* DE WERKLIJST. Geen bewering maar een opdracht aan een mens. */
  'redactie',
]);

export const LOCATIEVELDEN = Object.freeze(['gemeentecode', 'gemeentenaam', 'plaats', 'terrein']);
export const BRONVELDEN = Object.freeze(['naam', 'url', 'opgehaald', 'http_status', 'identificatie']);
export const DEKKINGVELDEN = Object.freeze(['niveau', 'gebied']);

/* ----------------------------------------------- DOELGROEP EN VERVOLGSTAP
   PER SOORT EN NIET PER INITIATIEF. Dat onderscheid is de hele reden dat deze
   tabel bestaat. Een doelgroep per initiatief verzinnen betekent iets beweren
   over een plan dat wij niet hebben gelezen; een doelgroep per SOORT is een
   uitspraak over de soort, staat hier één keer, en is in één oogopslag te
   beoordelen door iemand die dit bestand openslaat.

   GEEN EERSTE PERSOON EN GEEN MERKNAAM in deze teksten. Poort I4 keurt ze
   anders af, en dat is de bedoeling: "neem contact met ons op" zou van een
   register van andermans plannen een verkoopkanaal maken. */
export const DOELGROEP_PER_SOORT = Object.freeze({
  'energy-hub': 'Bedrijven op of nabij de locatie die tegen een grens van hun aansluiting aanlopen',
  'collectief-project': 'Eigenaren en gebruikers die een installatie willen delen',
  'netuitbreiding': 'Aangeslotenen in het gebied waarvoor de uitbreiding geldt',
  'bedrijventerrein-verduurzaming': 'Eigenaren en gebruikers van panden op het terrein',
  'gemeentelijk-programma': 'Vastgoedeigenaren en ondernemers in de gemeente',
  'warmteprogramma': 'Eigenaren van gebouwen in de wijken die het programma aanwijst',
  'laadinfrastructuur': 'Werkgevers en vastgoedeigenaren met laadvraag in het gebied',
  'elektrificatie': 'Bedrijven met een proces of vloot die van brandstof naar stroom gaat',
  'aanbesteding': 'Partijen die op deze opdracht kunnen inschrijven',
  'vastgoedontwikkeling': 'Toekomstige eigenaren en gebruikers van de ontwikkeling',
  'regionaal-programma': 'Partijen die binnen de omschrijving van de regeling vallen',
});

export const VERVOLGSTAP_PER_SOORT = Object.freeze({
  'energy-hub': 'Vraag de publicatie op bij de bekendmakende organisatie en ga na of uw aansluiting binnen het gebied valt.',
  'collectief-project': 'Vraag de publicatie op en ga na welke voorwaarden voor deelname gelden.',
  'netuitbreiding': 'Leg de publicatie naast de transportindicatie van uw eigen aansluiting.',
  'bedrijventerrein-verduurzaming': 'Vraag bij de parkmanager of de gemeente op welk deel van het terrein dit betreft.',
  'gemeentelijk-programma': 'Vraag het programma op bij de gemeente en ga na welke panden het aanwijst.',
  'warmteprogramma': 'Vraag het programma op bij de gemeente en zoek op welke wijk uw pand staat.',
  'laadinfrastructuur': 'Vraag de publicatie op en ga na of uw locatie binnen het aangewezen gebied valt.',
  'elektrificatie': 'Vraag de publicatie op en vergelijk de omschrijving met uw eigen proces.',
  'aanbesteding': 'Lees de publicatie en ga na of de inschrijftermijn nog open staat.',
  'vastgoedontwikkeling': 'Vraag de publicatie op bij de gemeente en ga na welke fase van de ontwikkeling dit betreft.',
  'regionaal-programma': 'Lees de regeling en ga na of uw organisatie binnen de omschrijving valt.',
});

/* Welke oplossingen uit `OPLOSSINGEN` bij een SOORT horen. Ook dit is een
   uitspraak over de soort en niet over het initiatief; `AFGELEID` dus, en in
   het register staat dat er ook bij.

   TWEE SOORTEN KRIJGEN EEN LEGE LIJST, en dat is geen gat. Bij een
   aanbesteding en bij een regeling volgt de techniek uit het bestek
   respectievelijk uit de regelingstekst — en die hebben wij niet gelezen. */
export const OPLOSSINGEN_PER_SOORT = Object.freeze({
  'energy-hub': Object.freeze(['batterij', 'ems', 'aansluiting', 'collectief', 'flexibiliteit']),
  'collectief-project': Object.freeze(['collectief', 'zon', 'batterij', 'ems']),
  'netuitbreiding': Object.freeze(['aansluiting', 'peakshaving', 'batterij']),
  'bedrijventerrein-verduurzaming': Object.freeze(['zon', 'batterij', 'laden', 'ems', 'collectief']),
  'gemeentelijk-programma': Object.freeze(['zon', 'ems', 'aansluiting']),
  'warmteprogramma': Object.freeze(['warmtepomp', 'klimaat', 'ems']),
  'laadinfrastructuur': Object.freeze(['laden', 'batterij', 'peakshaving', 'aansluiting', 'carport']),
  'elektrificatie': Object.freeze(['aansluiting', 'batterij', 'peakshaving', 'ems', 'warmtepomp']),
  'aanbesteding': Object.freeze([]),
  'vastgoedontwikkeling': Object.freeze(['zon', 'laden', 'ems', 'warmtepomp']),
  'regionaal-programma': Object.freeze([]),
});

const OPLOSSINGSSLEUTELS = new Set(OPLOSSINGEN.map((o) => o.sleutel));

/* ------------------------------------------------------------ SOORTWOORDEN
   De woorden waaruit een soort volgt. `regeling` gaat VOOR, zie `leidSoortAf`. */
export const SOORTWOORDEN = Object.freeze({
  'energy-hub': Object.freeze(['energiehub', 'energiehubs', 'energyhub', 'energy hub', 'energiecorridor']),
  'warmteprogramma': Object.freeze(['warmteprogramma', 'warmtevisie', 'warmteplan', 'transitievisie warmte', 'warmtenet']),
  'laadinfrastructuur': Object.freeze(['laadinfrastructuur', 'laadplein', 'laadpunten', 'laadstations', 'laadpalen', 'oplaadinfrastructuur']),
  'bedrijventerrein-verduurzaming': Object.freeze(['bedrijventerrein', 'bedrijvenpark', 'industrieterrein']),
  'netuitbreiding': Object.freeze(['netuitbreiding', 'netverzwaring', 'transformatorstation', 'onderstation', 'hoogspanningsstation']),
  'collectief-project': Object.freeze(['energiecooperatie', 'energiecoöperatie', 'postcoderoos', 'collectieve opwek', 'buurtbatterij']),
  'elektrificatie': Object.freeze(['elektrificatie', 'elektrificeren', 'van het gas af', 'aardgasvrij']),
  'aanbesteding': Object.freeze(['aanbesteding', 'aanbestedingsprocedure', 'marktconsultatie', 'inschrijving']),
  'vastgoedontwikkeling': Object.freeze(['gebiedsontwikkeling', 'woningbouwontwikkeling', 'bestemmingsplan', 'omgevingsplan']),
  'gemeentelijk-programma': Object.freeze(['duurzaamheidsprogramma', 'programma duurzaamheid', 'klimaatprogramma', 'energieprogramma', 'uitvoeringsagenda']),
});

/* Woorden die van een publicatie een REGELING maken in plaats van een plan op
   een plek. "Uitvoeringsregeling subsidie stimulering energiehubs" is geen
   energy hub — het is geld voor energy hubs. Wie dat verschil laat vallen, zet
   een subsidiepot als bestaande voorziening in een rapport. */
const REGELINGWOORDEN = Object.freeze([
  'uitvoeringsregeling', 'subsidieregeling', 'bijdrageregeling', 'subsidieverordening',
  'openstellingsbesluit', 'nadere regels', 'beleidsregel', 'beleidsregels',
]);

/* ------------------------------------------------------------- HULPMIDDELEN */

function isIsoDatum(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const vandaag = () => new Date().toISOString().slice(0, 10);

function esc(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/* Links en rechts van een treffer mag geen letter of cijfer staan. `\b` is
   hier niet genoeg: `\b` kijkt naar woordtekens, en een koppelteken is er geen
   — dan matcht `noord-holland` in `noord-hollandse`. Deze twee kijken naar
   letters en cijfers in elke taal, inclusief de letters met tekens erop die in
   Nederlandse plaatsnamen staan. */
const VOOR = '(?<![\\p{L}\\p{N}])';
const NA = '(?![\\p{L}\\p{N}])';

/**
 * Staat `woord` als eigen woord in `tekst`? ZONDER ontkenningsvrijwaring.
 *
 * Dat verschil met `treffers()` is nodig en niet cosmetisch. Een ontkenning
 * maakt een BEWERING onschadelijk — "nog niet in bedrijf" bewijst geen
 * ingebruikname. Zij maakt een NAAM niet onschadelijk: "Liander is geen
 * partij in dit project" noemt Liander, en poort I5 moet vaststellen of de
 * naam in de bron voorkomt, niet of de bron er iets positiefs over zegt.
 */
export function staatAlsWoord(tekst, woord) {
  const p = plat(tekst || '');
  const w = plat(woord || '');
  if (!p || !w) return false;
  return new RegExp(`${VOOR}${esc(w)}${NA}`, 'u').test(p);
}

/**
 * Alle treffers van een woordenlijst in een genormaliseerde tekst, met de
 * ontkende treffers eruit.
 *
 * @param {object}  opties
 * @param {boolean} opties.verbogen  sta hoogstens drie letters achtervoegsel
 *                                   toe, voor verbogen deelwoorden
 * @returns {Array<{woord: string, index: number, zin: string}>}
 */
export function treffers(tekst, woorden, { verbogen = false } = {}) {
  const p = plat(tekst || '');
  if (!p) return [];
  const uit = [];
  for (const w of woorden) {
    const staart = verbogen ? `\\p{L}{0,${MAX_ACHTERVOEGSEL}}` : '';
    const re = new RegExp(`${VOOR}${esc(plat(w))}${staart}${NA}`, 'gu');
    let m;
    while ((m = re.exec(p)) !== null) {
      if (m[0].length === 0) { re.lastIndex += 1; continue; }
      const zin = zinRond(p, m.index, m[0].length);
      /* DE ONTKENNINGSVAL. "nog niet in gebruik genomen" bewijst geen
         ingebruikname; hij bewijst het tegendeel. Een poort die de ontkenning
         niet ziet, leest hier OPERATIONEEL uit een zin die zegt dat het niet
         zo is — en dat is precies de ernstigste fout die dit bestand moet
         voorkomen.

         GEMETEN BIJWERKING, en hij valt de goede kant op. Een titel van een
         bekendmaking draagt vaak géén punt, en dan is "de zin" volgens
         `zinRond()` de hele tekst. Eén ontkenning ergens in die titel
         onderdrukt dus álle treffers erin. Het gevolg is ONBEKEND in plaats
         van een status — minder informatie, nooit een onwaarheid. */
      if (ONTKENNING.test(zin)) continue;
      /* `woord` is de vorm UIT DE LIJST en `gevonden` de vorm UIT DE TEKST.
         Dat onderscheid telt: poort I2 toetst een beweerd bewijswoord exact
         tegen de lijstvorm, en poort I6 meldt wat er werkelijk stond. */
      uit.push({ woord: plat(w), gevonden: m[0], index: m.index, zin: zin.trim() });
    }
  }
  return uit.sort((a, b) => a.index - b.index);
}

/**
 * Leidt de status af uit de TEKST van de bekendmaking.
 *
 * DRIE REGELS, in deze volgorde:
 *
 *   1. Staat er een woord uit BEEINDIGD, dan is het BEEINDIGD. Een intrekking
 *      of weigering is nooit een overdrijving, dus die mag altijd voor.
 *   2. Matcht precies één andere groep, dan is dat de status.
 *   3. Matchen er meer, dan is het ONBEKEND — met de botsende woorden erbij.
 *
 * REGEL 3 IS DE OPDRACHT LETTERLIJK: bij twijfel ONBEKEND. De verleiding is om
 * dan de LAAGSTE rang te kiezen, want die overdrijft nooit. Dat is hier niet
 * gedaan, om één reden: een gekozen status leest als een vaststelling, en een
 * stille keuze uit twee botsende lezingen is geen vaststelling. ONBEKEND is
 * zichtbaar onbeslist, en `status_bewijs.botsing` zet de woorden erbij zodat
 * een mens het kan oplossen.
 *
 * @returns {{status: string, woorden: string[], fragment: string|null,
 *            botsing: string[]|null, groepen: string[]}}
 */
export function leidStatusAf(tekst) {
  const gevonden = {};
  for (const [status, woorden] of Object.entries(STATUSWOORDEN)) {
    const t = treffers(tekst, woorden);
    if (t.length) gevonden[status] = t;
  }
  const groepen = Object.keys(gevonden);

  if (gevonden.BEEINDIGD) {
    return {
      status: INITIATIEFSTATUS.BEEINDIGD,
      woorden: [...new Set(gevonden.BEEINDIGD.map((x) => x.woord))],
      fragment: gevonden.BEEINDIGD[0].zin,
      botsing: groepen.length > 1 ? groepen : null,
      groepen,
    };
  }
  if (groepen.length === 0) {
    return { status: INITIATIEFSTATUS.ONBEKEND, woorden: [], fragment: null, botsing: null, groepen };
  }
  if (groepen.length === 1) {
    const s = groepen[0];
    return {
      status: INITIATIEFSTATUS[s],
      woorden: [...new Set(gevonden[s].map((x) => x.woord))],
      fragment: gevonden[s][0].zin,
      botsing: null,
      groepen,
    };
  }
  return {
    status: INITIATIEFSTATUS.ONBEKEND,
    woorden: [],
    fragment: null,
    botsing: groepen.sort((a, b) => (STATUSRANG[a] || 9) - (STATUSRANG[b] || 9)),
    groepen,
  };
}

/**
 * Leidt de soort af uit de tekst.
 *
 * EEN REGELING GAAT VOOR EEN PLEK. Staat er een regelingwoord in de tekst en
 * is de dekking breder dan een gemeente, dan is dit een `regionaal-programma`
 * en geen energy hub — ook al staat het woord energiehub er drie keer in.
 *
 * Botsen twee soorten zonder zo'n regelingwoord, dan is de soort `null`. Dat
 * houdt het initiatief buiten het register (poort I7 eist een geldige soort),
 * en dat is beter dan een gok: de soort bepaalt de doelgroep, de vervolgstap
 * EN de oplossingen die eraan hangen.
 *
 * @returns {{soort: string|null, woorden: string[], botsing: string[]|null}}
 */
export function leidSoortAf(tekst, { niveau = null } = {}) {
  const regeling = treffers(tekst, REGELINGWOORDEN);
  if (regeling.length && niveau && niveau !== 'GEMEENTE' && niveau !== 'TERREIN') {
    return {
      soort: 'regionaal-programma',
      woorden: [...new Set(regeling.map((x) => x.woord))],
      botsing: null,
    };
  }

  const gevonden = {};
  for (const [soort, woorden] of Object.entries(SOORTWOORDEN)) {
    const t = treffers(tekst, woorden);
    if (t.length) gevonden[soort] = [...new Set(t.map((x) => x.woord))];
  }
  const soorten = Object.keys(gevonden);
  if (soorten.length === 0) return { soort: null, woorden: [], botsing: null };
  if (soorten.length === 1) return { soort: soorten[0], woorden: gevonden[soorten[0]], botsing: null };
  return { soort: null, woorden: [], botsing: soorten };
}

/* ======================================================= XML, DE ZES EXTRA'S

   `ontleed()` in de adapter leest een vaste veldenlijst die op de ACM-set is
   gemeten. Deze functie leest dezelfde recordfragmenten nog een keer, voor de
   zes velden die het Gemeenteblad wél draagt. Zie het kopcommentaar voor de
   reden dat de adapter hiervoor niet is aangepast. */

const RECORDSPLITSING = /<(?:[a-zA-Z0-9]+:)?record>/;

/** De eerste waarde van een element binnen één recordfragment. */
function veld(stuk, naam) {
  const m = stuk.match(new RegExp(`<${esc(naam)}(?:\\s[^>]*)?>([\\s\\S]*?)</${esc(naam)}>`));
  if (!m) return null;
  /* Dezelfde ontdoening als in de adapter, en met `&amp;` ALS LAATSTE — doe je
     hem eerst, dan wordt `&amp;lt;` eerst `&lt;` en daarna `<`, en injecteert
     de brontekst opmaakcodes in een klantdocument. */
  const s = m[1]
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
  return s || null;
}

/** De zes velden die `ontleed()` niet leest, per record, in dezelfde orde. */
export function extraVelden(xml) {
  const stukken = String(xml || '').split(RECORDSPLITSING).slice(1);
  return stukken.map((stuk) => ({
    abstract: veld(stuk, 'dcterms:abstract'),
    authority: veld(stuk, 'overheid:authority'),
    organisatietype: veld(stuk, 'overheidwetgeving:organisatietype'),
    ligt_in_gemeente: veld(stuk, 'overheidwetgeving:ligtInGemeente'),
    provincienaam: veld(stuk, 'overheidwetgeving:provincienaam'),
    activiteit: veld(stuk, 'overheidwetgeving:activiteit'),
    geometrielabel: veld(stuk, 'overheidwetgeving:geometrielabel'),
  }));
}

/**
 * Een SRU-antwoord naar records MET de zes extra velden.
 *
 * `basis` is de uitkomst van `ontleed()` uit de adapter. Die wordt hier
 * meegegeven in plaats van geïmporteerd-en-aangeroepen, zodat deze functie
 * ook te toetsen is op een handgemaakt basisresultaat.
 *
 * GOOIT bij een lengteverschil. Een stille merge-per-index zou bij één
 * afwijkend record alles één opschuiven, en dan staat er een gemeentenaam bij
 * het verkeerde initiatief. Dat is geen afrondingsfout maar een onjuiste
 * plaatsbepaling in een klantdocument.
 */
export function voegExtraToe(basis, xml) {
  const extra = extraVelden(xml);
  if (extra.length !== basis.records.length) {
    throw new Error(
      `de recordsplitsing liep uit de pas: ${basis.records.length} records uit ontleed() tegen `
      + `${extra.length} extra-blokken. Merge per index is dan niet veilig.`,
    );
  }
  return { ...basis, records: basis.records.map((r, i) => ({ ...r, ...extra[i] })) };
}

/* ============================================================ GEBIEDSKENNIS */

let gemeentenCache = null;

/** Het gemeenteregister uit `data/geo/gemeenten.json`, één keer gelezen. */
export function laadGemeenten(pad = GEMEENTENPAD) {
  if (gemeentenCache && gemeentenCache.pad === pad) return gemeentenCache.index;
  let reg;
  try {
    reg = JSON.parse(readFileSync(pad, 'utf8'));
  } catch (e) {
    throw new Error(`het gemeenteregister is niet te lezen op ${pad}: ${e.message}`);
  }
  const index = new Map();
  for (const g of reg.gemeenten || []) {
    index.set(plat(g.naam), g);
    for (const a of g.aliassen || []) index.set(plat(a), g);
  }
  gemeentenCache = { pad, index };
  return index;
}

/**
 * Een gemeentenaam naar zijn code — ALLEEN wanneer de bron zegt dat de
 * uitgever een gemeente is.
 *
 * GEMETEN VAL. `Groningen` en `Utrecht` zijn allebei zowel een gemeente als
 * een provincie. Een naamopzoeking zonder dat voorbehoud geeft de provinciale
 * subsidieregeling van Utrecht de gemeentecode 0344, en daarmee leest een
 * provinciale regeling als een plan in die ene stad.
 */
export function gemeenteVoorNaam(naam, { organisatietype = null } = {}) {
  if (!naam) return null;
  if (organisatietype && plat(organisatietype) !== 'gemeente') return null;
  return laadGemeenten().get(plat(naam)) || null;
}

/* ====================================================== HET EIGEN REGISTER */

let projectenCache = null;

/**
 * Het eigen projectregister: slug → { slug, gemeentecodes }.
 *
 * Twee bestanden, en dat is nodig. `scripts/projecten.json` zegt WELKE
 * projecten bestaan; `data/bewijs/projecten-geo.json` zegt in welke gemeente
 * ze staan. Poort I3 heeft beide nodig — zie daar.
 */
export function laadEigenProjecten({ projecten = PROJECTENPAD, geo = PROJECTENGEOPAD } = {}) {
  const sleutel = `${projecten}|${geo}`;
  if (projectenCache && projectenCache.sleutel === sleutel) return projectenCache.index;
  let p; let g;
  try {
    p = JSON.parse(readFileSync(projecten, 'utf8'));
  } catch (e) {
    throw new Error(`het eigen projectregister is niet te lezen op ${projecten}: ${e.message}`);
  }
  try {
    g = JSON.parse(readFileSync(geo, 'utf8'));
  } catch (e) {
    throw new Error(`de geokoppeling van het projectregister is niet te lezen op ${geo}: ${e.message}`);
  }
  const index = new Map();
  for (const r of p.projecten || []) {
    if (r.slug) index.set(r.slug, { slug: r.slug, titel: r.titel || null, gemeentecodes: [] });
  }
  for (const [code, lijst] of Object.entries(g.per_gemeente || {})) {
    for (const r of lijst) {
      const h = index.get(r.slug);
      if (h) h.gemeentecodes.push(code);
    }
  }
  projectenCache = { sleutel, index };
  return index;
}

/* ============================================= VAN SRU-RECORD NAAR INITIATIEF */

/** De brontekst: alles wat de bron zelf over deze publicatie zegt. */
export function bronteksUit(record) {
  return [
    record.titel, record.abstract, record.onderwerp, record.type,
    record.creator, record.authority, record.geometrielabel,
    record.ligt_in_gemeente, record.provincienaam, record.activiteit,
    record.publicatienaam,
  ].filter((x) => typeof x === 'string' && x.trim()).join(' · ');
}

function dekkingUit(record) {
  const t = plat(record.organisatietype || '');
  if (t === 'gemeente') {
    const naam = record.ligt_in_gemeente || record.creator || record.authority || null;
    return { niveau: 'GEMEENTE', gebied: naam };
  }
  if (t === 'provincie') {
    return { niveau: 'PROVINCIE', gebied: record.provincienaam || record.creator || record.authority || null };
  }
  if (t === 'waterschap') {
    return { niveau: 'REGIO', gebied: record.creator || record.authority || null };
  }
  if (t === 'ministerie' || t === 'staat' || t === 'zbo') {
    return { niveau: 'LANDELIJK', gebied: 'Nederland' };
  }
  return { niveau: 'ONBEKEND', gebied: record.creator || record.authority || null };
}

/**
 * Bouwt een initiatief uit een SRU-record.
 *
 * WAT DEZE FUNCTIE NIET DOET, en dat is het belangrijkste eraan:
 *
 *   · zij KORT DE NAAM NIET IN. Een vergunningtitel van 300 tekens is geen
 *     presentabele naam, maar inkorten is een redactionele keuze en een eigen
 *     naam bedenken is het verzinnen van een initiatief. De titel staat er
 *     ongewijzigd, en `redactie` zegt dat een mens hem moet inkorten aan de
 *     hand van de publicatie zelf.
 *   · zij VULT GEEN PLAATS EN GEEN TERREIN. Gemeten over twaalf records: het
 *     enige locatieveld is `overheidwetgeving:geometrielabel`, en dat bevat
 *     "Locatie" of een kadastrale aanduiding — geen plaatsnaam en geen
 *     terreinnaam. Een plaatsnaam uit een titel vissen zou werken tot de dag
 *     dat er twee in staan.
 *   · zij NOEMT GEEN INITIATIEFNEMER. De bekendmakende organisatie staat in
 *     `dcterms:creator`; de partij die het plan maakt, staat niet in het
 *     record. `betrokken_organisaties` bevat daarom alleen de organisatie die
 *     letterlijk in de brontekst staat.
 *
 * @param {object} record  uit `voegExtraToe(ontleed(xml), xml).records`
 * @param {object} ctx     { opgehaald, http_status } van de meting zelf
 */
export function uitSruRecord(record, ctx = {}) {
  const redactie = [];
  const brontekst = bronteksUit(record || {});
  const dekking = dekkingUit(record || {});

  /* ======================= DE KOPPELING AAN DE ENTITEITENLAAG (INIT-01) =====
     HIER STOND `gemeenteVoorNaam()`, een Map van platte naam naar registerrij.
     Die Map kan twee gemeenten met dezelfde kernnaam niet dragen en gaf voor
     `ligtInGemeente: "Bergen"` een lege code met één redactieregel — terwijl
     het record een TWEEDE gemeten veld draagt dat de botsing oplost:
     `overheidwetgeving:provincienaam`.

     `gemeenteEntiteit()` levert nu een gebiedsentiteit MET de zekerheid erbij.
     De drie uitkomsten die hier iets veranderen:

       EENDUIDIG   de code komt uit de entiteit (GM0893 → 0893) en de
                   provincie staat als ouder vast
       MEERDUIDIG  de code blijft leeg, maar de redactieregel NOEMT DE
                   KANDIDATEN en zegt waarom er niet is gekozen
       GEWEIGERD   de bron noemt de uitgever geen gemeente; dat was eerder een
                   stille `null` en is nu een reden

     Het verschil met de oude regel is dat een leeg codeveld nu altijd een
     ONDERSCHEIDEN grond heeft. 'Deze naam bestaat niet' en 'deze naam bestaat
     twee keer' sturen een redacteur naar een andere handeling. */
  const koppeling = dekking.niveau === 'GEMEENTE'
    ? gemeenteEntiteit({
      naam: dekking.gebied,
      organisatietype: record?.organisatietype || null,
      provincienaam: record?.provincienaam || null,
    })
    : null;
  const g = koppeling && koppeling.zekerheid === ZEKERHEID.EENDUIDIG
    ? {
      gemeentecode: koppeling.entiteit.identificatie.replace(/^GM/, ''),
      naam: koppeling.entiteit.naam,
    }
    : null;
  if (dekking.niveau === 'GEMEENTE' && !g) {
    if (koppeling?.zekerheid === ZEKERHEID.MEERDUIDIG) {
      redactie.push(
        `de gemeentenaam "${dekking.gebied}" past op ${koppeling.kandidaten.length} gemeenten `
        + `(${koppeling.kandidaten.map((k) => `${k.naam} ${k.identificatie}`).join(', ')}); de `
        + 'gemeentecode blijft leeg omdat er niet wordt gekozen. Stel hem met de hand vast aan de '
        + 'hand van de publicatie, of vul `provincienaam` in het record aan',
      );
    } else if (koppeling?.zekerheid === ZEKERHEID.GEWEIGERD) {
      redactie.push(`de gemeentecode blijft leeg: ${koppeling.waarom}`);
    } else {
      redactie.push(`de gemeentenaam "${dekking.gebied}" staat niet in data/geo/gemeenten.json; de gemeentecode blijft leeg`);
    }
  }
  if (dekking.niveau === 'ONBEKEND') {
    redactie.push('de bron noemt geen organisatietype; stel de geografische dekking met de hand vast');
  }

  const so = leidSoortAf(brontekst, { niveau: dekking.niveau });

  /* ========================== EEN REGELING HEEFT GEEN PROJECTSTATUS =========
     GEMETEN MISLEZING, en de reden dat deze uitzondering bestaat. Op
     `prb-2026-5774` — "Bijdrageregeling haalbaarheidsstudies energiehubs
     Noord-Brabant" — leidde de afleiding IN_ONDERZOEK af uit het woord
     `haalbaarheidsstudies`. Dat woord gaat niet over de regeling maar over
     waar de regeling GELD VOOR GEEFT. De regeling zelf geldt gewoon.

     Hetzelfde bij `prb-2025-11430`: `openstellingsbesluit` leverde
     IN_VOORBEREIDING op, terwijl een openstellingsbesluit juist zegt dat de
     regeling OPEN is.

     Er bestaat geen betrouwbare manier om in één titel te onderscheiden of een
     voortgangswoord over de regeling of over haar onderwerp gaat. De
     voortgangsafleiding draait daarom niet op een regeling, en de status is
     ONBEKEND — behalve bij een intrekking of weigering, want die gaat altijd
     over het besluit zelf en is nooit een overdrijving. */
  const isRegeling = so.soort === 'regionaal-programma';
  const st = isRegeling
    ? (() => {
      const eind = treffers(brontekst, STATUSWOORDEN.BEEINDIGD);
      if (eind.length) {
        return {
          status: INITIATIEFSTATUS.BEEINDIGD,
          woorden: [...new Set(eind.map((x) => x.woord))],
          fragment: eind[0].zin, botsing: null, groepen: ['BEEINDIGD'],
        };
      }
      return { status: INITIATIEFSTATUS.ONBEKEND, woorden: [], fragment: null, botsing: null, groepen: [] };
    })()
    : leidStatusAf(brontekst);

  if (isRegeling && st.status === INITIATIEFSTATUS.ONBEKEND) {
    redactie.push(
      'status: dit is een regeling en geen plan op een plek; een voortgangsstatus is er niet uit af '
      + 'te leiden. Lees de regeling om vast te stellen of zij open staat.',
    );
  } else if (st.status === INITIATIEFSTATUS.ONBEKEND) {
    redactie.push(st.botsing
      ? `de tekst draagt botsende statuswoorden (${st.botsing.join(' en ')}); lees de publicatie en stel de status vast`
      : 'de tekst draagt geen statuswoord; lees de publicatie en stel de status vast');
  }

  if (!so.soort) {
    redactie.push(so.botsing
      ? `de tekst draagt woorden van meer dan één soort (${so.botsing.join(' en ')}); kies de soort aan de hand van de publicatie`
      : 'de tekst draagt geen soortwoord; stel de soort met de hand vast');
  }

  redactie.push('naam: kort de titel in aan de hand van de publicatie zelf, en neem geen woord op dat er niet staat');
  redactie.push('plaats en terrein: het record draagt ze niet; lees ze uit de publicatie of laat ze leeg');
  redactie.push('betrokken_organisaties: het record noemt alleen de bekendmakende organisatie, niet de initiatiefnemer');
  if (ctx.http_status === undefined || ctx.http_status === null) {
    /* GEMETEN BEPERKING VAN HET BOUWBLOK. `zoekBesluiten()` in de adapter geeft
       de HTTP-status van een geslaagde oproep niet door — hij zit in `haal()`
       en wordt daar weggegooid. Een status van 200 hier invullen zou een
       meting verzinnen, dus blijft het veld leeg met deze opdracht erbij. */
    redactie.push('bron.http_status: niet vastgesteld; de adapter geeft de HTTP-status van een geslaagde oproep niet door');
  }

  return {
    sleutel: record?.publicatie_id || null,
    naam: record?.titel || null,
    soort: so.soort,
    locatie: {
      gemeentecode: g ? g.gemeentecode : null,
      gemeentenaam: g ? g.naam : (dekking.niveau === 'GEMEENTE' ? dekking.gebied : null),
      plaats: null,
      terrein: null,
    },
    betrokken_organisaties: [record?.creator || record?.authority].filter(Boolean),
    geografische_dekking: dekking,
    status: st.status,
    publicatiedatum: record?.datum || record?.beschikbaar || null,
    laatste_actualisatie: record?.gewijzigd || record?.datum || null,
    bron: {
      naam: record?.publicatienaam
        ? `KOOP SRU (officiële publicaties, ${record.publicatienaam})`
        : 'KOOP SRU (officiële publicaties)',
      url: record?.link || null,
      opgehaald: ctx.opgehaald ?? null,
      http_status: ctx.http_status ?? null,
      identificatie: record?.kenmerk
        ? `${record.publicatie_id} (${record.kenmerk})`
        : (record?.publicatie_id || null),
    },
    relevante_oplossingen: so.soort ? [...(OPLOSSINGEN_PER_SOORT[so.soort] || [])] : [],
    potentiele_doelgroep: so.soort ? (DOELGROEP_PER_SOORT[so.soort] || null) : null,
    mogelijke_vervolgstap: so.soort ? (VERVOLGSTAP_PER_SOORT[so.soort] || null) : null,
    /* ALTIJD FALSE. Deze functie leest een bekendmaking van een ander; er is
       geen enkele route waarlangs zij Vibe-betrokkenheid zou kunnen
       vaststellen. Wie het veld op true wil, moet een slug uit het eigen
       projectregister erbij zetten — en poort I3 controleert die. */
    vibe_betrokken: false,
    vibe_project_slug: null,
    brontekst,
    status_bewijs: { woorden: st.woorden, fragment: st.fragment, botsing: st.botsing },
    soort_bewijs: { woorden: so.woorden, botsing: so.botsing },
    redactie,
  };
}

/* ================================================================== POORTEN */

/* ================================================================== POORT I1
   Geen bron, geen URL, of een URL buiten de CC0-keten.

   DE HOSTLIJST KOMT UIT `authority/acm-besluiten.mjs` en wordt hier niet
   opnieuw opgeschreven. Daar staat waarom zij zo kort is: op `acm.nl` is geen
   hergebruiksverklaring gelezen, en een item dat erheen wijst leunt op
   materiaal waarvan het recht niet vaststaat. Voor een bekendmaking geldt
   hetzelfde: een link naar de nieuwspagina van een gemeente is geen bron in
   deze keten, ook al staat er hetzelfde in. */
function i1(i) {
  const uit = [];
  if (!i.bron || typeof i.bron !== 'object' || Array.isArray(i.bron)) {
    return ['er is geen bron'];
  }
  const vreemd = Object.keys(i.bron).filter((k) => !BRONVELDEN.includes(k));
  if (vreemd.length) uit.push(`bron draagt een onbekend veld: ${vreemd.join(', ')}`);
  if (!i.bron.naam || !String(i.bron.naam).trim()) uit.push('de bron draagt geen naam');
  if (!i.bron.identificatie || !String(i.bron.identificatie).trim()) {
    uit.push('de bron draagt geen identificatie; een lezer kan de publicatie dan niet opvragen');
  }
  if (!i.bron.url || !String(i.bron.url).trim()) {
    uit.push('de bron draagt geen URL');
  } else {
    let host = null;
    try { host = new URL(String(i.bron.url)).hostname; } catch { host = null; }
    if (!host) uit.push(`"${i.bron.url}" is geen geldige URL`);
    else if (!BRONHOSTS.includes(host)) uit.push(`${host} is geen CC0-bronhost van deze keten`);
  }
  if (!isIsoDatum(i.publicatiedatum)) {
    uit.push(`"${i.publicatiedatum}" is geen publicatiedatum in de vorm JJJJ-MM-DD`);
  } else if (i.publicatiedatum > vandaag()) {
    uit.push(`de publicatiedatum ${i.publicatiedatum} ligt in de toekomst`);
  }
  if (i.laatste_actualisatie !== null && !isIsoDatum(i.laatste_actualisatie)) {
    uit.push(`"${i.laatste_actualisatie}" is geen datum in de vorm JJJJ-MM-DD`);
  }
  return uit;
}

/* ================================================================== POORT I2
   Een status zonder bewijswoord in de brontekst.

   DE KERN VAN DEZE POORT. Een status mag niet uit de buik komen. Staat er
   OPERATIONEEL, dan moet er in de brontekst een woord uit
   `STATUSWOORDEN.OPERATIONEEL` staan — "operationeel", "in bedrijf genomen",
   "in gebruik genomen" — en wel ONontkend. Een aangekondigde energy hub die
   als operationeel in een rapport staat, stuurt een lezer naar een hek met
   een bouwbord erachter.

   ZONDER BRONTEKST KAN DEZE POORT NIETS BEVESTIGEN, en dan keurt hij af in
   plaats van door te laten. Dat is de kant waarop een onbeslisbare poort
   hoort te vallen; dezelfde keuze als poort A2 in `acm-besluiten.mjs`.

   ONBEKEND is de enige status die geen bewijs vraagt: dat is de status die
   zegt dat het bewijs er niet is. */
function i2(i) {
  if (i.status === INITIATIEFSTATUS.ONBEKEND) return [];
  if (!Object.values(INITIATIEFSTATUS).includes(i.status)) return [];  // I7 meldt dit
  if (!i.brontekst || !String(i.brontekst).trim()) {
    return [`status ${i.status} zonder brontekst om hem aan te toetsen`];
  }
  const eigen = STATUSWOORDEN[i.status] || [];
  const gevonden = treffers(i.brontekst, eigen);
  if (!gevonden.length) {
    return [
      `status ${i.status} zonder bewijswoord in de brontekst; geen van `
      + `${eigen.length} woorden van deze status staat er onontkend in`,
    ];
  }
  const uit = [];
  const beweerd = Array.isArray(i.status_bewijs?.woorden) ? i.status_bewijs.woorden : [];
  if (!beweerd.length) {
    uit.push(`status ${i.status} draagt geen status_bewijs.woorden`);
  }
  for (const w of beweerd) {
    if (!treffers(i.brontekst, [w]).length) {
      uit.push(`het bewijswoord "${w}" staat niet onontkend in de brontekst`);
    }
  }
  return uit;
}

/* ================================================================== POORT I3
   vibe_betrokken zonder record in het eigen projectregister.

   TWEE EISEN EN NIET ÉÉN. De slug moet bestaan, EN het project moet in
   dezelfde gemeente staan als het initiatief. Die tweede eis bestaat om een
   gemeten val: er staat een eigen project in Medemblik
   (`project-dormio-medemblik`, gemeente 0420) en er is een openbaar
   warmteprogramma van de gemeente Medemblik. Dat zijn twee verschillende
   dingen. Een poort die alleen controleert of de slug bestaat, laat elke
   willekeurige slug door en verklaart Vibe daarmee betrokken bij het
   programma van een gemeente. */
function i3(i, ctx = {}) {
  if (i.vibe_betrokken !== true) {
    if (i.vibe_betrokken !== false) {
      return [`vibe_betrokken is ${JSON.stringify(i.vibe_betrokken)} en niet true of false`];
    }
    if (i.vibe_project_slug) {
      return ['er staat een vibe_project_slug terwijl vibe_betrokken false is'];
    }
    return [];
  }
  const slug = i.vibe_project_slug;
  if (!slug || !String(slug).trim()) {
    return ['vibe_betrokken is true zonder vibe_project_slug uit het eigen projectregister'];
  }
  let register;
  try {
    register = ctx.projectregister || laadEigenProjecten();
  } catch (e) {
    return [`vibe_betrokken is true, maar het eigen projectregister is niet te lezen: ${e.message}`];
  }
  const p = register.get(slug);
  if (!p) {
    return [`vibe_betrokken is true, maar "${slug}" staat niet in het eigen projectregister`];
  }
  const code = i.locatie?.gemeentecode;
  if (code && p.gemeentecodes.length && !p.gemeentecodes.includes(code)) {
    return [
      `vibe_betrokken is true met project "${slug}", maar dat project staat in gemeente `
      + `${p.gemeentecodes.join(', ')} en dit initiatief in ${code}`,
    ];
  }
  if (!p.gemeentecodes.length) {
    return [`project "${slug}" is niet aan een gemeente gekoppeld; betrokkenheid is daarmee niet te plaatsen`];
  }
  return [];
}

/* ================================================================== POORT I4
   Een suggestie dat Vibe erbij hoort.

   DE OPDRACHT VRAAGT HIER EXPLICIET OM EEN POORT, en die is strenger dan "geen
   onwaarheid". De naam Vibe mag in GEEN enkel tekstveld van een initiatief
   staan, ook niet wanneer `vibe_betrokken` werkelijk true is. Betrokkenheid is
   DATA — het vlaggetje plus de slug — en geen proza. Zodra zij proza wordt,
   staat zij in een register van andermans plannen en is zij niet meer te
   onderscheiden van een bewering over dat plan.

   DE EERSTE PERSOON VALT ER OOK ONDER. "Wij kunnen hier een batterij
   plaatsen" noemt geen merk en suggereert hetzelfde. In een register van
   initiatieven van derden heeft de eerste persoon geen plek. */
export const VIBE_PATROON = /\bvibe(?:\s*(?:energy|home|control))?\b|\bvibe\.(?:control|energy)\b/;
const EERSTE_PERSOON = /\b(?:wij|we|ons|onze|onszelf|mijn|ik)\b/;

function i4(i) {
  const uit = [];
  const velden = [
    ['naam', i.naam],
    ['potentiele_doelgroep', i.potentiele_doelgroep],
    ['mogelijke_vervolgstap', i.mogelijke_vervolgstap],
    ['locatie.terrein', i.locatie?.terrein],
    ['locatie.plaats', i.locatie?.plaats],
    ['geografische_dekking.gebied', i.geografische_dekking?.gebied],
  ];
  for (const [pad, tekst] of velden) {
    if (typeof tekst !== 'string' || !tekst.trim()) continue;
    const p = plat(tekst);
    if (VIBE_PATROON.test(p)) {
      uit.push(`${pad} noemt Vibe; betrokkenheid hoort in vibe_betrokken en vibe_project_slug, niet in de tekst`);
    }
    if (EERSTE_PERSOON.test(p)) {
      uit.push(`${pad} staat in de eerste persoon ("${p.match(EERSTE_PERSOON)[0]}"); dit is het initiatief van een ander`);
    }
  }
  for (const org of i.betrokken_organisaties || []) {
    if (VIBE_PATROON.test(plat(String(org)))) {
      uit.push(`"${org}" staat in betrokken_organisaties; Vibe hoort daar niet in, ook niet bij echte betrokkenheid`);
    }
  }
  return uit;
}

/* ================================================================== POORT I5
   Een organisatienaam die niet in de brontekst voorkomt.

   WAAROM LETTERLIJK EN NIET "ONGEVEER". Een organisatienaam in een rapport is
   een bewering over die organisatie. "Alliander" naast een energy hub zetten
   waar in de bekendmaking "Liander" staat, is al een andere rechtspersoon.
   Daarom: de naam moet als woordenreeks in de brontekst staan, genormaliseerd
   op witruimte en kapitalen en niets anders. */
function i5(i) {
  const orgs = i.betrokken_organisaties;
  if (!Array.isArray(orgs)) return ['betrokken_organisaties is geen lijst'];
  if (!orgs.length) return [];
  if (!i.brontekst || !String(i.brontekst).trim()) {
    return [`er staan ${orgs.length} organisaties in zonder brontekst om ze aan te toetsen`];
  }
  const uit = [];
  for (const org of orgs) {
    if (typeof org !== 'string' || !org.trim()) {
      uit.push('betrokken_organisaties bevat een lege naam');
      continue;
    }
    /* GEMETEN FOUT. Hier stond `brontekst.includes(naam)`. Daarmee haalde
       "Liander" de poort op een brontekst waarin "Alliander" staat — want
       `alliander` BEVAT `liander`. Eén letter verschil en twee verschillende
       rechtspersonen, en de poort die daarvoor bestaat, zei niets.
       `treffers()` kijkt naar de grenzen van het woord, niet naar de letters
       erin. */
    if (!staatAlsWoord(i.brontekst, org)) {
      uit.push(`"${org}" staat niet als eigen woord in de brontekst van deze publicatie`);
    }
  }
  return uit;
}

/* ================================================================== POORT I6
   Uitvoeringstaal bij een initiatief dat niet in uitvoering is.

   DIT IS DE POORT ACHTER DE HARDE REGEL "een AANGEKONDIGD initiatief mag nooit
   als OPERATIONEEL worden gepresenteerd". Poort I2 bewaakt het statusVELD; deze
   bewaakt de TEKST eromheen, want een lezer leest de tekst. Een initiatief met
   status AANGEKONDIGD en de naam "Gerealiseerde energy hub Zuid" is formeel in
   orde en feitelijk een onwaarheid.

   DE ONTKENNINGSVRIJWARING ZIT IN `treffers()`: "nog niet gerealiseerd" is een
   uitleg en geen bewering, en wordt dus niet geteld. */
function i6(i) {
  if (UITVOERENDE_STATUSSEN.includes(i.status)) return [];
  const uit = [];
  for (const [pad, tekst] of [
    ['naam', i.naam],
    ['potentiele_doelgroep', i.potentiele_doelgroep],
    ['mogelijke_vervolgstap', i.mogelijke_vervolgstap],
  ]) {
    if (typeof tekst !== 'string' || !tekst.trim()) continue;
    for (const t of treffers(tekst, UITVOERINGSWOORDEN, { verbogen: true })) {
      /* `brontekst` staat hier MET OPZET niet bij. Die is van de bron en wordt
         niet door ons geschreven; een bekendmaking mag "gerealiseerd" zeggen.
         `naam` staat er WEL bij, ook al is hij overgenomen uit de titel: zodra
         wij hem als naam afdrukken, is het onze presentatie. Botst de titel met
         de status, dan moet een mens kiezen welke van de twee fout is. */
      uit.push(
        `${pad} suggereert uitvoering met "${t.gevonden}", maar de status is ${i.status} `
        + `(${statusLabel(i.status)})`,
      );
    }
  }
  return uit;
}

/* ================================================================== POORT I7
   Een veld, soort, status of oplossingssleutel die niet bestaat.

   Vormcontrole, en toch een poort. Een onbekend veld is de manier waarop een
   bewering zonder bron binnenkomt: iemand zet er `zekerheid: "hoog"` bij, geen
   poort kijkt ernaar, en een renderer drukt het af. */
function i7(i) {
  const uit = [];
  if (!i || typeof i !== 'object' || Array.isArray(i)) return ['een initiatief is een object'];
  const vreemd = Object.keys(i).filter((k) => !INITIATIEFVELDEN.includes(k));
  if (vreemd.length) uit.push(`onbekend veld: ${vreemd.join(', ')}`);
  for (const v of INITIATIEFVELDEN) {
    if (!(v in i)) uit.push(`veld ontbreekt: ${v}`);
  }

  if (!i.sleutel || !String(i.sleutel).trim()) uit.push('sleutel ontbreekt');
  if (!i.naam || !String(i.naam).trim()) uit.push('naam ontbreekt');
  if (!SOORTEN.includes(i.soort)) uit.push(`"${i.soort}" is geen soort uit SOORTEN`);
  if (!Object.values(INITIATIEFSTATUS).includes(i.status)) {
    uit.push(`"${i.status}" is geen status uit INITIATIEFSTATUS`);
  }

  if (!i.locatie || typeof i.locatie !== 'object' || Array.isArray(i.locatie)) {
    uit.push('locatie is geen object');
  } else {
    const vl = Object.keys(i.locatie).filter((k) => !LOCATIEVELDEN.includes(k));
    if (vl.length) uit.push(`locatie draagt een onbekend veld: ${vl.join(', ')}`);
    if (i.locatie.gemeentecode !== null && !/^\d{4}$/.test(String(i.locatie.gemeentecode))) {
      uit.push(`"${i.locatie.gemeentecode}" is geen viercijferige gemeentecode`);
    }
  }

  if (!i.geografische_dekking || typeof i.geografische_dekking !== 'object') {
    uit.push('geografische_dekking is geen object');
  } else {
    const vd = Object.keys(i.geografische_dekking).filter((k) => !DEKKINGVELDEN.includes(k));
    if (vd.length) uit.push(`geografische_dekking draagt een onbekend veld: ${vd.join(', ')}`);
    if (!DEKKINGSNIVEAUS.includes(i.geografische_dekking.niveau)) {
      uit.push(`"${i.geografische_dekking.niveau}" is geen dekkingsniveau`);
    }
  }

  if (!Array.isArray(i.relevante_oplossingen)) {
    uit.push('relevante_oplossingen is geen lijst');
  } else {
    for (const s of i.relevante_oplossingen) {
      if (!OPLOSSINGSSLEUTELS.has(s)) uit.push(`"${s}" is geen sleutel uit OPLOSSINGEN in contracten.mjs`);
    }
  }
  if (!Array.isArray(i.redactie)) uit.push('redactie is geen lijst');
  return uit;
}

/* ================================================================== POORT I8
   Een dekking die niet bij de locatie past.

   DRIE REGELS, allemaal gericht op dezelfde fout: iets breder laten lezen als
   iets lokaals, of omgekeerd.

     · dekking GEMEENTE zonder gemeentenaam zegt "hier" zonder te zeggen waar;
     · dekking TERREIN zonder terreinnaam doet hetzelfde een maat kleiner;
     · dekking PROVINCIE of LANDELIJK MET een gemeentecode is de ernstigste:
       dan hangt een provinciale subsidieregeling aan één gemeente, en elke
       selectie op die gemeente levert hem op als lokaal gegeven. */
function i8(i) {
  const uit = [];
  const niveau = i.geografische_dekking?.niveau;
  const code = i.locatie?.gemeentecode;
  if ((niveau === 'GEMEENTE' || niveau === 'TERREIN') && !i.locatie?.gemeentenaam) {
    uit.push(`dekking ${niveau} zonder locatie.gemeentenaam`);
  }
  if (niveau === 'TERREIN' && !i.locatie?.terrein) {
    uit.push('dekking TERREIN zonder locatie.terrein');
  }
  if ((niveau === 'PROVINCIE' || niveau === 'LANDELIJK' || niveau === 'REGIO') && code) {
    uit.push(
      `dekking ${niveau} met gemeentecode ${code}; daarmee leest iets dat breder geldt als een `
      + 'lokaal gegeven',
    );
  }
  if (niveau !== 'LANDELIJK' && niveau !== 'ONBEKEND' && !i.geografische_dekking?.gebied) {
    uit.push(`dekking ${niveau} zonder gebied`);
  }
  return uit;
}

export const POORTEN = Object.freeze([
  { code: 'I1', regel: 'Een initiatief draagt een bron met een controleerbare URL op een CC0-host.', toets: i1 },
  { code: 'I2', regel: 'Een status staat er alleen met een bewijswoord uit de brontekst.', toets: i2 },
  { code: 'I3', regel: 'vibe_betrokken kan alleen true zijn met een project uit het eigen register in dezelfde gemeente.', toets: i3 },
  { code: 'I4', regel: 'Geen enkel tekstveld noemt Vibe of staat in de eerste persoon.', toets: i4 },
  { code: 'I5', regel: 'Elke genoemde organisatie staat letterlijk in de brontekst.', toets: i5 },
  { code: 'I6', regel: 'Uitvoeringstaal staat alleen bij een initiatief dat in uitvoering, operationeel of afgerond is.', toets: i6 },
  { code: 'I7', regel: 'Elk veld, elke soort, elke status en elke oplossingssleutel bestaat.', toets: i7 },
  { code: 'I8', regel: 'De geografische dekking past bij de locatie.', toets: i8 },
]);

/**
 * Toetst één initiatief op de acht poorten.
 * @returns {{ok: boolean, bevindingen: Array<{code, regel, waarom}>}}
 */
export function keurInitiatief(initiatief, ctx = {}) {
  const bevindingen = [];
  for (const poort of POORTEN) {
    let gevonden;
    try {
      gevonden = poort.toets(initiatief, ctx) || [];
    } catch (e) {
      /* Een poort die omvalt op kapotte invoer is een AFKEURING en geen
         uitzondering die de hele lijst meesleept. */
      gevonden = [`de poort kon niet draaien: ${e.message}`];
    }
    for (const waarom of gevonden) bevindingen.push({ code: poort.code, regel: poort.regel, waarom });
  }
  return { ok: bevindingen.length === 0, bevindingen };
}

/** Toetst een reeks, met per initiatief de uitkomst én een totaal. */
export function keurLijst(lijst, ctx = {}) {
  const per = (lijst || []).map((i, index) => ({
    index, sleutel: i?.sleutel ?? null, ...keurInitiatief(i, ctx),
  }));
  return {
    ok: per.every((x) => x.ok),
    getoetst: per.length,
    afgekeurd: per.filter((x) => !x.ok).length,
    per,
  };
}

/* ============================================== DE LIVE ONTDEKKINGSSTAP

   TWEE STAPPEN EN GEEN ÉÉN, en dat is een gevolg van een gemeten beperking.

   `zoekBesluiten()` in de adapter doet de HTTP-oproep, de diagnosecontrole en
   de ontleding, en geeft RECORDS terug — niet het XML-antwoord. De zes extra
   velden die het Gemeenteblad draagt (organisatietype, ligtInGemeente,
   abstract, provincienaam, activiteit, geometrielabel) komen daar dus niet
   door, want `ontleed()` leest ze niet en het antwoord is weg.

   Daarom levert deze functie KANDIDATEN en geen initiatieven. Een kandidaat
   zegt: deze publicatie bestaat, hier staat hij, zo heet hij. Een initiatief
   met een dekking van ONBEKEND en een lege locatie zou er beter uitzien en
   minder waard zijn. Een volledig initiatief vraagt het antwoord zelf:
   leg het vast en haal het door `voegExtraToe()` en `uitSruRecord()`.

   DE ROUTE LOOPT MET OPZET VIA DE ADAPTER. Daar zit de hostkeuze, de
   XML-in-plaats-van-HTML-controle, de diagnose-bij-HTTP-200 en het
   injectiepunt `_zetHaalVoorTests()`. Een tweede eigen `fetch` hier zou al die
   vier gemeten vallen opnieuw moeten bevatten, en zou de eerste zijn die
   achterloopt. */

/* De titelwoorden waarmee is GEMETEN. Elk woord hieronder is APART geteld over
   alle officiële publicaties, met `maximumRecords=0` — de eerste vijf op 30
   november 2026, de twintig daarna op 4 december 2026, met dezelfde vraagvorm
   en dezelfde host. De controle dat de methode gelijk is: `laadinfrastructuur`
   gaf op 4 december opnieuw 287 en `energiehub` opnieuw 27.

     ENERGY HUB                      WARMTEPROGRAMMA
       energiehub            27        warmteprogramma         156
       energiehubs           20        warmtevisie              15
       energyhub              2        warmteplan               72
       energiecorridor        4        warmtenet               370

     LAADINFRASTRUCTUUR              NETUITBREIDING
       laadinfrastructuur   287        netuitbreiding          244
       laadplein            160        netverzwaring            87
                                       onderstation            475

     COLLECTIEF PROJECT              GEMEENTELIJK PROGRAMMA
       energiecooperatie     20        energieprogramma         19
       postcoderoos           5        klimaatprogramma          2
       buurtbatterij         15        duurzaamheidsprogramma    7
                                       uitvoeringsagenda       362

     ELEKTRIFICATIE                  AANBESTEDING
       elektrificatie        59        marktconsultatie         35
       aardgasvrij          274

     VASTGOEDONTWIKKELING
       woningbouwontwikkeling 197

   WAAROM DIT DE LIJST IS EN NIET ALLE WOORDEN UIT `SOORTWOORDEN`. §19 noemt
   negen categorieën en de afleidingsmachine dekt ze alle negen; de ZOEKVRAAG
   dekte er drie. De woorden hierboven brengen dat op acht van de negen. Acht en
   niet negen, en dat is een gemeten grens: een term komt er alleen in als hij
   onder de 500 treffers blijft.

   DIE 500 IS EEN KEUZE MET EEN GROND. Elk opgehaald record is volgens dit
   register een KANDIDAAT die een mens tegen de publicatie moet lezen — de
   redactieregels staan per regel in het register zelf. Een term van duizenden
   treffers levert dus werk dat in deze opzet niet af kan komen, en een
   kandidaat die niemand leest, is precies wat hier niet in een rapportage mag
   belanden. Gemeten en daarom NIET opgenomen:

     oplaadinfrastructuur  4154     bedrijventerrein       6877
     aanbesteding          1498     bedrijvenpark          1491
     laadpalen             1315     industrieterrein       1470
     transformatorstation   892     hoogspanningsstation    730
     gebiedsontwikkeling    714

   GEVOLG, EN HET HOORT ERBIJ TE STAAN: de categorie
   BEDRIJVENTERREINVERDUURZAMING heeft hierdoor GEEN titelterm. Alle drie de
   woorden die `SOORTWOORDEN` ervoor kent, staan boven de grens. Die categorie
   is dus niet via een titelzoekvraag te bereiken; zij vraagt een andere
   afbakening (bijvoorbeeld een terreinnaam uit IBIS) en dat is niet gemeten.

   `energievisie` (15 treffers) en `energiecollectief` (2 treffers) staan er ook
   niet in, en om een andere reden: geen van beide komt in `SOORTWOORDEN` voor,
   dus een treffer erop zou geen soort krijgen en op poort I7 afvallen. Een
   zoekterm zonder classificatieregel levert alleen afval. Dat is niet bedacht
   maar door de toets gevonden: `energiecollectief` stond eerst wel in de lijst.

   EN DIT IS DE CONTROLE DAT `any` EEN VERENIGING IS. De drie hubvormen samen in
   één `dt.title any` gaven 49, en 27 + 20 + 2 is 49. De vierentwintig woorden
   hieronder samen gaven op 4 december 2026 2.902, terwijl de losse tellingen
   optellen tot 2.914: twaalf titels dragen dus twee van deze woorden, en de
   bron telt ze niet dubbel.

   WAT HIERMEE NOG NIET IS GEDAAN. Dit is de ZOEKVRAAG en niet de oogst. 2.902
   kandidaten zijn 117 bladzijden van 25 records, en elk record moet daarna door
   `voegExtraToe()`, `uitSruRecord()`, de acht poorten en de redactie door een
   mens. Die ronde is niet gedraaid; het register draagt nog de tien
   publicaties van 30 november 2026.

   De adapter eist enkelvoudige kleine-letterwoorden (`TERM_OK`), dus `energy
   hub` met een spatie kan hier niet staan en `energiecoöperatie` met een
   trema ook niet; `energyhub` en `energiecooperatie` wel. */
export const INITIATIEFTERMEN = Object.freeze([
  /* energy-hub */
  'energiehub', 'energiehubs', 'energyhub', 'energiecorridor',
  /* warmteprogramma */
  'warmteprogramma', 'warmtevisie', 'warmteplan', 'warmtenet',
  /* laadinfrastructuur */
  'laadinfrastructuur', 'laadplein',
  /* netuitbreiding */
  'netuitbreiding', 'netverzwaring', 'onderstation',
  /* collectief-project */
  'energiecooperatie', 'postcoderoos', 'buurtbatterij',
  /* gemeentelijk-programma */
  'energieprogramma', 'klimaatprogramma', 'duurzaamheidsprogramma', 'uitvoeringsagenda',
  /* elektrificatie */
  'elektrificatie', 'aardgasvrij',
  /* aanbesteding */
  'marktconsultatie',
  /* vastgoedontwikkeling */
  'woningbouwontwikkeling',
]);

/**
 * Per titelterm de telling waarmee hij is opgenomen, en per uitgesloten term de
 * telling waarmee hij is afgewezen.
 *
 * DIT STAAT HIER ALS GEGEVEN EN NIET ALLEEN IN COMMENTAAR, zodat een toets de
 * dekking per §19-categorie kan nameten in plaats van hem te vertrouwen. Een
 * lijst in commentaar raakt los van de lijst in code; dat is in deze
 * repository al een keer gebeurd.
 */
export const TERMMETING = Object.freeze({
  gemeten_op: '2026-12-04',
  host: 'repository.overheid.nl',
  vraagvorm: 'c.product-area==officielepublicaties AND dt.title any "<woord>"',
  bovengrens_treffers: 500,
  bovengrens_grond:
    'elk opgehaald record is een kandidaat die een mens tegen de publicatie moet lezen; een term van '
    + 'duizenden treffers levert werk dat in deze opzet niet af kan komen.',
  union_alle_termen: 2902,
  som_losse_tellingen: 2914,
  opgenomen: Object.freeze({
    energiehub: 27, energiehubs: 20, energyhub: 2, energiecorridor: 4,
    warmteprogramma: 156, warmtevisie: 15, warmteplan: 72, warmtenet: 370,
    laadinfrastructuur: 287, laadplein: 160,
    netuitbreiding: 244, netverzwaring: 87, onderstation: 475,
    energiecooperatie: 20, postcoderoos: 5, buurtbatterij: 15,
    energieprogramma: 19, klimaatprogramma: 2, duurzaamheidsprogramma: 7, uitvoeringsagenda: 362,
    elektrificatie: 59, aardgasvrij: 274,
    marktconsultatie: 35,
    woningbouwontwikkeling: 197,
  }),
  uitgesloten: Object.freeze({
    oplaadinfrastructuur: 4154,
    bedrijventerrein: 6877,
    bedrijvenpark: 1491,
    industrieterrein: 1470,
    aanbesteding: 1498,
    laadpalen: 1315,
    transformatorstation: 892,
    hoogspanningsstation: 730,
    gebiedsontwikkeling: 714,
  }),
  /* De soort uit `SOORTWOORDEN` die NIET door een titelterm wordt bereikt. */
  soorten_zonder_term: Object.freeze(['bedrijventerrein-verduurzaming']),
  oogst_gedraaid: false,
  oogst_waarom:
    'dit is de zoekvraag en niet de oogst. 2.902 kandidaten zijn 117 bladzijden van 25 records, en '
    + 'elk record moet daarna door de acht poorten en door een redactieronde van een mens.',
});

/**
 * Zoekt bekendmakingen van ÉÉN organisatie die een initiatiefwoord in de titel
 * dragen, en geeft kandidaten terug.
 *
 * `organisatie` is wat de bron in `dt.creator` zet: de gemeentenaam, de
 * provincienaam. Gemeten: `dt.creator=="Veendam"` met deze termen gaf 2,
 * `dt.creator=="Medemblik"` gaf 4. De index filtert echt — zie de
 * drievoudige validatie in het kopcommentaar van de adapter.
 *
 * @param {object}   opties
 * @param {function} opties.zoek  alleen voor tests: de adapterfunctie
 */
export async function zoekKandidaten({
  organisatie,
  titelWoorden = INITIATIEFTERMEN,
  vanaf = null,
  tot = null,
  maximum = 25,
  startRecord = 1,
  zoek = null,
} = {}) {
  if (!organisatie || !String(organisatie).trim()) {
    return {
      status: STATUS.FOUT, waarde: null, opgehaald: vandaag(),
      bron: 'KOOP SRU (officiële publicaties)',
      herkomst: HERKOMSTKLASSE.VASTGESTELD_FEIT,
      waarom: 'er is geen organisatie meegegeven; zonder dt.creator is de vraag niet af te bakenen',
    };
  }
  const uit = await (zoek || zoekBesluiten)({
    creator: String(organisatie),
    titelWoorden: [...titelWoorden],
    vanaf, tot, maximum, startRecord,
  });

  /* FOUT EN ONBEKEND GAAN ONGEWIJZIGD DOOR. De adapter onderscheidt al drie
     dingen die op elkaar lijken: een afgewezen vraag (diagnose bij HTTP 200),
     een onbruikbaar antwoord, en een eerlijke nultelling. Dat onderscheid hier
     platslaan tot een lege lijst zou precies de fout maken waarvoor dat
     onderscheid bestaat. */
  if (uit.status !== STATUS.GEMETEN) return uit;

  const kandidaten = (uit.waarde?.records || []).map((r) => ({
    sleutel: r.publicatie_id || null,
    titel: r.titel || null,
    publicatiedatum: r.datum || r.beschikbaar || null,
    publicatienaam: r.publicatienaam || null,
    url: r.link || null,
    tekst_url: r.link_html || r.link_xml || null,
    identificatie: r.kenmerk ? `${r.publicatie_id} (${r.kenmerk})` : (r.publicatie_id || null),
  }));

  return {
    ...uit,
    waarde: {
      totaal: uit.waarde.totaal,
      teruggegeven: kandidaten.length,
      volgende: uit.waarde.volgende,
      kandidaten,
    },
    voorbehoud:
      'Dit zijn KANDIDATEN en geen initiatieven. De velden die een initiatief nodig heeft — '
      + 'organisatietype, ligtInGemeente, abstract — leest `ontleed()` in de adapter niet, en het '
      + 'XML-antwoord komt hier niet langs. Leg het antwoord vast en haal het door `voegExtraToe()` '
      + 'en `uitSruRecord()` om een initiatief te krijgen.',
  };
}

/* ================================================================== REGISTER */

/**
 * Leest het initiatievenregister en keurt het bij het LADEN.
 *
 * Bij het laden en niet bij het gebruiken, om dezelfde reden als in
 * `financieel.mjs`: een register is configuratie. Wie er een initiatief in
 * zet dat een poort niet haalt, moet dat onmiddellijk horen. De andere plek —
 * een weigering tijdens het opmaken van een rapport — ziet eruit als "er is
 * hier geen initiatief" terwijl er een fout in het register staat.
 */
export function laadInitiatieven(pad = INITIATIEVENPAD, ctx = {}) {
  let ruw;
  try {
    ruw = readFileSync(pad, 'utf8');
  } catch (e) {
    throw new Error(`het initiatievenregister is niet te lezen op ${pad}: ${e.message}`);
  }
  let reg;
  try {
    reg = JSON.parse(ruw);
  } catch (e) {
    throw new Error(`het initiatievenregister op ${pad} is geen geldige JSON: ${e.message}`);
  }
  return valideerRegister(reg, pad, ctx);
}

export function valideerRegister(reg, waar = 'het initiatievenregister', ctx = {}) {
  if (!reg || typeof reg !== 'object' || Array.isArray(reg)) {
    throw new Error(`${waar}: de wortel is geen object`);
  }
  if (typeof reg.versie !== 'string' || !reg.versie.trim()) {
    throw new Error(`${waar}: 'versie' ontbreekt. Zonder registerversie is een uitkomst niet te verantwoorden`);
  }
  if (!Array.isArray(reg.initiatieven)) {
    throw new Error(`${waar}: 'initiatieven' is geen lijst`);
  }
  const gezien = new Set();
  for (const i of reg.initiatieven) {
    if (gezien.has(i?.sleutel)) throw new Error(`${waar}: de sleutel '${i.sleutel}' staat er twee keer in`);
    gezien.add(i?.sleutel);
  }
  const uit = keurLijst(reg.initiatieven, ctx);
  if (!uit.ok) {
    const eerste = uit.per.find((x) => !x.ok);
    throw new Error(
      `${waar}: initiatief ${eerste.index} (${eerste.sleutel}) haalt de poorten niet — `
      + eerste.bevindingen.map((b) => `${b.code}: ${b.waarom}`).join(' | '),
    );
  }
  return reg;
}

/* ============================================================ DE SELECTIE */

/**
 * De provincie van een gemeente, nu via de entiteitenlaag.
 *
 * HIER STOND EEN LUS OVER `laadGemeenten().values()` — de naam-Map — die de
 * provincieNAAM teruggaf. Een naam is de zwakke sleutel van INIT-01; de ouder
 * van een gemeente-entiteit draagt de PV-code. Deze functie geeft daarom de
 * entiteit terug en niet de naam, en de aanroepers vergelijken codes.
 */
function provincieEntiteitVanGemeente(code) {
  const g = gemeenteEntiteit({ code });
  if (g.zekerheid !== ZEKERHEID.EENDUIDIG || !g.entiteit?.ouder) return null;
  const p = provincieEntiteit({ code: g.entiteit.ouder.identificatie });
  return p.zekerheid === ZEKERHEID.EENDUIDIG ? p.entiteit : null;
}

/**
 * Publicaties die mogelijk HETZELFDE initiatief beschrijven.
 *
 * GEMETEN PROBLEEM, en het enige dat niet uit een poort volgt maar uit tellen.
 * Van de twaalf vastgelegde bekendmakingen gaan er vier over twee initiatieven:
 * Twenterand publiceerde eerst de ingediende aanvraag en daarna de verleende
 * vergunning voor dezelfde energy hub, en Veendam deed hetzelfde voor
 * "Energiehub Veendam fase 1". Dit register bewaart PUBLICATIES, niet
 * samengevoegde initiatieven — die samenvoeging vraagt dat iemand de twee
 * publicaties naast elkaar legt, en dat is niet uit de metadata te doen.
 *
 * WAAROM DIT ERTOE DOET. "Vier energy hub-initiatieven in uw regio" is een
 * getal, en als twee ervan hetzelfde project zijn, is het getal fout. Niemand
 * merkt dat, omdat elke regel apart juist is. Deze functie geeft daarom per
 * groep de verdenking terug; `initiatievenVoor()` zet hem bij de uitkomst
 * zodat een tellende laag hem niet kan missen.
 *
 * DE GROEPERING IS EEN VERDENKING EN GEEN VASTSTELLING. Gelijke gemeente plus
 * gelijke soort betekent niet hetzelfde project; het betekent: kijk hiernaar.
 */
export function mogelijkeDubbelingen(lijst) {
  const groepen = new Map();
  for (const i of lijst || []) {
    const sleutel = [
      i.geografische_dekking?.niveau || 'ONBEKEND',
      i.locatie?.gemeentecode || plat(i.geografische_dekking?.gebied || ''),
      i.soort || 'onbekend',
    ].join('|');
    if (!groepen.has(sleutel)) groepen.set(sleutel, []);
    groepen.get(sleutel).push(i.sleutel);
  }
  return [...groepen.entries()]
    .filter(([, s]) => s.length > 1)
    .map(([sleutel, publicaties]) => ({
      groep: sleutel,
      publicaties,
      waarom:
        `${publicaties.length} bekendmakingen met dezelfde soort in hetzelfde gebied; mogelijk `
        + 'hetzelfde initiatief in meer dan één publicatiestap',
    }));
}

/**
 * De initiatieven die bij een gebied horen, met PER TREFFER de reden.
 *
 * WAAROM ER EEN REDEN BIJ ELKE TREFFER STAAT. Een provinciale regeling en een
 * vergunning om de hoek verschijnen allebei bij een gemeentevraag, en ze
 * betekenen iets heel anders. Zonder `waarom` is dat verschil weg zodra de
 * lijst één laag verder reist, en dan presenteert een rapport een provinciale
 * subsidiepot als iets dat in deze straat gebeurt.
 *
 * REGIO MATCHT NOOIT OP EEN GEMEENTEVRAAG. Er is geen regioregister in deze
 * repo — geen bestand dat zegt welke gemeenten in welke RES-regio of
 * waterschap liggen. Een REGIO-initiatief bij een gemeente laten verschijnen
 * zou dus op een aanname rusten. Het staat in `niet_vastgesteld`, met de reden
 * erbij, in plaats van stil weg te vallen.
 *
 * EN EEN BEKENDMAKING VAN EEN ANDERE GEMEENTE MATCHT OOK NIET OP EEN
 * GEMEENTEVRAAG. Dat was wel zo, en het is in een opgeleverd artefact gemeten:
 * een vraag met gemeentecode 0599 (Rotterdam) én `provincie: 'Zuid-Holland'` —
 * precies de vorm die de rapportagemodule stelt — gaf het Goudse
 * warmteprogramma `gmb-2026-340779` terug ALS TREFFER. Eén laag hoger belandde
 * die onder de kop "Openbaar aangekondigde initiatieven in de omgeving", met
 * 'Gouda' van de ingekorte titel afgeknipt. De reden stond wel in `waarom`,
 * maar `waarom` is geen kolom; een veld dat alleen de datalaag leest, houdt
 * geen enkele bewering tegen.
 *
 * Een gemeentebekendmaking uit een ANDERE gemeente valt daarom bij een
 * gemeentevraag niet onder `treffers` maar onder `waarde.elders_in_provincie`,
 * met dezelfde reden erbij. Het gegeven gaat niet verloren — het is alleen niet
 * langer een antwoord op "wat speelt hier". Bij een vraag ZONDER gemeentecode
 * (`{ provincie }`) verandert er niets: dan IS de provincie het gevraagde
 * gebied en horen de gemeenten erin bij de treffers.
 */
export function initiatievenVoor({ gemeentecode = null, provincie = null, terrein = null } = {}, opties = {}) {
  const gevraagd = { gemeentecode, provincie, terrein };
  if (!gemeentecode && !provincie && !terrein) {
    return {
      status: STATUS.FOUT,
      waarde: null,
      gevraagd,
      bron: 'Initiatievenregister (eigen register uit officiële bekendmakingen)',
      herkomst: HERKOMSTKLASSE.VASTGESTELD_FEIT,
      opgehaald: vandaag(),
      waarom: 'er is geen gemeentecode, provincie of terrein meegegeven; zonder gebied is er niets te selecteren',
    };
  }

  let reg;
  try {
    reg = opties.register || laadInitiatieven(opties.pad || INITIATIEVENPAD);
  } catch (e) {
    return {
      status: STATUS.FOUT, waarde: null, gevraagd,
      bron: 'Initiatievenregister (eigen register uit officiële bekendmakingen)',
      herkomst: HERKOMSTKLASSE.VASTGESTELD_FEIT, opgehaald: vandaag(),
      waarom: `het register is niet te gebruiken: ${e.message}`,
    };
  }

  /* ====================== HET GEVRAAGDE GEBIED IS NU EEN ENTITEIT ==========
     HIER STOND:  provincie || (gemeentecode ? provincieVanGemeente(...) : null)

     EN DAARIN ZAT EEN GEMETEN LEK. De meegegeven `provincie`-STRING ging vóór
     de provincie van de gemeentecode zelf. Gemeten op 5 december 2026 met het
     echte register: `initiatievenVoor({ gemeentecode: '0599', provincie:
     'Noord-Holland' })` — Rotterdam ligt in Zuid-Holland — gaf
     `prb-2025-11430` als TREFFER terug, met de tekst "dit geldt voor de hele
     provincie Noord-Holland". Een Noord-Hollandse subsidieregeling in een
     Rotterdamse rapportage, en elke regel apart juist.

     DE GEMEENTECODE IS DE STERKE SLEUTEL EN WINT. De provincie van de vraag
     komt vanaf nu uit de OUDER van de gemeente-entiteit en niet uit het
     tweede argument. Een `provincie` die daarmee in tegenspraak is, wordt niet
     stil overruled maar gemeld in `tegenstrijdigheid` — want een aanroeper die
     twee gebieden door elkaar haalt, hoort dat te weten. */
  const vraag = entiteitVoorVraag({ gemeentecode, provincie });
  if (gemeentecode && vraag.zekerheid !== ZEKERHEID.EENDUIDIG) {
    /* Geen stille lege uitkomst: een onbekende gemeentecode is een fout bij de
       aanroeper, niet "er gebeurt daar niets". */
    return {
      status: STATUS.FOUT, waarde: null, gevraagd,
      bron: 'Initiatievenregister (eigen register uit officiële bekendmakingen)',
      herkomst: HERKOMSTKLASSE.VASTGESTELD_FEIT, opgehaald: vandaag(),
      waarom: `gemeentecode ${gemeentecode} staat niet in data/geo/gemeenten.json`,
    };
  }

  const gemeenteVanVraag = gemeentecode ? vraag.entiteit : null;
  const provincieVanVraagEntiteit = gemeentecode
    ? provincieEntiteitVanGemeente(gemeentecode)
    : (vraag.zekerheid === ZEKERHEID.EENDUIDIG && vraag.entiteit?.soort === 'provincie'
      ? vraag.entiteit
      : null);

  /* DE TEGENSTRIJDIGHEID WORDT GEMELD EN NIET WEGGEPOETST. */
  let tegenstrijdigheid = null;
  if (gemeentecode && provincie && provincieVanVraagEntiteit) {
    const meegegeven = provincieEntiteit({ naam: provincie });
    if (meegegeven.zekerheid === ZEKERHEID.EENDUIDIG
      && meegegeven.entiteit.identificatie !== provincieVanVraagEntiteit.identificatie) {
      tegenstrijdigheid = {
        waarom:
          `de vraag noemt gemeente ${gemeenteVanVraag?.identificatie || gemeentecode}, die in `
          + `${provincieVanVraagEntiteit.naam} (${provincieVanVraagEntiteit.identificatie}) ligt, `
          + `én provincie "${provincie}" (${meegegeven.entiteit.identificatie}). De gemeentecode is `
          + 'de sterke sleutel en die bepaalt het gebied; de meegegeven provincienaam is genegeerd.',
        gemeente: platteEntiteit(gemeenteVanVraag),
        provincie_uit_gemeente: platteEntiteit(provincieVanVraagEntiteit),
        provincie_meegegeven: platteEntiteit(meegegeven.entiteit),
      };
    }
  }

  /* HET GEBIED WAARTEGEN WORDT VERGELEKEN. Bij een gemeentevraag is dat de
     gemeente-entiteit; bij een provincievraag de provincie-entiteit. */
  const vraagGebied = gemeenteVanVraag || provincieVanVraagEntiteit || null;

  const treffersUit = [];
  const nietVastgesteld = [];
  const eldersInProvincie = [];
  /* Wat de koppeling aan de entiteitenlaag NIET heeft kunnen vaststellen.
     Een initiatief zonder entiteit valt niet stil weg: hij staat hier met de
     zekerheid en de reden uit `entiteitVoorInitiatief()`. */
  const zonderEntiteit = [];

  for (const i of reg.initiatieven) {
    const niveau = i.geografische_dekking?.niveau;
    const gebied = i.geografische_dekking?.gebied;

    if (terrein) {
      if (niveau === 'TERREIN' && plat(i.locatie?.terrein || '') === plat(terrein)) {
        treffersUit.push({ sleutel: i.sleutel, niveau, waarom: `de publicatie gaat over terrein ${i.locatie.terrein}`, initiatief: i });
      }
      continue;
    }

    if (niveau === 'REGIO') {
      nietVastgesteld.push({
        sleutel: i.sleutel, niveau, gebied,
        waarom: `er is geen register dat zegt welke gemeenten binnen "${gebied}" vallen`,
      });
      continue;
    }

    if (niveau !== 'GEMEENTE' && niveau !== 'TERREIN' && niveau !== 'PROVINCIE' && niveau !== 'LANDELIJK') {
      nietVastgesteld.push({
        sleutel: i.sleutel, niveau: niveau || null, gebied,
        waarom: 'de dekking van dit initiatief is onbekend, dus het is niet aan een gebied toe te wijzen',
      });
      continue;
    }

    /* ======================= DE VERGELIJKING OP ENTITEITEN ================
       `hoortBij()` vraagt BEIDE richtingen aan `relatie()` uit de
       entiteitenlaag, en levert welke van de drie treffers het is:
       ZELFDE, INITIATIEF_IN_VRAAG of VRAAG_IN_INITIATIEF. Wat hier op de
       NAAM werd vergeleken, wordt nu op GM- en PV-codes vergeleken. */
    const ke = entiteitVoorInitiatief(i);
    if (ke.zekerheid !== ZEKERHEID.EENDUIDIG) {
      zonderEntiteit.push({
        sleutel: i.sleutel, niveau: niveau || null, gebied,
        zekerheid: ke.zekerheid,
        waarom: `dit initiatief is niet aan een gebiedsentiteit te koppelen: ${ke.waarom}`,
      });
      continue;
    }
    const entiteit = ke.entiteit;
    const uitkomst = hoortBij(entiteit, vraagGebied);

    if (niveau === 'GEMEENTE' || niveau === 'TERREIN') {
      if (uitkomst.richting === RICHTING.ZELFDE) {
        treffersUit.push({
          sleutel: i.sleutel, niveau,
          waarom: `de bekendmaking is van gemeente ${i.locatie.gemeentenaam}`,
          gebiedsentiteit: platteEntiteit(entiteit),
          relatie: uitkomst.richting,
          initiatief: i,
        });
        continue;
      }
      /* DE GEMEENTEVRAAG WEEGT ZWAARDER DAN DE PROVINCIE ERBIJ. Is er een
         gemeentecode gevraagd, dan is DAT het gebied; een bekendmaking van
         de gemeente ernaast is geen antwoord op "wat speelt hier". Hij gaat
         in een eigen lijst en niet in `treffers`, zodat geen tellende of
         renderende laag hem per ongeluk als lokaal gegeven kan opvoeren.

         DE PROVINCIE KOMT NU UIT DE OUDER VAN DE ENTITEIT. `entiteit.ouder`
         is de PV-code uit het register; die vergelijking kan niet op een
         spelling misgaan. */
      const zelfdeProvincie = provincieVanVraagEntiteit
        && entiteit.ouder?.identificatie === provincieVanVraagEntiteit.identificatie;
      if (zelfdeProvincie) {
        const regel = {
          sleutel: i.sleutel, niveau,
          waarom:
            `de bekendmaking is van gemeente ${i.locatie.gemeentenaam} binnen `
            + `${provincieVanVraagEntiteit.naam}`,
          gebiedsentiteit: platteEntiteit(entiteit),
          relatie: RICHTING.INITIATIEF_IN_VRAAG,
          initiatief: i,
        };
        if (gemeentecode) eldersInProvincie.push(regel);
        else treffersUit.push(regel);
      }
      continue;
    }

    if (niveau === 'PROVINCIE') {
      if (uitkomst.treffer) {
        treffersUit.push({
          sleutel: i.sleutel, niveau,
          /* DE FORMULERING IS HIER HET PRODUCT. "geldt voor de hele provincie"
             is het verschil tussen een lezer die denkt dat er iets om de hoek
             gebeurt en een lezer die weet dat hij in een regeling past. */
          waarom: `dit geldt voor de hele provincie ${gebied} en niet voor deze plek in het bijzonder`,
          gebiedsentiteit: platteEntiteit(entiteit),
          relatie: uitkomst.richting,
          initiatief: i,
        });
      }
      continue;
    }

    /* LANDELIJK. `relatie()` geeft voor elk gebied LIGT_IN tegenover het land,
       dus dit blijft een treffer bij elke vraag — maar nu omdat de
       entiteitenlaag dat zegt en niet omdat de lus het overslaat. */
    if (uitkomst.treffer) {
      treffersUit.push({
        sleutel: i.sleutel, niveau,
        waarom: 'dit geldt landelijk en niet voor deze plek in het bijzonder',
        gebiedsentiteit: platteEntiteit(entiteit),
        relatie: uitkomst.richting,
        initiatief: i,
      });
    }
  }

  const perStatus = {};
  for (const t of treffersUit) perStatus[t.initiatief.status] = (perStatus[t.initiatief.status] || 0) + 1;

  if (!treffersUit.length) {
    return {
      status: STATUS.ONBEKEND, waarde: null, gevraagd,
      bron: 'Initiatievenregister (eigen register uit officiële bekendmakingen)',
      herkomst: HERKOMSTKLASSE.VASTGESTELD_FEIT, opgehaald: vandaag(),
      niet_vastgesteld: nietVastgesteld,
      elders_in_provincie: eldersInProvincie,
      zonder_entiteit: zonderEntiteit,
      gebiedsentiteit: platteEntiteit(vraagGebied),
      tegenstrijdigheid,
      /* EEN LEGE UITKOMST IS GEEN UITSPRAAK OVER HET GEBIED. Het register bevat
         wat wij hebben gemeten, en dat is niet alles wat er is bekendgemaakt. */
      waarom:
        'in dit register staat geen initiatief dat aan deze vraag voldoet. Dat betekent niet dat er '
        + 'in dit gebied niets speelt: het register bevat uitsluitend bekendmakingen die wij hebben '
        + 'opgehaald en getoetst.',
    };
  }

  const dubbel = mogelijkeDubbelingen(treffersUit.map((t) => t.initiatief));

  return {
    status: STATUS.GEMETEN,
    waarde: {
      /* `aantal_publicaties` EN NIET `aantal`. De naam is het verschil tussen
         een getal dat klopt en een getal dat overdrijft: zie
         `mogelijke_dubbelingen`. */
      aantal_publicaties: treffersUit.length,
      treffers: treffersUit,
      per_status: perStatus,
      mogelijke_dubbelingen: dubbel,
      /* BUITEN DE TELLING EN BUITEN HET GEBIED, maar niet weggegooid. Zie de
         kop van deze functie: bij een gemeentevraag staan hier de
         bekendmakingen van ANDERE gemeenten in dezelfde provincie. */
      elders_in_provincie: eldersInProvincie,
      /* DE ENTITEIT VAN HET GEVRAAGDE GEBIED, zodat een lezende laag de
         identiteit kan noemen waartegen is vergeleken — `gemeente:GM0420` en
         niet 'Medemblik'. */
      gebiedsentiteit: platteEntiteit(vraagGebied),
      /* Initiatieven die NIET aan een entiteit te koppelen waren, met de
         zekerheid en de reden. Een lege lijst is schoon; een gevulde lijst is
         werk voor een mens en geen nul. */
      zonder_entiteit: zonderEntiteit,
      tegenstrijdigheid,
    },
    gevraagd,
    bron: 'Initiatievenregister (eigen register uit officiële bekendmakingen)',
    herkomst: HERKOMSTKLASSE.VASTGESTELD_FEIT,
    opgehaald: vandaag(),
    niet_vastgesteld: nietVastgesteld,
    elders_in_provincie: eldersInProvincie,
    zonder_entiteit: zonderEntiteit,
    gebiedsentiteit: platteEntiteit(vraagGebied),
    tegenstrijdigheid,
    voorbehoud:
      'Elk initiatief hier is een publicatie van een andere organisatie. De status volgt uit de '
      + 'woorden van die publicatie en niet uit navraag; `status_bewijs` zegt per initiatief op '
      + 'welke woorden hij rust. Twee publicaties kunnen hetzelfde initiatief betreffen — '
      + 'zie `mogelijke_dubbelingen` voordat u ze telt.',
  };
}

/* ====================================================== DE GEMETEN BEVINDING
   Vastgelegd omdat deze getallen anders bij elke aanroeper opnieuw worden
   geschat. Alles hieronder is op 30 november 2026 van `repository.overheid.nl`
   gelezen, met `maximumRecords=0` voor de tellingen. */
export const INITIATIEFMETING = Object.freeze({
  gemeten_op: '2026-11-30',
  host: 'repository.overheid.nl',
  http_status: 200,
  /* `operation=explain` — 90.453 bytes, 192 indexen in zes sets (dt, ot, w, c,
     cd, t). Dat is de goedkoopste manier om te weten welke vraag te stellen
     is; raden kost een HTTP 200 met een diagnose erin. */
  indexen_in_explain: 192,
  /* Alle tellingen hieronder over `c.product-area==officielepublicaties`,
     tenzij er `_gemeenteblad` staat — dan met
     `w.publicatienaam=="Gemeenteblad"` erbij. De afbakening hoort bij het
     getal: `laadinfrastructuur` gaf 287 over alle bladen en 178 in het
     Gemeenteblad alleen, en dat verschil van 109 is geen ruis. */
  gemeenteblad_totaal: 4767008,
  titel_energiehub: 27,
  titel_energiehubs: 20,
  titel_energyhub: 2,
  titel_drie_hubvormen_samen: 49,
  titel_warmteprogramma: 156,
  titel_laadinfrastructuur: 287,
  titel_laadinfrastructuur_gemeenteblad: 178,
  titel_energiehub_gemeenteblad: 24,
  vastgelegde_records: 12,
  door_de_poorten: 10,
  /* De twee die afvielen, en beide op dezelfde grond: de titel draagt woorden
     van TWEE soorten. `gmb-2026-511159` noemt zowel een energyhub als
     auto-laadstations; `gmb-2024-195463` zowel een warmteprogramma als een
     programma duurzaamheid. Geen van de twee is een meetfout — het zijn
     publicaties die werkelijk over twee dingen gaan, en de soort bepaalt de
     doelgroep en de oplossingen. Die keuze hoort bij een mens. */
  geweigerd_op_soortbotsing: 2,
  /* WAT DE RESPONS HIER WEL DRAAGT en bij de ACM-set niet: van de acht
     energiehubrecords dragen vier een `dcterms:abstract`, vier een
     `overheidwetgeving:ligtInGemeente` en alle acht een
     `overheidwetgeving:organisatietype`. */
  met_abstract: 4,
  met_ligt_in_gemeente: 4,
  /* NIET VASTGESTELD. `cd.afgeleideGemeente=="gm0226"` gaf HTTP 200 met 0
     records en zonder diagnose. Of de waardevorm anders is (`0226`, `gm0226`,
     een URI) of het veld werkelijk leeg is, is niet uitgezocht. Daarom loopt
     de gemeentekoppeling hier via `dt.creator` en `ligtInGemeente`, en niet
     via die index. */
  afgeleide_gemeente_index: 'NIET VASTGESTELD — 0 records, geen diagnose',
});
