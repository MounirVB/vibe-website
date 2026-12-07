/* ============================================================================
   NIVEAU 2 — DE INDIVIDUELE ENERGIEANALYSE: WELKE GEGEVENS, EN WAT ZE ONTSLUITEN
   ----------------------------------------------------------------------------
   §8 van de Final Completion-opdracht vraagt een vervolgflow waarin de lead
   zeventien soorten aanvullende gegevens kan verstrekken, en zegt daarbij twee
   dingen die het hele ontwerp bepalen:

     "Maak gebruik van de bestaande lead en rapportage.
      Vraag niet opnieuw naar reeds bekende gegevens."
     "Maak duidelijk welke informatie nog ontbreekt voor een individuele
      technische analyse."

   ───────────────────── WAT ER AL WAS, EN WAT ONTBRAK ────────────────────────
   GEMETEN op 3 december 2026. `scripts/rapport/kwalificatie.mjs` draagt al
   `NIVEAU`, `NIVEAULABEL`, `NIVEAUVEREISTEN` en `beoordeelNiveau()`. Die
   laag is getoetst in `test/kwalificatie.test.mjs` en had op dat moment NUL
   afnemers buiten die toets: geen enkele module, route of script riep
   `beoordeelNiveau()` aan.

   Dat is in deze ronde het derde geval van hetzelfde patroon — een laag die
   bestaat, getoetst is en door niemand wordt gebruikt. Het eerste was de
   gebiedsprofielenlaag (negen modules, 136 toetsen, nul importeurs), het
   tweede de dashboard-API (`maakBeheerRoutes()`, alleen door zijn eigen toets
   aangeroepen).

   DIT BESTAND BOUWT HET CONTRACT NIET OPNIEUW. Het gebruikt `NIVEAU` en
   `beoordeelNiveau()` en vult de helft die ontbrak: WELKE gegevens, in welke
   vorm, met welke validatie, wat ze ontsluiten, en wat er al bekend is.

   ───────────────────── DRIE REGELS DIE DEZE LAAG DRAAGT ─────────────────────
   1. NIET OPNIEUW VRAGEN WAT ER AL STAAT. `alBekendUit()` leest de niveau-1
      rapportage en de kwalificatieantwoorden en haalt elk gegeven dat daaruit
      volgt uit de vraaglijst. Een formulier dat vraagt wat het al weet, leest
      als "er is niet gekeken" — en dat is precies het tegendeel van wat de
      eerste rapportage probeert te bewijzen.

   2. ELK GEGEVEN NOEMT WAT HET ONTSLUIT. Een veld zonder gevolg is een veld
      dat niemand invult. Daarom draagt elke post `ontsluit`: de oplossingen
      en de berekeningen die zonder dit gegeven niet kunnen. Dat is ook het
      antwoord op "wat ontbreekt nog" — niet een lijst lege vakjes maar een
      lijst gevolgen.

   3. EEN AANGELEVERD GEGEVEN IS NOOIT EEN VASTGESTELD FEIT. Alles wat hier
      binnenkomt draagt `HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT`. Het is het
      gegeven van de klant, niet onze meting, en in een document hoort dat
      verschil te staan — anders belooft de rapportage een nauwkeurigheid die
      zij niet heeft.

   ───────────────────── WAT HIER NIET GEBEURT ────────────────────────────────
   Geen bestand wordt hier GELEZEN. Deze module valideert de METADATA van een
   upload (naam, omvang, soort, aantal regels zoals de aanroeper die meldt) en
   nooit de inhoud; het inlezen van een kwartierbestand hoort in de route, met
   een omvanggrens en een tijdslimiet. Een module die een door een gebruiker
   aangeleverd bestand parseert, is een aanvalsoppervlak, en dat hoort op één
   plek te staan en niet in een contract.
   ========================================================================== */
import { NIVEAU, NIVEAULABEL, NIVEAUVEREISTEN, beoordeelNiveau } from './kwalificatie.mjs';
import { HERKOMSTKLASSE } from './contracten.mjs';
import {
  COLLECTIEVE_GEGEVENS, COLLECTIEF_VERVULT, COLLECTIEVE_NIVEAULABEL,
  collectiefVereistVoor, collectieveVereisten, collectieveVoorbehouden,
  isCollectief, vastgoedtypeUit,
} from './collectief.mjs';

export { NIVEAU, NIVEAULABEL, NIVEAUVEREISTEN, beoordeelNiveau };

/* ============================================================================
   DE VORMEN
   ----------------------------------------------------------------------------
   Vijf soorten, en het verschil doet ertoe voor de validatie én voor het
   formulier: een getal krijgt een eenheid en een bandbreedte, een bestand
   krijgt een omvanggrens, een keuze krijgt een vaste lijst.
   ========================================================================== */
export const VORM = Object.freeze({
  GETAL: 'GETAL',
  BESTAND: 'BESTAND',
  KEUZE: 'KEUZE',
  LIJST: 'LIJST',
  JA_NEE: 'JA_NEE',
});

/* De oplossingen waarnaar `ontsluit` verwijst. Dezelfde sleutels als
   `kansen/regels.mjs` gebruikt, zodat een gegeven en een oplossing met
   dezelfde naam naar hetzelfde verwijzen. */
export const ONTSLUIT = Object.freeze({
  PV: 'zon', BATTERIJ: 'batterij', EMS: 'ems', LADEN: 'laden',
  KLIMAAT: 'klimaat', CARPORT: 'carport', FLEX: 'flexibiliteit',
  PEAK: 'peakshaving', COLLECTIEF: 'collectief', NOODSTROOM: 'noodstroom',
  AANSLUITING: 'aansluiting',
});

/* ============================================================================
   DE ZEVENTIEN GEGEVENS VAN §8
   ----------------------------------------------------------------------------
   De opdracht somt ze op; deze lijst volgt die opsomming en voegt per post toe
   wat nodig is om hem te kunnen vragen, te valideren en te verantwoorden.

   `bandbreedte` is een PLAUSIBILITEITSgrens en geen waarheid. Een waarde
   erbuiten wordt niet geweigerd maar GEMARKEERD: een logistiek centrum met
   4 GWh bestaat, en een rapportage die dat weigert is onbruikbaar voor precies
   de klant die het meeste waard is. Een tikfout van drie nullen moet wél
   opvallen.
   ========================================================================== */
export const GEGEVENS = [
  {
    sleutel: 'aansluiting',
    label: 'Uw aansluiting',
    vorm: VORM.KEUZE,
    keuzes: ['1x25A', '3x25A', '3x35A', '3x50A', '3x63A', '3x80A', 'grootverbruik_tot_1750kVA', 'grootverbruik_boven_1750kVA', 'onbekend'],
    waarom: 'de aansluitcapaciteit bepaalt wat er fysiek bij kan zonder verzwaring',
    ontsluit: [ONTSLUIT.BATTERIJ, ONTSLUIT.LADEN, ONTSLUIT.AANSLUITING, ONTSLUIT.PEAK],
    vereist_voor: [NIVEAU.VERDIEPING, NIVEAU.BUSINESSCASE],
  },
  {
    sleutel: 'transportvermogen_kw',
    label: 'Gecontracteerd transportvermogen',
    vorm: VORM.GETAL, eenheid: 'kW', bandbreedte: [3, 50000],
    waarom: 'dit is de grens waarboven de netbeheerder betaalt óf weigert; zonder dit getal is peak shaving niet te dimensioneren',
    ontsluit: [ONTSLUIT.PEAK, ONTSLUIT.BATTERIJ, ONTSLUIT.EMS, ONTSLUIT.FLEX],
    vereist_voor: [NIVEAU.VERDIEPING, NIVEAU.BUSINESSCASE],
  },
  {
    sleutel: 'jaarverbruik_kwh',
    label: 'Jaarverbruik elektriciteit',
    vorm: VORM.GETAL, eenheid: 'kWh/jaar', bandbreedte: [500, 50000000],
    waarom: 'bepaalt hoeveel van de eigen opwek u zelf kunt gebruiken, en dus de hele businesscase van zon',
    ontsluit: [ONTSLUIT.PV, ONTSLUIT.BATTERIJ, ONTSLUIT.EMS],
    vereist_voor: [NIVEAU.VERDIEPING, NIVEAU.BUSINESSCASE],
  },
  {
    sleutel: 'teruglevering_kwh',
    label: 'Jaarlijkse teruglevering',
    vorm: VORM.GETAL, eenheid: 'kWh/jaar', bandbreedte: [0, 50000000],
    waarom: 'wat u nu teruglevert zegt hoeveel opwek er al niet in eigen gebruik past',
    ontsluit: [ONTSLUIT.BATTERIJ, ONTSLUIT.EMS, ONTSLUIT.FLEX],
    vereist_voor: [NIVEAU.BUSINESSCASE],
  },
  {
    sleutel: 'kwartierdata',
    label: 'Kwartierdata',
    vorm: VORM.BESTAND, formaten: ['csv', 'xlsx'], max_mb: 25,
    /* 8.760 uurwaarden, 35.040 kwartierwaarden in een gewoon jaar, 35.136 in
       een schrikkeljaar. Alle drie komen in de praktijk voor en alle drie zijn
       bruikbaar; de tolerantie van 96 regels verderop vangt een ontbrekende of
       dubbele dag op. */
    verwacht_regels: [8760, 35040, 35136],
    waarom: 'het verbruiksprofiel in de tijd is het enige gegeven waarmee peak shaving, batterijdimensionering en EMS werkelijk te berekenen zijn in plaats van te schatten',
    ontsluit: [ONTSLUIT.PEAK, ONTSLUIT.BATTERIJ, ONTSLUIT.EMS, ONTSLUIT.FLEX],
    vereist_voor: [NIVEAU.VERDIEPING, NIVEAU.BUSINESSCASE],
  },
  {
    sleutel: 'energiefacturen',
    label: 'Energiefacturen of jaarnota',
    vorm: VORM.BESTAND, formaten: ['pdf', 'csv', 'xlsx'], max_mb: 25,
    waarom: 'de factuur draagt uw werkelijke tarieven en de vastrechtposten; zonder tarief is een besparing een aanname',
    ontsluit: [ONTSLUIT.PV, ONTSLUIT.BATTERIJ, ONTSLUIT.PEAK],
    vereist_voor: [NIVEAU.VERDIEPING, NIVEAU.BUSINESSCASE],
  },
  {
    sleutel: 'bestaande_zonnepanelen',
    label: 'Bestaande zonnepanelen',
    vorm: VORM.GETAL, eenheid: 'kWp', bandbreedte: [0, 20000],
    waarom: 'bestaande opwek verandert wat er nog bij kan en of de aansluiting al vol zit',
    ontsluit: [ONTSLUIT.PV, ONTSLUIT.BATTERIJ, ONTSLUIT.CARPORT],
    vereist_voor: [NIVEAU.BUSINESSCASE],
  },
  {
    sleutel: 'bestaande_batterij_kwh',
    label: 'Bestaande batterijopslag',
    vorm: VORM.GETAL, eenheid: 'kWh', bandbreedte: [0, 100000],
    waarom: 'bestaande opslag verandert de dimensionering en soms de hele aanleiding',
    ontsluit: [ONTSLUIT.BATTERIJ, ONTSLUIT.EMS, ONTSLUIT.PEAK],
    vereist_voor: [NIVEAU.BUSINESSCASE],
  },
  {
    sleutel: 'laadinfrastructuur',
    label: 'Bestaande laadinfrastructuur',
    vorm: VORM.LIJST,
    velden: ['soort', 'aantal', 'vermogen_kw'],
    waarom: 'bestaande laadpunten bepalen de huidige piek en of load balancing al nodig is',
    ontsluit: [ONTSLUIT.LADEN, ONTSLUIT.PEAK, ONTSLUIT.EMS],
    vereist_voor: [NIVEAU.BUSINESSCASE],
  },
  {
    sleutel: 'klimaatinstallaties',
    label: 'Klimaatinstallaties',
    vorm: VORM.LIJST,
    velden: ['soort', 'bouwjaar', 'vermogen_kw'],
    waarom: 'de leeftijd en het soort bepalen of elektrificatie van warmte een vervanging is of een extra investering',
    ontsluit: [ONTSLUIT.KLIMAAT, ONTSLUIT.EMS],
    vereist_voor: [NIVEAU.BUSINESSCASE],
  },
  {
    sleutel: 'ems_aanwezig',
    label: 'Bestaand energiemanagementsysteem',
    vorm: VORM.JA_NEE,
    waarom: 'een bestaand EMS verandert de investering van een systeem naar een uitbreiding',
    ontsluit: [ONTSLUIT.EMS, ONTSLUIT.FLEX],
    vereist_voor: [NIVEAU.BUSINESSCASE],
  },
  {
    sleutel: 'elektrificatieplannen',
    label: 'Elektrificatieplannen',
    vorm: VORM.LIJST,
    velden: ['wat', 'jaar', 'extra_vermogen_kw'],
    waarom: 'wat u van plan bent, bepaalt of de aansluiting straks knelt — en dat is het verschil tussen nu handelen en wachten',
    ontsluit: [ONTSLUIT.AANSLUITING, ONTSLUIT.PEAK, ONTSLUIT.BATTERIJ, ONTSLUIT.FLEX],
    vereist_voor: [NIVEAU.BUSINESSCASE],
  },
  {
    sleutel: 'uitbreidingsplannen',
    label: 'Uitbreidings- of verbouwplannen',
    vorm: VORM.LIJST,
    velden: ['wat', 'jaar', 'oppervlak_m2'],
    waarom: 'een verbouwing is het goedkoopste moment voor dakwerk, kabelwerk en een zwaardere aansluiting',
    ontsluit: [ONTSLUIT.PV, ONTSLUIT.CARPORT, ONTSLUIT.AANSLUITING],
    vereist_voor: [NIVEAU.BUSINESSCASE],
  },
  {
    sleutel: 'wagenpark',
    label: 'Wagenpark',
    vorm: VORM.LIJST,
    velden: ['soort', 'aantal', 'elektrisch_in_jaar'],
    waarom: 'het aantal en het soort voertuigen bepalen het laadvermogen en het laadmoment, en dus de piek',
    ontsluit: [ONTSLUIT.LADEN, ONTSLUIT.PEAK, ONTSLUIT.CARPORT, ONTSLUIT.EMS],
    vereist_voor: [NIVEAU.BUSINESSCASE],
  },
  {
    sleutel: 'processen',
    label: 'Operationele processen',
    vorm: VORM.LIJST,
    velden: ['wat', 'vermogen_kw', 'bedrijfstijd'],
    waarom: 'een proces dat niet mag stilvallen, en een proces dat juist wél te verschuiven is, leiden tot twee tegengestelde adviezen',
    ontsluit: [ONTSLUIT.FLEX, ONTSLUIT.EMS, ONTSLUIT.NOODSTROOM, ONTSLUIT.PEAK],
    vereist_voor: [NIVEAU.BUSINESSCASE],
  },
  {
    sleutel: 'energieproblemen',
    label: 'Energieproblemen die u nu ervaart',
    vorm: VORM.LIJST,
    velden: ['wat', 'sinds'],
    waarom: 'een bestaande klacht — spanningsdips, een geweigerde uitbreiding, een hoge piekfactuur — is de concreetste aanleiding die er is',
    ontsluit: [ONTSLUIT.PEAK, ONTSLUIT.AANSLUITING, ONTSLUIT.NOODSTROOM, ONTSLUIT.EMS],
    vereist_voor: [],
  },
  {
    sleutel: 'noodstroombehoefte',
    label: 'Noodstroombehoefte',
    vorm: VORM.LIJST,
    velden: ['wat', 'vermogen_kw', 'overbruggingstijd_uur'],
    waarom: 'noodstroom is de enige oplossing die niets met de energierekening te maken heeft en alles met continuïteit; zonder deze vraag komt hij nooit terecht',
    ontsluit: [ONTSLUIT.NOODSTROOM, ONTSLUIT.BATTERIJ],
    vereist_voor: [],
  },
];

/* ============================================================================
   DE GEGEVENSSET VAN DEZE AANVRAAG — FA §15
   ----------------------------------------------------------------------------
   §29 van de Final Activation-opdracht: "Geen kunstmatige verplichting om
   irrelevante gegevens in te voeren." §15 zegt hetzelfde scherper voor het
   collectief: het mag "niet afhankelijk zijn van irrelevante gebouw- of
   dakmodules".

   DE ZEVENTIEN POSTEN VAN §8 ZIJN INDIVIDUEEL GESTELD. "Uw aansluiting", "uw
   jaarverbruik", "bestaande zonnepanelen" — elke post gaat over één object met
   één eigenaar. Een parkmanager van een bedrijventerrein met twintig bedrijven
   kan die vragen niet beantwoorden zonder te gokken, en §15 verbiedt precies
   dat gokken: "Verzin geen individuele aansluitgegevens."

   VIER VAN DE ZEVENTIEN BLIJVEN WEL GELDEN VOOR EEN COLLECTIEF, en dat zijn de
   posten die over het GEBIED kunnen gaan in plaats van over één meter:
   `kwartierdata` (van het collectieve meetpunt), `energiefacturen`,
   `energieproblemen` en `noodstroombehoefte`. Zij staan hieronder in
   `OOK_COLLECTIEF`. De andere dertien zijn voor een collectief niet te stellen
   en worden vervangen door `COLLECTIEVE_GEGEVENS`.

   `kwartierdata` STAAT ER MET EEN GROND. Een energy hub achter één aansluiting
   heeft één meetpunt, en dat profiel is voor collectieve peak shaving precies
   even bepalend als bij een pand. Hij is dus niet 'per ongeluk individueel
   gebleven': hij is het enige gegeven dat in beide gedaanten dezelfde vorm
   heeft.
   ========================================================================== */
const OOK_COLLECTIEF = new Set([
  'kwartierdata', 'energiefacturen', 'energieproblemen', 'noodstroombehoefte',
]);

/** Alle gegevens die deze laag kent, individueel en collectief. */
export const ALLE_GEGEVENS = [...GEGEVENS, ...COLLECTIEVE_GEGEVENS];

/**
 * De gegevens die bij deze entiteit horen.
 *
 * DRIETALLIG IN HAAR INGANG. `collectief === null` betekent NIET GEMETEN en
 * levert de bestaande zeventien posten: een aanvraag zonder leesbaar
 * vastgoedtype mag nooit stil een ander product opleveren.
 */
export function gegevensVoor(collectief) {
  if (collectief !== true) return GEGEVENS;
  /* DE VIER OVERGENOMEN POSTEN KRIJGEN HUN COLLECTIEVE NOODZAAK, en dat is geen
     opsmuk. `energiefacturen` draagt individueel `vereist_voor: [2, 3]` maar
     vervult in `COLLECTIEF_VERVULT` geen enkele collectieve vereiste. Zou zijn
     individuele vlag blijven staan, dan stond hij in `nog_nodig` als VEREIST
     voor een niveau dat hij niet kan openen — een verplichting die niets
     ontsluit, en precies wat §29 verbiedt ("Geen kunstmatige verplichting om
     irrelevante gegevens in te voeren"). `kwartierdata` vervult wél
     (`collectief_profiel`) en houdt zijn noodzaak dus, nu uit de collectieve
     kaart in plaats van uit de individuele. */
  const overgenomen = GEGEVENS
    .filter((g) => OOK_COLLECTIEF.has(g.sleutel))
    .map((g) => ({ ...g, vereist_voor: collectiefVereistVoor(g.sleutel) }));
  return [...overgenomen, ...COLLECTIEVE_GEGEVENS];
}

/**
 * Is deze aanvraag collectief? `true`, `false` of `null` (NIET GEMETEN).
 *
 * Het vastgoedtype komt uit de opgave van de aanroeper, en anders uit het
 * rapportobject — dat draagt hem in twee verschillende vormen, zie
 * `vastgoedtypeUit()`.
 */
export function collectiefVoor({ vastgoedtype = null, rapport = null } = {}) {
  return isCollectief(vastgoedtype || vastgoedtypeUit(rapport));
}

/* ============================================================================
   WAT IS ER AL BEKEND
   ----------------------------------------------------------------------------
   §8: "Vraag niet opnieuw naar reeds bekende gegevens."

   Twee bronnen van voorkennis, en zij zijn van verschillende soort:

     DE NIVEAU-1 RAPPORTAGE draagt GEMETEN feiten — het dak, het bouwjaar, de
     netbeheerder, de gebiedsstand. Die hoeven niet gevraagd te worden en
     mogen ook niet door een klantopgave worden overschreven zonder dat het
     verschil zichtbaar blijft.

     DE KWALIFICATIEANTWOORDEN zijn DOOR DE GEBRUIKER VERSTREKT en grover:
     "heeft u zonnepanelen" is een ja/nee waar niveau 2 een kWp vraagt. Een
     ja op die vraag maakt het kWp-veld dus niet overbodig, maar wél
     voorgevuld met de wetenschap DAT er panelen liggen.

   Dat onderscheid staat in de uitkomst: `bekend` tegenover `deels_bekend`.
   ========================================================================== */
export function alBekendUit({ rapport = null, kwalificatie = null } = {}) {
  const uit = { bekend: {}, deels_bekend: {} };

  /* Uit de rapportage: wat de modules als GEMETEN hebben neergezet. */
  const mod = (sleutel) => (rapport?.modules || []).find((m) => m.sleutel === sleutel) || null;

  const dak = mod('dak');
  if (dak && dak.status === 'GEREED') {
    uit.deels_bekend.bestaande_zonnepanelen = {
      waarom: 'het dakoppervlak en de bovengrens voor zonnestroom zijn gemeten; hoeveel er AL ligt, staat niet in een openbaar register',
      uit: 'de dakmodule van uw eerste rapportage',
    };
  }

  const nb = mod('netbeheerder');
  if (nb && nb.status === 'GEREED') {
    /* DE GEBIEDSSTAND IS GEEN AANSLUITINGSGEGEVEN — §11. Zij maakt de vraag
       naar de eigen aansluiting dus NIET overbodig; zij maakt hem urgenter.
       Daarom staat hier `deels_bekend` met die reden erbij, en niet `bekend`. */
    uit.deels_bekend.aansluiting = {
      waarom: 'wij kennen de congestiestand van uw GEBIED, niet de capaciteit van uw aansluiting. Dat tweede staat in uw contract met de netbeheerder',
      uit: 'de netbeheerdermodule van uw eerste rapportage',
    };
  }

  /* Uit de kwalificatie: de grove ja/nee-antwoorden. */
  const k = kwalificatie || {};
  if (k.heeft_zonnepanelen === true) {
    uit.deels_bekend.bestaande_zonnepanelen = {
      waarom: 'u gaf aan dat er al zonnepanelen liggen; voor een berekening is het vermogen in kWp nodig',
      uit: 'uw antwoord bij de aanvraag',
    };
  }
  if (k.heeft_zonnepanelen === false) {
    uit.bekend.bestaande_zonnepanelen = {
      waarde: 0, eenheid: 'kWp',
      waarom: 'u gaf aan dat er nog geen zonnepanelen liggen',
      uit: 'uw antwoord bij de aanvraag',
      herkomst: HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT,
    };
  }
  if (k.uitbreidingsplannen === true) {
    uit.deels_bekend.uitbreidingsplannen = {
      waarom: 'u gaf aan dat er plannen zijn; voor de planning is nodig WAT en WANNEER',
      uit: 'uw antwoord bij de aanvraag',
    };
  }
  if (k.uitbreidingsplannen === false) {
    uit.bekend.uitbreidingsplannen = {
      waarde: [], waarom: 'u gaf aan dat er geen uitbreidingsplannen zijn',
      uit: 'uw antwoord bij de aanvraag', herkomst: HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT,
    };
  }
  if (k.elektrificatie_wagenpark === true) {
    uit.deels_bekend.wagenpark = {
      waarom: 'u gaf aan het wagenpark te willen elektrificeren; voor het laadvermogen is nodig hoeveel voertuigen en wanneer',
      uit: 'uw antwoord bij de aanvraag',
    };
  }
  if (k.continuiteit_belangrijk === true) {
    uit.deels_bekend.noodstroombehoefte = {
      waarom: 'u gaf aan dat continuïteit belangrijk is; voor een ontwerp is nodig WELK vermogen hoelang overbrugd moet worden',
      uit: 'uw antwoord bij de aanvraag',
    };
  }
  if (k.netbeperking === true) {
    uit.deels_bekend.energieproblemen = {
      waarom: 'u gaf aan dat u tegen een netbeperking aanloopt; voor een advies is nodig wat er precies is geweigerd of beperkt, en sinds wanneer',
      uit: 'uw antwoord bij de aanvraag',
    };
  }

  return uit;
}

/* ============================================================================
   DE VRAAGLIJST VOOR DEZE LEAD
   ----------------------------------------------------------------------------
   Niet de zeventien posten, maar de posten die voor DEZE lead nog zin hebben,
   in de volgorde waarin zij het meeste ontsluiten.
   ========================================================================== */
export function vraaglijst({
  doelniveau = NIVEAU.VERDIEPING,
  rapport = null,
  kwalificatie = null,
  aangeleverd = {},
  /* FA §15. `null` is NIET GEMETEN en levert de bestaande zeventien posten. */
  vastgoedtype = null,
  collectief = undefined,
} = {}) {
  const voorkennis = alBekendUit({ rapport, kwalificatie });
  const isColl = collectief === undefined ? collectiefVoor({ vastgoedtype, rapport }) : collectief;
  const uit = [];

  for (const g of gegevensVoor(isColl)) {
    const alGeleverd = Object.hasOwn(aangeleverd, g.sleutel)
      && aangeleverd[g.sleutel] !== null && aangeleverd[g.sleutel] !== undefined;
    if (alGeleverd) continue;
    if (voorkennis.bekend[g.sleutel]) continue;

    const nodigVoorDoel = g.vereist_voor.includes(Number(doelniveau));
    uit.push({
      sleutel: g.sleutel,
      label: g.label,
      vorm: g.vorm,
      eenheid: g.eenheid || null,
      keuzes: g.keuzes || null,
      velden: g.velden || null,
      formaten: g.formaten || null,
      max_mb: g.max_mb || null,
      waarom: g.waarom,
      ontsluit: g.ontsluit,
      /* VEREIST of AANVULLEND, en dat verschil hoort zichtbaar te zijn: een
         formulier waarin alles even belangrijk lijkt, wordt half ingevuld op
         de verkeerde helft. */
      noodzaak: nodigVoorDoel ? 'VEREIST' : 'AANVULLEND',
      voorgevuld_met: voorkennis.deels_bekend[g.sleutel] || null,
    });
  }

  /* De vereiste posten eerst, en binnen elke groep de post die het meeste
     ontsluit. Dat is geen schoonheid: wie na drie vragen stopt, heeft dan de
     drie gegeven die het meeste opleveren. */
  uit.sort((a, b) => {
    if (a.noodzaak !== b.noodzaak) return a.noodzaak === 'VEREIST' ? -1 : 1;
    return b.ontsluit.length - a.ontsluit.length;
  });
  return { doelniveau: Number(doelniveau), vragen: uit, voorkennis, collectief: isColl };
}

/* ============================================================================
   DE VALIDATIE
   ----------------------------------------------------------------------------
   Per vorm een eigen controle, en drie regels die overal gelden:

     · een ONTBREKEND gegeven is geen fout — het is de huidige stand;
     · een gegeven BUITEN de bandbreedte wordt gemarkeerd, niet geweigerd;
     · een gegeven van de VERKEERDE SOORT is wél een fout, want dat betekent
       dat de aanroeper iets anders stuurt dan het contract zegt.
   ========================================================================== */
export function valideer(sleutel, waarde) {
  /* DE VOLLEDIGE SET EN NIET DIE VAN ÉÉN ENTITEIT. Deze functie krijgt geen
     vastgoedtype, en dat is met opzet: `leverAan()` in `api/rapport/niveaus.js`
     valideert een gegeven voordat het dossier wordt gelezen. Een gegeven dat
     buiten de entiteit van de aanvraag valt, wordt dus wél gevalideerd en
     vervult vervolgens NIETS — `stand()` rekent alleen met de set van de
     entiteit. Zou hij hier worden geweigerd, dan zou een correctie op een
     dossier waarvan het vastgoedtype niet te lezen is, stil omvallen. */
  const g = ALLE_GEGEVENS.find((x) => x.sleutel === sleutel);
  if (!g) return { ok: false, waarom: `'${sleutel}' is geen bekend gegeven van niveau 2` };
  if (waarde === null || waarde === undefined || waarde === '') {
    return { ok: true, leeg: true, waarom: 'niet aangeleverd' };
  }

  if (g.vorm === VORM.GETAL) {
    const n = typeof waarde === 'number' ? waarde : Number(String(waarde).replace(',', '.').replace(/\s/g, ''));
    if (!Number.isFinite(n)) return { ok: false, waarom: `'${waarde}' is geen getal` };
    if (n < 0) return { ok: false, waarom: 'een negatieve waarde kan hier niet' };
    const [onder, boven] = g.bandbreedte;
    const buiten = n < onder || n > boven;
    return {
      ok: true, waarde: n, eenheid: g.eenheid,
      herkomst: HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT,
      /* GEMARKEERD EN NIET GEWEIGERD. Een logistiek centrum met 4 GWh
         bestaat; een rapportage die dat weigert is onbruikbaar voor precies
         de klant die het meeste waard is. Een tikfout van drie nullen moet
         wél opvallen, en dat doet deze markering. */
      buiten_bandbreedte: buiten || undefined,
      markering: buiten
        ? `${n} ${g.eenheid} valt buiten de gebruikelijke bandbreedte ${onder}–${boven} ${g.eenheid}. `
          + 'Wij rekenen ermee, en de uitkomst draagt dit voorbehoud.'
        : undefined,
    };
  }

  if (g.vorm === VORM.JA_NEE) {
    if (typeof waarde !== 'boolean') return { ok: false, waarom: `'${waarde}' is geen ja of nee` };
    return { ok: true, waarde, herkomst: HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT };
  }

  if (g.vorm === VORM.KEUZE) {
    if (!g.keuzes.includes(waarde)) {
      return { ok: false, waarom: `'${waarde}' staat niet in de keuzelijst (${g.keuzes.join(', ')})` };
    }
    return { ok: true, waarde, herkomst: HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT };
  }

  if (g.vorm === VORM.LIJST) {
    if (!Array.isArray(waarde)) return { ok: false, waarom: 'hier hoort een lijst te staan' };
    const fouten = [];
    waarde.forEach((rij, i) => {
      if (!rij || typeof rij !== 'object') { fouten.push(`regel ${i + 1} is geen object`); return; }
      const onbekend = Object.keys(rij).filter((k) => !g.velden.includes(k));
      if (onbekend.length) fouten.push(`regel ${i + 1} draagt onbekend veld ${onbekend.join(', ')}`);
    });
    if (fouten.length) return { ok: false, waarom: fouten.join('; ') };
    return { ok: true, waarde, regels: waarde.length, herkomst: HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT };
  }

  if (g.vorm === VORM.BESTAND) {
    /* DE METADATA, NOOIT DE INHOUD. Deze module leest geen bestand; zij
       beoordeelt wat de aanroeper erover meldt. Het inlezen van een door een
       gebruiker aangeleverd bestand is een aanvalsoppervlak en hoort op één
       plek te staan — in de route, met een omvanggrens en een tijdslimiet. */
    const m = waarde || {};
    if (!m.naam || typeof m.naam !== 'string') return { ok: false, waarom: 'een upload hoort een bestandsnaam te dragen' };
    const ext = String(m.naam).split('.').pop().toLowerCase();
    if (!g.formaten.includes(ext)) {
      return { ok: false, waarom: `'${ext}' is geen toegestaan formaat; verwacht ${g.formaten.join(', ')}` };
    }
    if (/[\u0000-\u001f]/.test(m.naam) || m.naam.includes('/') || m.naam.includes('\\') || m.naam.includes('..')) {
      return { ok: false, waarom: 'de bestandsnaam draagt een padscheider of een stuurteken' };
    }
    const mb = Number(m.bytes) / 1024 / 1024;
    if (!Number.isFinite(mb)) return { ok: false, waarom: 'de omvang van de upload is niet opgegeven' };
    if (mb > g.max_mb) return { ok: false, waarom: `${mb.toFixed(1)} MB is meer dan de grens van ${g.max_mb} MB` };

    const uit = {
      ok: true, waarde: { naam: m.naam, bytes: Number(m.bytes), formaat: ext },
      herkomst: HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT,
    };
    /* Voor kwartierdata zegt het AANTAL REGELS of het bestand bruikbaar is:
       een jaar kwartierwaarden is 35.040 regels (35.136 in een schrikkeljaar),
       een jaar uurwaarden 8.760. Alles daartussen is een gedeeltelijk jaar en
       dat is een voorbehoud, geen weigering. */
    if (g.verwacht_regels && Number.isFinite(Number(m.regels))) {
      const r = Number(m.regels);
      const past = g.verwacht_regels.some((v) => Math.abs(r - v) <= 96);
      uit.regels = r;
      if (!past) {
        uit.markering = `${r} regels is geen volledig jaar (verwacht ongeveer `
          + `${g.verwacht_regels.join(' of ')}). Wij rekenen met de periode die er staat en de `
          + 'uitkomst draagt dat voorbehoud.';
        uit.deeljaar = true;
      }
    }
    return uit;
  }

  return { ok: false, waarom: `vorm '${g.vorm}' heeft geen validatie` };
}

/* ============================================================================
   DE STAND VAN DEZE LEAD
   ----------------------------------------------------------------------------
   Eén functie die alles samenbrengt: wat is aangeleverd, wat is geldig, welk
   niveau is daarmee haalbaar, en wat ontbreekt er nog — met het GEVOLG erbij.
   ========================================================================== */
export function stand({
  aangeleverd = {}, rapport = null, kwalificatie = null, doelniveau = NIVEAU.BUSINESSCASE,
  /* FA §15. Het vastgoedtype mag ook rechtstreeks worden meegegeven, voor een
     aanroeper die een dossier beoordeelt zonder rapportobject bij de hand. */
  vastgoedtype = null,
} = {}) {
  const geldig = {};
  const fouten = [];
  const markeringen = [];
  /* DRIETALLIG: `null` is NIET GEMETEN en houdt de individuele keten aan. */
  const isCollectieveAanvraag = collectiefVoor({ vastgoedtype, rapport });

  for (const [sleutel, waarde] of Object.entries(aangeleverd)) {
    const v = valideer(sleutel, waarde);
    if (!v.ok) { fouten.push({ sleutel, waarom: v.waarom }); continue; }
    if (v.leeg) continue;
    geldig[sleutel] = v;
    if (v.markering) markeringen.push({ sleutel, markering: v.markering });
  }

  const voorkennis = alBekendUit({ rapport, kwalificatie });
  const beschikbaar = new Set([...Object.keys(geldig), ...Object.keys(voorkennis.bekend)]);

  /* DE BRUG NAAR HET BESTAANDE NIVEAUCONTRACT. `NIVEAUVEREISTEN` noemt
     grovere namen (`jaarnota`, `kwartierdata`, `transportvermogen`,
     `installaties`); deze kaart legt vast welk §8-gegeven elk van die
     vereisten vervult. Zonder deze kaart zouden er twee lijsten bestaan die
     langzaam uiteenlopen. */
  const INDIVIDUEEL_VERVULT = {
    jaarnota: { gegevens: ['energiefacturen'] },
    kwartierdata: { gegevens: ['kwartierdata'] },
    transportvermogen: { gegevens: ['transportvermogen_kw', 'aansluiting'] },
    installaties: {
      gegevens: ['bestaande_zonnepanelen', 'bestaande_batterij_kwh', 'laadinfrastructuur', 'klimaatinstallaties', 'ems_aanwezig'],
    },
    bestaande_opwek: { gegevens: ['bestaande_zonnepanelen'] },
    /* ======================================================================
       DAKCONSTRUCTIE — DE NAAD DIE NIVEAU 3 ONBEREIKBAAR MAAKTE
       ----------------------------------------------------------------------
       HIER STOND `dakconstructie: []`. Een lege lijst, dus geen enkel
       §8-gegeven vervulde deze vereiste — terwijl `NIVEAUVEREISTEN[3]` hem
       eist. GEVOLG, en het is precies gemeten: met alle vijf kerngegevens én
       een kwalificatie kwam `hoogste_niveau` uit op 2, `businesscase()`
       leverde `niveau: 2`, en de offerteroute weigerde met 'er is nog geen
       businesscase vastgelegd'. Niveau 3 was langs deze weg onbereikbaar —
       niet door een ontbrekend gegeven, maar doordat de ene laag iets eiste
       dat de andere nooit kon leveren. Twee lagen met groene toetsen, en
       daartussen een vereiste die niemand vervulde.

       WAAROM DE DAKMODULE HEM VERVULT, EN NIET EEN NIEUW VRAAGVELD. Wat
       niveau 3 van het dak nodig heeft, is de bovengrens voor zonnestroom:
       hoeveel oppervlak er is en hoeveel daarvan bruikbaar is. Dat MEET de
       dakmodule van niveau 1 al, uit de BAG en de dakvlakken. Een vraagveld
       'hoe sterk is uw dakconstructie?' zou een antwoord opleveren dat de
       aanvrager niet kan geven en waar niemand op kan rekenen.

       WAT DE DAKMODULE NIET MEET, en dat reist mee als voorbehoud: of de
       constructie het gewicht DRAAGT. Dat staat al letterlijk in de
       rapportage zelf — "de dakconstructie moet het gewicht dragen" en "op
       afstand niet vast te stellen" — en vraagt een opname op locatie. De
       businesscase die hierop rust, draagt dat voorbehoud dus ook; zie
       `voorbehouden` in de uitkomst van deze functie.

       EEN VOORBEHOUD IS GEEN ONTBREKEND GEGEVEN. Het verschil doet ertoe: een
       ontbrekend gegeven blokkeert, een voorbehoud reist mee. Wie dit
       omdraait, krijgt óf een businesscase die nooit mag, óf een businesscase
       die doet alsof het dak is gekeurd.
       ==================================================================== */
    dakconstructie: {
      gegevens: [],
      uit_module: 'dak',
      voorbehoud:
        'Het bruikbare dakoppervlak komt uit de dakmodule van de eerste rapportage: gemeten uit de '
        + 'BAG en de dakvlakken. Of de constructie het gewicht van een installatie draagt, is op '
        + 'afstand niet vast te stellen en vraagt een opname op locatie. De uitkomst hieronder rust '
        + 'dus op het oppervlak en niet op een constructieve keuring.',
    },
  };

  /* ==========================================================================
     DE COLLECTIEVE VERVULKAART — FA §15
     --------------------------------------------------------------------------
     Een collectief draait de individuele kaart NIET half mee. Zou hij dat doen,
     dan zou `dakconstructie` erin blijven staan — met `uit_module: 'dak'`, een
     module die een gebiedsrapportage per constructie niet heeft — en dan is
     niveau 3 opnieuw onbereikbaar. Dat was precies het gemeten defect.

     Het is dus een VERVANGING en geen aanvulling. De collectieve namen staan in
     `collectief.mjs` naast de collectieve vereistenlijst, zodat een vereiste
     zonder vervuller daar meteen zichtbaar is en niet verdeeld over twee
     bestanden.
     ======================================================================== */
  const VERVULT = isCollectieveAanvraag === true ? COLLECTIEF_VERVULT : INDIVIDUEEL_VERVULT;

  /* Welke modules van de eerste rapportage GEREED zijn. Een module met status
     LEEG of MISLUKT vervult niets: een dakmodule die niets heeft gevonden,
     levert ook geen bovengrens. */
  const gereedModules = new Set(
    (rapport?.modules || [])
      .filter((m) => (typeof m === 'string' ? false : m?.status === 'GEREED'))
      .map((m) => m.sleutel)
      .filter(Boolean),
  );

  const vervuld = new Set();
  const voorbehouden = [];
  for (const [vereiste, regel] of Object.entries(VERVULT)) {
    const uitGegeven = regel.gegevens.some((s) => beschikbaar.has(s));
    const uitModule = Boolean(regel.uit_module) && gereedModules.has(regel.uit_module);
    if (!uitGegeven && !uitModule) continue;
    vervuld.add(vereiste);
    if (uitModule && regel.voorbehoud) {
      voorbehouden.push({ vereiste, uit_module: regel.uit_module, voorbehoud: regel.voorbehoud });
    }
  }

  /* DE COLLECTIEVE VOORBEHOUDEN — §15: "Verzin geen individuele
     aansluitgegevens of collectieve contractrechten." Zij hangen niet aan een
     VERVULDE vereiste maar aan de ENTITEIT: een collectief draagt ze ook — en
     juist dán — wanneer er niets over het contractrecht is opgegeven. Daarom
     staan zij hier naast de lus hierboven en niet erin. */
  if (isCollectieveAanvraag === true) voorbehouden.push(...collectieveVoorbehouden(geldig));

  const vereistenVoor = (n) => (isCollectieveAanvraag === true ? collectieveVereisten(n) : null);
  const labelVoor = (n) => (isCollectieveAanvraag === true
    ? COLLECTIEVE_NIVEAULABEL[n] || NIVEAULABEL[n]
    : NIVEAULABEL[n]);

  const haalbaar = [];
  for (const n of [NIVEAU.EERSTE_ANALYSE, NIVEAU.VERDIEPING, NIVEAU.BUSINESSCASE]) {
    const b = beoordeelNiveau(n, { aangeleverd: [...vervuld], vereisten: vereistenVoor(n) });
    haalbaar.push({ niveau: n, label: labelVoor(n), ...b });
  }
  const hoogste = [...haalbaar].reverse().find((h) => h.ok) || haalbaar[0];

  const nog = vraaglijst({
    doelniveau, rapport, kwalificatie, aangeleverd: geldig, collectief: isCollectieveAanvraag,
  });

  return {
    geldig, fouten, markeringen,
    voorkennis,
    /* DE ENTITEIT STAAT IN DE UITKOMST, en drietallig. Zonder dit veld kan een
       afnemer — het beheerscherm, de publieke vervolgflow, `voortgang()` — niet
       zien of hij naar een collectieve of een individuele stand kijkt, en dan
       zou hij de noemer van de voortgang uit de verkeerde lijst halen. */
    collectief: isCollectieveAanvraag,
    vastgoedtype: vastgoedtype || vastgoedtypeUit(rapport),
    vervulde_vereisten: [...vervuld],
    /* DE VOORBEHOUDEN BIJ WAT ER IS VERVULD. Een vereiste die uit een module
       van de eerste rapportage komt in plaats van uit een opgave van de
       aanvrager, reist met zijn grens mee. Wie deze lijst negeert, levert een
       businesscase uit die stiller is dan de rapportage waarop hij rust. */
    voorbehouden,
    haalbaar,
    hoogste_niveau: hoogste.niveau,
    /* HET COLLECTIEVE LABEL — §15 noemt de drie namen zelf: gebiedsverkenning,
       collectieve technische analyse, collectieve businesscase. Een collectief
       dossier dat zichzelf 'Individuele verdieping' noemt, vertelt de verkoper
       en de klant hetzelfde onjuiste verhaal. */
    hoogste_label: labelVoor(hoogste.niveau),
    nog_nodig: nog.vragen.filter((v) => v.noodzaak === 'VEREIST'),
    aanvullend: nog.vragen.filter((v) => v.noodzaak === 'AANVULLEND'),
    /* WAT HET OPLEVERT ALS DE LEAD DOORGAAT. Een lijst ontbrekende velden is
       een formulier; een lijst GEVOLGEN is een reden om het in te vullen. */
    ontsluit_nog: [...new Set(nog.vragen.filter((v) => v.noodzaak === 'VEREIST').flatMap((v) => v.ontsluit))],
  };
}

/** De voortgang als één breuk, voor een voortgangsbalk en voor de lead. */
export function voortgang(s) {
  /* DE NOEMER KOMT UIT DE SET VAN DE ENTITEIT. Stond hier `GEGEVENS`, dan zou
     een collectief dossier zijn voortgang aan de dertien INDIVIDUELE posten
     meten die het nooit kan aanleveren: een parkmanager die alle collectieve
     gegevens opgeeft, zou op "0 van de 11" blijven staan. Een balk met een
     onbereikbare noemer is erger dan geen balk — zij zegt dat het werk niet
     opschiet terwijl het af is. `s.collectief` is drietallig; alleen `true`
     verschuift de noemer. */
  const vereist = gegevensVoor(s?.collectief).filter((g) => g.vereist_voor.length > 0);
  const gereed = vereist.filter((g) => Object.hasOwn(s.geldig, g.sleutel)
    || Object.hasOwn(s.voorkennis.bekend, g.sleutel));
  return {
    van: vereist.length,
    gereed: gereed.length,
    deel: vereist.length ? gereed.length / vereist.length : 0,
    /* GEEN PERCENTAGE ZONDER NOEMER. Een balk op "60 %" zonder te zeggen van
       wat, is de soort cijfer waar dit project zich van onderscheidt.

       EN HET WOORD VOLGT DE ENTITEIT. "een individuele analyse" bij een
       bedrijventerrein noemt het product dat de aanvrager NIET heeft gevraagd. */
    tekst: `${gereed.length} van de ${vereist.length} gegevens die een `
      + `${s?.collectief === true ? 'collectieve' : 'individuele'} analyse nodig heeft`,
  };
}
