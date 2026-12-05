/* ============================================================================
   PROGRESSIEVE KWALIFICATIE — de optionele vragen
   ----------------------------------------------------------------------------
   §10: de eerste rapportage moet beschikbaar blijven ZONDER energiefacturen,
   kwartierdata, aansluitwaarde of gecontracteerd transportvermogen. Daarnaast
   een laagdrempelige kwalificatielaag.

   DRIE REGELS DIE DEZE LAAG DRAAGT.

   1. OVERSLAAN MOET EVEN GOED WERKEN. Wie geen enkele vraag beantwoordt,
      krijgt exact de rapportage die hij voorheen kreeg. De vragen verrijken;
      zij zijn nooit een voorwaarde. Daar staat een toets op.

   2. NIET ALLE VRAGEN TEGELIJK. Negen vragen aan iedereen stellen is een
      formulier, en een formulier is precies de drempel die dit product niet
      wil. Welke vragen verschijnen, hangt af van het vastgoedtype en van de
      zoekintentie waarmee iemand binnenkwam — wie van een laadpleinpagina
      komt, krijgt de vraag over het wagenpark en niet die over de VvE.

   3. EEN ONBEANTWOORDE VRAAG IS GEEN 'NEE'. De signaallaag maakt dat
      onderscheid al (`signalen.mjs`), en hier wordt het bewaakt: een vraag
      die niet is gesteld, komt niet als `false` in de aanvraag terecht.

   WAT HIER NIET STAAT: vragen naar jaarverbruik, kwartierdata, aansluitwaarde
   of gecontracteerd transportvermogen. Die staan op `VERBODEN_AANVRAAGVELDEN`
   en horen bij niveau 2, niet bij de eerste kennismaking.
   ========================================================================== */
import { VASTGOEDTYPEN, VERBODEN_AANVRAAGVELDEN } from './contracten.mjs';
import { KWALIFICATIEVELDEN } from './kansen/signalen.mjs';

/* ==========================================================================
   DE VRAGEN
   --------------------------------------------------------------------------
   `sleutel` komt overeen met een veld in KWALIFICATIEVELDEN; de signaallaag
   herkent hem daaraan. `wanneer` bepaalt of de vraag verschijnt.
   ========================================================================== */
export const VRAGEN = [
  {
    sleutel: 'heeft_zonnepanelen',
    vraag: 'Liggen er al zonnepanelen op dit pand?',
    toelichting: 'Dan is een uitbreiding een ander gesprek dan een eerste installatie.',
    wanneer: ({ entiteit }) => entiteit === 'pand' || entiteit === 'verblijfsobject',
  },
  {
    sleutel: 'netbeperking',
    vraag: 'Loopt u tegen beperkingen vanuit het elektriciteitsnet aan?',
    toelichting: 'Bijvoorbeeld: u kunt niet uitbreiden, of u mag niet alles terugleveren.',
    wanneer: () => true,
  },
  {
    sleutel: 'uitbreidingsplannen',
    vraag: 'Heeft u uitbreidingsplannen?',
    toelichting: 'Uitbreiden vraagt vermogen, en vermogen bijkopen duurt tegenwoordig vaak jaren.',
    wanneer: ({ rol }) => rol !== 'bewoner',
  },
  {
    sleutel: 'elektrificatie_wagenpark',
    vraag: 'Wilt u uw wagenpark elektrificeren?',
    toelichting: 'Laden verhoogt de piek, en op de piek rekent de netbeheerder af.',
    wanneer: ({ rol, entiteit }) => rol !== 'bewoner' && entiteit !== 'gebied',
  },
  {
    sleutel: 'energiekosten_verlagen',
    vraag: 'Wilt u uw energiekosten verlagen?',
    /* Deze twee vragen stonden op `toelichting: null`. Een vraag zonder reden
       leest in een formulier dat ook om een e-mailadres vraagt als
       gegevensverzameling; de browsertoets viel er terecht over. Dat de vraag
       bijna altijd met JA wordt beantwoord is geen bezwaar — het antwoord
       bepaalt de RANGORDE van de oplossingen, en dat is wat er hier staat. */
    toelichting: 'Vrijwel iedereen zegt hier ja. Het antwoord bepaalt wel welke '
      + 'oplossing wij vooropzetten: terugverdientijd of onafhankelijkheid.',
    wanneer: () => true,
  },
  {
    sleutel: 'meer_eigen_opwek',
    vraag: 'Wilt u meer van uw eigen opgewekte stroom zelf gebruiken?',
    toelichting: 'Zelf gebruiken levert doorgaans meer op dan terugleveren.',
    wanneer: ({ entiteit }) => entiteit !== 'gebied',
  },
  {
    sleutel: 'minder_netafhankelijk',
    vraag: 'Wilt u minder afhankelijk worden van het elektriciteitsnet?',
    toelichting: 'Minder afhankelijk is zelden het goedkoopste. Weten wij dat u het '
      + 'wilt, dan wegen wij opslag en eigen opwek anders.',
    wanneer: () => true,
  },
  {
    sleutel: 'collectief_onderzoeken',
    vraag: 'Mogen wij ook collectieve mogelijkheden onderzoeken?',
    toelichting: 'Samen met de buren of de andere eigenaren is een voorziening vaak goedkoper per deelnemer.',
    wanneer: ({ collectief, entiteit }) => collectief === true || entiteit === 'gebied',
  },
  {
    sleutel: 'continuiteit_belangrijk',
    vraag: 'Is bedrijfscontinuïteit voor u een belangrijke doelstelling?',
    toelichting: 'Oftewel: wat kost het u als de stroom een uur uitvalt?',
    wanneer: ({ rol }) => rol !== 'bewoner',
  },
];

/* Welke vragen een zoekintentie naar voren haalt. Een bezoeker die van een
   laadpleinpagina komt, heeft die vraag al half beantwoord door te klikken. */
export const INTENTIEVOORKEUR = {
  laadpleinanalyse: ['elektrificatie_wagenpark', 'netbeperking', 'uitbreidingsplannen'],
  netcongestieanalyse: ['netbeperking', 'uitbreidingsplannen', 'minder_netafhankelijk'],
  batterijverkenning: ['netbeperking', 'meer_eigen_opwek', 'minder_netafhankelijk'],
  zonpotentieel: ['heeft_zonnepanelen', 'meer_eigen_opwek', 'energiekosten_verlagen'],
  'ems-verkenning': ['energiekosten_verlagen', 'meer_eigen_opwek', 'netbeperking'],
  'vve-analyse': ['collectief_onderzoeken', 'heeft_zonnepanelen', 'energiekosten_verlagen'],
  'collectieve-verkenning': ['collectief_onderzoeken', 'netbeperking', 'energiekosten_verlagen'],
  elektrificatieanalyse: ['elektrificatie_wagenpark', 'netbeperking', 'uitbreidingsplannen'],
  portefeuillescan: ['energiekosten_verlagen', 'collectief_onderzoeken', 'uitbreidingsplannen'],
};

/* Hoeveel vragen er hoogstens verschijnen. Meer dan vier is een formulier. */
export const MAX_VRAGEN = 4;

/**
 * De vragen die bij deze aanvraag horen, in volgorde van relevantie.
 *
 * @param {object} ctx { vastgoedtype, rol, intentie }
 * @returns {Array} de vragen, hoogstens MAX_VRAGEN
 */
export function vragenVoor({ vastgoedtype = null, rol = null, intentie = null } = {}) {
  const type = VASTGOEDTYPEN[vastgoedtype] || null;
  const ctx = {
    vastgoedtype,
    entiteit: type?.entiteit ?? null,
    collectief: type?.collectief ?? null,
    rol,
  };

  const passend = VRAGEN.filter((v) => {
    try { return Boolean(v.wanneer(ctx)); } catch { return false; }
  });

  /* De intentie bepaalt de VOLGORDE en niet de selectie: een vraag die niet
     bij dit vastgoedtype past, komt ook niet boven door een intentie.

     HET VASTGOEDTYPE TELT MEE IN DIE VOLGORDE. Gemeten: een VvE-bestuurder
     kreeg wél de vraag over zonnepanelen en níét die over collectieve
     mogelijkheden — die viel buiten de vier omdat alleen de intentie de
     volgorde stuurde. Bij een collectief object is dat juist de vraag die er
     het meest toe doet. */
  const typeVoorkeur = ctx.collectief === true || ctx.entiteit === 'gebied'
    ? ['collectief_onderzoeken']
    : [];
  const voorkeur = [...new Set([...(INTENTIEVOORKEUR[intentie] || []), ...typeVoorkeur])];
  const gesorteerd = [...passend].sort((a, b) => {
    const ia = voorkeur.indexOf(a.sleutel);
    const ib = voorkeur.indexOf(b.sleutel);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return 0;
  });

  return gesorteerd.slice(0, MAX_VRAGEN).map((v) => ({
    sleutel: v.sleutel,
    vraag: v.vraag,
    toelichting: v.toelichting,
    betekenis: KWALIFICATIEVELDEN[v.sleutel],
  }));
}

/* ==========================================================================
   DE VALIDATIE
   ========================================================================== */

/** Alle sleutels die een kwalificatie mag dragen. */
export const TOEGESTANE_SLEUTELS = new Set(VRAGEN.map((v) => v.sleutel));

/**
 * Schoont een aangeleverde kwalificatie op.
 *
 * DRIE DINGEN DIE HIER GEBEUREN, en elk ervan is een grendel:
 *  - een onbekende sleutel verdwijnt. Zonder dat kan een aanvraag een
 *    willekeurig veld in `feiten._kwalificatie` zetten en daarmee een signaal
 *    verzinnen dat geen vraag heeft.
 *  - een waarde die geen boolean is, verdwijnt. 'ja' en 1 en 'misschien'
 *    worden niet stilletjes `true`.
 *  - een VERBODEN veld levert een FOUT en geen stille verwijdering. Wie
 *    jaarverbruik in de kwalificatie probeert te smokkelen, moet dat merken.
 */
export function schoonKwalificatie(ruw) {
  if (ruw === undefined || ruw === null) return { ok: true, kwalificatie: null, verwijderd: [] };
  if (typeof ruw !== 'object' || Array.isArray(ruw)) {
    return { ok: false, fout: 'kwalificatie_vorm', waarom: 'de kwalificatie moet een object zijn' };
  }

  for (const verboden of VERBODEN_AANVRAAGVELDEN) {
    if (Object.hasOwn(ruw, verboden)) {
      return {
        ok: false, fout: 'verboden_veld', veld: verboden,
        waarom: `'${verboden}' hoort niet bij de eerste rapportage; die vragen wij pas als er iets te rekenen valt`,
      };
    }
  }

  const uit = {};
  const verwijderd = [];
  for (const [k, v] of Object.entries(ruw)) {
    if (!TOEGESTANE_SLEUTELS.has(k)) { verwijderd.push(k); continue; }
    if (v !== true && v !== false) { verwijderd.push(k); continue; }
    uit[k] = v;
  }
  return {
    ok: true,
    kwalificatie: Object.keys(uit).length ? uit : null,
    verwijderd,
  };
}

/* ==========================================================================
   DE DRIE NIVEAUS (§11)
   ========================================================================== */
export const NIVEAU = {
  EERSTE_ANALYSE: 1,
  VERDIEPING: 2,
  BUSINESSCASE: 3,
};

export const NIVEAULABEL = {
  1: 'Eerste energieanalyse',
  2: 'Individuele verdieping',
  3: 'Technische en financiële businesscase',
};

/**
 * Wat elk niveau nodig heeft dat het vorige niet had.
 *
 * Deze lijst is de BRUG tussen de niveaus: hij staat in de rapportage als
 * "wat er nodig is om verder te komen", en hij bepaalt of een aanvraag voor
 * niveau 2 of 3 überhaupt kan worden aangenomen.
 */
export const NIVEAUVEREISTEN = {
  1: [],
  2: ['jaarnota', 'kwartierdata', 'transportvermogen', 'installaties'],
  3: ['kwartierdata', 'transportvermogen', 'bestaande_opwek', 'dakconstructie'],
};

/**
 * Kan deze aanvraag op dit niveau? Zo nee: wat ontbreekt er.
 *
 * Een weigering is hier GEEN fout maar een antwoord: zij noemt precies welk
 * gegeven er nog moet komen, en dat is de vervolgstap.
 */
export function beoordeelNiveau(gevraagdNiveau, { aangeleverd = [], vereisten = null } = {}) {
  /* `Number(x) || 1` maakte van elke onleesbare waarde stil niveau 1: 0, 'twee'
     en null kwamen alle drie als EERSTE_ANALYSE terug. Een niveau dat niemand
     heeft gevraagd, is geen niveau — dat hoort te weigeren, want anders levert
     een tikfout in een formulier ongemerkt een ander product. */
  const n = Number(gevraagdNiveau);
  if (!Number.isInteger(n) || !Object.hasOwn(NIVEAUVEREISTEN, n)) {
    return {
      ok: false, niveau: null,
      waarom: `'${gevraagdNiveau}' is geen bestaand rapportageniveau; bekend zijn ${Object.keys(NIVEAUVEREISTEN).join(', ')}`,
    };
  }
  /* ==========================================================================
     ENTITEITSSPECIFIEKE VEREISTEN — FA §15, "passende acceptatiecriteria"
     --------------------------------------------------------------------------
     `vereisten` is OPTIONEEL en DRIETALLIG. Wordt er niets meegegeven, dan
     gelden de individuele vereisten hierboven, onveranderd — dat is de
     bestaande keten en die mag door een nieuwe entiteit niet verschuiven.

     WAAROM HIER EEN PARAMETER EN NIET EEN TWEEDE TABEL IN DIT BESTAND. Het
     niveaucontract weet niets van vastgoedtypen; de entiteit komt uit
     `VASTGOEDTYPEN` en de collectieve lijst staat in `collectief.mjs`. Zou deze
     functie die zelf opzoeken, dan zou het niveaucontract afhankelijk worden
     van het vastgoedtyperegister, en dan moet elke aanroeper een type kennen —
     ook de aanroepers die er geen hebben.

     EEN LEGE LIJST IS EEN GELDIGE LIJST en betekent 'dit niveau eist niets'.
     Daarom de expliciete `Array.isArray`-toets en niet `vereisten || …`: met
     dat laatste zou `[]` stil terugvallen op de individuele vereisten.
     ======================================================================== */
  const nodig = Array.isArray(vereisten) ? vereisten : NIVEAUVEREISTEN[n];
  const heeft = new Set(aangeleverd);
  const mist = nodig.filter((g) => !heeft.has(g));
  if (mist.length) {
    return {
      ok: false, niveau: n, mist,
      waarom: n === NIVEAU.EERSTE_ANALYSE
        ? 'de eerste analyse vraagt niets; dit zou niet kunnen voorkomen'
        : `voor ${NIVEAULABEL[n].toLowerCase()} ontbreken nog ${mist.length} gegeven(s)`,
    };
  }
  return { ok: true, niveau: n, mist: [] };
}
