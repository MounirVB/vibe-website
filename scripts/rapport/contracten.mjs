/* ============================================================================
   CONTRACTEN — het koppelvlak tussen alle modules van de Acquisition Engine
   ----------------------------------------------------------------------------
   Eén bestand waar de vormen staan die de modules met elkaar uitwisselen.
   Zonder dit zouden parallel gebouwde onderdelen elk hun eigen vorm kiezen en
   zou de integratie een vertaallaag worden.

   §41 van de opdracht: geen losse prototypes, geen incompatibele
   datacontracten, geen dubbele calculatiemodules. Dit bestand is de plek waar
   dat wordt afgedwongen.

   ALLES WAT HIER STAAT IS EEN VORM, GEEN LOGICA. Zodra er een beslissing in
   komt, hoort die in de module die hem neemt.
   ========================================================================== */

/* ------------------------------------------------------------ RELEVANTIE
   De vijf klassen uit §7. Dit is de kern van het verschil tussen een
   adviesrapport en een folder: een oplossing wordt niet genoemd of
   verzwegen, maar GECLASSIFICEERD, met de reden erbij. */
export const RELEVANTIE = {
  AANTOONBAAR: 'AANTOONBAAR',   // de data wijst het uit
  POTENTIEEL: 'POTENTIEEL',     // plausibel, maar niet vastgesteld
  ONDERZOEKEN: 'ONDERZOEKEN',   // kan relevant zijn, vraagt een meting
  NIET: 'NIET',                 // aantoonbaar niet van toepassing
  ONVOLDOENDE: 'ONVOLDOENDE',   // wij weten het niet en zeggen dat
};

export const RELEVANTIELABEL = {
  AANTOONBAAR: 'Aantoonbaar relevant',
  POTENTIEEL: 'Mogelijk relevant',
  ONDERZOEKEN: 'Nader te onderzoeken',
  NIET: 'Niet van toepassing',
  ONVOLDOENDE: 'Onvoldoende informatie',
};

/** Volgorde waarin oplossingen in een rapport verschijnen. */
export const RELEVANTIEVOLGORDE = ['AANTOONBAAR', 'POTENTIEEL', 'ONDERZOEKEN', 'ONVOLDOENDE', 'NIET'];

/* --------------------------------------------------------------- HERKOMST
   Herhaald uit bronnen.mjs zodat modules die geen bron aanroepen toch de
   juiste klasse kunnen zetten. De waarden zijn identiek. */
export const HERKOMSTKLASSE = {
  VASTGESTELD_FEIT: 'VASTGESTELD_FEIT',
  BEREKEND: 'BEREKEND',
  INDICATIEVE_SCHATTING: 'INDICATIEVE_SCHATTING',
  AFGELEID: 'AFGELEID',
  DOOR_GEBRUIKER_VERSTREKT: 'DOOR_GEBRUIKER_VERSTREKT',
};

/* ------------------------------------------------------------------ ROLLEN
   §10 en PROP-03. Dezelfde gebiedsdata moet per rol tot andere inzichten
   leiden. De rol bepaalt WAT er wordt getoond en WELKE vervolgstap past —
   nooit WELKE getallen er uitkomen. */
/* ==========================================================================
   WAAR EEN ROL OVER BESLIST, IN HET NEDERLANDS
   --------------------------------------------------------------------------
   `beslist_over` draagt codesleutels, en die reisden tot nu toe ONVERTAALD
   naar het klantdocument: "Een ondernemer beslist over eigen_installatie,
   eigen_aansluiting en niet over het dak." Een lezer ziet daar een storing,
   en terecht — dat is een variabelenaam en geen Nederlands.

   `beslissingsgebied()` weigert een onbekende sleutel in plaats van hem door
   te laten: een nieuwe sleutel in ROLLEN zonder vertaling hoort hier zichtbaar
   stuk te gaan en niet stil op een blad te eindigen.
   ========================================================================== */
export const BESLISSINGSGEBIED = {
  dak: 'het dak',
  aansluiting: 'de aansluiting',
  installatie: 'de installaties',
  eigen_aansluiting: 'uw eigen aansluiting',
  eigen_installatie: 'uw eigen installaties',
  eigen_woning: 'uw eigen woning',
  collectief: 'gezamenlijke voorzieningen',
  gebied: 'het gebied',
  beleid: 'het beleid',
  advies: 'het advies dat u uitbrengt',
  portefeuille: 'de portefeuille',
  nieuwbouw: 'nieuwbouw',
};

/** De leesbare naam van een beslissingsgebied. Werpt bij een onbekende sleutel. */
export function beslissingsgebied(sleutel) {
  const t = BESLISSINGSGEBIED[sleutel];
  if (!t) {
    throw new Error(
      `beslissingsgebied: '${sleutel}' heeft geen Nederlandse naam; vul BESLISSINGSGEBIED aan`,
    );
  }
  return t;
}

/** Een opsomming van gebieden: 'het dak, de aansluiting en de installaties'. */
export function beslissingsgebieden(sleutels) {
  const namen = (sleutels || []).map(beslissingsgebied);
  if (namen.length <= 1) return namen[0] || '';
  return `${namen.slice(0, -1).join(', ')} en ${namen[namen.length - 1]}`;
}

export const ROLLEN = {
  ondernemer: { label: 'Ondernemer', beslist_over: ['eigen_installatie', 'eigen_aansluiting'], collectief: false },
  eigenaar: { label: 'Vastgoedeigenaar', beslist_over: ['dak', 'aansluiting', 'installatie'], collectief: false },
  beheerder: { label: 'Vastgoedbeheerder', beslist_over: ['advies'], collectief: false },
  parkmanager: { label: 'Parkmanager', beslist_over: ['collectief', 'gebied'], collectief: true },
  gemeente: { label: 'Gemeente', beslist_over: ['beleid', 'gebied'], collectief: true },
  vve_bestuurder: { label: 'VvE-bestuurder', beslist_over: ['dak', 'collectief'], collectief: true },
  corporatie: { label: 'Woningcorporatie', beslist_over: ['portefeuille', 'dak', 'aansluiting'], collectief: true },
  ontwikkelaar: { label: 'Projectontwikkelaar', beslist_over: ['nieuwbouw', 'gebied'], collectief: true },
  bewoner: { label: 'Bewoner', beslist_over: ['eigen_woning'], collectief: false },
};

/* ------------------------------------------------------------ VASTGOEDTYPEN
   §8 en §44. `entiteit` zegt waar het rapport over GAAT, en dat bepaalt de
   toerekening: een verblijfsobject krijgt nooit het dak van een pand. */
export const VASTGOEDTYPEN = {
  gebied: { label: 'Gebiedsrapportage', entiteit: 'gebied', collectief: true },
  bedrijventerrein: { label: 'Bedrijventerrein', entiteit: 'gebied', collectief: true },
  bedrijfspand: { label: 'Bedrijfspand', entiteit: 'pand', collectief: false },
  kantoorpand: { label: 'Kantoorpand', entiteit: 'pand', collectief: false },
  industrie: { label: 'Industrieel pand', entiteit: 'pand', collectief: false },
  logistiek: { label: 'Logistiek centrum', entiteit: 'pand', collectief: false },
  supermarkt: { label: 'Supermarkt', entiteit: 'pand', collectief: false },
  winkelcentrum: { label: 'Winkelcentrum', entiteit: 'pand', collectief: true },
  appartement: { label: 'Individueel appartement', entiteit: 'verblijfsobject', collectief: false },
  complex: { label: 'Appartementencomplex', entiteit: 'pand', collectief: true },
  vve: { label: 'Vereniging van eigenaars', entiteit: 'pand', collectief: true },
  corporatiebezit: { label: 'Corporatiebezit', entiteit: 'portefeuille', collectief: true },
  portefeuille: { label: 'Vastgoedportefeuille', entiteit: 'portefeuille', collectief: true },
};

/* --------------------------------------------------------------- MODULES
   De zestien modules uit §6, in rapportagevolgorde. `altijd` betekent: deze
   module verschijnt ook wanneer hij leeg is, omdat zijn afwezigheid zelf
   informatie is. De rest verdwijnt bij gebrek aan inhoud — §6 verbiedt lege
   pagina's om een vast format te vullen. */
export const MODULEVOLGORDE = [
  'voorpagina', 'samenvatting', 'locatieprofiel', 'infrastructuur',
  'netbeheerder', 'potentieel', 'oplossingen', 'financieel', 'subsidies',
  'wetgeving', 'initiatieven', 'collectief', 'kansen', 'roadmap',
  'vervolgstappen', 'verantwoording',
];

export const MODULESTATUS = {
  GEREED: 'GEREED',
  LEEG: 'LEEG',
  GEWEIGERD: 'GEWEIGERD',
  NIET_RELEVANT: 'NIET_RELEVANT',  // bewust weggelaten voor dit type of deze rol
};

/**
 * De vorm die ELKE module teruggeeft.
 *
 * @typedef {object} Module
 * @property {string} naam          kop in het rapport
 * @property {string} sleutel       uit MODULEVOLGORDE
 * @property {string} status        uit MODULESTATUS
 * @property {Blok[]} blokken       de inhoud
 * @property {string[]} bronnen     bronnamen die een WAARDE hebben geleverd
 * @property {string} [waarom]      verplicht bij LEEG, GEWEIGERD en NIET_RELEVANT
 * @property {object} [kpi]         optioneel: een getal voor de samenvatting
 */

/**
 * De blokvormen die de renderer kent. Een module die een nieuwe vorm nodig
 * heeft, voegt hem HIER toe — niet in zijn eigen renderer.
 *
 * @typedef {object} Blok
 * @property {string} soort   kenmerken | voorbehoud | rekenstap | tabel | cases |
 *                            stappen | credit | credits | kpi | grafiek |
 *                            matrix | roadmap | samenvatting | oplossing | kaart
 */
export const BLOKSOORTEN = [
  'kenmerken', 'voorbehoud', 'rekenstap', 'tabel', 'cases', 'stappen',
  'credit', 'credits', 'kpi', 'grafiek', 'matrix', 'roadmap', 'samenvatting',
  'oplossing', 'kaart', 'citaat',
];

/* ------------------------------------------------------------- OPLOSSINGEN
   De twaalf uit §7. `sleutel` koppelt aan het projectregister (`families`) en
   aan de inhoudspagina's in data/inhoud/oplossing. */
export const OPLOSSINGEN = [
  { sleutel: 'zon', naam: 'Zonnepanelen', familie: 'zonnepanelen-bedrijven' },
  { sleutel: 'batterij', naam: 'Batterijopslag', familie: 'zakelijke-batterij' },
  { sleutel: 'laden', naam: 'Laadinfrastructuur', familie: 'laadplein' },
  { sleutel: 'ems', naam: 'Energiemanagement (Vibe.Control)', familie: 'ems' },
  { sleutel: 'carport', naam: 'Solar carports', familie: 'zonnepanelen-bedrijven' },
  { sleutel: 'klimaat', naam: 'Klimaatinstallaties', familie: null },
  { sleutel: 'warmtepomp', naam: 'Warmtepompen', familie: null },
  { sleutel: 'noodstroom', naam: 'Noodstroom', familie: null },
  { sleutel: 'peakshaving', naam: 'Peak shaving', familie: 'zakelijke-batterij' },
  { sleutel: 'flexibiliteit', naam: 'Flexibiliteit en energiehandel', familie: null },
  { sleutel: 'aansluiting', naam: 'Optimalisatie van de bestaande aansluiting', familie: 'netcongestie' },
  { sleutel: 'collectief', naam: 'Collectieve energiesystemen', familie: null },
];

/* ------------------------------------------------------- FINANCIEEL CONTRACT
   §18 en §19. Een financiële uitkomst draagt ALTIJD zijn prijsbron en zijn
   goedkeuringsstatus. Zonder goedgekeurde prijs is `toonbaar` false en toont
   het rapport niets — geen nul, geen schatting, geen bandbreedte. */
export const PRIJSSTATUS = {
  GOEDGEKEURD: 'GOEDGEKEURD',     // mag in een klantrapport
  CONCEPT: 'CONCEPT',             // intern, nog niet vrijgegeven
  VERLOPEN: 'VERLOPEN',           // geldigheidsdatum voorbij
  ONTBREEKT: 'ONTBREEKT',         // er is geen prijs vastgelegd
  SYNTHETISCH: 'SYNTHETISCH',     // uitsluitend in geïsoleerde tests
};

export const PRIJSZICHTBAARHEID = {
  PUBLIEK: 'PUBLIEK',   // mag in een klantrapport en op een publieke pagina
  INTERN: 'INTERN',     // inkoop, marge, kostprijs — nooit naar buiten
};

/**
 * @typedef {object} FinancieleUitkomst
 * @property {boolean} toonbaar     false ⇒ het rapport toont de uitkomst NIET
 * @property {string} status        uit PRIJSSTATUS
 * @property {string} [waarom]      verplicht wanneer toonbaar false is
 * @property {number} [bedrag]      alleen aanwezig wanneer toonbaar
 * @property {number} [onder]       ondergrens van een bandbreedte
 * @property {number} [boven]       bovengrens
 * @property {string} prijsversie   welke prijsstaffel is gebruikt
 * @property {string} herkomst      uit HERKOMSTKLASSE
 */

/* ----------------------------------------------------- INTEGRATIESTATUSSEN
   §22. Eén lijst voor alle databronnen en externe diensten. */
export const INTEGRATIESTATUS = {
  NIET_GECONFIGUREERD: 'NIET_GECONFIGUREERD',
  WACHT_OP_SLEUTEL: 'WACHT_OP_SLEUTEL',
  WACHT_OP_LICENTIE: 'WACHT_OP_LICENTIE',
  GECONFIGUREERD: 'GECONFIGUREERD',
  ACTIEF: 'ACTIEF',
  VEROUDERD: 'VEROUDERD',
  TIJDELIJK_ONBEREIKBAAR: 'TIJDELIJK_ONBEREIKBAAR',
  FOUT: 'FOUT',
  UITGESCHAKELD: 'UITGESCHAKELD',
};

/* ------------------------------------------------------------ LEADSTATUSSEN
   §17. De acht fasen van een lead, in volgorde. */
export const LEADSTATUS = [
  'RAPPORTAGE_AANGEVRAAGD',
  'RAPPORTAGE_GEGENEREERD',
  'RAPPORTAGE_GELEVERD',
  'ADVIES_AANGEVRAAGD',
  'TECHNISCHE_VERDIEPING',
  'GEKWALIFICEERDE_LEAD',
  'OFFERTE',
  'GEWONNEN',
];

/* ------------------------------------------------------- AANVRAAGCONTRACT
   Wat de frontend naar de API stuurt. Elk veld is optioneel behalve het type:
   §13 zegt "vraag uitsluitend gegevens die noodzakelijk zijn". */
/**
 * @typedef {object} Aanvraag
 * @property {string} vastgoedtype   sleutel uit VASTGOEDTYPEN
 * @property {string} [rol]          sleutel uit ROLLEN
 * @property {string} [straat]
 * @property {string} [huisnummer]
 * @property {string} [toevoeging]
 * @property {string} [postcode]
 * @property {string} [plaats]
 * @property {string} [gemeente]
 * @property {string} [vbo_id]       een BEVESTIGDE keuze uit een AMBIGU-uitkomst
 * @property {string} [pand_id]
 * @property {boolean} [synthetisch] markeert een voorbeeldrapportage
 */

/** Alles wat de engine nodig heeft om te weten of een veld gezet mag worden. */
export const AANVRAAGVELDEN = [
  'vastgoedtype', 'rol', 'straat', 'huisnummer', 'toevoeging', 'postcode',
  'plaats', 'gemeente', 'vbo_id', 'pand_id', 'synthetisch', 'pv', 'doelstelling',
  /* De objectlijst bij een portefeuillerapportage, als TEKST. Nooit als pad —
     zie VERBODEN_AANVRAAGVELDEN hieronder. */
  'portefeuille_csv', 'portefeuille_naam',
  /* De OPTIONELE kwalificatie (paragraaf 10). Een object met uitsluitend
     booleans op sleutels uit `kwalificatie.mjs`; `schoonKwalificatie()`
     bewaakt dat. Hij is nooit verplicht — overslaan levert dezelfde
     rapportage als voorheen. */
  'kwalificatie',
  /* Waar de bezoeker vandaan kwam. Stuurt WELKE kwalificatievragen
     verschijnen en welke modules de nadruk krijgen; hij verandert geen enkel
     gemeten gegeven. */
  'intentie', 'herkomst_url', 'campagne',
];

/** Velden die een aanvraag NOOIT mag dragen — §4 van de fase-1-acceptatie. */
export const VERBODEN_AANVRAAGVELDEN = [
  'jaarverbruik', 'aansluitwaarde', 'kwartierdata', 'ean', 'verbruik',
  'meterstand', 'contractvermogen',
  /* GEEN PADVELDEN. Een aanvraag die een bestandsnaam draagt waarvan de
     server de inhoud leest, is een willekeurige bestandslezing met een
     formulier ervoor. Dit veld heeft kort bestaan omdat de CLI er handig mee
     was; het staat hier zodat het niet terugsluipt. Wie een lijst wil
     aanleveren, levert de inhoud aan in `portefeuille_csv`. */
  'portefeuille_bestand', 'bestandspad', 'pad', 'bestand',
];
