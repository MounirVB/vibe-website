/* ============================================================================
   CAPACITEIT — HET CENTRALE DATAMODEL
   ----------------------------------------------------------------------------
   Eén vorm voor elk getal en elke status die uit de capaciteitskaart komt, en
   de scheidingen die de bron zelf aanbrengt blijven gescheiden.

   ────────────────── HET VERSCHIL DAT DIT PRODUCT MOET MAKEN ────────────────
   `bronnen.mjs` kent vier statussen (GEMETEN, ONBEKEND, GEWEIGERD, FOUT) en
   dat is daar genoeg. Hier is het niet genoeg, want deze bron onderscheidt
   GEMETEN uitdrukkelijk op drie manieren die alle drie "leeg" zouden heten:

     GEMETEN       de bron geeft een waarde
     GEMETEN_NUL   de bron geeft EXACT nul, en dat is een meting. Let op de
                   afronding die de bron zelf noemt: "wanneer het totaal
                   minder is dan 0,5 MW wordt het afgerond naar 0." Een nul is
                   dus "nul tot een halve megawatt", niet "niets".
     ONBEKEND      de bron heeft een veld en zegt dat zij het niet weet. Dat is
                   kleurcode -1 ("Er is onvoldoende of onvoldoende kwalitatieve
                   data over dit gebied beschikbaar"), of een leeg
                   capaciteitsveld waarvan de FAQ de reden noemt.
     ONTBREKEND    de bron levert dit veld in dit kanaal helemaal niet. Gemeten
                   voorbeelden: `voorspelde_capaciteit_afname` is leeg in
                   1.701 van 1.701 rijen en `project_type` in 937 van 937 —
                   de kolom bestaat en is nooit gevuld. Ook: de twee
                   exportbestanden die vandaag HTTP 400 geven.
     ONDERDRUKT    de bron HEEFT de waarde en houdt haar achter. Haar eigen
                   regel, letterlijk: "Indien er 3 of minder partijen op de
                   wachtlijst staan, wordt het aangevraagde vermogen vanuit het
                   risico op herleidbaarheid niet getoond."
                   GEMETEN OP 2026-11-30 in de jaartabel (1.701 rijen): 14
                   rijen met unieke_verzoeken_afname > 0 en een leeg
                   wachtrij_afname (alle 14 met 2 verzoeken) en 34 zulke rijen
                   bij invoeding (20 × 1 verzoek, 10 × 2, 4 × 5).
                   DE REGEL VAN DE BRON DEKT DUS NIET ALLES — die vier rijen
                   met vijf verzoeken vallen erbuiten — EN ZIJ WERKT OOK NIET
                   OMGEKEERD: in tennetgebieden.csv staan vier gebieden met
                   precies 3 verzoeken waarvoor het vermogen wél is
                   gepubliceerd (Hengelo 80 MW en Drenthe 65 MW bij invoeding,
                   Zeeland 340 MW en Haven van Rotterdam 677 MW bij afname).
                   Daarom leidt deze laag ONDERDRUKT af uit de LEGE CEL bij
                   verzoeken > 0, en nooit uit het aantal verzoeken zelf.

   DIE LAATSTE IS DE GEVAARLIJKSTE. Wie ONDERDRUKT als nul leest, zet "geen
   wachtrij" in een document voor een gebied waar er wél een wachtrij is.
   Wie hem als ONBEKEND leest, verliest de wetenschap dat er twee partijen in
   de rij staan — want dat getal staat er wél.

   ──────────────────────── DRIE SCHEIDINGEN DIE BLIJVEN ─────────────────────
   1 · RICHTING. Afname en teruglevering apart. De bron heeft er twee kaarten
       voor (/totaal/afname en /totaal/invoeding) en 23 van de 271
       TenneT-stations hebben voor afname zelfs een ANDER congestiegebied dan
       voor invoeding — gemeten op 2026-11-30, ná trimmen van de gebiedsnaam;
       zonder trimmen lijkt het er 24, en die 24e is de spatie in
       'Groningen Oost ' bij Station Stadskanaal. Zie koppeling.mjs, val 3.
   2 · NETVLAK. Regionale netbeheerder (middenspanning) en TenneT
       (hoogspanning) apart. Gemeten op de export van 2026-11-30: van de
       462.899 postcodes met een TenneT-koppeling hebben 78.109 een
       transparante RNB-afname (kleurcode 0) bij een rode TenneT-afname
       (kleurcode 3), en 12.586 het omgekeerde. Samenvoegen zou in beide
       groepen een onjuiste bewering opleveren.
   3 · GEBIEDSSOORT. Een voedingsgebied is geen congestiegebied. De bron:
       "In sommige gevallen is het voedingsgebied ook gelijk aan een
       congestiegebied, maar dat is niet altijd zo. Binnen een voedingsgebied
       kunnen zich meerdere congestiegebieden bevinden."

   ───────────────────────────── DE HARDE GRENS ──────────────────────────────
   Een gebiedsstatus is GEEN uitspraak over een individuele aansluiting. Dat
   staat hier niet als voetnoot maar als structuur:

     · `VERBODEN_VELDEN` noemt de vier uitspraken die dit model nooit mag
       dragen; `toetsGeenAansluituitspraak()` weigert een object dat ze draagt
       en die toets loopt in de testsuite.
     · elke waarde draagt `niveau`, en dat niveau is nooit AANSLUITING.
     · elk resultaat is `Object.freeze`d, zodat niemand er later een
       aansluitveld bij schrijft.
     · `aansluitvraag()` bestaat en geeft ALTIJD een weigering met de reden.
       De vraag heeft dus een adres, en het antwoord is een nee en geen stilte.
   ========================================================================== */
import { STATUS, HERKOMST } from '../bronnen.mjs';

/* ---------------------------------------------------------------- de soorten */

/** Wat voor soort waarde dit is. Vijf, en ze zijn alle vijf verschillend. */
export const WAARDESOORT = Object.freeze({
  GEMETEN: 'GEMETEN',
  GEMETEN_NUL: 'GEMETEN_NUL',
  ONBEKEND: 'ONBEKEND',
  ONTBREKEND: 'ONTBREKEND',
  ONDERDRUKT: 'ONDERDRUKT',
});

/** De twee richtingen. De bron noemt teruglevering ook 'opwek' en 'invoeding'. */
export const RICHTING = Object.freeze({
  AFNAME: 'AFNAME',
  TERUGLEVERING: 'TERUGLEVERING',
});

/** De twee netvlakken die de export dekt. Nooit samengevoegd. */
export const NETVLAK = Object.freeze({
  MIDDENSPANNING_RNB: 'MIDDENSPANNING_RNB',
  HOOGSPANNING_TENNET: 'HOOGSPANNING_TENNET',
});

/** Op welk niveau een waarde geldt. AANSLUITING komt hier met opzet niet voor. */
export const NIVEAU = Object.freeze({
  POSTCODE: 'POSTCODE',
  VOEDINGSGEBIED: 'VOEDINGSGEBIED',
  CONGESTIEGEBIED: 'CONGESTIEGEBIED',
  GEMEENTE: 'GEMEENTE',
});

/* De kolomnamen van de bron per richting. Hier staat de enige plek waar
   'opwek' en 'invoeding' naar TERUGLEVERING worden vertaald; drie modules die
   dat zelf doen, is drie plekken waar een richting kan omklappen. */
export const KOLOM_PER_RICHTING = Object.freeze({
  [RICHTING.AFNAME]: Object.freeze({
    kleur: 'afname',
    aanwezig: 'aanwezige_transportcapaciteit_afname',
    benodigd: 'benodigde_transportcapaciteit_afname',
    verzoeken: 'unieke_verzoeken_afname',
    wachtrij: 'wachtrij_afname',
    opgelost: 'jaartal_opgelost_afname',
    congestiegebied: 'congestiegebied_afname',
  }),
  [RICHTING.TERUGLEVERING]: Object.freeze({
    kleur: 'opwek',
    aanwezig: 'aanwezige_transportcapaciteit_invoeding',
    benodigd: 'benodigde_transportcapaciteit_invoeding',
    verzoeken: 'unieke_verzoeken_invoeding',
    wachtrij: 'wachtrij_invoeding',
    opgelost: 'jaartal_opgelost_invoeding',
    congestiegebied: 'congestiegebied_opwek',
  }),
});

/* ------------------------------------------------------------- de kleurcodes
   GEMETEN OP TWEE PLEKKEN, en de twee teksten verschillen voor code 3.
   `brondata_documentatie.txt` v2.0 geeft de code-naar-kleur tabel; de legenda
   in de kaart (assets/legend-modal) geeft per kleur de korte tekst in dezelfde
   volgorde white → yellow → orange → red → grey; /info/definities/ geeft per
   kleur de volledige definitie.

   VOOR ROOD STAAN ER TWEE OFFICIËLE TEKSTEN:
     legenda:    'Tekort aan transportcapaciteit met wachtrij'
     definities: 'Tekort aan transportcapaciteit, geen (extra)
                  congestiemanagement mogelijk'
   Beide staan hieronder. Wij drukken de definitietekst af, want die zegt
   waarom het rood is; de legendatekst staat erbij zodat een lezer die de kaart
   ernaast houdt, dezelfde woorden terugvindt. */
export const KLEUR = Object.freeze({
  '-1': Object.freeze({
    code: -1,
    naam: 'GRIJS',
    soort: WAARDESOORT.ONBEKEND,
    legenda: 'Kleur wordt later toegevoegd',
    definitie: 'Er is onvoldoende of onvoldoende kwalitatieve data over dit gebied beschikbaar.',
    congestie: null,
    wachtrij_volgens_legenda: null,
  }),
  0: Object.freeze({
    code: 0,
    naam: 'TRANSPARANT',
    soort: WAARDESOORT.GEMETEN,
    legenda: 'Transportcapaciteit beschikbaar zonder wachtrij',
    definitie: 'De netbeheerder heeft (nog) geen tekort aan transportcapaciteit.',
    congestie: false,
    wachtrij_volgens_legenda: false,
  }),
  1: Object.freeze({
    code: 1,
    naam: 'GEEL',
    soort: WAARDESOORT.GEMETEN,
    legenda: 'Transportcapaciteit beperkt beschikbaar zonder wachtrij',
    definitie:
      'De netbeheerder verwacht (nog) geen tekort aan transportcapaciteit maar nieuwe '
      + 'transportverzoeken vereisen mogelijk meer onderzoek en het is onzeker of capaciteit kan '
      + 'worden toegewezen.',
    congestie: false,
    wachtrij_volgens_legenda: false,
  }),
  2: Object.freeze({
    code: 2,
    naam: 'ORANJE',
    soort: WAARDESOORT.GEMETEN,
    legenda: 'Gebied is in onderzoek met wachtrij',
    definitie:
      'Er is een tekort aan transportcapaciteit. De netbeheerder onderzoekt de mogelijkheden voor '
      + 'de toepassing van congestiemanagement zodat er mogelijk transportcapaciteit beschikbaar komt.',
    congestie: true,
    wachtrij_volgens_legenda: true,
  }),
  3: Object.freeze({
    code: 3,
    naam: 'ROOD',
    soort: WAARDESOORT.GEMETEN,
    legenda: 'Tekort aan transportcapaciteit met wachtrij',
    definitie:
      'Er is een tekort aan transportcapaciteit. Geen (extra) congestiemanagement mogelijk voor '
      + 'nieuwe aanvragen, mogelijk kunnen alternatieve transportrechten wel.',
    congestie: true,
    wachtrij_volgens_legenda: true,
  }),
});

/* De rangorde van ernst, voor de AFGELEIDE combinatie van twee netvlakken.
   -1 staat er NIET in: onbekend is niet ernstiger of milder dan rood, het is
   een andere soort uitspraak. Zie `strengsteNetvlak()`. */
const ERNST = Object.freeze({ 0: 0, 1: 1, 2: 2, 3: 3 });

/**
 * Een kleurcode uit de CSV naar een statusobject.
 *
 * @param {string|number} ruw de celwaarde, bijvoorbeeld '3' of -1
 * @returns {object} bevroren statusobject
 */
export function kleurstatus(ruw) {
  const t = String(ruw ?? '').trim();
  if (t === '') {
    /* Een LEGE cel is niet -1. -1 betekent "de bron zegt: ik weet het niet";
       leeg betekent "de bron heeft hier niets gezet", en dat is in dit bestand
       niet gedocumenteerd. Beide eindigen op ONBEKEND, met een andere reden,
       want die reden bepaalt of iemand het moet navragen of moet melden. */
    return Object.freeze({
      soort: WAARDESOORT.ONBEKEND,
      kleur: null,
      code: null,
      waarom: 'de cel is leeg; de bron documenteert geen lege kleurcel, alleen -1 voor '
        + '"geen beschikbare informatie"',
      congestie: null,
    });
  }
  const k = KLEUR[t];
  if (!k) {
    return Object.freeze({
      soort: WAARDESOORT.ONBEKEND,
      kleur: null,
      code: null,
      waarom: `'${t}' is geen kleurcode die de bron documenteert (bekend: -1, 0, 1, 2, 3)`,
      congestie: null,
    });
  }
  return Object.freeze({
    soort: k.soort,
    kleur: k.naam,
    code: k.code,
    legenda: k.legenda,
    definitie: k.definitie,
    congestie: k.congestie,
    wachtrij_volgens_legenda: k.wachtrij_volgens_legenda,
    waarom: k.soort === WAARDESOORT.ONBEKEND ? k.definitie : null,
  });
}

/* ------------------------------------------------------------- de getalwaarde
   De bron schrijft decimalen met een KOMMA ('78,49') en gebruikt de puntkomma
   als veldscheider. `Number('78,49')` geeft NaN; `parseFloat('78,49')` geeft
   78 — stil en fout, een fabriek van afwijkingen van tientallen procenten.
   Daarom één plek waar een celwaarde een getal wordt. */

/** @returns {number|null} */
export function getalUitCel(ruw) {
  const t = String(ruw ?? '').trim();
  if (t === '') return null;
  /* DE PUNT WORDT ALLEEN ALS DUIZENDSCHEIDER BEHANDELD WANNEER ER OOK EEN
     KOMMA STAAT. GEMETEN op alle vier de getalsbestanden van deze export:
     NUL cellen bevatten een punt. Wie hier onvoorwaardelijk alle punten
     weghaalt, maakt van een toekomstige '1200.5' stil 12005 — een factor tien
     in een megawattgetal, zonder foutmelding. Met een komma erbij ('1.200,5')
     is de punt wél de duizendscheider, en dan moet hij juist weg. */
  const genormaliseerd = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
  const n = Number(genormaliseerd);
  return Number.isFinite(n) ? n : null;
}

/** Een jaartal uit een cel als '2029,0'. */
export function jaarUitCel(ruw) {
  const n = getalUitCel(ruw);
  if (n === null) return null;
  const j = Math.round(n);
  /* HET VENSTER IS RUIM MET OPZET, want de echte reeks is ruimer dan zij
     eruitziet. GEMETEN OP 2026-11-30 over de 937 rijen van projecten.csv:
     933 rijen dragen een leesbaar jaar, van 2018 tot en met 2099, met acht
     rijen ná 2038 (3 × 2039, 3 × 2041, 2 × 2099) en negen rijen vóór 2026.
     De overige vier cellen zijn niet als jaar te lezen: drie zijn leeg en één
     draagt de tekst '2028-afname 2030-opwek'. Buiten 1990–2100 is een jaartal
     geen jaartal meer maar een leesfout; 2099 valt daar nog binnen en komt er
     dus als 2099 uit, niet als null. */
  return j >= 1990 && j <= 2100 ? j : null;
}

/**
 * Eén getalwaarde in de modelvorm.
 *
 * @param {object} opties
 * @param {*}       opties.ruw          de celwaarde
 * @param {string}  opties.eenheid      'MW' of 'aantal'
 * @param {string}  opties.niveau       sleutel uit NIVEAU — nooit AANSLUITING
 * @param {string}  [opties.waarom_leeg] waarom een lege cel leeg is
 * @param {boolean} [opties.onderdrukt] de bron houdt de waarde met opzet achter
 * @param {number|null} [opties.verzoeken] het aantal unieke verzoeken in dezelfde
 *   rij. ALLEEN voor de REDEN bij een onderdrukte waarde, nooit voor de soort:
 *   de onderdrukkingsregel van de bron geldt bij 3 of minder partijen, en bij
 *   meer partijen weten wij de reden niet.
 * @param {boolean} [opties.kolom_nooit_gevuld] de kolom bestaat en is nergens gevuld
 */
export function maakWaarde({
  ruw, eenheid, niveau, waarom_leeg = null, onderdrukt = false, kolom_nooit_gevuld = false,
  verzoeken = null,
}) {
  if (!NIVEAU[niveau]) {
    throw new Error(
      `'${niveau}' is geen toegestaan niveau. Toegestaan: ${Object.keys(NIVEAU).join(', ')}. `
      + 'AANSLUITING bestaat met opzet niet: deze bron doet geen uitspraak over een aansluiting.',
    );
  }
  const n = getalUitCel(ruw);

  if (n === null) {
    if (kolom_nooit_gevuld) {
      return Object.freeze({
        soort: WAARDESOORT.ONTBREKEND, waarde: null, eenheid, niveau,
        waarom: waarom_leeg
          || 'deze kolom bestaat in het exportbestand maar is in geen enkele rij gevuld; de bron '
             + 'levert dit gegeven in dit kanaal niet',
      });
    }
    if (onderdrukt) {
      /* TWEE VERSCHILLENDE REDENEN, EN DE BRON DEKT ER MAAR ÉÉN. Haar eigen
         regel luidt: "Indien er 3 of minder partijen op de wachtlijst staan,
         wordt het aangevraagde vermogen vanuit het risico op herleidbaarheid
         niet getoond." Die verklaart een leeg wachtrijveld bij 1, 2 of 3
         verzoeken. Zij verklaart NIET elk leeg wachtrijveld:

           GEMETEN OP 2026-11-30, voedingsgebieden_year_granularity.csv
           (1.701 rijen): bij afname 14 rijen met een leeg wachtrijveld en
           verzoeken > 0 — alle 14 met 2 verzoeken, dus binnen de regel. Bij
           invoeding 34 rijen: 20 met 1 verzoek, 10 met 2 en VIER MET 5. Die
           vier vallen buiten de regel van de bron.

         Op die vier de regel van de bron citeren zou een reden verzinnen. Dus:
         de waarde blijft ONDERDRUKT — er staat iemand in de rij en het
         vermogen staat er niet — maar de reden zegt eerlijk dat wij hem niet
         kennen. */
      const binnenDeRegel = verzoeken !== null && verzoeken <= 3;
      return Object.freeze({
        soort: WAARDESOORT.ONDERDRUKT, waarde: null, eenheid, niveau,
        waarom: waarom_leeg
          || (verzoeken === null || binnenDeRegel
            ? 'de bron houdt deze waarde achter: "Indien er 3 of minder partijen op de wachtlijst '
              + 'staan, wordt het aangevraagde vermogen vanuit het risico op herleidbaarheid niet '
              + 'getoond." Er IS dus een wachtrij; wij mogen het vermogen niet zien.'
            : `de bron publiceert hier geen wachtrijvermogen terwijl er ${verzoeken} unieke `
              + 'verzoeken in dezelfde rij staan. Haar eigen onderdrukkingsregel geldt bij 3 of '
              + 'minder partijen en verklaart dit geval dus NIET; waarom het vermogen hier ontbreekt, '
              + 'zegt de bron niet. Er IS een wachtrij; de omvang is onbekend en de reden ook.'),
      });
    }
    return Object.freeze({
      soort: WAARDESOORT.ONBEKEND, waarde: null, eenheid, niveau,
      waarom: waarom_leeg
        || 'de cel is leeg. De bron noemt daarvoor zelf een reden: "Deze kaart is een versimpeling '
           + 'van de complexere werkelijkheid, waardoor het helaas niet mogelijk is om alle data '
           + 'weer te geven."',
    });
  }

  if (n === 0) {
    return Object.freeze({
      soort: WAARDESOORT.GEMETEN_NUL, waarde: 0, eenheid, niveau,
      /* DE AFRONDING VAN DE BRON. Zonder dit voorbehoud leest een nul als een
         exacte nul, en dat is zij niet: "Getallen zijn in sommige gevallen
         afgerond op gehele MW, wanneer het totaal minder is dan 0,5 MW wordt
         het afgerond naar 0." */
      voorbehoud: eenheid === 'MW'
        ? 'een nul in megawatt kan een afronding zijn: de bron rondt een totaal van minder dan '
          + '0,5 MW af naar 0. Lees dit als "minder dan een halve megawatt", niet als "niets".'
        : null,
      waarom: null,
    });
  }

  return Object.freeze({
    soort: WAARDESOORT.GEMETEN, waarde: n, eenheid, niveau, waarom: null,
  });
}

/* ========================================================== DE HARDE GRENS */

/**
 * De vier uitspraken die dit model NOOIT mag dragen.
 *
 * Het zijn geen woorden maar sleutelpatronen, en `toetsGeenAansluituitspraak()`
 * weigert elk object waarin zo'n sleutel voorkomt — op elk niveau, ook diep in
 * een lijst. Zo is de grens een eigenschap van de datastructuur geworden en
 * geen alinea die iemand kan overslaan.
 */
export const VERBODEN_VELDEN = Object.freeze([
  Object.freeze({
    patroon: /aansluitwaarde|aansluitcapaciteit|aansluitvermogen/i,
    waarom: 'de aansluitwaarde staat in de transportovereenkomst van de klant en nergens in deze bron',
  }),
  Object.freeze({
    patroon: /gecontracteerd/i,
    waarom: 'gecontracteerd transportvermogen is een contractgegeven van de klant; de bron kent het niet',
  }),
  Object.freeze({
    patroon: /wachtrijpositie|positie_in_wachtrij|plaats_in_wachtrij/i,
    waarom: 'de bron geeft een AANTAL verzoeken en een VERMOGEN in de rij, nooit een positie. '
      + 'De bron zelf: "De getoonde wachtrij zegt niets over de daadwerkelijke periode die u moet '
      + 'wachten op capaciteit."',
  }),
  Object.freeze({
    patroon: /gegarandeerd|garantie_teruglevering|teruglevering_zeker/i,
    waarom: 'de bron garandeert niets: "U kunt hier geen rechten aan ontlenen."',
  }),
]);

/** Wat een gebiedsstatus uitdrukkelijk NIET zegt. Reist mee in elk resultaat. */
export const GELDT_NIET_VOOR = Object.freeze([
  'de aansluitwaarde of het gecontracteerde transportvermogen van een individuele aansluiting',
  'de positie van een aanvraag in de wachtrij of de wachttijd',
  'een garantie dat teruglevering of extra afname mogelijk is',
  'de vraag of ú op dit adres capaciteit krijgt — dat kan alleen uw netbeheerder op uw EAN zeggen',
]);

/**
 * Loopt een object na op verboden aansluituitspraken.
 *
 * @param {*} obj
 * @param {string} [pad] intern, voor de foutmelding
 * @returns {{ok: boolean, bevindingen: {pad: string, sleutel: string, waarom: string}[]}}
 */
export function toetsGeenAansluituitspraak(obj, pad = '') {
  const bevindingen = [];
  const loop = (x, p) => {
    if (x === null || typeof x !== 'object') return;
    if (Array.isArray(x)) {
      x.forEach((v, i) => loop(v, `${p}[${i}]`));
      return;
    }
    for (const [k, v] of Object.entries(x)) {
      for (const vb of VERBODEN_VELDEN) {
        if (vb.patroon.test(k)) {
          bevindingen.push({ pad: p ? `${p}.${k}` : k, sleutel: k, waarom: vb.waarom });
        }
      }
      loop(v, p ? `${p}.${k}` : k);
    }
  };
  loop(obj, pad);
  return { ok: bevindingen.length === 0, bevindingen };
}

/**
 * De vraag naar een individuele aansluiting. Geeft ALTIJD een weigering.
 *
 * Deze functie bestaat met opzet, net als `capaciteitskaart()` in bronnen.mjs
 * met opzet GEWEIGERD gaf: zo heeft de vraag een adres in de code, en is het
 * antwoord een nee met een reden in plaats van een ontbrekende functie waar
 * iemand later iets aan vastknoopt.
 */
export function aansluitvraag(wat = 'de transportcapaciteit van deze aansluiting') {
  return Object.freeze({
    status: STATUS.GEWEIGERD,
    waarde: null,
    herkomst: HERKOMST.VASTGESTELD_FEIT,
    bron: 'Capaciteitskaart elektriciteitsnet, Netbeheer Nederland',
    bron_url: 'https://capaciteitskaart.netbeheernederland.nl/',
    waarom:
      `De capaciteitskaart doet geen uitspraak over ${wat}. Zij publiceert gebiedsinformatie per `
      + 'voedingsgebied en per congestiegebied; een aansluiting komt er niet in voor. De bron zelf: '
      + '"Neem voor specifieke informatie over uw eigen situatie altijd contact op met uw netbeheerder."',
    wat_wel: 'een transportindicatie of een netcheck bij de netbeheerder, op het EAN-nummer van de aansluiting',
  });
}

/* ================================================ DE STATUS PER NETVLAK */

/**
 * Eén cel van de matrix: één netvlak, één richting.
 *
 * @param {object} opties
 * @param {string} opties.netvlak    sleutel uit NETVLAK
 * @param {string} opties.richting   sleutel uit RICHTING
 * @param {*}      opties.kleurcel   de ruwe kleurcode uit de CSV
 * @param {string} [opties.gebied_id]
 * @param {string} [opties.gebied_naam]
 * @param {string} [opties.gebiedssoort] sleutel uit NIVEAU
 * @param {string} [opties.beheerder]
 * @param {string|null} [opties.vernieuwd_op]
 */
export function netvlakstatus({
  netvlak, richting, kleurcel, gebied_id = null, gebied_naam = null,
  gebiedssoort = NIVEAU.VOEDINGSGEBIED, beheerder = null, vernieuwd_op = null,
}) {
  if (!NETVLAK[netvlak]) throw new Error(`'${netvlak}' is geen bekend netvlak`);
  if (!RICHTING[richting]) throw new Error(`'${richting}' is geen bekende richting`);
  return Object.freeze({
    netvlak,
    richting,
    status: kleurstatus(kleurcel),
    gebied_id,
    gebied_naam,
    gebiedssoort,
    beheerder,
    vernieuwd_op,
    /* DE REGEL DIE DE BRON ZELF GEEFT, per netvlak, en die een lezer anders
       zelf moet bedenken: deze kleur gaat over DIT netvlak en niet over het
       andere. "De informatie over de transportcapaciteit, de wachtrij en de
       netuitbreidingen betreft informatie over een enkel netvlak." */
    geldt_voor_netvlak_waarom: netvlak === NETVLAK.HOOGSPANNING_TENNET
      ? 'Deze kleur gaat over het hoogspanningsnet van TenneT. De regionale netbeheerder kan op '
        + 'hetzelfde adres een andere status hebben.'
      : 'Deze kleur gaat over het middenspanningsnet van de regionale netbeheerder. TenneT kan op '
        + 'hetzelfde adres een andere status hebben.',
  });
}

/**
 * De AFGELEIDE combinatie van twee netvlakken, volgens de regel die de bron
 * zelf publiceert.
 *
 * DE REGEL, LETTERLIJK UIT DE FAQ: "Als er in een gebied congestie is bij
 * TenneT, maar niet bij de netbeheerder, dan is er in het gebied nog steeds
 * sprake van congestie. In dit geval biedt het hogere netvlak van TenneT niet
 * voldoende ruimte om alle nieuwe aanvragen op het hoogspanningsnet en
 * onderliggende middenspanningsnetten te faciliteren."
 *
 * DIT IS EEN AFGELEIDE EN GEEN BRONWAARDE. De bron rekent op haar
 * overzichtspagina zelf een totaallaag uit; die laag zit NIET in de export.
 * Wij voegen dus niet samen wat de bron heeft samengevoegd — wij passen een
 * gepubliceerde regel toe en zeggen dat het een afleiding is. Een onbekend
 * netvlak maakt de uitkomst onzeker en nooit milder.
 */
export function strengsteNetvlak(cellen) {
  const lijst = (cellen || []).filter(Boolean);
  if (!lijst.length) {
    return Object.freeze({
      soort: WAARDESOORT.ONTBREKEND, herkomst: HERKOMST.AFGELEID, kleur: null, code: null,
      waarom: 'er is geen enkel netvlak meegegeven',
      netvlakken: [],
    });
  }
  const richtingen = new Set(lijst.map((c) => c.richting));
  if (richtingen.size > 1) {
    throw new Error(
      'afname en teruglevering mogen niet worden gecombineerd; geef per richting één set netvlakken',
    );
  }
  const bekend = lijst.filter((c) => c.status?.soort === WAARDESOORT.GEMETEN && ERNST[c.status.code] !== undefined);
  const onbekend = lijst.filter((c) => c.status?.soort !== WAARDESOORT.GEMETEN);

  if (!bekend.length) {
    return Object.freeze({
      soort: WAARDESOORT.ONBEKEND, herkomst: HERKOMST.AFGELEID, kleur: null, code: null,
      waarom: 'geen van de netvlakken draagt een kleurcode die de bron documenteert',
      netvlakken: Object.freeze(lijst.map((c) => c.netvlak)),
      onbekende_netvlakken: Object.freeze(onbekend.map((c) => c.netvlak)),
    });
  }

  const zwaarste = bekend.reduce((a, b) => (ERNST[b.status.code] > ERNST[a.status.code] ? b : a));
  return Object.freeze({
    /* GEMETEN, ook met een onbekend netvlak erbij: de kleur die hier uitkomt
       IS gemeten, bij één van de netvlakken. Wat niet volledig is, staat in
       `volledig` en in `onbekende_netvlakken`, en dat is een andere vraag dan
       of deze uitkomst een meting is. */
    soort: WAARDESOORT.GEMETEN,
    herkomst: HERKOMST.AFGELEID,
    kleur: zwaarste.status.kleur,
    code: zwaarste.status.code,
    bepalend_netvlak: zwaarste.netvlak,
    richting: zwaarste.richting,
    netvlakken: Object.freeze(lijst.map((c) => c.netvlak)),
    onbekende_netvlakken: Object.freeze(onbekend.map((c) => c.netvlak)),
    volledig: onbekend.length === 0,
    waarom:
      'Afgeleid uit de netvlakken afzonderlijk, met de regel die de bron publiceert: "Als er in een '
      + 'gebied congestie is bij TenneT, maar niet bij de netbeheerder, dan is er in het gebied nog '
      + 'steeds sprake van congestie." De strengste van de netvlakken bepaalt daarom de uitkomst.'
      + (onbekend.length
        ? ` LET OP: ${onbekend.length} van de ${lijst.length} netvlakken is onbekend, dus deze `
          + 'afleiding kan te mild zijn.'
        : ''),
    voorbehoud:
      'Dit is een afleiding van Vibe Energy en niet de overzichtslaag van de capaciteitskaart zelf; '
      + 'die laag zit niet in de brondata-export.',
  });
}

/* ------------------------------------------------------------- veroudering
   De bron publiceert per netbeheerder per datapunt wanneer zij voor het laatst
   is vernieuwd, en zegt er zelf bij dat de kaart "niet altijd volledig" wordt
   bijgewerkt. Deze functie maakt daar een getal van, zodat een module kan
   besluiten een status NIET af te drukken.

   `verouderdWaarom()` in netbeheerder-intelligence.mjs doet hetzelfde werk
   voor een transportvorm, en de aanroeper gebruikt die functie dan ook voor
   dat register. Zij past hier niet: daar hangt de veroudering aan een vorm met
   een `bron.opgehaald`, hier aan een NETBEHEERDER per DATAPUNT. De drempels
   komen wél uit dezelfde gedachte en staan expliciet in bron.mjs. */
export function verouderdheid(vernieuwd_op, { nu = new Date().toISOString().slice(0, 10), max_dagen = 122 } = {}) {
  if (!vernieuwd_op) {
    return Object.freeze({
      soort: WAARDESOORT.ONBEKEND,
      dagen: null,
      verouderd: null,
      waarom:
        'de bron publiceert voor deze netbeheerder geen vernieuwingsdatum. Dat is niet hetzelfde '
        + 'als vers: de pagina /info/laatst-vernieuwd/ noemt alleen Enexis, Liander, Stedin en TenneT.',
    });
  }
  const a = Date.parse(`${vernieuwd_op}T00:00:00Z`);
  const b = Date.parse(`${nu}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) {
    return Object.freeze({
      soort: WAARDESOORT.ONBEKEND, dagen: null, verouderd: null,
      waarom: `'${vernieuwd_op}' of '${nu}' is geen datum in de vorm JJJJ-MM-DD`,
    });
  }
  const dagen = Math.round((b - a) / 86400000);
  return Object.freeze({
    soort: WAARDESOORT.GEMETEN,
    dagen,
    verouderd: dagen > max_dagen,
    waarom: dagen > max_dagen
      ? `de netbeheerder heeft deze gegevens ${dagen} dagen niet vernieuwd, en de bron belooft `
        + `minimaal één keer per kwartaal (grens ${max_dagen} dagen)`
      : null,
  });
}
