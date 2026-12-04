/* ============================================================================
   NETBEHEERDER INTELLIGENCE — TRANSPORTVORMEN EN FLEXIBILITEITSPROGRAMMA'S
   ----------------------------------------------------------------------------
   Deze laag beantwoordt één vraag: WELKE transportvorm of flexibiliteitsregeling
   geldt aantoonbaar op dít adres, en wat moet de klant daarvoor aanleveren.

   DRIE REGELS DIE HIER IN DE CODE STAAN EN NIET IN EEN AFSPRAAK:

     1. EEN LANDELIJKE REGELING IS GEEN LOKALE BESCHIKBAARHEID.
        GOPACS werkt in heel Nederland en congestiemanagement is een wettelijke
        taak van elke netbeheerder. Daaruit volgt NIET dat er op dit adres iets
        te halen is. `transportvormenVoor()` geeft daarom twee gescheiden
        lijsten terug — `lokaal` en `landelijk` — en elke vorm draagt bovendien
        zijn eigen `landelijk`-veld mee, zodat een renderer die de lijsten
        samenvoegt nog steeds het verschil kan laten zien.

     2. "DE NETBEHEERDER BIEDT HET AAN" IS NIET "HET GELDT HIER".
        Blokstroom bij Liander bestaat, maar in de eerste fase alleen in
        Friesland en de Noordoostpolder. Blokstroom bij Stedin bestaat, maar in
        Utrecht met een ander tijdsvenster dan in Zeeland. Bij Enexis en
        Westland Infra hangt het antwoord aan het transformatorstation, en die
        koppeling hebben wij niet. Daarom drie emmers in plaats van één:
        `lokaal` (aantoonbaar van toepassing), `mogelijk` (de netbeheerder biedt
        het aan, maar de beslissende voorwaarde staat niet in het register) en
        `uitgesloten` (het gebied of de status sluit het aantoonbaar uit).
        Een rapport dat `mogelijk` als `lokaal` presenteert, belooft capaciteit
        die niemand heeft toegezegd.

     3. ONBEKEND IS GEEN NIET_BESCHIKBAAR.
        Coteq heeft geen productpagina; de enige gemeten uitspraak is een
        nieuwsbericht uit april 2025. Daaruit volgt niet dat Coteq Blokstroom
        niet aanbiedt — alleen dat wij het niet weten. `isVerouderd()` maakt dat
        zichtbaar in plaats van het te verbergen.

   DE GEMEENTE-NAAR-NETBEHEERDER AFLEIDING STAAT HIER NIET.
   Die bestaat al: `netbeheerder()` in bronnen.mjs leest
   `data/bewijs/netbeheerders.json` en draagt de zekerheidsklasse (EENDUIDIG,
   OVERWEGEND, VERDEELD) en het voorbehoud mee. Deze module leunt daarop en
   vervangt hem niet. Bij VERDEELD mag geen enkele netbeheerder als DE
   netbeheerder van die gemeente worden genoemd — en dus ook geen transportvorm
   als "de vorm die hier geldt". `netbeheerderVoor()` geeft dat door in
   `mag_als_de_netbeheerder_worden_genoemd`.
   ========================================================================== */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { netbeheerder as netbeheerderAdapter, STATUS } from './bronnen.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..');
export const VORMENPAD = join(WORTEL, 'data', 'netbeheerders', 'transportvormen.json');
export const BEWIJSPAD = join(WORTEL, 'data', 'bewijs', 'netbeheerders.json');
export const GEMEENTENPAD = join(WORTEL, 'data', 'geo', 'gemeenten.json');

/** De zeven statussen die een transportvorm kan hebben. */
export const VORMSTATUS = Object.freeze({
  BESCHIKBAAR: 'BESCHIKBAAR',
  VOORWAARDELIJK: 'VOORWAARDELIJK',
  PILOT: 'PILOT',
  AANGEKONDIGD: 'AANGEKONDIGD',
  NIET_BESCHIKBAAR: 'NIET_BESCHIKBAAR',
  BEEINDIGD: 'BEEINDIGD',
  ONBEKEND: 'ONBEKEND',
});

/* Statussen die suggereren dat een klant hier vandaag iets mee kan. Alleen
   deze twee mogen een vorm in de lijst `lokaal` of `mogelijk` brengen zonder
   dat er een waarschuwing bij hoort — en alleen deze twee eisen gemeten
   voorwaarden. Zie `toetsRegister()`, bevinding V3. */
const STATUS_SUGGEREERT_BESCHIKBAARHEID = new Set([
  VORMSTATUS.BESCHIKBAAR, VORMSTATUS.VOORWAARDELIJK,
]);

/** De soorten geografische beperking die het register kent. */
export const GEOSOORT = Object.freeze({
  LANDELIJK: 'LANDELIJK',
  VERZORGINGSGEBIED: 'VERZORGINGSGEBIED',
  PROVINCIES: 'PROVINCIES',
  PROVINCIES_EN_GEMEENTEN: 'PROVINCIES_EN_GEMEENTEN',
  GEMEENTEN: 'GEMEENTEN',
  PER_STATION: 'PER_STATION',
  PILOTDEELNEMERS: 'PILOTDEELNEMERS',
  ALLEEN_CONGESTIEGEBIED: 'ALLEEN_CONGESTIEGEBIED',
  GEEN: 'GEEN',
  ONBEKEND: 'ONBEKEND',
});

/** Waarom een vorm wel, misschien of niet op dit adres geldt. */
export const GELDIGHEID = Object.freeze({
  AANTOONBAAR: 'AANTOONBAAR',
  NIET_TE_BEPALEN: 'NIET_TE_BEPALEN',
  UITGESLOTEN: 'UITGESLOTEN',
});

/* De sleutel van de landelijke netbeheerder. Hij komt met opzet NIET voor in
   data/bewijs/netbeheerders.json: dat register bevat uitsluitend regionale
   elektriciteitsnetbeheerders, en TenneT hoort nooit als "de netbeheerder van
   deze gemeente" in een rapport. Zie `toetsRegister()`, bevinding N1. */
export const LANDELIJKE_NETBEHEERDER = 'tennet';

/* Hoe oud een meting mag zijn voordat zij als verouderd geldt. 180 dagen is een
   KEUZE van ons, geen gemeten feit — netbeheerders publiceren geen
   actualiteitsbelofte. De drempel staat hier zodat zij te overschrijven is en
   niet in drie modules anders staat. */
export const MAX_OPHAALDAGEN = 180;

/* Hoe oud de datum op de BRON zelf mag zijn. Dit is een andere vraag dan de
   vorige: een nieuwsbericht van Coteq van 1 april 2025 dat wij vandaag ophalen,
   is vers gemeten en toch oude informatie. Zonder deze tweede drempel zou het
   register zo'n bericht als actueel presenteren. */
export const MAX_BRONDAGEN = 365;

const DATUMVORM = /^\d{4}-\d{2}-\d{2}$/;

/* --------------------------------------------------------------- het register */

const kas = new Map();

function lees(pad) {
  if (kas.has(pad)) return kas.get(pad);
  let ruw;
  try {
    ruw = readFileSync(pad, 'utf8');
  } catch (e) {
    throw new Error(`${pad} is niet te lezen: ${e.message}`);
  }
  let json;
  try {
    json = JSON.parse(ruw);
  } catch (e) {
    throw new Error(`${pad} is geen geldige JSON: ${e.message}`);
  }
  kas.set(pad, json);
  return json;
}

/** Alleen voor tests: leegt de leescache. */
export function _wisCache() {
  kas.clear();
}

/** Het transportvormenregister. */
export function laadRegister(pad = VORMENPAD) {
  return lees(pad);
}

/** Het bestaande bewijsregister met de gemeente-naar-netbeheerder afleiding. */
export function laadBewijsregister(pad = BEWIJSPAD) {
  return lees(pad);
}

/** De gemeentelijst, nodig om een gemeentecode naar een provincie te brengen. */
export function laadGemeenten(pad = GEMEENTENPAD) {
  const g = lees(pad);
  return g.gemeenten || g;
}

/** Een gemeentecode in de vorm die de registers gebruiken: vier tekens. */
export function normaliseerGemeentecode(code) {
  if (code === null || code === undefined || code === '') return null;
  return String(code).trim().padStart(4, '0');
}

/** De netbeheerder uit het register, op sleutel. */
export function netbeheerderUitRegister(sleutel, register = laadRegister()) {
  return (register.netbeheerders || []).find((n) => n.sleutel === sleutel) || null;
}

/**
 * Van het label in data/bewijs/netbeheerders.json naar de sleutel in dit
 * register. De labels daar zijn 'Liander', 'Westland Infra', 'Coteq' — niet
 * onze sleutels. Zonder deze brug zou `transportvormenVoor()` op elk adres
 * leeg teruggeven, en dat zou lezen als "hier bestaat geen enkele vorm".
 */
export function sleutelVoorLabel(label, register = laadRegister()) {
  if (!label) return null;
  const l = String(label).trim().toLowerCase();
  const n = (register.netbeheerders || []).find(
    (x) => x.register_label && String(x.register_label).toLowerCase() === l,
  );
  return n ? n.sleutel : null;
}

/* ------------------------------------------------------- 1 · welke netbeheerder
   Leunt op `netbeheerder()` in bronnen.mjs. Die geeft het omhulsel met status,
   herkomst, bron en voorbehoud; wij voegen er alleen de sleutels aan toe die
   dit register nodig heeft, plus het antwoord op de vraag of één netbeheerder
   als DE netbeheerder van deze gemeente genoemd mag worden. */

/**
 * @param {string|number} gemeentecode
 * @param {{register?: object, bewijs?: object}} [opties]
 */
export function netbeheerderVoor(gemeentecode, opties = {}) {
  const register = opties.register || laadRegister();
  const bewijs = opties.bewijs || laadBewijsregister();
  const code = normaliseerGemeentecode(gemeentecode);

  const omhulsel = netbeheerderAdapter(code, bewijs);
  if (omhulsel.status !== STATUS.GEMETEN) {
    return {
      ...omhulsel,
      gemeentecode: code,
      sleutel: null,
      sleutels: [],
      mag_als_de_netbeheerder_worden_genoemd: false,
    };
  }

  const w = omhulsel.waarde;
  const verdeling = Array.isArray(w.verdeling) ? w.verdeling : [];
  /* Elke netbeheerder die dit gebied RAAKT, niet alleen de grootste. Een
     rapport dat alleen de grootste noemt, noemt op een rand de verkeerde. */
  const sleutels = [];
  for (const v of verdeling) {
    const s = sleutelVoorLabel(v.label, register);
    if (s && !sleutels.includes(s)) sleutels.push(s);
  }
  const hoofd = sleutelVoorLabel(w.netbeheerder, register);
  if (hoofd && !sleutels.includes(hoofd)) sleutels.unshift(hoofd);

  /* VERDEELD betekent: geen enkele netbeheerder dekt het gebied overtuigend.
     Dan mag er geen 'uw netbeheerder is X' in het rapport, en dus ook geen
     'bij uw netbeheerder kunt u Y aanvragen'. */
  const verdeeld = w.zekerheid === 'VERDEELD';

  return {
    ...omhulsel,
    gemeentecode: code,
    sleutel: verdeeld ? null : hoofd,
    sleutels,
    zekerheid: w.zekerheid || null,
    mag_als_de_netbeheerder_worden_genoemd: Boolean(hoofd) && !verdeeld,
    waarom_niet_genoemd: verdeeld
      ? 'De gemeente wordt door meer dan één netbeheerder bediend en geen daarvan heeft een '
        + 'overtuigend aandeel (zekerheid VERDEELD). Noem er geen één als DE netbeheerder.'
      : null,
  };
}

/** De provincienaam bij een gemeentecode, uit de bestaande gemeentelijst. */
export function provincieVoor(gemeentecode, gemeenten = laadGemeenten()) {
  const code = normaliseerGemeentecode(gemeentecode);
  if (!code) return null;
  const g = (gemeenten || []).find((x) => x.gemeentecode === code);
  return g ? (g.provincie || g.provincienaam || null) : null;
}

/* Provincienamen zijn niet uniform geschreven. Het register van de netbeheerder
   zegt 'Friesland'; data/geo/provincies.json kent de provincie als 'Fryslân'
   met 'Friesland' als alias. Een letterlijke vergelijking zou de Friese
   gemeenten uit de Blokstroom-lijst van Liander laten vallen — precies de
   gemeenten waar het product volgens Liander wél geldt. */
const PROVINCIE_ALIAS = new Map([
  ['friesland', 'fryslan'],
  ['fryslân', 'fryslan'],
  ['fryslan', 'fryslan'],
]);

function provincieSleutel(naam) {
  if (!naam) return null;
  const n = String(naam).trim().toLowerCase();
  return PROVINCIE_ALIAS.get(n) || n;
}

/* ------------------------------------------------- 2 · geldt het hier wel? */

/**
 * Bepaalt of een vorm op deze gemeentecode aantoonbaar geldt.
 *
 * Geeft altijd een reden terug, ook bij AANTOONBAAR. Een module die later een
 * regel in het rapport zet, kan die reden letterlijk overnemen; dan staat in
 * het document waarom iets er staat.
 */
/* ============================================================================
   DE GEMETEN GEBIEDSSTAND TEGEN EEN CONGESTIEGEBIEDVORM — G-d3bade66, §17
   ----------------------------------------------------------------------------
   HET GAT. `geldtHier()` selecteerde op gemeentecode en geografische
   beschikbaarheid, en niet op de GEMETEN stand per netvlak en richting.
   Vijftien van de negenendertig vormen in het register — de grootste van de
   negen geosoorten — konden daardoor nooit iets anders worden dan "wij kunnen
   het niet bepalen", en een rapportage kon congestiemanagement aanbieden
   zonder dat de gemeten beperking in die richting de selectie raakte.

   DE VORIGE RONDE DEED DE HALVE STAP EN ZEI DAT ZELF.
   `congestiegebiedBlok()` in `module-infrastructuur.mjs` zet de gemeten stand
   NAAST die vijftien vormen en herclassificeert met opzet niets; zijn kop
   schrijft: "DE DATALAAG ZELF IS NIET AANGERAAKT … de zin daar corrigeren is
   een aparte stap." Dit is die stap.

   VIER UITKOMSTEN, EN ZIJ ZIJN NIET UITWISSELBAAR:

     geen stand meegegeven   NIET_TE_BEPALEN — geen stand is geen ruimte EN
                             geen beperking
     MEERDUIDIG              NIET_TE_BEPALEN — §16 verbiedt één gemeentelijke
                             congestiestatus wanneer delen van de gemeente
                             verschillen
     beide richtingen null   NIET_TE_BEPALEN — GRIJS betekent dat de bron er
                             niets over zegt. `beperkt_afname === null` is
                             falsy; zou de code `!beperkt` lezen, dan wordt een
                             ONGEMETEN gebied stil een gebied zonder congestie
     gemeten, met of zonder  AANTOONBAAR of UITGESLOTEN, met de RICHTING erbij
     beperking

   TWEE GRENZEN DIE HIER HARD ZIJN:
     §11  De uitkomst gaat over het GEBIED en nooit over deze aansluiting. Het
          voorbehoud staat in de reden zelf, want de reden is wat een module
          letterlijk in het document zet.
     §13  De twee richtingen blijven apart. "congestie: ja" verliest welk
          gesprek met de netbeheerder het is, en dat is commercieel het hele
          verschil.
   ========================================================================== */
function congestiegebiedUitspraak(congestie) {
  if (!congestie) {
    return {
      geldigheid: GELDIGHEID.NIET_TE_BEPALEN,
      waarom: 'Deze vorm geldt alleen binnen een congestiegebied. Er is voor dit gebied geen '
        + 'capaciteitsstand meegegeven; welk gebied bij dit adres hoort, bepaalt of de vorm hier '
        + 'geldt.',
    };
  }

  if (congestie.vorm === 'MEERDUIDIG') {
    const n = Number.isFinite(congestie.gebieden) ? congestie.gebieden : null;
    return {
      geldigheid: GELDIGHEID.NIET_TE_BEPALEN,
      waarom: 'Deze vorm geldt alleen binnen een congestiegebied, en deze gemeente valt onder '
        + `meerdere congestiegebieden${n === null ? '' : ` (${n})`}. Welk gebied bij dit adres hoort, `
        + 'is met een gemeentecode niet te bepalen; daarvoor is een postcode nodig. Wij noemen hier '
        + 'geen gemeentelijke stand: delen van deze gemeente hebben verschillende standen.',
    };
  }

  const a = congestie.beperkt_afname;
  const t = congestie.beperkt_teruglevering;
  /* EXPLICIET OP `true` EN OP `false`, en niet op waarheidswaarde. `null` is
     een derde geval en hoort zijn eigen antwoord te krijgen. */
  if (a !== true && a !== false && t !== true && t !== false) {
    return {
      geldigheid: GELDIGHEID.NIET_TE_BEPALEN,
      waarom: 'Deze vorm geldt alleen binnen een congestiegebied. De capaciteitskaart zegt over dit '
        + 'gebied niets: de stand is in geen van beide richtingen gemeten. Dat is iets anders dan '
        + 'geen beperking.',
    };
  }

  const knelt = [];
  if (a === true) knelt.push('afname');
  if (t === true) knelt.push('teruglevering');

  const waar = congestie.gebied ? ` (${congestie.gebied})` : '';
  const op = congestie.vernieuwd_op ? `, stand vernieuwd op ${congestie.vernieuwd_op}` : '';

  if (!knelt.length) {
    return {
      geldigheid: GELDIGHEID.UITGESLOTEN,
      waarom: `Deze vorm geldt alleen binnen een congestiegebied. Voor het gebied van deze `
        + `gemeente${waar} is gemeten dat er in geen van beide richtingen een beperking geldt${op}; `
        + 'deze vorm is hier dus niet aan de orde.',
    };
  }

  return {
    geldigheid: GELDIGHEID.AANTOONBAAR,
    waarom: `Deze vorm geldt binnen een congestiegebied, en voor het gebied van deze gemeente${waar} `
      + `is gemeten dat de ${knelt.join(' en de ')} knelt${op}. Dat is een uitspraak over het GEBIED `
      + 'en niet over een afzonderlijke aansluiting: wat op dit adres kan, blijkt uit een '
      + 'transportverzoek bij de netbeheerder.',
  };
}

/**
 * @param {object} vorm
 * @param {object} [opties]
 * @param {string} [opties.gemeentecode]
 * @param {object} [opties.gemeenten]
 * @param {object} [opties.congestie]  de uitkomst van
 *   `machineleesbareStand()` uit `capaciteit/index.mjs`, of `null`. Zonder deze
 *   stand blijft een congestiegebiedvorm NIET_TE_BEPALEN — zie
 *   `congestiegebiedUitspraak()`.
 */
export function geldtHier(vorm, { gemeentecode, gemeenten, congestie = null } = {}) {
  const geo = vorm.geografische_beschikbaarheid || { soort: GEOSOORT.ONBEKEND };
  const code = normaliseerGemeentecode(gemeentecode);

  if (vorm.status === VORMSTATUS.NIET_BESCHIKBAAR || vorm.status === VORMSTATUS.BEEINDIGD) {
    return {
      geldigheid: GELDIGHEID.UITGESLOTEN,
      waarom: `De netbeheerder zegt zelf dat dit niet kan: status ${vorm.status}.`,
    };
  }
  if (vorm.status === VORMSTATUS.ONBEKEND) {
    return {
      geldigheid: GELDIGHEID.NIET_TE_BEPALEN,
      waarom: vorm.status_reden || 'Status ONBEKEND: niet gemeten.',
    };
  }

  switch (geo.soort) {
    case GEOSOORT.GEEN:
      return {
        geldigheid: GELDIGHEID.UITGESLOTEN,
        waarom: geo.toelichting || 'Geen gebied waar deze vorm geldt.',
      };

    case GEOSOORT.VERZORGINGSGEBIED:
      /* De netbeheerder zelf noemt geen beperking binnen zijn gebied. Dat de
         gemeente bij deze netbeheerder hoort, is al vastgesteld door de
         afleiding in bronnen.mjs — dus is dit aantoonbaar. */
      return {
        geldigheid: GELDIGHEID.AANTOONBAAR,
        waarom: 'De netbeheerder noemt geen gebiedsbeperking binnen zijn verzorgingsgebied, '
          + 'en deze gemeente valt volgens het netbeheerderregister in dat gebied.',
      };

    case GEOSOORT.PROVINCIES:
    case GEOSOORT.PROVINCIES_EN_GEMEENTEN:
    case GEOSOORT.GEMEENTEN: {
      if (!code) {
        return {
          geldigheid: GELDIGHEID.NIET_TE_BEPALEN,
          waarom: 'Zonder gemeentecode is een gebiedsbeperking niet te toetsen.',
        };
      }
      const gemeentenLijst = Array.isArray(geo.gemeenten) ? geo.gemeenten.map(normaliseerGemeentecode) : [];
      if (gemeentenLijst.includes(code)) {
        return {
          geldigheid: GELDIGHEID.AANTOONBAAR,
          waarom: `De netbeheerder noemt deze gemeente (${code}) expliciet.`,
        };
      }
      const provincies = Array.isArray(geo.provincies) ? geo.provincies : [];
      if (provincies.length) {
        const hier = provincieSleutel(provincieVoor(code, gemeenten));
        const toegestaan = provincies.map(provincieSleutel);
        if (hier && toegestaan.includes(hier)) {
          return {
            geldigheid: GELDIGHEID.AANTOONBAAR,
            waarom: `De netbeheerder noemt de provincie ${provincieVoor(code, gemeenten)}.`,
          };
        }
      }
      return {
        geldigheid: GELDIGHEID.UITGESLOTEN,
        waarom: 'Deze gemeente staat niet in het gebied dat de netbeheerder voor deze vorm noemt: '
          + (geo.toelichting || `provincies ${provincies.join(', ') || 'geen'}; gemeenten ${gemeentenLijst.join(', ') || 'geen'}`),
      };
    }

    case GEOSOORT.PER_STATION:
      return {
        geldigheid: GELDIGHEID.NIET_TE_BEPALEN,
        waarom: 'De netbeheerder beslist dit per transformatorstation. Welk station bij dit adres '
          + 'hoort, staat niet in dit register en is niet uit een gemeentecode af te leiden.',
      };

    case GEOSOORT.ALLEEN_CONGESTIEGEBIED:
      /* HIER STOND EEN REDEN DIE ONWAAR WAS GEWORDEN, en zij is weg.
         `geldtHier()` gaf als grond dat "de capaciteitskaart voor een
         commercieel rapport niet is vrijgegeven". Gemeten in deze
         repository: `capaciteit/bron.mjs` zet GEBRUIKSVORM.KLANTRAPPORT op
         TOESTEMMING.TOEGESTAAN en `bronnen.mjs` legt de vrijgave vast. Die
         zin stond in 96 bestanden onder uitvoer/ en werd in de vorige ronde
         uit het KLANTDOCUMENT gefilterd; hier wordt hij bij de wortel
         weggehaald, waar hij hoort. Wat er in plaats van komt, is het
         antwoord dat de gemeten gebiedsstand wél geeft. */
      return congestiegebiedUitspraak(congestie);

    case GEOSOORT.PILOTDEELNEMERS:
      return {
        geldigheid: GELDIGHEID.NIET_TE_BEPALEN,
        waarom: 'Alleen de deelnemers aan de pilot; welke dat zijn, is niet gepubliceerd.',
      };

    case GEOSOORT.LANDELIJK:
      return {
        geldigheid: GELDIGHEID.AANTOONBAAR,
        waarom: 'Landelijke regeling. LET OP: landelijk is geen lokale beschikbaarheid.',
      };

    default:
      return {
        geldigheid: GELDIGHEID.NIET_TE_BEPALEN,
        waarom: geo.toelichting || 'De geografische beschikbaarheid is niet gemeten.',
      };
  }
}

/* -------------------------------------------------------- 3 · is het nog waar? */

function vandaag() {
  return new Date().toISOString().slice(0, 10);
}

function dagenTussen(vanaf, tot) {
  const a = Date.parse(`${vanaf}T00:00:00Z`);
  const b = Date.parse(`${tot}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}

/**
 * Waarom een vorm verouderd is, met alle redenen afzonderlijk.
 *
 * Drie oorzaken, en zij zijn niet hetzelfde:
 *   VERSTREKEN_GELDIGHEID  de bron noemde zelf een einddatum en die is voorbij
 *   OUDE_METING            wij hebben de pagina te lang niet opgehaald
 *   OUDE_BRON              de pagina draagt zelf een datum die te oud is
 *   DATUMVORM              er staat iets in het veld dat geen ISO-datum is
 */
export function verouderdWaarom(vorm, { nu = vandaag(), maxOphaaldagen = MAX_OPHAALDAGEN, maxBrondagen = MAX_BRONDAGEN } = {}) {
  const redenen = [];
  if (!vorm || typeof vorm !== 'object') {
    return [{ code: 'DATUMVORM', waarom: 'geen vorm meegegeven' }];
  }

  const tot = vorm.geldig_tot;
  if (tot) {
    if (!DATUMVORM.test(tot)) {
      redenen.push({ code: 'DATUMVORM', waarom: `geldig_tot '${tot}' is geen datum in de vorm JJJJ-MM-DD` });
    } else if (tot < nu) {
      redenen.push({ code: 'VERSTREKEN_GELDIGHEID', waarom: `geldig_tot ${tot} is op ${nu} verstreken` });
    }
  }

  const bron = vorm.bron || {};
  const opgehaald = bron.opgehaald;
  if (!opgehaald) {
    redenen.push({ code: 'OUDE_METING', waarom: 'de bron draagt geen ophaaldatum' });
  } else if (!DATUMVORM.test(opgehaald)) {
    redenen.push({ code: 'DATUMVORM', waarom: `opgehaald '${opgehaald}' is geen datum in de vorm JJJJ-MM-DD` });
  } else {
    const d = dagenTussen(opgehaald, nu);
    if (d !== null && d > maxOphaaldagen) {
      redenen.push({ code: 'OUDE_METING', waarom: `de bron is ${d} dagen niet opnieuw opgehaald (grens ${maxOphaaldagen})` });
    }
  }

  const datumBron = bron.datum_bron;
  if (datumBron && DATUMVORM.test(datumBron)) {
    const d = dagenTussen(datumBron, nu);
    if (d !== null && d > maxBrondagen) {
      redenen.push({ code: 'OUDE_BRON', waarom: `de bron draagt zelf de datum ${datumBron}, ${d} dagen oud (grens ${maxBrondagen})` });
    }
  }

  return redenen;
}

/**
 * Is deze vorm verouderd? Op grond van `geldig_tot` of de ophaaldatum.
 * @returns {boolean}
 */
export function isVerouderd(vorm, opties = {}) {
  return verouderdWaarom(vorm, opties).length > 0;
}

/* ------------------------------------------- 4 · wat moet de klant aanleveren */

function normaliseerGegeven(s) {
  return String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Welke gegevens moet de klant nog aanleveren voordat deze vorm te beoordelen is?
 *
 * `aangeleverd` is een lijst teksten uit `benodigde_gegevens` die al binnen
 * zijn. Er wordt NIET geraden: een gegeven telt alleen als aangeleverd wanneer
 * de tekst overeenkomt. Dat is streng, en met opzet — een halve match zou een
 * ontbrekend gegeven als binnen laten lezen.
 *
 * @param {object} vorm
 * @param {{aangeleverd?: string[]}} [opties]
 */
export function gegevensNogAanTeLeveren(vorm, { aangeleverd = [] } = {}) {
  const nodig = Array.isArray(vorm?.benodigde_gegevens) ? vorm.benodigde_gegevens : [];
  const binnen = new Set((aangeleverd || []).map(normaliseerGegeven));
  const ontbrekend = nodig.filter((g) => !binnen.has(normaliseerGegeven(g)));
  return {
    sleutel: vorm?.sleutel ?? null,
    naam: vorm?.naam ?? null,
    nodig,
    ontbrekend,
    aantal_ontbrekend: ontbrekend.length,
    volledig: ontbrekend.length === 0,
    /* Een vorm zonder benodigde gegevens is niet "compleet": het betekent dat
       wij niet hebben gemeten wat er nodig is. Dat verschil moet mee, anders
       leest een leeg lijstje als "u hoeft niets aan te leveren". */
    niets_gemeten: nodig.length === 0,
    waarom_niets_gemeten: nodig.length === 0
      ? (vorm?.status_reden || 'Er zijn voor deze vorm geen benodigde gegevens gemeten.')
      : null,
  };
}

/** Hetzelfde, maar op sleutel in plaats van op het vormobject. */
export function gegevensNogAanTeLeverenVoor(sleutel, opties = {}) {
  const register = opties.register || laadRegister();
  const vorm = (register.transportvormen || []).find((v) => v.sleutel === sleutel);
  if (!vorm) throw new Error(`geen transportvorm met sleutel '${sleutel}' in het register`);
  return gegevensNogAanTeLeveren(vorm, opties);
}

/* --------------------------------------------- 5 · de vormen voor één adres */

/* De regel die bij een landelijke vorm ALTIJD meereist, ongeacht haar status.
   Hier stond die regel eerst alleen in de LANDELIJK-tak van `geldtHier()`, en
   daardoor viel hij weg bij een landelijke vorm met status ONBEKEND — precies
   de vorm waarbij een lezer het hardst zou aannemen dat er lokaal iets te
   halen is. */
export const LANDELIJK_VOORBEHOUD =
  'Dit is een landelijke regeling. Landelijk is GEEN lokale beschikbaarheid: hieruit volgt niet '
  + 'dat er op dit adres transportcapaciteit of een vergoeding te krijgen is.';

function verrijk(vorm, uitspraak, nu) {
  const redenen = verouderdWaarom(vorm, { nu });
  const landelijk = vorm.landelijk === true;
  const waarom = landelijk
    ? `${LANDELIJK_VOORBEHOUD} ${uitspraak.waarom}`
    : uitspraak.waarom;
  return {
    ...vorm,
    /* EXPLICIET, op elke vorm, ook als de aanroeper de lijsten samenvoegt. */
    landelijk,
    geldt_hier: uitspraak.geldigheid,
    geldt_hier_waarom: waarom,
    verouderd: redenen.length > 0,
    verouderd_redenen: redenen,
  };
}

/**
 * De transportvormen voor één netbeheerder, en als er een gemeentecode bij is
 * ook getoetst op het gebied.
 *
 * @param {string} netbeheerdersleutel
 * @param {{gemeentecode?: string|number, nu?: string, register?: object, gemeenten?: object[]}} [opties]
 * @returns {{
 *   netbeheerder: object|null,
 *   lokaal: object[],      aantoonbaar van toepassing op dit adres
 *   mogelijk: object[],    aangeboden, maar de beslissende voorwaarde is niet gemeten
 *   uitgesloten: object[], gebied of status sluit het aantoonbaar uit
 *   landelijk: object[],   landelijke regelingen — NOOIT lokale beschikbaarheid
 *   waarschuwingen: string[]
 * }}
 */
export function transportvormenVoor(netbeheerdersleutel, opties = {}) {
  const register = opties.register || laadRegister();
  const gemeenten = opties.gemeenten || laadGemeenten();
  const nu = opties.nu || vandaag();
  const code = normaliseerGemeentecode(opties.gemeentecode);
  /* DE GEMETEN GEBIEDSSTAND, als de aanroeper hem heeft — G-d3bade66. Zonder
     stand blijft elke congestiegebiedvorm NIET_TE_BEPALEN; dat is precies de
     toestand van vóór deze reparatie en dus een veilige terugval. */
  const congestie = opties.congestie || null;

  const nb = netbeheerderUitRegister(netbeheerdersleutel, register);
  const alle = register.transportvormen || [];
  const waarschuwingen = [];

  if (!netbeheerdersleutel) {
    waarschuwingen.push(
      'Zonder netbeheerdersleutel is er geen lokale lijst. Er staan alleen landelijke regelingen in '
      + 'het antwoord, en die mogen niet als beschikbaarheid op dit adres worden gepresenteerd.',
    );
  } else if (!nb) {
    waarschuwingen.push(
      `De netbeheerdersleutel '${netbeheerdersleutel}' staat niet in het transportvormenregister. `
      + 'Er is dus niets over gemeten; dat is geen leeg aanbod.',
    );
  }

  /* DE LANDELIJKE LIJST IS ALTIJD EEN EIGEN LIJST, en bevat alleen vormen met
     landelijk === true. Hier zat de hele opdracht in: een landelijke regeling
     mag nooit in `lokaal` terechtkomen. */
  const landelijk = alle
    .filter((v) => v.landelijk === true)
    .map((v) => verrijk(v, geldtHier(v, { gemeentecode: code, gemeenten, congestie }), nu));

  const lokaal = [];
  const mogelijk = [];
  const uitgesloten = [];

  if (netbeheerdersleutel) {
    for (const vorm of alle) {
      if (vorm.landelijk === true) continue;
      const bij = Array.isArray(vorm.netbeheerders) ? vorm.netbeheerders : [];
      if (!bij.includes(netbeheerdersleutel)) continue;

      const uitspraak = code
        ? geldtHier(vorm, { gemeentecode: code, gemeenten, congestie })
        : { geldigheid: GELDIGHEID.NIET_TE_BEPALEN, waarom: 'Geen gemeentecode meegegeven; het gebied is niet getoetst.' };
      const verrijkt = verrijk(vorm, uitspraak, nu);

      if (uitspraak.geldigheid === GELDIGHEID.UITGESLOTEN) uitgesloten.push(verrijkt);
      else if (uitspraak.geldigheid === GELDIGHEID.AANTOONBAAR) lokaal.push(verrijkt);
      else mogelijk.push(verrijkt);
    }
  }

  if (lokaal.some((v) => v.verouderd) || mogelijk.some((v) => v.verouderd)) {
    waarschuwingen.push(
      'Eén of meer vormen zijn verouderd (verstreken geldigheid, oude meting of een oude '
      + 'brondatum). Meet opnieuw voordat dit in een klantdocument komt.',
    );
  }

  return {
    netbeheerder: nb,
    gemeentecode: code,
    lokaal,
    mogelijk,
    uitgesloten,
    landelijk,
    waarschuwingen,
  };
}

/**
 * Hetzelfde, maar vanaf een gemeentecode: eerst de bestaande afleiding, dan de
 * vormen. Bij zekerheid VERDEELD komt er GEEN lokale lijst uit — er is dan geen
 * netbeheerder die als DE netbeheerder genoemd mag worden.
 */
export function transportvormenVoorGemeente(gemeentecode, opties = {}) {
  const nbVoor = netbeheerderVoor(gemeentecode, opties);
  if (!nbVoor.sleutel) {
    const leeg = transportvormenVoor(null, { ...opties, gemeentecode });
    return {
      ...leeg,
      afleiding: nbVoor,
      waarschuwingen: [
        ...leeg.waarschuwingen,
        nbVoor.waarom_niet_genoemd
          || nbVoor.waarom
          || 'Voor deze gemeente is geen netbeheerder vastgesteld.',
      ],
    };
  }
  return {
    ...transportvormenVoor(nbVoor.sleutel, { ...opties, gemeentecode }),
    afleiding: nbVoor,
  };
}

/* ------------------------------------------------------- 6 · de registerpoort
   De regels van dit register staan in code en niet in een afspraak, zodat een
   fout bij het toevoegen van een vorm meteen rood wordt in plaats van over een
   half jaar in een klantdocument. */

/** @returns {{ok: boolean, bevindingen: {code: string, sleutel: string, waarom: string}[]}} */
export function toetsRegister(opties = {}) {
  const register = opties.register || laadRegister();
  const bewijs = opties.bewijs || laadBewijsregister();
  const bevindingen = [];
  const bev = (code, sleutel, waarom) => bevindingen.push({ code, sleutel, waarom });

  /* De labels die het bewijsregister werkelijk kent. */
  const bekendeLabels = new Set();
  for (const n of bewijs.netbeheerders || []) if (n.label) bekendeLabels.add(String(n.label).toLowerCase());
  for (const rec of Object.values(bewijs.per_gemeente || {})) {
    if (rec.netbeheerder) bekendeLabels.add(String(rec.netbeheerder).toLowerCase());
    for (const v of rec.verdeling || []) if (v.label) bekendeLabels.add(String(v.label).toLowerCase());
  }

  const sleutels = new Set();
  for (const n of register.netbeheerders || []) {
    if (sleutels.has(n.sleutel)) bev('N0', n.sleutel, 'dubbele netbeheerdersleutel');
    sleutels.add(n.sleutel);

    /* N1 — elke sleutel komt voor in het bewijsregister, of is TenneT. */
    const label = n.register_label ? String(n.register_label).toLowerCase() : null;
    if (n.sleutel !== LANDELIJKE_NETBEHEERDER && (!label || !bekendeLabels.has(label))) {
      bev('N1', n.sleutel, `het label '${n.register_label}' komt niet voor in data/bewijs/netbeheerders.json en de sleutel is niet '${LANDELIJKE_NETBEHEERDER}'`);
    }
    if (n.sleutel === LANDELIJKE_NETBEHEERDER && label && bekendeLabels.has(label)) {
      bev('N1', n.sleutel, 'TenneT hoort NIET als regionale netbeheerder in het bewijsregister te staan');
    }

    /* N2 — elke netbeheerder draagt ten minste één informatiebron met url,
       ophaaldatum en HTTP-status. Een bron zonder status is geen meting. */
    const bronnen = Array.isArray(n.informatiebronnen) ? n.informatiebronnen : [];
    if (!bronnen.length) bev('N2', n.sleutel, 'geen enkele informatiebron');
    for (const b of bronnen) {
      if (!b.url) bev('N2', n.sleutel, 'een informatiebron zonder url');
      if (!b.opgehaald || !DATUMVORM.test(b.opgehaald)) bev('N2', n.sleutel, `informatiebron ${b.url} zonder geldige ophaaldatum`);
      if (typeof b.http_status !== 'number') bev('N2', n.sleutel, `informatiebron ${b.url} zonder HTTP-status`);
    }

    /* N3 — een regionale netbeheerder verwijst naar het werkgebied in het
       bewijsregister; de landelijke juist niet. */
    if (n.soort === 'regionaal' && n.werkgebied?.bron !== 'data/bewijs/netbeheerders.json') {
      bev('N3', n.sleutel, 'een regionale netbeheerder moet zijn werkgebied uit data/bewijs/netbeheerders.json halen');
    }
    if (n.soort === 'landelijk' && n.werkgebied?.bron) {
      bev('N3', n.sleutel, 'een landelijke netbeheerder heeft geen werkgebied in het gemeenteregister');
    }
  }

  const vormsleutels = new Set();
  for (const v of register.transportvormen || []) {
    const s = v.sleutel || '(zonder sleutel)';
    if (!v.sleutel) bev('V0', s, 'transportvorm zonder sleutel');
    if (vormsleutels.has(s)) bev('V0', s, 'dubbele vormsleutel');
    vormsleutels.add(s);

    /* V4 — alleen de zeven bekende statussen. */
    if (!VORMSTATUS[v.status]) bev('V4', s, `onbekende status '${v.status}'`);

    /* V1 — BESCHIKBAAR eist een bron met url EN ophaaldatum. Dit is de
       strengste regel van het register: zonder bron is "beschikbaar" een
       bewering van ons in plaats van van de netbeheerder. */
    if (v.status === VORMSTATUS.BESCHIKBAAR) {
      const b = v.bron || {};
      if (!b.url) bev('V1', s, 'status BESCHIKBAAR zonder bron-URL');
      if (!b.opgehaald || !DATUMVORM.test(b.opgehaald)) bev('V1', s, 'status BESCHIKBAAR zonder geldige ophaaldatum');
      if (typeof b.http_status !== 'number') bev('V1', s, 'status BESCHIKBAAR zonder HTTP-status bij de bron');
    }

    /* V2 — landelijk en de netbeheerderlijst moeten elkaar bevestigen. */
    if (v.landelijk === true && v.netbeheerders !== 'landelijk') {
      bev('V2', s, "landelijk: true, maar netbeheerders is niet 'landelijk'");
    }
    if (v.landelijk !== true && !Array.isArray(v.netbeheerders)) {
      bev('V2', s, 'een niet-landelijke vorm moet een lijst netbeheerdersleutels dragen');
    }

    /* V3 — geen gemeten voorwaarden? Dan niet op een status die
       beschikbaarheid suggereert. Zo'n vorm hoort op ONBEKEND. */
    const voorwaarden = Array.isArray(v.voorwaarden) ? v.voorwaarden.filter((x) => String(x || '').trim()) : [];
    if (!voorwaarden.length && STATUS_SUGGEREERT_BESCHIKBAARHEID.has(v.status)) {
      bev('V3', s, `geen gemeten voorwaarden, maar status ${v.status}; zonder gemeten voorwaarden hoort hier ONBEKEND te staan`);
    }

    /* V5 — geen geldig_tot? Dan moet er staan waarom niet. */
    if (!v.geldig_tot && !v.geldig_tot_reden) {
      bev('V5', s, 'geldig_tot is leeg zonder geldig_tot_reden');
    }
    if (v.geldig_tot && !DATUMVORM.test(v.geldig_tot)) {
      bev('V5', s, `geldig_tot '${v.geldig_tot}' is geen datum in de vorm JJJJ-MM-DD`);
    }

    /* V6 — elke genoemde netbeheerdersleutel bestaat in dit register. */
    if (Array.isArray(v.netbeheerders)) {
      if (!v.netbeheerders.length) bev('V6', s, 'een niet-landelijke vorm zonder enkele netbeheerder');
      for (const n of v.netbeheerders) {
        if (!sleutels.has(n)) bev('V6', s, `verwijst naar onbekende netbeheerdersleutel '${n}'`);
      }
    }
    for (const n of v.niet_gemeten_voor || []) {
      if (!sleutels.has(n)) bev('V6', s, `niet_gemeten_voor verwijst naar onbekende netbeheerdersleutel '${n}'`);
      if (Array.isArray(v.netbeheerders) && v.netbeheerders.includes(n)) {
        bev('V6', s, `'${n}' staat zowel in netbeheerders als in niet_gemeten_voor`);
      }
    }

    /* V7 — een aanvraagbare vorm zonder benodigde gegevens laat de klant in het
       ongewisse over wat hij moet aanleveren. */
    if (v.aanvraagbaar === true && !(Array.isArray(v.benodigde_gegevens) && v.benodigde_gegevens.length)) {
      bev('V7', s, 'aanvraagbaar: true, maar er staat niet wat de klant moet aanleveren');
    }

    /* V8 — de geografische beschrijving moet een bekende soort dragen. */
    const soort = v.geografische_beschikbaarheid?.soort;
    if (!soort || !GEOSOORT[soort]) bev('V8', s, `onbekende soort geografische beschikbaarheid '${soort}'`);

    /* V9 — status_reden is verplicht. Een status zonder reden is een mening. */
    if (!String(v.status_reden || '').trim()) bev('V9', s, 'status zonder status_reden');
  }

  return { ok: bevindingen.length === 0, bevindingen };
}

/** Een korte telling per status, voor een rapport of een eindverslag. */
export function tellingPerStatus(register = laadRegister()) {
  const uit = {};
  for (const v of register.transportvormen || []) {
    uit[v.status] = (uit[v.status] || 0) + 1;
  }
  return uit;
}
