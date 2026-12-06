/* ============================================================================
   OPPORTUNITY INTELLIGENCE — DE PRODUCTREGELS
   ----------------------------------------------------------------------------
   Per Vibe-oplossing: welke signalen hem AANTONEN, welke hem PLAUSIBEL maken,
   welke hem UITSLUITEN, en welk gegeven de doorslag zou geven.

   DE REGELS ZIJN GEGEVENS, GEEN CODE. Elke regel is een object met
   voorwaarden die je kunt lezen zonder de evaluator te begrijpen. Dat is met
   opzet: een energie-adviseur moet kunnen controleren of de regel klopt
   zonder JavaScript te kennen, en een regel wijzigen moet geen
   softwarewijziging zijn.

   HET VERSCHIL TUSSEN `aantoont` EN `wijstAan` IS DE KERN.
   `aantoont` levert COMMERCIEEL AANGETOOND: er is een gemeten gegeven dat
   deze oplossing aanwijst. `wijstAan` levert PLAUSIBEL: er is een uitlegbare
   keten, maar geen gemeten gegeven. Het verschil is wat een verkoper kan
   zeggen aan de telefoon zonder iets te beweren wat niet waar is.

   `nodig` IS GEEN RESTLIJST MAAR HET PRODUCT.
   Wat er ontbreekt om verder te komen, is commercieel het waardevolste veld
   in dit hele bestand: het is de reden voor het volgende gesprek.
   ========================================================================== */
import { BEWIJS, TECHNISCH, COLLECTIEF, URGENTIE } from './assen.mjs';
import { ROLLEN } from '../contracten.mjs';

/* --------------------------------------------------------------- helpers
   Kleine voorwaardebouwers, zodat een regel leesbaar blijft. Elk geeft een
   functie terug die een signaal (of undefined) beoordeelt. */

/** Het signaal bestaat, ongeacht zijn waarde. */
export const er = () => (s) => Boolean(s);
/** Het signaal bestaat en zijn numerieke waarde is minstens `n`. */
export const minstens = (n) => (s) => Boolean(s) && Number(s.waarde) >= n;
/** Het signaal bestaat en zijn numerieke waarde is hoogstens `n`. */
export const hoogstens = (n) => (s) => Boolean(s) && Number(s.waarde) <= n;
/** Het signaal bestaat en zijn waarde is precies `v` (booleans, teksten). */
export const is = (v) => (s) => Boolean(s) && s.waarde === v;
/** De tekstuele waarde bevat `deel`. */
export const bevat = (deel) => (s) => Boolean(s) && String(s.waarde).includes(deel);
/** Een eigenschap binnen een samengestelde waarde haalt een drempel. */
export const veldMinstens = (veld, n) => (s) => Boolean(s) && Number(s.waarde?.[veld]) >= n;

/* ==========================================================================
   DREMPELS — op één plek, met de reden erbij
   --------------------------------------------------------------------------
   Een drempel in een `if` verdwijnt uit het zicht. Hier staat hij met zijn
   onderbouwing, zodat iemand hem kan betwisten.
   ========================================================================== */
/* Getallen in zinnen die een klant leest, met duizendscheiding. GEMETEN op
   het winkelcentrum aan Stationsplein 45: "er is 17734 m² dak gemeten".
   Een dakoppervlak van vijf cijfers zonder punt leest als een storing. */
const getal = (n) => (typeof n === 'number' && Number.isFinite(n) ? n.toLocaleString('nl-NL') : String(n));

export const DREMPEL = {
  /* Onder deze dakoppervlakte is een zakelijke installatie zelden het gesprek
     waard. Dit is een COMMERCIËLE ondergrens van Vibe Energy, geen technische:
     ook 100 m² dak levert stroom op.

     DEZE WAARDE IS NIET GEMETEN. Zij is een aanname van deze implementatie;
     wat Vibe Energy werkelijk als ondergrens hanteert, is niet vastgelegd en
     staat als vraag in de directie-actielijst. Zolang dat zo is, VERBERGT de
     drempel niets: een gemeten dak eronder levert een KANSRIJK met het
     werkelijke getal en de drempel erbij, zodat de lezer zelf kan zien
     waarom het geen concrete kans heet. */
  DAK_ZAKELIJK_M2: 250,
  /* Daaronder is er technisch nog steeds een dak, en dat zeggen wij ook. */
  DAK_MINIMAAL_M2: 40,
  /* Boven deze oppervlakte is het dak groot genoeg dat de aansluiting
     doorgaans eerder knelt dan het dak. */
  DAK_GROOT_M2: 1500,
  /* Een pand van deze omvang heeft doorgaans een eigen transformator of een
     grootverbruikaansluiting. Afgeleid uit wat wij in het eigen
     projectregister tegenkomen; het is een vuistregel en staat als zodanig in
     de herkomst. */
  VLOER_GROOTVERBRUIK_M2: 2000,
  /* Bij dit aantal verblijfsobjecten in één pand is er vrijwel zeker een
     vereniging van eigenaars of een verhuurder, en dus een collectief
     besluit. */
  VBO_COLLECTIEF: 2,
  /* Een gebouw van voor dit jaar is doorgaans gebouwd onder een bouwbesluit
     zonder noemenswaardige isolatie-eis. Dit zegt NIETS over de huidige staat
     — er kan sindsdien zijn gerenoveerd — en is daarom nooit meer dan een
     hypothese. */
  BOUWJAAR_SLECHT_GEISOLEERD: 1992,
};

/* ==========================================================================
   DE VERVOLGGEGEVENS — met een VASTE SLEUTEL
   --------------------------------------------------------------------------
   GEMETEN FOUT. De vervolggegevens stonden als vrije tekst per regel. Twee
   regels die hetzelfde gegeven nodig hebben, schreven het net anders op —
   "kwartierdata over een vol jaar" tegenover "kwartierdata over een vol
   jaar, de hoogste piek en de duur ervan" — en de rapportage groepeerde ze
   dus niet. De kop meldde "6 oplossingen wachten op één gegeven" en daaronder
   stonden drie verschillende regels.

   Commercieel is juist de groepering het product: "met één jaarnota kunnen
   wij vier oplossingen tegelijk beoordelen" is een reden om die jaarnota te
   sturen. Daarom een vaste sleutel per gegeven, met één formulering. */
export const GEGEVEN = {
  kwartierdata: 'kwartierdata over een vol jaar — het verbruiksverloop in de tijd',
  jaarnota: 'een recente jaarnota, voor het jaarverbruik en de tarieven',
  transportvermogen: 'uw gecontracteerde transportvermogen',
  ean: 'uw EAN-nummer, voor een capaciteitstoets bij de netbeheerder',
  dakconstructie: 'de dakconstructie en de draagkracht',
  meterkast: 'de beschikbare ruimte in de meterkast',
  parkeerplaatsen: 'het aantal parkeerplaatsen op eigen terrein',
  wagenpark: 'het aantal voertuigen en wanneer zij er staan',
  terreinoppervlak: 'de oppervlakte van het parkeerterrein en of het uw eigendom is',
  installaties: 'welke installaties er nu staan en hoe oud ze zijn',
  energielabel: 'het energielabel van het pand',
  gasverbruik: 'het gasverbruik',
  afgiftetemperatuur: 'de afgiftetemperatuur van het huidige verwarmingssysteem',
  kritieke_processen: 'welke processen niet uit mogen vallen, en wat uitval kost',
  bestaande_opwek: 'of er al zonnestroom wordt opgewekt, en hoeveel',
  regelbaar_vermogen: 'een vastgesteld regelbaar vermogen — dat volgt uit opslag of laden',
  leveringscontract: 'uw huidige leveringscontract',
  eigendomsverhouding: 'of de omliggende panden dezelfde eigenaar of beheerder hebben',
  parkmanagement: 'of er al een ondernemersvereniging of parkmanagement is',
  uitleesbare_meting: 'of er een meetinstallatie met uitleesmogelijkheid is',
  bebouwingsbeperkingen: 'of er bebouwingsbeperkingen gelden op het terrein',
};

/* ==========================================================================
   WELK SIGNAAL LEVERT WELK VERVOLGGEGEVEN
   --------------------------------------------------------------------------
   DE AS GEGEVENSVOLLEDIGHEID WAS DOOD, en dat was met één grep te zien.
   `matrix.mjs` telde de aanwezige gegevens met
   `sig.has(`${regel.sleutel}_gegeven_${i}`)` — een naam die repobreed op
   precies één regel voorkwam: die regel zelf. Geen enkel signaal heette ooit
   zo, dus de teller stond voor elke oplossing van elk dossier op nul.
   Gemeten gevolg: alle twaalf rijen van de bijlage van Utrechtseweg 310
   lazen '0 van de 2' of '0 van de 3 benodigde gegevens', terwijl §11 en §41
   gegevensvolledigheid als EIGEN as eisen.

   DE KOPPELING HOORT HIER EN NIET IN DE AFLEIDING. Welk signaal een
   vervolggegeven levert, is kennis over het gegeven — dezelfde soort kennis
   als de tekst erboven. Stond zij in `matrix.mjs`, dan zou de afleiding
   moeten weten hoe elk formulierveld heet.

   EEN LEGE LIJST IS EEN GELDIGE WAARDE EN STAAT ER MET REDEN. Niet elk
   vervolggegeven heeft (nog) een signaal dat het levert; dan is de eerlijke
   stand 'dit gegeven hebben wij nooit'. Wat NIET mag, is een vervolggegeven
   dat hier helemaal niet staat: `keurRegels()` weigert dat, zodat een nieuw
   gegeven niet stil als 'hebben wij niet' gaat lezen.
   ========================================================================== */
export const SIGNAAL_VOOR_GEGEVEN = Object.freeze({
  /* Uit niveau 2, via NIVEAU2_SIGNAAL in signalen.mjs. */
  kwartierdata: Object.freeze(['kwartierdata']),
  jaarnota: Object.freeze(['jaarnota']),
  transportvermogen: Object.freeze(['transportvermogen']),
  installaties: Object.freeze(['installaties']),
  wagenpark: Object.freeze(['wagenpark']),
  /* TWEE WEGEN NAAR HETZELFDE GEGEVEN. De kwalificatievraag levert een
     ja/nee, het niveau-2-veld een kWp. Beide zeggen OF er al opwek is, en dat
     is wat dit vervolggegeven vraagt. */
  bestaande_opwek: Object.freeze(['bestaande_opwek', 'heeft_zonnepanelen']),
  kritieke_processen: Object.freeze(['noodstroombehoefte']),
  leveringscontract: Object.freeze([]),
  /* GEEN SIGNAAL, EN DAT IS GEMETEN. De 3DBAG levert het grondvlak van het
     PAND en niet van het perceel; het verschil is juist de plek waar een
     carport of laadplein komt. Zie de toelichting in signalen.mjs. */
  terreinoppervlak: Object.freeze([]),
  parkeerplaatsen: Object.freeze([]),
  dakconstructie: Object.freeze([]),
  meterkast: Object.freeze([]),
  /* EP-Online ontbreekt op licentie; `energielabel_geweigerd` zegt juist dat
     wij het NIET hebben en mag dus niet als 'hebben wij' tellen. */
  energielabel: Object.freeze([]),
  gasverbruik: Object.freeze([]),
  afgiftetemperatuur: Object.freeze([]),
  ean: Object.freeze([]),
  regelbaar_vermogen: Object.freeze([]),
  eigendomsverhouding: Object.freeze([]),
  /* HET GEGEVEN DAT GEMETEN OP SCHIJF STOND (G-87978fa9). Deze post stond op
     een LEGE lijst — "dit gegeven hebben wij nooit" — terwijl de gebiedskansen
     van bedrijventerreinen het IBIS-attribuut PARK_MGT dragen: gemeten 840 van
     3.646 terreinen op JA. `signalen.mjs` maakt daar `terrein_parkmanagement`
     van, uitsluitend bij een gebiedsrapportage over een gemeente.

     EN UITSLUITEND DAAR, want dat is de grens die dit gegeven heeft. Op
     objectniveau blijft deze post leeg lezen: zonder terreingrens is niet te
     zeggen op welk terrein een adres ligt, en dan zou een gemeentelijke stand
     als uitspraak over één pand gaan lezen — precies de fout die de
     bedrijvendichtheid heeft gekost. Het signaal bestaat bij een pand dus niet,
     en de as gegevensvolledigheid blijft daar eerlijk op 'ontbreekt'. */
  parkmanagement: Object.freeze(['terrein_parkmanagement']),
  uitleesbare_meting: Object.freeze([]),
  bebouwingsbeperkingen: Object.freeze([]),
});

/**
 * Hoeveel van de vervolggegevens van deze regel zijn er al?
 *
 * CONSERVATIEF: alleen een signaal dat het gegeven WERKELIJK levert telt mee.
 * Een signaal dat zegt dat wij iets niet hebben — `energielabel_geweigerd` —
 * telt niet, want dan zou de as de afwezigheid als aanwezigheid lezen.
 *
 * @param {object} regel  een regel uit REGELS
 * @param {Map} sig       de signalen
 * @returns {number}
 */
export function gegevensAanwezig(regel, sig) {
  let n = 0;
  for (const g of regel.nodig || []) {
    const sleutels = SIGNAAL_VOOR_GEGEVEN[g] || [];
    if (sleutels.some((s) => sig.has(s))) n += 1;
  }
  return n;
}

/** De leesbare tekst bij een sleutel; gooit bij een onbekende sleutel, want
    een vervolggegeven dat nergens is vastgelegd, kan de rapportage niet
    groeperen en komt dan als losse regel terug. */
export function gegevenTekst(sleutel) {
  const t = GEGEVEN[sleutel];
  if (!t) throw new Error(`'${sleutel}' staat niet in GEGEVEN; voeg hem daar toe in plaats van vrije tekst te gebruiken`);
  return t;
}

/* ==========================================================================
   WANNEER IS IETS EEN COLLECTIEF BESLUIT?
   --------------------------------------------------------------------------
   GEMETEN FOUT. Hier stond per regel `sig.get('bedrijvendichtheid')`. Dat
   signaal komt uit het CBS en telt de vestigingen in de hele GEMEENTE — het
   bestaat dus bij elke rapportage, ook bij een vrijstaand kantoorpand aan de
   rand van Arnhem. Gevolg: laadinfrastructuur, batterijopslag en
   flexibiliteit werden bij ieder pand als 'collectief te onderzoeken'
   gepresenteerd, en een eigenaar die zelf over zijn terrein gaat, las dat
   hij eerst met de buren moest overleggen.

   Collectiviteit volgt uit het OBJECT, niet uit de gemeente. Drie gevallen:
     - het vastgoedtype is zelf collectief (complex, VvE, winkelcentrum,
       bedrijventerrein, portefeuille, corporatiebezit);
     - het pand telt meer verblijfsobjecten dan dit object;
     - de aanvrager heeft zelf gezegd collectieve mogelijkheden te willen
       onderzoeken.
   Alleen dan is 'collectief' een uitspraak over deze situatie. */
const COLLECTIEVE_TYPEN = new Set([
  'gebied', 'bedrijventerrein', 'winkelcentrum', 'complex', 'vve',
  'corporatiebezit', 'portefeuille',
]);

/**
 * Het collectieve oordeel op grond van het object ÉN de rol van de aanvrager.
 *
 * TWEEDE GEMETEN FOUT, na de bedrijvendichtheid. Bij elk collectief
 * vastgoedtype werd ELKE oplossing 'collectief te onderzoeken'. Gemeten over
 * de veertien voorbeelden: 19 van de 144 beoordelingen, en in die zeven
 * rapportages viel de klasse samen met het rapport zelf — dan onderscheidt
 * zij niets meer.
 *
 * Erger: een VvE-BESTUURDER die een rapportage over zijn complex aanvraagt,
 * IS de collectieve beslisser. Hem vertellen dat hij hierover met anderen
 * moet overleggen, is precies verkeerd om. Hetzelfde geldt voor een
 * parkmanager op een bedrijventerrein en een corporatie over haar bezit.
 *
 * COLLECTIEF betekent daarom: het besluit ligt NIET bij deze aanvrager
 * alleen. Beslist de rol wél over het collectief, dan is het zijn besluit.
 *
 * @param {Map} sig de signalen
 * @param {string} alleenWaarom reden bij een individueel besluit
 * @param {object} ctx { rol }
 */
export function collectiefUitObject(sig, alleenWaarom, ctx = {}) {
  const type = sig.get('vastgoedtype')?.waarde;
  const rol = ctx.rol || null;
  const rolInfo = rol ? ROLLEN[rol] : null;
  const beslistCollectief = Boolean(rolInfo?.collectief);

  if (COLLECTIEVE_TYPEN.has(type)) {
    if (beslistCollectief) {
      return {
        status: COLLECTIEF.ALLEEN,
        waarom: `u vraagt dit aan als ${rolInfo.label.toLowerCase()}; dit is uw besluit`,
      };
    }
    return { status: COLLECTIEF.GEBIED, waarom: `een rapportage over ${type} gaat over meer dan één beslisser, en u bent niet degene die daarover gaat` };
  }
  if (sig.get('dakoppervlak_gebouw')) {
    return { status: COLLECTIEF.GEDEELD, waarom: 'dit object deelt het gebouw met andere eigenaren' };
  }
  const n = Number(sig.get('aantal_verblijfsobjecten')?.waarde);
  if (Number.isFinite(n) && n >= DREMPEL.VBO_COLLECTIEF) {
    return { status: COLLECTIEF.GEDEELD, waarom: `dit pand telt ${n} verblijfsobjecten, dus er is meer dan één belanghebbende` };
  }
  if (sig.get('collectief_onderzoeken')?.waarde === true && !beslistCollectief) {
    return { status: COLLECTIEF.GEBIED, waarom: 'u gaf zelf aan collectieve mogelijkheden te willen onderzoeken' };
  }
  return { status: COLLECTIEF.ALLEEN, waarom: alleenWaarom };
}

/* ==========================================================================
   DE REGELS
   ========================================================================== */
/* ============================================================================
   WELKE OPLOSSING RAAKT WELKE RICHTING VAN CONGESTIE
   ----------------------------------------------------------------------------
   WAAROM DEZE LIJST BESTAAT, en waarom een gedeelde terugval niet volstond.

   De urgentie-as kreeg eerst één congestieblok dat voor ELKE regel gold. Over
   Westblaak 100 Rotterdam gemeten gaf dat twaalf van de twaalf oplossingen
   urgentie KNELPUNT — ook een carport, een noodstroomvoorziening en een
   klimaatinstallatie. Een urgentie die voor alles geldt, rangschikt niets.

   De relevantie hangt niet af van de oplossing maar van de RICHTING waarin zij
   het net belast:

     AFNAME beperkt         raakt alles wat vermogen VRAAGT of ruimte maakt
                            binnen de bestaande aansluiting
     TERUGLEVERING beperkt  raakt alles wat vermogen TERUGGEEFT of dat kan
                            vasthouden

   Een oplossing die geen van beide doet, hoort geen congestie-urgentie te
   krijgen. Dat is geen bescheidenheid maar precisie: §13 verbiedt het
   samenvoegen van de twee richtingen, en een lijst die beide richtingen aan
   elke oplossing hangt, doet precies dat op de uitkomst.

   PER OPLOSSING, met de grond:

     batterij       BEIDE  — maakt ruimte bij afname én houdt opwek vast
     ems            BEIDE  — sturing werkt aan beide kanten
     aansluiting    BEIDE  — gaat over de aansluiting zelf
     collectief     BEIDE  — onderling uitwisselen helpt aan beide kanten
     flexibiliteit  BEIDE  — stuurbaar vermogen is aan beide kanten te verkopen
     peakshaving    AFNAME — vlakt de vraagpiek af; raakt teruglevering niet
     laden          AFNAME — laden vraagt vermogen
     warmtepomp     AFNAME — een warmtepomp verhoogt de elektrische vraag
     klimaat        AFNAME — idem; koeling en ventilatie vragen vermogen
     zon            TERUG  — opwek moet ergens heen
     carport        TERUG  — een zonnecarport is opwek met laden eronder;
                             de laadkant valt onder `laden`
     noodstroom     GEEN   — dient bij uitval van het net en verandert de
                             belasting in normaal bedrijf niet
   ========================================================================== */
export const CONGESTIERICHTING = Object.freeze({
  batterij: ['AFNAME', 'TERUGLEVERING'],
  ems: ['AFNAME', 'TERUGLEVERING'],
  aansluiting: ['AFNAME', 'TERUGLEVERING'],
  collectief: ['AFNAME', 'TERUGLEVERING'],
  flexibiliteit: ['AFNAME', 'TERUGLEVERING'],
  peakshaving: ['AFNAME'],
  laden: ['AFNAME'],
  warmtepomp: ['AFNAME'],
  klimaat: ['AFNAME'],
  zon: ['TERUGLEVERING'],
  carport: ['TERUGLEVERING'],
  noodstroom: [],
});

export const REGELS = [
  /* -------------------------------------------------------------- zon */
  {
    sleutel: 'zon',
    naam: 'Zonnepanelen',
    aantoont: [
      {
        signaal: 'dakoppervlak', voorwaarde: minstens(DREMPEL.DAK_ZAKELIJK_M2),
        waarom: (s) => `er is ${getal(Math.round(Number(s.waarde)))} m² dak gemeten dat aan dit object toebehoort`,
      },
    ],
    wijstAan: [
      {
        /* EEN GEMETEN DAK ONDER DE COMMERCIËLE DREMPEL VERDWIJNT NIET.
           Zonder deze regel viel een gemeten dak van 110 m² terug op
           'afhankelijk van aanvullende gegevens' — en dan staat er dat wij
           een jaarnota nodig hebben, terwijl de werkelijke reden is dat het
           dak klein is. Dat is informatieverlies en het leest als een
           uitvlucht. */
        signaal: 'dakoppervlak',
        voorwaarde: (s) => Number(s.waarde) >= DREMPEL.DAK_MINIMAAL_M2 && Number(s.waarde) < DREMPEL.DAK_ZAKELIJK_M2,
        waarom: (s) => `er is ${getal(Math.round(Number(s.waarde)))} m² dak gemeten; dat is minder dan de ${getal(DREMPEL.DAK_ZAKELIJK_M2)} m² waarboven wij doorgaans een zakelijke installatie voorstellen, maar het is er wel`,
      },
      {
        signaal: 'daggebruik_waarschijnlijk', voorwaarde: er(),
        waarom: () => 'het verbruik ligt vermoedelijk overdag, wanneer de zon schijnt',
      },
      {
        signaal: 'meer_eigen_opwek', voorwaarde: is(true),
        waarom: () => 'u gaf aan meer eigen opgewekte stroom te willen gebruiken',
      },
    ],
    sluitUit: [
      {
        signaal: 'heeft_zonnepanelen', voorwaarde: is(true),
        waarom: () => 'u gaf aan dat er al zonnepanelen liggen; een uitbreiding is een ander gesprek dan een eerste installatie',
      },
      {
        signaal: 'dakoppervlak_gebouw', voorwaarde: er(),
        waarom: () => 'het dak hoort bij het gebouw en niet bij dit object; een opbrengst voor u alleen bestaat hier niet',
      },
    ],
    nodig: ['jaarnota', 'dakconstructie', 'meterkast'],
    technisch: (sig) => {
      if (sig.get('dakoppervlak_gebouw')) return { status: TECHNISCH.ONBEKEND, waarom: 'het dak is niet aan dit object toe te rekenen' };
      const dak = sig.get('dakoppervlak');
      if (!dak) return { status: TECHNISCH.ONBEKEND, waarom: 'er is geen dakoppervlak gemeten' };
      /* Gemeten oppervlak zegt niets over DRAAGKRACHT. Daarom nooit verder
         dan WAARSCHIJNLIJK zonder een opname. */
      return { status: TECHNISCH.WAARSCHIJNLIJK, waarom: 'het oppervlak is er; de draagkracht van het dak is op afstand niet vast te stellen' };
    },
    collectief: (sig, ctx) => collectiefUitObject(sig, 'u beschikt zelf over dit dak', ctx),
  },

  /* --------------------------------------------------------- batterij */
  {
    sleutel: 'batterij',
    naam: 'Batterijopslag',
    aantoont: [
      {
        signaal: 'netbeperking', voorwaarde: is(true),
        waarom: () => 'u gaf aan beperkingen vanuit het elektriciteitsnet te ervaren; opslag is precies de ingreep die binnen een bestaande aansluiting ruimte maakt',
      },
    ],
    wijstAan: [
      {
        signaal: 'dakoppervlak', voorwaarde: minstens(DREMPEL.DAK_GROOT_M2),
        waarom: () => 'bij dit dakoppervlak ontstaat midden op de dag doorgaans een overschot dat u anders terugleveert',
      },
      {
        signaal: 'elektrificatie_wagenpark', voorwaarde: is(true),
        waarom: () => 'laden en opslag versterken elkaar: de batterij vangt de laadpiek op binnen uw bestaande aansluiting',
      },
      {
        signaal: 'piekgebruik_waarschijnlijk', voorwaarde: er(),
        waarom: () => 'een verbruik met pieken is waar opslag het meest oplevert',
      },
      {
        signaal: 'minder_netafhankelijk', voorwaarde: is(true),
        waarom: () => 'u gaf aan minder afhankelijk van het net te willen worden',
      },
      /* ---- CONGESTIE, GEMETEN UIT DE CAPACITEITSKAART ----
         Hier stond niets. Er was één congestiesignaal in de hele laag
         (`congestie_geweigerd`) en dat vuurde na de vrijgave van de bron nooit
         meer. Opslag is juist de ingreep die bij een beperking ruimte maakt;
         zonder deze regels kon de matrix de sterkste aanleiding van dit
         dossier niet gebruiken. */
      {
        signaal: 'congestie_afname_beperkt', voorwaarde: er(),
        waarom: () => 'de netbeheerder meldt een beperking op afname in dit gebied; een batterij maakt vermogen vrij binnen de aansluiting die er al ligt, zonder op een verzwaring te wachten',
      },
      {
        signaal: 'congestie_teruglevering_beperkt', voorwaarde: er(),
        waarom: () => 'de netbeheerder meldt een beperking op teruglevering in dit gebied; opslag houdt opwek op de locatie in plaats van hem het net op te duwen',
      },
    ],
    sluitUit: [],
    nodig: ['kwartierdata', 'transportvermogen', 'bestaande_opwek'],
    technisch: () => ({
      status: TECHNISCH.ONBEKEND,
      waarom: 'de omvang van een batterij volgt uit het verbruiksverloop, en dat is zonder kwartierdata niet vast te stellen',
    }),
    collectief: (sig, ctx) => collectiefUitObject(sig, 'dit is een besluit van deze organisatie', ctx),
  },

  /* ------------------------------------------------------------ laden */
  {
    sleutel: 'laden',
    naam: 'Laadinfrastructuur',
    aantoont: [
      {
        signaal: 'elektrificatie_wagenpark', voorwaarde: is(true),
        waarom: () => 'u gaf aan het wagenpark te willen elektrificeren; dan is laadinfrastructuur geen optie maar een voorwaarde',
      },
      /* GEEN AANLEIDING MAAR EEN RANDVOORWAARDE. Een beperking op afname
         maakt laden niet aantrekkelijker — zij maakt SLIM laden noodzakelijk.
         Daarom staat dit in `aantoont` en niet in `wijstAan`: het verandert
         niet OF er geladen wordt maar HOE. */
      {
        signaal: 'congestie_afname_beperkt', voorwaarde: er(),
        waarom: () => 'de netbeheerder meldt een beperking op afname in dit gebied; laden zonder sturing verhoogt juist de piek, dus laadpunten horen hier met vermogensbeheer te worden uitgevoerd',
      },
    ],
    wijstAan: [
      {
        signaal: 'wagenpark_waarschijnlijk', voorwaarde: er(),
        waarom: () => 'bij deze gebruiksfunctie staan er doorgaans auto’s van personeel op eigen terrein',
      },
      {
        signaal: 'bezoekersstroom_waarschijnlijk', voorwaarde: er(),
        waarom: () => 'bezoekers die parkeren, laden steeds vaker',
      },
    ],
    sluitUit: [],
    nodig: ['parkeerplaatsen', 'wagenpark', 'transportvermogen'],
    technisch: () => ({
      status: TECHNISCH.ONBEKEND,
      waarom: 'het aantal parkeerplaatsen staat in geen enkel openbaar register dat wij gebruiken',
    }),
    collectief: (sig, ctx) => collectiefUitObject(sig, 'dit gaat over uw eigen terrein', ctx),
  },

  /* -------------------------------------------------------------- ems */
  {
    sleutel: 'ems',
    naam: 'Energiemanagement (Vibe.Control)',
    aantoont: [],
    wijstAan: [
      {
        signaal: 'dakoppervlak', voorwaarde: minstens(DREMPEL.DAK_ZAKELIJK_M2),
        waarom: () => 'zodra er zowel opwek als afname is, bepaalt de sturing ertussen hoeveel u werkelijk bespaart',
      },
      {
        signaal: 'netbeperking', voorwaarde: is(true),
        waarom: () => 'binnen een krappe aansluiting is sturing vaak de goedkoopste ingreep',
      },
      {
        signaal: 'energiekosten_verlagen', voorwaarde: is(true),
        waarom: () => 'sturing verlaagt de kosten zonder dat er iets bij hoeft te komen',
      },
      /* Sturing is bij een beperking de ingreep met de kortste doorlooptijd:
         er komt niets bij, er wordt anders geschakeld. */
      {
        signaal: 'congestie_afname_beperkt', voorwaarde: er(),
        waarom: () => 'de netbeheerder meldt een beperking op afname in dit gebied; sturing houdt uw vraag binnen wat er beschikbaar is zonder dat er apparatuur bij komt',
      },
      {
        signaal: 'congestie_beide_richtingen', voorwaarde: er(),
        waarom: () => 'in dit gebied is zowel afname als teruglevering beperkt; dan is het verschuiven van verbruik naar de eigen opwek de enige ingreep die aan beide kanten helpt',
      },
    ],
    sluitUit: [],
    nodig: ['installaties', 'uitleesbare_meting'],
    technisch: () => ({
      status: TECHNISCH.ONBEKEND,
      waarom: 'welke installaties er staan en of die te koppelen zijn, is op afstand niet vast te stellen',
    }),
    collectief: () => ({ status: COLLECTIEF.ALLEEN, waarom: 'sturing zit achter uw eigen meter' }),
  },

  /* ---------------------------------------------------------- carport */
  {
    sleutel: 'carport',
    naam: 'Solar carports',
    aantoont: [],
    wijstAan: [
      {
        signaal: 'wagenpark_waarschijnlijk', voorwaarde: er(),
        waarom: () => 'waar auto’s staan, kan een overkapping stroom opwekken en tegelijk laden',
      },
      {
        signaal: 'bezoekersstroom_waarschijnlijk', voorwaarde: er(),
        waarom: () => 'een parkeerterrein voor bezoekers is de plek waar opwek en laden samenvallen',
      },
    ],
    sluitUit: [
      {
        signaal: 'vastgoedtype', voorwaarde: is('appartement'),
        waarom: () => 'bij een rapportage over één appartement is er geen eigen terrein om te overkappen',
      },
    ],
    nodig: ['terreinoppervlak', 'bebouwingsbeperkingen'],
    technisch: () => ({
      status: TECHNISCH.ONBEKEND,
      waarom: 'het verschil tussen perceel en bebouwd grondvlak — de ruimte waar een carport komt — staat niet in de bronnen die wij gebruiken',
    }),
    collectief: () => ({ status: COLLECTIEF.ALLEEN, waarom: 'dit gaat over uw eigen terrein' }),
  },

  /* ---------------------------------------------------------- klimaat */
  {
    sleutel: 'klimaat',
    naam: 'Klimaatinstallaties',
    aantoont: [],
    wijstAan: [
      {
        signaal: 'bouwjaar', voorwaarde: hoogstens(DREMPEL.BOUWJAAR_SLECHT_GEISOLEERD),
        waarom: (s) => `het pand is uit ${s.waarde}; installaties uit die tijd zijn doorgaans aan vervanging toe, al zegt het bouwjaar niets over een latere renovatie`,
      },
      {
        signaal: 'koeling_waarschijnlijk', voorwaarde: er(),
        waarom: () => 'bij deze gebruiksfunctie is er doorgaans koeling, en koeling is doorgaans de grootste elektrische post',
      },
    ],
    sluitUit: [],
    nodig: ['installaties', 'energielabel', 'gasverbruik'],
    technisch: () => ({ status: TECHNISCH.ONBEKEND, waarom: 'de bestaande installatie is op afstand niet vast te stellen' }),
    collectief: () => ({ status: COLLECTIEF.ONBEKEND, waarom: 'dat hangt af van wie over de installatie gaat' }),
  },

  /* ------------------------------------------------------- warmtepomp */
  {
    sleutel: 'warmtepomp',
    naam: 'Warmtepompen',
    aantoont: [],
    wijstAan: [
      {
        signaal: 'warmtevraag_waarschijnlijk', voorwaarde: er(),
        waarom: () => 'bij deze gebruiksfunctie is er doorgaans een warmwatervraag die het hele jaar doorloopt',
      },
      {
        signaal: 'proceswarmte_waarschijnlijk', voorwaarde: er(),
        waarom: () => 'bij een industriefunctie is er doorgaans een warmtevraag in het proces',
      },
    ],
    sluitUit: [],
    nodig: ['energielabel', 'gasverbruik', 'afgiftetemperatuur'],
    technisch: (sig) => (sig.get('energielabel_geweigerd')
      ? { status: TECHNISCH.ONBEKEND, waarom: 'zonder energielabel is de isolatiestaat onbekend, en daarop valt of staat een warmtepomp' }
      : { status: TECHNISCH.ONBEKEND, waarom: 'de isolatiestaat en de afgiftetemperatuur zijn op afstand niet vast te stellen' }),
    collectief: () => ({ status: COLLECTIEF.ONBEKEND, waarom: 'dat hangt af van wie over de verwarming gaat' }),
  },

  /* ------------------------------------------------------- noodstroom */
  {
    sleutel: 'noodstroom',
    naam: 'Noodstroom',
    aantoont: [
      {
        signaal: 'continuiteit_belangrijk', voorwaarde: is(true),
        waarom: () => 'u gaf aan dat bedrijfscontinuïteit een doelstelling is',
      },
    ],
    wijstAan: [
      {
        signaal: 'continuiteit_waarschijnlijk', voorwaarde: er(),
        waarom: () => 'bij deze gebruiksfunctie is uitval doorgaans kostbaar; of dat hier zo is, weet alleen u',
      },
    ],
    sluitUit: [
      {
        signaal: 'continuiteit_belangrijk', voorwaarde: is(false),
        waarom: () => 'u gaf aan dat continuïteit hier geen doelstelling is',
      },
    ],
    nodig: ['kritieke_processen', 'installaties'],
    technisch: () => ({ status: TECHNISCH.ONBEKEND, waarom: 'welke processen kritiek zijn, is geen gegeven uit een register' }),
    collectief: () => ({ status: COLLECTIEF.ALLEEN, waarom: 'continuïteit is een eigen bedrijfsbelang' }),
  },

  /* ------------------------------------------------------ peakshaving */
  {
    sleutel: 'peakshaving',
    naam: 'Peak shaving',
    aantoont: [
      {
        signaal: 'netbeperking', voorwaarde: is(true),
        waarom: () => 'u gaf aan tegen netbeperkingen aan te lopen; de piek afvlakken is de ingreep die dat binnen de bestaande aansluiting oplost',
      },
    ],
    wijstAan: [
      {
        signaal: 'elektrificatie_wagenpark', voorwaarde: is(true),
        waarom: () => 'laden verhoogt de piek, en op de piek rekent de netbeheerder af',
      },
      {
        signaal: 'vloeroppervlak', voorwaarde: minstens(DREMPEL.VLOER_GROOTVERBRUIK_M2),
        waarom: () => 'bij deze omvang is er doorgaans een grootverbruikaansluiting, en daar telt de piek mee in de rekening',
      },
      {
        signaal: 'congestie_afname_beperkt', voorwaarde: er(),
        waarom: () => 'de netbeheerder meldt een beperking op afname in dit gebied; de piek afvlakken is dan geen besparing maar een voorwaarde om binnen het beschikbare vermogen te blijven',
      },
    ],
    sluitUit: [],
    nodig: ['kwartierdata', 'transportvermogen'],
    technisch: () => ({ status: TECHNISCH.ONBEKEND, waarom: 'zonder kwartierdata is er geen piek om af te vlakken' }),
    collectief: () => ({ status: COLLECTIEF.ALLEEN, waarom: 'dit zit achter uw eigen aansluiting' }),
  },

  /* ---------------------------------------------------- flexibiliteit */
  {
    sleutel: 'flexibiliteit',
    naam: 'Flexibiliteit en energiehandel',
    aantoont: [],
    wijstAan: [
      {
        signaal: 'netbeperking', voorwaarde: is(true),
        waarom: () => 'waar het net knelt, betaalt de netbeheerder vaker voor flexibiliteit',
      },
      /* `netbeperking` is wat de BEZOEKER meldt; deze twee zijn wat de
         NETBEHEERDER meldt. Dat is een sterker bewijs en een andere bron, dus
         een eigen regel in plaats van dezelfde tekst. */
      {
        signaal: 'congestie_afname_beperkt', voorwaarde: er(),
        waarom: () => 'de netbeheerder meldt hier een beperking op afname; in congestiegebieden koopt de netbeheerder vaker flexibiliteit in, en dat is een inkomstenkant in plaats van een kostenpost',
      },
      {
        signaal: 'congestie_teruglevering_beperkt', voorwaarde: er(),
        waarom: () => 'de netbeheerder meldt hier een beperking op teruglevering; stuurbaar vermogen dat opwek kan verschuiven, is dan precies wat er gevraagd wordt',
      },
    ],
    sluitUit: [],
    nodig: ['regelbaar_vermogen', 'leveringscontract'],
    technisch: () => ({
      status: TECHNISCH.ONBEKEND,
      waarom: 'flexibiliteit vraagt stuurbaar vermogen; zolang dat er niet is, is er niets om aan te bieden',
    }),
    collectief: (sig, ctx) => collectiefUitObject(sig, 'dit gaat over uw eigen vermogen', ctx),
  },

  /* ------------------------------------------------------- aansluiting */
  {
    sleutel: 'aansluiting',
    naam: 'Optimalisatie van de bestaande aansluiting',
    aantoont: [
      {
        signaal: 'netbeperking', voorwaarde: is(true),
        waarom: () => 'u gaf aan beperkingen te ervaren; dan is de aansluiting zelf het eerste om naar te kijken, vóór er iets bijkomt',
      },
    ],
    wijstAan: [
      {
        signaal: 'uitbreidingsplannen', voorwaarde: is(true),
        waarom: () => 'uitbreiden vraagt vermogen, en vermogen bijkopen is tegenwoordig vaak jaren wachten',
      },
      {
        signaal: 'congestie_geweigerd', voorwaarde: er(),
        waarom: () => 'wij hebben de actuele congestiegegevens niet kunnen ophalen; in een groot deel van Nederland is afname of teruglevering beperkt',
      },
      /* DE GEMETEN STAND, die hier eerder niet bestond. Dit is een sterkere
         grond dan de regel erboven: die zegt "wij weten het niet", deze zegt
         wat de netbeheerder meldt. */
      {
        signaal: 'congestie_afname_beperkt', voorwaarde: er(),
        waarom: () => 'de netbeheerder meldt een beperking op afname in dit gebied; verzwaren is hier geen korte route, dus de bestaande aansluiting beter benutten is het eerste om naar te kijken',
      },
      {
        signaal: 'congestie_niet_vastgesteld', voorwaarde: er(),
        waarom: () => 'de congestiestand van dit gebied is niet vastgesteld; dat is geen uitspraak dat er ruimte is, en het is zelf een reden om de aansluiting na te lopen',
      },
    ],
    sluitUit: [],
    nodig: ['ean', 'transportvermogen', 'kwartierdata'],
    technisch: () => ({
      status: TECHNISCH.ONBEKEND,
      waarom: 'alleen uw netbeheerder kan op uw EAN zeggen wat er aan transportvermogen beschikbaar is',
    }),
    collectief: () => ({ status: COLLECTIEF.ALLEEN, waarom: 'dit gaat over uw eigen aansluiting' }),
    /* DE URGENTIE RUST NU OP EEN METING EN NIET OP EEN ALGEMEENHEID.
       Hier stond: "een gemeten marktomstandigheid uit de capaciteitskaart —
       die wij niet mogen tonen, en waarvan het bestaan zelf wél vaststaat",
       met een urgentie die afging op `congestie_geweigerd`. Dat laatste
       signaal betekent "wij weten het niet", en daarop KNELPUNT zetten is een
       aanname over heel Nederland.

       Wij mogen de status nu wél in een klantrapport tonen, en de signalen
       dragen hem. De urgentie volgt dus de gemeten stand:

         beide richtingen beperkt   KNELPUNT, en de zwaarste
         één richting beperkt       KNELPUNT
         niets beperkt              GEEN — dan is er geen knelpunt om op te
                                    sturen, en hoort de rangorde op rendement
                                    te staan. Dit was de belangrijkste
                                    vertekening: een gebied zonder beperking
                                    kreeg dezelfde urgentie als een rood
                                    gebied.
         niet vastgesteld           ONBEKEND met de reden
         geweigerd op licentie      ONBEKEND; de oude tekst beloofde hier
                                    schaarste die niet was gemeten */
    urgentie: (sig) => {
      if (sig.get('congestie_beide_richtingen')) {
        return {
          status: URGENTIE.KNELPUNT,
          reden: 'de netbeheerder meldt in dit gebied een beperking op zowel afname als '
            + 'teruglevering; uitbreiden en terugleveren vragen hier beide een andere route',
        };
      }
      if (sig.get('congestie_afname_beperkt')) {
        return {
          status: URGENTIE.KNELPUNT,
          reden: 'de netbeheerder meldt in dit gebied een beperking op afname; extra vermogen '
            + 'van het net is hier niet zonder meer beschikbaar',
        };
      }
      if (sig.get('congestie_teruglevering_beperkt')) {
        return {
          status: URGENTIE.KNELPUNT,
          reden: 'de netbeheerder meldt in dit gebied een beperking op teruglevering; opwek kan '
            + 'hier niet zonder meer het net op',
        };
      }
      if (sig.get('congestie_geen_beperking')) {
        return {
          status: URGENTIE.GEEN,
          reden: 'de netbeheerder meldt in dit gebied geen beperking; er is dus geen knelpunt dat '
            + 'deze ingreep urgent maakt',
        };
      }
      if (sig.get('congestie_meerduidig_in_gebied')) {
        return {
          status: URGENTIE.ONBEKEND,
          reden: 'dit gebied valt onder meerdere congestiegebieden; met een adres is er één aan '
            + 'te wijzen',
        };
      }
      return {
        status: URGENTIE.ONBEKEND,
        reden: sig.get('congestie_niet_vastgesteld') || sig.get('congestie_geweigerd')
          ? 'de congestiestand van dit gebied is niet vastgesteld'
          : null,
      };
    },
  },

  /* --------------------------------------------------------- collectief */
  {
    sleutel: 'collectief',
    naam: 'Collectieve energiesystemen',
    aantoont: [
      {
        signaal: 'collectief_onderzoeken', voorwaarde: is(true),
        waarom: () => 'u gaf aan collectieve mogelijkheden te willen onderzoeken',
      },
    ],
    wijstAan: [
      {
        signaal: 'aantal_verblijfsobjecten', voorwaarde: minstens(DREMPEL.VBO_COLLECTIEF),
        waarom: (s) => `dit pand telt ${s.waarde} verblijfsobjecten; een gezamenlijke voorziening is dan vaak goedkoper per deelnemer`,
      },
      /* COLLECTIEF IS BIJ TWEEZIJDIGE CONGESTIE VAAK DE ENIGE WEG, en dat
         staat met zoveel woorden in §18 van de opdracht. Daarom alleen bij
         `beide_richtingen` en niet bij elke beperking: bij één richting is er
         meestal nog een eigen ingreep die werkt. */
      {
        signaal: 'congestie_beide_richtingen', voorwaarde: er(),
        waarom: () => 'in dit gebied is zowel afname als teruglevering beperkt; wanneer het net aan beide kanten knelt, is onderling uitwisselen met buren vaak de enige route die nog ruimte maakt',
      },
      /* De gemeentelijke bedrijvendichtheid is hier WEL bruikbaar, want de
         vraag is nu juist of er in de omgeving partijen zijn om mee samen te
         werken. Bij de andere oplossingen was dat signaal te grof; hier is
         het precies de vraag. Het blijft een afgeleide en nooit een bewijs. */
      {
        signaal: 'bedrijvendichtheid', voorwaarde: er(),
        waarom: () => 'waar bedrijven dicht bij elkaar zitten, kan één aansluiting of één batterij meerdere partijen bedienen',
      },
      /* EN HET GEMETEN TERREINFEIT, dat vóór deze ronde nergens aankwam.
         `bedrijvendichtheid` erboven is een CBS-afgeleide over de hele
         gemeente; dit is een vastgesteld feit per terrein uit IBIS, met een
         teller en een noemer. Daarmee staat er onder 'collectief' niet langer
         alleen een dichtheid maar de organisatievorm zelf. */
      {
        signaal: 'terrein_parkmanagement', voorwaarde: er(),
        waarom: (s) => `op ${s.waarde?.terreinen_met_parkmanagement} van de ${s.waarde?.terreinen} `
          + 'bedrijventerreinen in deze gemeente is al een ondernemersvereniging of parkmanagement '
          + 'geregistreerd; een collectief project heeft daar al een partij om het aan te hangen',
      },
      {
        signaal: 'terreinkans_herstructureringsopgave', voorwaarde: er(),
        waarom: (s) => `op ${s.waarde?.terreinen} van de ${s.waarde?.terreinen_totaal} `
          + 'bedrijventerreinen in deze gemeente liggen hectares in een herstructureringsvorm: '
          + 'een moment waarop de infrastructuur toch opengaat',
      },
    ],
    sluitUit: [],
    nodig: ['eigendomsverhouding', 'parkmanagement'],
    technisch: () => ({ status: TECHNISCH.ONBEKEND, waarom: 'of een gezamenlijke voorziening kan, hangt af van eigendom en netstructuur' }),
    collectief: () => ({ status: COLLECTIEF.GEBIED, waarom: 'dit is per definitie een gezamenlijk besluit' }),
  },
];

/* Een snelle index, en meteen een controle dat de lijst klopt. */
export const REGEL = new Map(REGELS.map((r) => [r.sleutel, r]));

/** Elke regel moet minstens één signaal en één vervolggegeven noemen. */
export function keurRegels() {
  const bevindingen = [];
  for (const r of REGELS) {
    const signalen = [...(r.aantoont || []), ...(r.wijstAan || []), ...(r.sluitUit || [])];
    if (!signalen.length) {
      bevindingen.push(`${r.sleutel}: geen enkel signaal; deze regel kan nooit iets opleveren`);
    }
    if (!r.nodig?.length) {
      bevindingen.push(`${r.sleutel}: geen vervolggegevens; dan is er geen volgende stap te benoemen`);
    }
    for (const g of r.nodig || []) {
      if (!GEGEVEN[g]) bevindingen.push(`${r.sleutel}: '${g}' staat niet in GEGEVEN`);
      /* ZONDER POST IN DEZE TABEL LEEST HET GEGEVEN STIL ALS 'HEBBEN WIJ
         NIET'. Dat is precies hoe de as gegevensvolledigheid dood raakte, dus
         het is hier een bevinding en geen stilte. Een LEGE lijst is wél
         toegestaan: dan staat er bewust dat geen signaal dit gegeven levert. */
      if (!Object.hasOwn(SIGNAAL_VOOR_GEGEVEN, g)) {
        bevindingen.push(`${r.sleutel}: '${g}' staat niet in SIGNAAL_VOOR_GEGEVEN; `
          + 'dan telt hij altijd als ontbrekend zonder dat iemand dat heeft besloten');
      }
    }
    for (const v of signalen) {
      if (typeof v.voorwaarde !== 'function') bevindingen.push(`${r.sleutel}: een voorwaarde is geen functie`);
      if (typeof v.waarom !== 'function') bevindingen.push(`${r.sleutel}: een waarom is geen functie`);
      if (!v.signaal) bevindingen.push(`${r.sleutel}: een voorwaarde zonder signaalnaam`);
    }
    if (typeof r.technisch !== 'function') bevindingen.push(`${r.sleutel}: geen technische beoordeling`);
    if (typeof r.collectief !== 'function') bevindingen.push(`${r.sleutel}: geen collectieve beoordeling`);
  }
  return { ok: bevindingen.length === 0, bevindingen };
}

export { BEWIJS };
