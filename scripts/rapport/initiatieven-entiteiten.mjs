/* ============================================================================
   DE AANSLUITING — VAN HET INITIATIEVENREGISTER OP DE ENTITEITENLAAG (INIT-01)
   ----------------------------------------------------------------------------
   GEMETEN GROND, 5 december 2026. Het initiatievenregister koppelde aan een
   gebied via een GEMEENTENAAM. `initiatieven.mjs` deed dat met één Map:

       index.set(plat(g.naam), g)        // 'Bergen (NH)' → 'bergennh'
       gemeenteVoorNaam(naam)            // naam → rij of null

   De entiteitenlaag onder `scripts/rapport/gebieden/` bestond al en was niet
   aangesloten. Dat is het hele gat van INIT-01, en het is geen netheid:

   1. EEN NAAM IS EEN ZWAKKE SLEUTEL, EEN GEMEENTECODE NIET. Gemeten over de
      342 rijen van data/geo/gemeenten.json: er is precies ÉÉN botsing op de
      kernnaam — 'Bergen' is de kernnaam van 'Bergen (NH)' (0373, PV27) én van
      'Bergen (L)' (0893, PV31). Een KOOP-record dat `ligtInGemeente: Bergen`
      draagt, kreeg via de oude Map `null` terug (want de Map kent alleen
      'bergennh' en 'bergenl') en daarmee een leeg gemeentecodeveld met een
      redactieregel. Het gegeven ging dus verloren terwijl de bron het droeg.

   2. HET RECORD DRAAGT EEN TWEEDE GEMETEN VELD DAT DE BOTSING OPLOST.
      `overheidwetgeving:provincienaam` staat in het KOOP-antwoord en wordt al
      door `extraVelden()` gelezen. 'Bergen' + 'Limburg' is EENDUIDIG; 'Bergen'
      zonder provincie blijft MEERDUIDIG. Dat is het verschil tussen ontdubbelen
      op een GEMETEN gegeven en gokken op de eerste treffer.

   3. EEN PROVINCIEVERGELIJKING OP NAAM IS DEZELFDE FOUT, EEN LAAG HOGER.
      `initiatievenVoor()` vergeleek `plat(gebied) === plat(provincieVanVraag)`.
      Gemeten: de 12 provincies in data/geo/gemeenten.json dragen elk een
      provinciecode (PV20..PV31) en hun namen zijn uniek, dus die vergelijking
      gaf vandaag het juiste antwoord — maar zij antwoordt op de SPELLING.
      Gemeten val: het register spelt 'Fryslân'. 'Friesland' is dus GEEN
      treffer, en dat is op een naamvergelijking niet te zien.

   WAT DEZE LAAG WEL EN NIET DOET
   ------------------------------
   Zij levert per initiatief een GEBIEDSENTITEIT uit `gebieden/entiteiten.mjs`:
   een stabiele identificatie (GM0893), een sleutel (`gemeente:GM0893`), een
   ouderverwijzing (`provincie:PV31`) en de herkomst ervan. Zij levert NOOIT
   een entiteit op een gok: het antwoord is drietallig in de zin van deze
   repository — een entiteit, of `null` MET de zekerheid en de reden erbij.

   ZIJ LEEST GEEN GEOMETRIE en zij doet geen netwerkverzoek. De vergelijking
   tussen twee gebieden komt van `relatie()` in de entiteitenlaag, die ONBEKEND
   teruggeeft waar zonder geometrie niets te zeggen valt. `false` is hier dus
   "niet aangetoond" en niet "bewezen van niet".

   DE NAAM UIT DIT REGISTER MAG NIET IN EEN KLANTDOCUMENT. data/geo/gemeenten.json
   komt van de PDOK Locatieserver, die geen licentieverklaring draagt;
   `uitRegisterGemeente()` zet daarom `extra.weergave_toegestaan: false`. Deze
   laag geeft dat ongewijzigd door — de identiteit mag uit de resolver komen,
   de weergegeven naam niet.
   ========================================================================== */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  maakGebied, uitRegisterGemeente, plat, kernnaam, relatie, RELATIE, LAND_NL,
} from './gebieden/entiteiten.mjs';
import { resolveerNaamInLijst, ZEKERHEID, WIJZE } from './gebieden/resolutie.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const GEMEENTENPAD = join(HIER, '..', '..', 'data', 'geo', 'gemeenten.json');

export { ZEKERHEID, WIJZE, RELATIE };

/* De wijze waarop een MEERDUIDIGE naam alsnog eenduidig werd. Een eigen
   vocabulaire, want 'ontdubbeld' zonder te zeggen WAARMEE is precies het soort
   stille keuze dat deze laag moet uitsluiten. */
export const ONTDUBBELD_MET = Object.freeze({
  PROVINCIENAAM: 'PROVINCIENAAM',
  GEEN: null,
});

function antwoord(zekerheid, over = {}) {
  return {
    zekerheid,
    entiteit: null,
    kandidaten: [],
    wijze: null,
    ontdubbeld_met: ONTDUBBELD_MET.GEEN,
    bevestiging_nodig: zekerheid === ZEKERHEID.MEERDUIDIG,
    waarom: null,
    suggesties: [],
    ...over,
  };
}

/* ============================================================ DE REGISTERLAAG */

let rijenCache = null;

/**
 * De RUWE rijen van data/geo/gemeenten.json.
 *
 * `laadGemeenten()` in `initiatieven.mjs` levert een Map naam→rij, en dat is
 * precies de vorm die het gat veroorzaakte: een Map op naam kan geen twee
 * gemeenten met dezelfde kernnaam dragen. De resolutielaag wil een LIJST,
 * omdat zij MOET kunnen tellen hoeveel rijen op een naam passen.
 *
 * Gemeten velden per rij: gemeentecode, naam, naam_officieel, slug,
 * slug_afwijkt_reden, aliassen, provinciecode, provincie, provincie_slug,
 * centroide.
 */
export function laadGemeenterijen(pad = GEMEENTENPAD) {
  if (rijenCache && rijenCache.pad === pad) return rijenCache.rijen;
  let reg;
  try {
    reg = JSON.parse(readFileSync(pad, 'utf8'));
  } catch (e) {
    throw new Error(`het gemeenteregister is niet te lezen op ${pad}: ${e.message}`);
  }
  const rijen = Array.isArray(reg.gemeenten) ? reg.gemeenten.filter(Boolean) : [];
  rijenCache = { pad, rijen };
  return rijen;
}

/**
 * De 12 provincies, afgeleid uit het gemeenteregister.
 *
 * GEMETEN: elke rij draagt `provinciecode` (PV20..PV31) en `provincie`; dat
 * levert 12 codes met 12 UNIEKE namen. Er is in deze repository geen eigen
 * provincieregister, en een provincielijst in code zetten zou een tweede
 * waarheid naast het gemeenteregister maken.
 *
 * WAT HIERMEE NIET IS VASTGESTELD: dat dit alle provincies van Nederland zijn.
 * Het zijn de provincies die in dit register bij een gemeente voorkomen. Vandaag
 * is dat 12 en dat is het landelijke aantal, maar de uitspraak komt uit het
 * register en niet uit de wet.
 */
export function provincierijen(rijen = null) {
  const bron = rijen || laadGemeenterijen();
  const op = new Map();
  for (const g of bron) {
    if (!g?.provinciecode || !g?.provincie) continue;
    if (!op.has(g.provinciecode)) {
      op.set(g.provinciecode, {
        provinciecode: String(g.provinciecode),
        naam: g.provincie,
        slug: g.provincie_slug || null,
        aliassen: [],
      });
    }
  }
  return [...op.values()];
}

/* ====================================================== GEMEENTE → ENTITEIT */

/**
 * Een gemeente-entiteit, uit een CODE of uit een NAAM.
 *
 * DE CODEROUTE IS DE STERKE ROUTE en gaat voor. Een viercijferige gemeentecode
 * of een GM-statcode is in dit register unieke sleutel; daar valt niets te
 * ontdubbelen.
 *
 * DE NAAMROUTE IS DE ZWAKKE ROUTE en levert vier uitkomsten in plaats van
 * "de beste treffer":
 *
 *   EENDUIDIG   precies één rij past, met de wijze (exact, alias of kernnaam)
 *   MEERDUIDIG  meer dan één rij past en er wordt NIET gekozen
 *   GEEN        geen rij past, met suggesties die beginnen met de gevraagde naam
 *   GEWEIGERD   de vraag zelf kan niet gesteld worden
 *
 * HET VOORBEHOUD UIT `gemeenteVoorNaam()` BLIJFT STAAN. 'Groningen' en
 * 'Utrecht' zijn allebei een gemeente én een provincie. Zegt de bron dat de
 * uitgever GEEN gemeente is, dan wordt er geen gemeentecode uit de naam
 * gehaald — anders leest een provinciale subsidieregeling als een plan in die
 * ene stad. Dat is hier een GEWEIGERD met de reden, en niet langer een stille
 * `null`.
 *
 * @param {object} vraag
 * @param {string} [vraag.code]            gemeentecode of GM-statcode
 * @param {string} [vraag.naam]            gemeentenaam of alias
 * @param {string} [vraag.organisatietype] wat de bron over de uitgever zegt
 * @param {string} [vraag.provincienaam]   het tweede GEMETEN veld uit het record
 * @param {number} [vraag.jaargang]
 * @param {Array}  [vraag.rijen]           injecteerbaar register
 */
export function gemeenteEntiteit({
  code = null, naam = null, organisatietype = null, provincienaam = null,
  jaargang = null, rijen = null,
} = {}) {
  let bron;
  try {
    bron = rijen || laadGemeenterijen();
  } catch (e) {
    return antwoord(ZEKERHEID.GEWEIGERD, { waarom: e.message });
  }

  if (code !== null && code !== undefined && String(code).trim()) {
    const kaal = String(code).trim().replace(/^GM/i, '');
    const rij = bron.find((g) => String(g.gemeentecode) === kaal);
    if (!rij) {
      return antwoord(ZEKERHEID.GEEN, {
        wijze: WIJZE.CODE,
        waarom: `gemeentecode ${code} staat niet in de ${bron.length} rijen van het gemeenteregister`,
      });
    }
    const uit = uitRegisterGemeente(rij, { jaargang, bron: 'data/geo/gemeenten.json' });
    if (!uit.ok) return antwoord(ZEKERHEID.GEWEIGERD, { wijze: WIJZE.CODE, waarom: uit.waarom });
    return antwoord(ZEKERHEID.EENDUIDIG, { wijze: WIJZE.CODE, entiteit: uit.gebied });
  }

  if (!naam || !String(naam).trim()) {
    return antwoord(ZEKERHEID.GEWEIGERD, {
      waarom: 'er is geen gemeentecode en geen gemeentenaam meegegeven; zonder een van de twee is er niets op te lossen',
    });
  }

  /* HET VOORBEHOUD OP HET ORGANISATIETYPE, vóór de resolutie. Een naam die
     zowel gemeente als provincie is, mag niet op de gemeenteroute. */
  if (organisatietype && plat(organisatietype) !== 'gemeente') {
    return antwoord(ZEKERHEID.GEWEIGERD, {
      waarom:
        `de bron noemt de uitgever een '${organisatietype}' en niet een gemeente; uit die naam wordt `
        + 'geen gemeentecode gehaald. \'Groningen\' en \'Utrecht\' zijn allebei een gemeente én een '
        + 'provincie, en een provinciale regeling mag niet als een plan in één stad gaan lezen',
    });
  }

  const r = resolveerNaamInLijst(bron, {
    naam, soort: 'gemeente',
    aliassenVan: (rij) => rij.aliassen || [],
    /* De naam uit dit register mag niet in een klantdocument; zie de kop. */
    weergave_toegestaan: false,
  });

  if (r.zekerheid === ZEKERHEID.GEWEIGERD) {
    return antwoord(ZEKERHEID.GEWEIGERD, { waarom: r.waarom, wijze: r.wijze });
  }
  if (r.zekerheid === ZEKERHEID.GEEN) {
    return antwoord(ZEKERHEID.GEEN, {
      waarom: r.waarom, suggesties: r.suggesties || [], wijze: r.wijze,
    });
  }

  let treffers = r.kandidaten;
  let ontdubbeldMet = ONTDUBBELD_MET.GEEN;

  /* ======================================================================
     ONTDUBBELEN OP EEN GEMETEN TWEEDE VELD, EN OP NIETS ANDERS
     ----------------------------------------------------------------------
     `overheidwetgeving:provincienaam` komt uit hetzelfde KOOP-record als de
     gemeentenaam. 'Bergen' + 'Limburg' is daarmee EENDUIDIG GM0893.
     'Bergen' zonder provincie blijft MEERDUIDIG — en 'Bergen' + een
     provincie waarin geen Bergen ligt, is óók MEERDUIDIG en niet "de
     eerste": een provincienaam die niet past, is een tegenstrijdigheid in
     het record en geen reden om de andere kandidaat te kiezen.
     ====================================================================== */
  if (treffers.length > 1 && provincienaam) {
    const gevraagd = plat(provincienaam);
    const smaller = treffers.filter((k) => plat(k.ouder_hint?.naam || '') === gevraagd);
    if (smaller.length === 1) {
      treffers = smaller;
      ontdubbeldMet = ONTDUBBELD_MET.PROVINCIENAAM;
    }
  }

  if (treffers.length > 1) {
    return antwoord(ZEKERHEID.MEERDUIDIG, {
      wijze: r.wijze,
      kandidaten: treffers,
      waarom:
        `'${naam}' past op ${treffers.length} gemeenten: `
        + `${treffers.map((k) => `${k.naam} (${k.identificatie})`).join(' en ')}. `
        + (provincienaam
          ? `Het record noemt provincie '${provincienaam}', en die sluit geen van de kandidaten uit; `
          : 'Het record noemt geen provincienaam om op te ontdubbelen; ')
        + 'er wordt niet gekozen.',
    });
  }

  const kandidaat = treffers[0];
  const rij = bron.find((g) => `GM${g.gemeentecode}` === kandidaat.identificatie);
  if (!rij) {
    return antwoord(ZEKERHEID.GEWEIGERD, {
      wijze: r.wijze,
      waarom: `de kandidaat ${kandidaat.identificatie} is in het register niet terug te vinden`,
    });
  }
  const uit = uitRegisterGemeente(rij, { jaargang, bron: 'data/geo/gemeenten.json' });
  if (!uit.ok) return antwoord(ZEKERHEID.GEWEIGERD, { wijze: r.wijze, waarom: uit.waarom });
  return antwoord(ZEKERHEID.EENDUIDIG, {
    wijze: r.wijze, entiteit: uit.gebied, ontdubbeld_met: ontdubbeldMet,
  });
}

/* ===================================================== PROVINCIE → ENTITEIT */

/**
 * Een provincie-entiteit, uit een PV-code of uit een naam.
 *
 * WAAROM DIT ER IS. `initiatievenVoor()` vergeleek een provincie op de platte
 * NAAM. Daarmee is 'Fryslân' tegen 'Friesland' geen treffer en is dat verschil
 * niet te zien — er komt geen fout, er komt een lege lijst. Met een code is het
 * óf een treffer, óf een GEEN met de reden erbij.
 */
export function provincieEntiteit({ code = null, naam = null, rijen = null } = {}) {
  let bron;
  try {
    bron = provincierijen(rijen);
  } catch (e) {
    return antwoord(ZEKERHEID.GEWEIGERD, { waarom: e.message });
  }

  if (code !== null && code !== undefined && String(code).trim()) {
    const gezocht = String(code).trim().toUpperCase();
    const rij = bron.find((p) => p.provinciecode.toUpperCase() === gezocht);
    if (!rij) {
      return antwoord(ZEKERHEID.GEEN, {
        wijze: WIJZE.CODE,
        waarom: `provinciecode ${code} komt in het gemeenteregister niet voor bij enige gemeente`,
      });
    }
    const uit = maakGebied({
      soort: 'provincie', identificatie: rij.provinciecode, naam: rij.naam,
      bron: 'afgeleid uit data/geo/gemeenten.json (provinciecode + provincie per gemeente)',
    });
    if (!uit.ok) return antwoord(ZEKERHEID.GEWEIGERD, { wijze: WIJZE.CODE, waarom: uit.waarom });
    return antwoord(ZEKERHEID.EENDUIDIG, { wijze: WIJZE.CODE, entiteit: uit.gebied });
  }

  if (!naam || !String(naam).trim()) {
    return antwoord(ZEKERHEID.GEWEIGERD, {
      waarom: 'er is geen provinciecode en geen provincienaam meegegeven',
    });
  }

  const r = resolveerNaamInLijst(bron, { naam, soort: 'provincie', weergave_toegestaan: true });
  if (r.zekerheid !== ZEKERHEID.EENDUIDIG) {
    return antwoord(r.zekerheid, {
      wijze: r.wijze, kandidaten: r.kandidaten || [],
      waarom: r.waarom, suggesties: r.suggesties || [],
    });
  }
  const kandidaat = r.kandidaten[0];
  const rij = bron.find((p) => p.provinciecode === String(kandidaat.identificatie).replace(/^PV/i, '').padStart(2, '0')
    || `PV${p.provinciecode.replace(/^PV/i, '')}` === kandidaat.identificatie
    || p.provinciecode === kandidaat.identificatie);
  const pv = rij || bron.find((p) => plat(p.naam) === plat(naam));
  if (!pv) {
    return antwoord(ZEKERHEID.GEWEIGERD, {
      wijze: r.wijze,
      waarom: `de kandidaat ${kandidaat.identificatie} is in de afgeleide provincielijst niet terug te vinden`,
    });
  }
  const uit = maakGebied({
    soort: 'provincie', identificatie: pv.provinciecode, naam: pv.naam,
    bron: 'afgeleid uit data/geo/gemeenten.json (provinciecode + provincie per gemeente)',
  });
  if (!uit.ok) return antwoord(ZEKERHEID.GEWEIGERD, { wijze: r.wijze, waarom: uit.waarom });
  return antwoord(ZEKERHEID.EENDUIDIG, { wijze: r.wijze, entiteit: uit.gebied });
}

/* ============================================= INITIATIEF → GEBIEDSENTITEIT */

/**
 * De gebiedsentiteit van één initiatief uit het register.
 *
 * DE DEKKING BEPAALT DE SOORT, en dat is geen formaliteit: een provinciale
 * regeling moet een PROVINCIE-entiteit worden en nooit een gemeente-entiteit,
 * ook niet wanneer de bekendmakende organisatie dezelfde naam draagt.
 *
 * REGIO EN ONBEKEND LEVEREN GEEN ENTITEIT, MET DE REDEN ERBIJ. Er is in deze
 * repository geen register dat zegt welke gemeenten in welke RES-regio of
 * welk waterschap liggen; een waterschap aan een gebied knopen zou op een
 * aanname rusten. Dat is een GEEN en geen stille `null`.
 */
export function entiteitVoorInitiatief(initiatief, { rijen = null, jaargang = null } = {}) {
  const i = initiatief || {};
  const niveau = i.geografische_dekking?.niveau || null;
  const gebied = i.geografische_dekking?.gebied || null;

  if (niveau === 'GEMEENTE' || niveau === 'TERREIN') {
    const code = i.locatie?.gemeentecode || null;
    const naam = i.locatie?.gemeentenaam || (niveau === 'GEMEENTE' ? gebied : null);
    if (code) return gemeenteEntiteit({ code, jaargang, rijen });
    if (naam) {
      /* GEEN organisatietype-voorbehoud hier: het register heeft de dekking al
         op GEMEENTE gezet, en dat is de uitkomst van datzelfde voorbehoud in
         `dekkingUit()`. Het nog een keer eisen zou een veld vragen dat een
         handmatig ingevoerd initiatief niet draagt. */
      return gemeenteEntiteit({ naam, provincienaam: i.locatie?.provincie || null, jaargang, rijen });
    }
    return antwoord(ZEKERHEID.GEEN, {
      waarom: `dekking ${niveau} zonder gemeentecode en zonder gemeentenaam; er is geen gebied om aan te koppelen`,
    });
  }

  if (niveau === 'PROVINCIE') {
    if (!gebied) {
      return antwoord(ZEKERHEID.GEEN, { waarom: 'dekking PROVINCIE zonder gebiedsnaam' });
    }
    return provincieEntiteit({ naam: gebied, rijen });
  }

  if (niveau === 'LANDELIJK') {
    return antwoord(ZEKERHEID.EENDUIDIG, { wijze: WIJZE.CODE, entiteit: LAND_NL });
  }

  if (niveau === 'REGIO') {
    return antwoord(ZEKERHEID.GEEN, {
      waarom:
        `dekking REGIO ("${gebied || 'zonder naam'}"): er is in deze repository geen register dat zegt `
        + 'welke gemeenten binnen deze regio vallen, dus er is geen entiteit aan te koppelen',
    });
  }

  return antwoord(ZEKERHEID.GEEN, {
    waarom: `dekking ${niveau || 'ontbreekt'}; zonder vastgestelde dekking is er geen gebiedsentiteit`,
  });
}

/**
 * De gebiedsentiteit van de VRAAG: `{ gemeentecode, provincie, terrein }`.
 *
 * De aanroepers in deze repository stellen hun vraag met een gemeentecode en
 * een provincie-NAAM — zo levert `module-initiatieven.mjs` hem uit
 * `feiten.gemeente`. Die vorm blijft; wat verandert is dat de naam hier
 * meteen een code wordt, zodat de vergelijking verderop op entiteiten gaat en
 * niet op spelling.
 */
export function entiteitVoorVraag({
  gemeentecode = null, provincie = null, provinciecode = null, rijen = null, jaargang = null,
} = {}) {
  if (gemeentecode) {
    const g = gemeenteEntiteit({ code: gemeentecode, jaargang, rijen });
    if (g.zekerheid === ZEKERHEID.EENDUIDIG) return g;
    return g;
  }
  if (provinciecode || provincie) {
    return provincieEntiteit({ code: provinciecode, naam: provincie, rijen });
  }
  return antwoord(ZEKERHEID.GEWEIGERD, {
    waarom: 'de vraag draagt geen gemeentecode en geen provincie',
  });
}

/* ================================================== DE VERGELIJKING ZELF */

/** Hoe het gebied van een initiatief ligt ten opzichte van het gevraagde gebied. */
export function gebiedsrelatie(vanInitiatief, vanVraag) {
  if (!vanInitiatief || !vanVraag) return RELATIE.ONBEKEND;
  return relatie(vanInitiatief, vanVraag);
}

/** De richting van een treffer. ZELFDE is niet hetzelfde als OMVAT. */
export const RICHTING = Object.freeze({
  ZELFDE: 'ZELFDE',
  INITIATIEF_IN_VRAAG: 'INITIATIEF_IN_VRAAG',
  VRAAG_IN_INITIATIEF: 'VRAAG_IN_INITIATIEF',
  GEEN: 'GEEN',
  ONBEKEND: 'ONBEKEND',
});

/**
 * Hoort dit initiatief bij deze vraag, en waarom precies?
 *
 * BEIDE RICHTINGEN WORDEN GEVRAAGD, EN DAT IS HET HELE PUNT. `relatie(klein,
 * groot)` antwoordt op één vraag: ligt `klein` in `groot`. Een provinciale
 * regeling tegenover een gemeentevraag is daarmee GEEN in de ene richting en
 * LIGT_IN in de andere, en wie er maar één stelt, gooit de helft van de
 * treffers weg. Dat is precies de fout die hier als eerste gemaakt is.
 *
 * DRIE SOORTEN TREFFER EN GEEN ÉÉN. Zij betekenen iets anders voor de lezer:
 * 'de bekendmaking is van deze gemeente' (ZELFDE), 'dit speelt in een gemeente
 * binnen het gevraagde gebied' (INITIATIEF_IN_VRAAG) en 'dit geldt voor de
 * hele provincie en niet voor deze plek in het bijzonder'
 * (VRAAG_IN_INITIATIEF). `ONBEKEND` is geen 'nee'.
 */
export function hoortBij(initiatiefGebied, vraagGebied) {
  if (!initiatiefGebied || !vraagGebied) {
    return {
      treffer: false, richting: RICHTING.ONBEKEND, relatie: RELATIE.ONBEKEND,
      waarom: 'een van de twee gebieden is geen entiteit; er is niets te vergelijken',
    };
  }
  const heen = relatie(initiatiefGebied, vraagGebied);
  if (heen === RELATIE.ZELFDE) {
    return {
      treffer: true, richting: RICHTING.ZELFDE, relatie: heen,
      waarom: `hetzelfde gebied als de vraag (${initiatiefGebied.sleutel})`,
    };
  }
  if (heen === RELATIE.LIGT_IN) {
    return {
      treffer: true, richting: RICHTING.INITIATIEF_IN_VRAAG, relatie: heen,
      waarom:
        `de bekendmaking gaat over ${initiatiefGebied.soort} `
        + `${initiatiefGebied.naam || initiatiefGebied.identificatie}, en dat ligt binnen het gevraagde gebied`,
    };
  }
  const terug = relatie(vraagGebied, initiatiefGebied);
  if (terug === RELATIE.LIGT_IN) {
    return {
      treffer: true, richting: RICHTING.VRAAG_IN_INITIATIEF, relatie: terug,
      waarom: initiatiefGebied.soort === 'land'
        ? `dit geldt in heel ${initiatiefGebied.naam || initiatiefGebied.identificatie} en niet voor `
          + 'deze plek in het bijzonder'
        : `dit geldt voor de hele ${initiatiefGebied.soort} `
          + `${initiatiefGebied.naam || initiatiefGebied.identificatie} en niet voor deze plek in het bijzonder`,
    };
  }
  if (heen === RELATIE.ONBEKEND || terug === RELATIE.ONBEKEND) {
    return {
      treffer: false, richting: RICHTING.ONBEKEND, relatie: RELATIE.ONBEKEND,
      waarom:
        'de verhouding tussen deze twee gebieden is zonder geometrie niet te beoordelen; onbekend is '
        + 'hier geen \'geen overlap\'',
    };
  }
  return {
    treffer: false, richting: RICHTING.GEEN, relatie: RELATIE.GEEN,
    waarom: `een ander gebied dan de vraag (${initiatiefGebied.sleutel} tegen ${vraagGebied.sleutel})`,
  };
}

/**
 * De platte vorm die een register of een bijlage kan dragen.
 *
 * ALLEEN WAT STABIEL IS. De naam uit het gemeenteregister mag geen
 * klantdocument bereiken (zie de kop), dus hij staat hier met de vlag ernaast
 * in plaats van zonder. Wie alleen de identiteit nodig heeft, neemt `sleutel`.
 */
export function platteEntiteit(e) {
  if (!e) return null;
  return {
    soort: e.soort,
    identificatie: e.identificatie,
    sleutel: e.sleutel,
    naam: e.naam || null,
    naam_kern: e.naam_kern || kernnaam(e.naam),
    jaargang: e.jaargang ?? null,
    ouder: e.ouder ? { soort: e.ouder.soort, identificatie: e.ouder.identificatie, sleutel: e.ouder.sleutel } : null,
    weergave_toegestaan: e.extra?.weergave_toegestaan ?? null,
    herkomst: e.herkomst || null,
    bron: e.bron || null,
  };
}
