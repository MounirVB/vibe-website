/* ============================================================================
   EP-ONLINE (RVO) — ENERGIELABELS, DE LOKALE ADAPTER
   ----------------------------------------------------------------------------
   §52 vraagt de EP-Online-integratie te voltooien *"tot aan de ontbrekende
   externe toegang"*. Tot deze ronde stond er geen adapter: `integratiebeheer.mjs`
   droeg `adapter: null`, `bronnen.mjs` had geen energielabelfunctie, en nergens
   in `scripts/` of `api/` werd een EP-Online-endpoint aangeroepen. Van de tien
   punten van §52 bestonden alleen de licentiepoort en het voorbehoudblok.

   WAT HIER WEL IS GEMETEN, EN WAT NIET. Dat onderscheid is de hele waarde van
   dit bestand, want de sleutel ontbreekt en zal hier niet verschijnen.

   GEMETEN OP 6 DECEMBER 2026, met drie verzoeken en geen enkele sleutel:

     GET https://public.ep-online.nl/swagger/v5/swagger.json
         HTTP 200, application/json, 27.451 B.
         OpenAPI 3.0.4 · info.title "EP-Online Public REST API" · version v5.
         `servers` ONTBREEKT in het document — de basis-URL volgt uit de plaats
         van het document zelf en staat daarom hieronder als configuratie en
         niet als aanname in de code.
         securitySchemes.api_key = { type: apiKey, in: header,
         name: "Authorization", description: "Standaard Authorization header
         met de API-key." }
         paths (vijf, niet meer):
           /api/v5/Ping
           /api/v5/PandEnergielabel/Adres
           /api/v5/PandEnergielabel/AdresseerbaarObject/{adresseerbaarObjectId}
           /api/v5/Mutatiebestand/DownloadInfo
           /api/v5/Mutatiebestand/DownloadInfo/{datum}
         `PandEnergielabelV5` draagt 41 velden; de namen hieronder in
         `VERWACHTE_VORM` zijn er LETTERLIJK uit overgenomen, inclusief de
         hoofdletters en de onderstrepen, die in dat schema door elkaar lopen
         (`Energieklasse` naast `Geldig_tot`).

     GET https://public.ep-online.nl/api/v5/Ping
         HTTP 200, text/plain; charset=utf-8; x-api-version=5, 4 B, "Pong".
         DE DIENST IS BEREIKBAAR ZONDER SLEUTEL. Dat is precies het verschil dat
         een preflight nodig heeft: "de dienst is down" en "wij hebben geen
         sleutel" zijn twee verschillende uitkomsten met twee verschillende
         handelingen, en tot nu toe waren ze niet te onderscheiden.

     GET /api/v5/PandEnergielabel/AdresseerbaarObject/0202010000123456
         HTTP 401, application/problem+json, 133 B:
         {"type":"https://httpstatuses.io/401","title":"Unauthorized",
          "status":401,"detail":"Valid API key required to access this resource."}

   NIET GEMETEN, en dat staat er als zodanig: één geslaagd labelantwoord. Zonder
   sleutel is er geen 200 op een labelroute, dus is de VORM van een echt
   antwoord uit het schema gelezen en niet uit een antwoord. `keurAntwoordvorm()`
   bestaat juist daarvoor: zij weigert een antwoord waarvan de vorm afwijkt, in
   plaats van een afwijkende vorm stil als leeg veld te laten lezen.

   EN DE HOST IS GECORRIGEERD. `integratiebeheer.mjs` noemde
   `https://apikey.ep-online.nl/` als endpoint, met de notitie dat
   `api.ep-online.nl` niet resolveert. Dat eerste is de AANVRAAGpagina voor een
   sleutel en niet de API; de API staat op `public.ep-online.nl`.

   ────────────────────────── WAT DEZE ADAPTER NIET DOET ──────────────────────
   HIJ ZET GEEN LABEL IN EEN KLANTRAPPORT. `RECHTEN.ep_online` staat op
   `klantrapport: false` met "Geen open licentie"; een sleutel ontsluit het label
   INTERN en voor een klantdocument is losse toestemming van RVO nodig. Die twee
   blokkades zijn hier APART gemodelleerd — `WAAROM_NIET.SLEUTEL` en
   `WAAROM_NIET.LICENTIE` — omdat er twee verschillende handelingen bij horen en
   het samenvoegen de verkeerde handeling zou aanwijzen.

   HIJ SCHRIJFT NIETS NAAR SCHIJF. §52 zegt "caching waar toegestaan", en een
   gesloten licentie staat geen eigen kopie toe. De cache hieronder leeft binnen
   één proces en overleeft het niet; dat is de enige vorm die hier mag.

   HIJ AGGREGEERT NIET OVER EEN GEBIED. §52 zegt "gebiedsaggregatie waar
   toegestaan", en dat is hier niet toegestaan: een labelverdeling over een wijk
   is een afgeleide van gesloten brondata en valt onder dezelfde voorwaarde als
   het label zelf. `gebiedsaggregatie()` geeft dat als uitkomst MET de grond, en
   niet als ontbrekende functie.
   ========================================================================== */
import { STATUS, HERKOMST, RECHTEN } from '../bronnen.mjs';

/** De basis-URL van de API. Het swaggerdocument draagt geen `servers`-blok. */
export const BASIS = 'https://public.ep-online.nl';
export const API_VERSIE = 'v5';
/** De pagina waar een mens een sleutel aanvraagt. Geen API-route. */
export const AANVRAAGPAGINA = 'https://apikey.ep-online.nl/';
/** De naam van de omgevingsvariabele. NOOIT haar waarde — §18. */
export const SLEUTELNAAM = 'RAPPORT_EP_ONLINE_SLEUTEL';
export const BRONNAAM = 'EP-Online (RVO) — energielabels';

/** De vijf routes die het swaggerdocument draagt, en geen zesde. */
export const ROUTES = Object.freeze({
  ping: () => `/api/${API_VERSIE}/Ping`,
  opAdresseerbaarObject: (id) => `/api/${API_VERSIE}/PandEnergielabel/AdresseerbaarObject/${encodeURIComponent(id)}`,
  opAdres: () => `/api/${API_VERSIE}/PandEnergielabel/Adres`,
  mutatiebestand: () => `/api/${API_VERSIE}/Mutatiebestand/DownloadInfo`,
  mutatiebestandOpDatum: (datum) => `/api/${API_VERSIE}/Mutatiebestand/DownloadInfo/${encodeURIComponent(datum)}`,
});

/* De regex die het swaggerdocument bij `adresseerbaarObjectId` noemt, letterlijk
   overgenomen: ^[0-9]{4}[0-9]{2}[0-9]{10}$ — vier cijfers gemeentecode, twee
   cijfers objecttype, tien cijfers volgnummer. Zestien cijfers in totaal, en dat
   is dezelfde vorm als een BAG-verblijfsobjectidentificatie. */
export const VBO_ID_VORM = /^[0-9]{4}[0-9]{2}[0-9]{10}$/;

/**
 * De velden van `PandEnergielabelV5`, met hun type uit het schema.
 *
 * ZIJ STAAN HIER OM TWEE REDENEN. Ten eerste maakt `keurAntwoordvorm()` hier
 * zijn oordeel op: een antwoord met een afwijkende vorm wordt GEWEIGERD en niet
 * stil half gelezen. Ten tweede bouwt `maakEpOnlineAdapter()` zijn
 * testantwoorden HIERUIT, zodat een toets niet groen kan worden op een vorm die
 * de dienst nooit levert.
 *
 * NIET ALLE 41 VELDEN, en dat is een keuze met een grond: de velden hieronder
 * zijn de velden die deze adapter LEEST. Een veld dat niemand leest, in een
 * vormcontrole zetten, maakt de controle streng op iets wat niemand gebruikt.
 * `SCHEMAVELDEN` draagt wel de volledige telling, zodat zichtbaar is dat er
 * meer is.
 */
export const VERWACHTE_VORM = Object.freeze({
  Energieklasse: 'string',
  Registratiedatum: 'string',
  Opnamedatum: 'string',
  Geldig_tot: 'string',
  Berekeningstype: 'string',
  Gebouwklasse: 'string',
  Status: 'string',
  IsVereenvoudigdLabel: 'boolean',
  Op_basis_van_referentiegebouw: 'boolean',
  BAGVerblijfsobjectID: 'string',
  BAGPandIDs: 'array',
  Bouwjaar: 'number',
  Gebruiksoppervlakte_thermische_zone: 'number',
  Energiebehoefte: 'number',
  PrimaireFossieleEnergie: 'number',
  Aandeel_hernieuwbare_energie: 'number',
});

/** Het aantal velden dat `PandEnergielabelV5` in het schema draagt (gemeten). */
export const SCHEMAVELDEN = 41;

/** De labelletters. Niet uit het schema: `Energieklasse` is daar vrije tekst. */
export const LABELLETTERS = Object.freeze([
  'A+++++', 'A++++', 'A+++', 'A++', 'A+', 'A', 'B', 'C', 'D', 'E', 'F', 'G',
]);

/** Waarom er geen label is. Twee blokkades, en zij vragen twee handelingen. */
export const WAAROM_NIET = Object.freeze({
  SLEUTEL: 'SLEUTEL',        // de omgevingsvariabele is niet gezet
  LICENTIE: 'LICENTIE',      // RVO-toestemming voor een klantdocument ontbreekt
  GEEN_OBJECT: 'GEEN_OBJECT',// geen bruikbare BAG-identificatie in de aanvraag
  NIET_GEVONDEN: 'NIET_GEVONDEN', // de dienst kent geen label voor dit object
  ONBEVESTIGD: 'ONBEVESTIGD',// er is een rij, maar zij bevestigt dit gebouw niet
  VORM: 'VORM',              // het antwoord heeft een afwijkende vorm
  DIENST: 'DIENST',          // de dienst antwoordde met een fout
});

/** Een mislukte opvraging is tijdelijk of permanent. Dat bepaalt de retry. */
export const FOUTSOORT = Object.freeze({ TIJDELIJK: 'TIJDELIJK', PERMANENT: 'PERMANENT' });

/**
 * Welke foutsoort hoort bij deze HTTP-status?
 *
 * DE 401 IS PERMANENT EN DE 429 NIET, en dat verschil is het nut van deze
 * functie: opnieuw proberen met dezelfde ontbrekende sleutel levert dezelfde
 * 401 en kost alleen een verzoek. Gemeten op 6 december 2026: zonder sleutel
 * geeft de labelroute 401 met `detail: "Valid API key required to access this
 * resource."`.
 *
 * @param {number} status
 * @returns {string|null} null = geen fout
 */
export function foutsoortVan(status) {
  const n = Number(status);
  if (!Number.isFinite(n)) return null;
  if (n >= 200 && n < 300) return null;
  if (n === 408 || n === 425 || n === 429) return FOUTSOORT.TIJDELIJK;
  if (n >= 500) return FOUTSOORT.TIJDELIJK;
  return FOUTSOORT.PERMANENT;
}

/* ============================================================================
   1 · CONFIGURATIE
   ----------------------------------------------------------------------------
   Alles wat per omgeving kan verschillen, komt hier binnen en nergens anders.
   De sleutelWAARDE wordt gelezen en nooit teruggegeven: `configuratie()` geeft
   `sleutel_aanwezig` als boolean, en de waarde blijft binnen `authenticatie()`.
   ========================================================================== */
/**
 * @param {object} [opties]
 * @param {object} [opties.omgeving] standaard `process.env`
 * @param {string} [opties.basis]    de basis-URL
 * @param {number} [opties.tijdslimiet_ms]
 */
export function configuratie({
  omgeving = process.env, basis = BASIS, tijdslimiet_ms = 10000,
} = {}) {
  const ruw = omgeving?.[SLEUTELNAAM];
  const aanwezig = typeof ruw === 'string' && ruw.trim().length > 0;
  return Object.freeze({
    basis: String(basis).replace(/\/+$/, ''),
    api_versie: API_VERSIE,
    sleutelnaam: SLEUTELNAAM,
    sleutel_aanwezig: aanwezig,
    tijdslimiet_ms,
    aanvraagpagina: AANVRAAGPAGINA,
    /* DE LICENTIEPOSITIE KOMT UIT `RECHTEN` EN WORDT HIER NIET HERHAALD. Een
       tweede lijst rechten loopt binnen een maand uit de pas; zie de
       toelichting bij RECHTEN in bronnen.mjs. */
    mag_in_klantrapport: RECHTEN.ep_online.klantrapport === true,
    mag_intern: RECHTEN.ep_online.intern === true,
    licentie: RECHTEN.ep_online.licentie,
  });
}

/**
 * De verzoekkoppen. De sleutelwaarde komt hier binnen en gaat hier niet uit.
 *
 * `Authorization` ZONDER SCHEMA-WOORD, en dat is gemeten en niet gekozen: het
 * swaggerdocument noemt `type: apiKey`, `in: header`, `name: Authorization`,
 * met de omschrijving "Standaard Authorization header met de API-key." Een
 * `Bearer `-voorvoegsel ervoor zetten zou de sleutel veranderen.
 *
 * @param {string} sleutel
 * @returns {{ok:boolean, koppen?:object, waarom?:string}}
 */
export function authenticatie(sleutel) {
  if (typeof sleutel !== 'string' || !sleutel.trim()) {
    return { ok: false, waarom: `${SLEUTELNAAM} is niet gezet of leeg` };
  }
  return {
    ok: true,
    koppen: {
      Authorization: sleutel.trim(),
      Accept: `application/json; x-api-version=${API_VERSIE}`,
    },
  };
}

/* ============================================================================
   2 · DE VORMCONTROLE
   ----------------------------------------------------------------------------
   §52: "Gebruik geen onbevestigde energielabels." Een antwoord met een
   afwijkende vorm is de stilste manier waarop een onbevestigd label alsnog in
   een document komt: een veldnaam die net anders is, leest als `undefined` en
   `undefined` leest verderop als "geen label" — of, erger, als nul.
   ========================================================================== */
/**
 * Keurt de vorm van een labelantwoord.
 *
 * @param {*} antwoord het gedecodeerde JSON-antwoord (een LIJST, per schema)
 * @returns {{ok:boolean, rijen?:object[], waarom?:string, afwijkingen?:string[]}}
 */
export function keurAntwoordvorm(antwoord) {
  if (!Array.isArray(antwoord)) {
    return {
      ok: false,
      waarom: 'het schema geeft een LIJST van PandEnergielabelV5 terug en dit antwoord is '
        + `${antwoord === null ? 'null' : typeof antwoord}`,
    };
  }
  const afwijkingen = [];
  for (const [i, rij] of antwoord.entries()) {
    if (!rij || typeof rij !== 'object' || Array.isArray(rij)) {
      afwijkingen.push(`rij ${i} is geen object`);
      continue;
    }
    for (const [veld, soort] of Object.entries(VERWACHTE_VORM)) {
      const w = rij[veld];
      /* `nullable: true` STAAT OP ELK VELD IN HET SCHEMA. Een ontbrekende of
         lege waarde is dus geen vormafwijking maar een lege waarde, en die
         hoort verderop als NIET GEMETEN te lezen. Een waarde van het VERKEERDE
         type is wel een afwijking. */
      if (w === null || w === undefined) continue;
      const gezien = Array.isArray(w) ? 'array' : typeof w;
      if (gezien !== soort) afwijkingen.push(`rij ${i}: ${veld} is ${gezien} en niet ${soort}`);
    }
  }
  if (afwijkingen.length) {
    return {
      ok: false,
      afwijkingen,
      waarom: `het antwoord wijkt af van PandEnergielabelV5: ${afwijkingen.slice(0, 5).join('; ')}`
        + (afwijkingen.length > 5 ? ` (en ${afwijkingen.length - 5} meer)` : ''),
    };
  }
  return { ok: true, rijen: antwoord };
}

/* ============================================================================
   3 · EXACTE OBJECTMATCHING
   ----------------------------------------------------------------------------
   §52 noemt dit apart, en met reden. Een labelantwoord op een adresvraag kan
   meerdere gebouwdelen dekken; een label dat bij de buren hoort, in een
   rapportage over dit pand zetten, is een onbevestigd label met een getal eraan.

   DE MATCH GAAT OP DE BAG-IDENTIFICATIE EN NOOIT OP HET ADRES. Een adres is
   tekst met een huisletter en een toevoeging die bij twee bronnen anders
   gespeld kunnen staan; een verblijfsobjectidentificatie is zestien cijfers.
   ========================================================================== */
/**
 * Hoort deze rij EXACT bij dit object?
 *
 * @param {object} rij     een rij uit `keurAntwoordvorm()`
 * @param {{vbo_id?:string, pand_id?:string}} object
 * @returns {{ok:boolean, op?:string, waarom?:string}}
 */
export function keurObjectmatching(rij, { vbo_id = null, pand_id = null } = {}) {
  const vbo = vbo_id ? String(vbo_id).trim() : null;
  const pand = pand_id ? String(pand_id).trim() : null;
  if (!vbo && !pand) {
    return { ok: false, waarom: 'er is geen BAG-identificatie om tegen te matchen' };
  }
  const rijVbo = rij?.BAGVerblijfsobjectID ? String(rij.BAGVerblijfsobjectID).trim() : null;
  const rijPanden = Array.isArray(rij?.BAGPandIDs) ? rij.BAGPandIDs.map((x) => String(x).trim()) : [];

  /* HET VERBLIJFSOBJECT GAAT VOOR. Het is het nauwste van de twee: één pand kan
     honderd verblijfsobjecten dragen met honderd verschillende labels. Een
     match op PAND alleen is dus GEEN bevestiging voor één appartement, en die
     uitkomst staat er met zoveel woorden. */
  if (vbo && rijVbo) {
    if (rijVbo === vbo) return { ok: true, op: 'BAGVerblijfsobjectID' };
    return {
      ok: false,
      waarom: 'deze registratie hoort bij een ander verblijfsobject dan het object van deze '
        + 'rapportage',
    };
  }
  if (pand && rijPanden.length) {
    if (!rijPanden.includes(pand)) {
      return { ok: false, waarom: 'deze registratie hoort bij een ander pand' };
    }
    /* Een pandmatch zonder verblijfsobject is alleen een bevestiging wanneer de
       rapportage ook over het PAND gaat. Vraagt de aanvraag om een
       verblijfsobject, dan is dit te grof. */
    if (vbo) {
      return {
        ok: false,
        waarom: 'deze registratie noemt wel het pand maar geen verblijfsobject, en dit object is '
          + 'één verblijfsobject binnen dat pand; een pandlabel is daarvoor geen bevestiging',
      };
    }
    return { ok: true, op: 'BAGPandIDs' };
  }
  return {
    ok: false,
    waarom: 'de registratie draagt geen BAG-identificatie die tegen dit object te leggen is',
  };
}

/* ============================================================================
   4 · HET LABEL UIT EEN RIJ — EN WANNEER HET ONBEVESTIGD IS
   ----------------------------------------------------------------------------
   DRIE REDENEN OM EEN RIJ TE WEIGEREN, en de derde is de reden dat deze functie
   niet gewoon `rij.Energieklasse` teruggeeft:

     1. GEEN LETTER, of een letter die niet bestaat. `Energieklasse` is in het
        schema vrije tekst (`type: string, nullable: true`), dus een waarde die
        geen labelklasse is, kan er in staan.
     2. VERLOPEN. `Geldig_tot` is een uitspraak over de INHOUD: een
        energielabel dat zijn geldigheid heeft verloren, is geen huidig label
        van dit gebouw. Opnieuw ophalen helpt daar niet.
     3. OP BASIS VAN EEN REFERENTIEGEBOUW. Het schema draagt
        `Op_basis_van_referentiegebouw`, "op basis van representatieve
        gebouwen". Zo'n registratie is een label VOLGENS DE REGELS en geen
        meting aan dít gebouw. §52 zegt "gebruik geen onbevestigde
        energielabels", en dit is precies dat geval.

   EEN VEREENVOUDIGD LABEL (VEL) WORDT NIET GEWEIGERD. Het is een geregistreerd
   label van dit gebouw; het is alleen met een lichtere opname tot stand
   gekomen. Dat verschil reist mee als `let_op` en niet als weigering —
   weglaten zou informatie weggooien die de klant wél heeft.
   ========================================================================== */
/**
 * @param {object} rij
 * @param {{peildatum?:string}} [opties] peildatum voor de geldigheid; zonder
 *   peildatum wordt de geldigheid NIET beoordeeld (null, geen stilzwijgend ja).
 */
export function labelUitRij(rij, { peildatum = null } = {}) {
  const letter = typeof rij?.Energieklasse === 'string' ? rij.Energieklasse.trim().toUpperCase() : null;
  if (!letter) {
    return { ok: false, soort: WAAROM_NIET.ONBEVESTIGD, waarom: 'de registratie draagt geen labelklasse' };
  }
  if (!LABELLETTERS.includes(letter)) {
    return {
      ok: false, soort: WAAROM_NIET.ONBEVESTIGD,
      waarom: `'${letter}' is geen labelklasse; EP-Online levert dit veld als vrije tekst, dus een `
        + 'onbekende waarde wordt hier geweigerd in plaats van afgedrukt',
    };
  }
  if (rij.Op_basis_van_referentiegebouw === true) {
    return {
      ok: false, soort: WAAROM_NIET.ONBEVESTIGD,
      waarom: 'deze registratie is op basis van een representatief referentiegebouw tot stand '
        + 'gekomen en is dus geen opname van dit gebouw',
    };
  }
  /* DRIETALLIG: geldig, verlopen, of niet te beoordelen. */
  let geldig = null;
  if (peildatum && typeof rij.Geldig_tot === 'string' && rij.Geldig_tot) {
    const tot = Date.parse(rij.Geldig_tot);
    const peil = Date.parse(peildatum);
    if (Number.isFinite(tot) && Number.isFinite(peil)) geldig = tot >= peil;
  }
  if (geldig === false) {
    return {
      ok: false, soort: WAAROM_NIET.ONBEVESTIGD,
      waarom: `dit label was geldig tot ${String(rij.Geldig_tot).slice(0, 10)} en is op `
        + `${peildatum} verlopen`,
    };
  }
  const letOp = [];
  if (rij.IsVereenvoudigdLabel === true) {
    letOp.push('dit is een Vereenvoudigd Energielabel (VEL): een lichtere opname dan een '
      + 'detailopname');
  }
  if (geldig === null) {
    letOp.push('de geldigheid is niet beoordeeld: er is geen peildatum of geen `Geldig_tot`');
  }
  return {
    ok: true,
    label: {
      energieklasse: letter,
      geldig_tot: rij.Geldig_tot || null,
      geldig_op_peildatum: geldig,
      registratiedatum: rij.Registratiedatum || null,
      opnamedatum: rij.Opnamedatum || null,
      berekeningstype: rij.Berekeningstype || null,
      gebouwklasse: rij.Gebouwklasse || null,
      status: rij.Status || null,
      vereenvoudigd: rij.IsVereenvoudigdLabel === true,
      bouwjaar: Number.isFinite(rij.Bouwjaar) ? rij.Bouwjaar : null,
      gebruiksoppervlakte_thermische_zone: Number.isFinite(rij.Gebruiksoppervlakte_thermische_zone)
        ? rij.Gebruiksoppervlakte_thermische_zone : null,
      energiebehoefte_kwh_m2_jaar: Number.isFinite(rij.Energiebehoefte) ? rij.Energiebehoefte : null,
      primaire_fossiele_energie_kwh_m2_jaar: Number.isFinite(rij.PrimaireFossieleEnergie)
        ? rij.PrimaireFossieleEnergie : null,
      aandeel_hernieuwbare_energie_pct: Number.isFinite(rij.Aandeel_hernieuwbare_energie)
        ? rij.Aandeel_hernieuwbare_energie : null,
    },
    let_op: letOp.length ? letOp : null,
  };
}

/* ============================================================================
   5 · DATAVERSIES
   ----------------------------------------------------------------------------
   §52 noemt dataversies apart, en EP-Online levert er twee soorten:

     per REGISTRATIE  `Registratiedatum` en `Opnamedatum` — wanneer dít label is
                      vastgelegd en opgenomen. Dat is de versie van het feit.
     per BESTAND      `/Mutatiebestand/DownloadInfo` — de dagelijkse mutatieset.
                      Dat is de versie van de hele dataset.

   DEZE FUNCTIE DOET DE EERSTE. De tweede vraagt een sleutel en een download van
   een bestand dat wij onder deze licentie niet mogen bewaren; `ROUTES` kent de
   route, zodat een beheerder hem kan aanroepen, en er staat geen aanroep.
   ========================================================================== */
export function dataversieVan(rijen) {
  const lijst = Array.isArray(rijen) ? rijen : [];
  const data = lijst
    .map((r) => r?.Registratiedatum || r?.Opnamedatum || null)
    .filter((x) => typeof x === 'string' && x)
    .sort();
  if (!data.length) return null;
  return {
    oudste_registratie: data[0],
    nieuwste_registratie: data[data.length - 1],
    registraties: lijst.length,
  };
}

/* ============================================================================
   6 · CACHING — BINNEN ÉÉN PROCES, EN NERGENS ANDERS
   ----------------------------------------------------------------------------
   §52: "caching waar toegestaan". Een gesloten licentie staat geen eigen kopie
   toe, dus er gaat niets naar schijf. Wat wél mag en nuttig is: binnen één
   rapportagerun hetzelfde verblijfsobject niet twee keer opvragen. Die cache
   leeft in dit proces en verdwijnt ermee.

   `leegCache()` BESTAAT VOOR DE TOETSEN en niet voor de productie. Zonder haar
   zou een toets de uitkomst van een vorige toets lezen, en dan meet de tweede
   toets de eerste.
   ========================================================================== */
const CACHE = new Map();
export const cacheOmvang = () => CACHE.size;
export function leegCache() { CACHE.clear(); }

/* ============================================================================
   7 · GEBIEDSAGGREGATIE — NIET TOEGESTAAN, MET DE GROND
   ----------------------------------------------------------------------------
   Een labelverdeling over een wijk is een afgeleide van gesloten brondata en
   valt onder dezelfde voorwaarde als het label zelf. Dat is een UITKOMST en
   geen ontbrekende functie, en zij staat hier zodat een afnemer haar kan lezen
   in plaats van haar afwezigheid te moeten uitleggen.
   ========================================================================== */
export function gebiedsaggregatie() {
  return {
    toegestaan: false,
    waarom: RECHTEN.ep_online.licentie,
    wat_er_nodig_is: 'afzonderlijke toestemming van RVO voor hergebruik; zie '
      + `${AANVRAAGPAGINA} voor de sleutel en het dataloket van RVO voor de toestemming`,
    wat_dit_niet_betekent: 'dit is GEEN uitspraak dat de labelverdeling in dit gebied onbekend is. '
      + 'Zij is niet opgevraagd.',
  };
}

/* ============================================================================
   8 · DE TESTADAPTER
   ----------------------------------------------------------------------------
   Zijn antwoorden worden uit `VERWACHTE_VORM` gebouwd en niet met de hand
   opgeschreven. Dat is de hele reden dat hij bestaat: een toets die op een
   zelfbedachte vorm groen wordt, bewijst niets over de dienst. Dezelfde vorm
   als `maakGa4Adapter()` in scripts/seo/analytics/ga4.mjs.
   ========================================================================== */
const VOORBEELDWAARDE = Object.freeze({
  string: 'TEST',
  boolean: false,
  number: 0,
  array: [],
});

/**
 * Een rij volgens `VERWACHTE_VORM`, met de meegegeven velden erover.
 *
 * ELK VELD KRIJGT EEN WAARDE VAN HET JUISTE TYPE. Een testrij die een veld
 * weglaat, zou `keurAntwoordvorm()` net zo goed doorkomen — elk veld is
 * `nullable` — en dan toetst niemand de vormcontrole.
 */
export function maakTestrij(over = {}) {
  const rij = {};
  for (const [veld, soort] of Object.entries(VERWACHTE_VORM)) {
    rij[veld] = Array.isArray(VOORBEELDWAARDE[soort])
      ? [...VOORBEELDWAARDE[soort]]
      : VOORBEELDWAARDE[soort];
  }
  rij.Energieklasse = 'C';
  rij.Registratiedatum = '2024-03-11T00:00:00';
  rij.Opnamedatum = '2024-03-01T00:00:00';
  rij.Geldig_tot = '2034-03-11T00:00:00';
  rij.Berekeningstype = 'NTA 8800';
  rij.Gebouwklasse = 'U';
  rij.Status = 'Bestaand';
  return { ...rij, ...over };
}

/**
 * Een adapter die geen netwerk raakt.
 *
 * @param {object} [opties]
 * @param {object} [opties.perVbo]  `{ '<vbo_id>': [rij, …] }`
 * @param {number} [opties.status]  de HTTP-status die hij teruggeeft
 * @param {*} [opties.rauw]         een rauw antwoord, om de vormcontrole te toetsen
 */
export function maakEpOnlineAdapter({ perVbo = {}, status = 200, rauw = undefined } = {}) {
  let aanroepen = 0;
  return {
    soort: 'TESTADAPTER',
    get aanroepen() { return aanroepen; },
    async haal(id) {
      aanroepen += 1;
      if (status !== 200) {
        return { ok: false, status, body: { status, detail: 'testadapter' } };
      }
      if (rauw !== undefined) return { ok: true, status: 200, body: rauw };
      return { ok: true, status: 200, body: perVbo[String(id)] || [] };
    },
  };
}

/* ============================================================================
   9 · DE ECHTE ADAPTER
   ----------------------------------------------------------------------------
   Eén `fetch`, met de koppen uit `authenticatie()` en een tijdslimiet uit de
   configuratie. Hij staat APART van `energielabel()` zodat die laatste met de
   testadapter te toetsen is zonder het netwerk te raken.
   ========================================================================== */
export function maakHttpAdapter({ sleutel, cfg = configuratie(), ophalen = globalThis.fetch } = {}) {
  const auth = authenticatie(sleutel);
  return {
    soort: 'HTTP',
    async haal(id) {
      if (!auth.ok) return { ok: false, status: 0, waarom: auth.waarom };
      const url = `${cfg.basis}${ROUTES.opAdresseerbaarObject(id)}`;
      const afbreker = AbortSignal.timeout(cfg.tijdslimiet_ms);
      let antwoord;
      try {
        antwoord = await ophalen(url, { headers: auth.koppen, signal: afbreker });
      } catch (e) {
        return { ok: false, status: 0, waarom: `het verzoek is niet uitgevoerd: ${e.message}` };
      }
      let body = null;
      try {
        body = await antwoord.json();
      } catch {
        body = null;
      }
      return { ok: antwoord.ok, status: antwoord.status, body };
    },
  };
}

/* ============================================================================
   10 · DE RAPPORTAGE-INTEGRATIE
   ----------------------------------------------------------------------------
   Het omhulsel is dat van `bronnen.mjs`: STATUS, HERKOMST, bron, bron_url,
   waarom. Geen tweede vorm.

   DE LICENTIEPOORT STAAT VOOROP EN NIET ACHTERAAN. Zou zij achteraan staan, dan
   was er een pad waarlangs een label wordt OPGEVRAAGD voor een document waarin
   het niet mag staan — en dan is er een verzoek gedaan dat niemand mocht doen.
   Dezelfde regel als bij de opbrengst in `verzamelFeiten()`: een niet-gedane
   aanroep kan niet lekken.
   ========================================================================== */
/**
 * Het energielabel van één object, als feit voor de rapportage.
 *
 * @param {object} opties
 * @param {string} [opties.vbo_id]
 * @param {string} [opties.pand_id]
 * @param {string} [opties.peildatum]
 * @param {object} [opties.adapter]  `maakEpOnlineAdapter()` of `maakHttpAdapter()`
 * @param {object} [opties.cfg]
 * @param {string} [opties.doel]     'KLANTRAPPORT' (standaard) of 'INTERN'
 */
export async function energielabel({
  vbo_id = null, pand_id = null, peildatum = null,
  adapter = null, cfg = configuratie(), doel = 'KLANTRAPPORT',
} = {}) {
  const omhulsel = {
    bron: BRONNAAM,
    bron_url: `${cfg.basis}${ROUTES.opAdresseerbaarObject('{adresseerbaarObjectId}')}`,
  };

  /* 1 · de licentiepoort */
  if (doel === 'KLANTRAPPORT' && !cfg.mag_in_klantrapport) {
    return {
      status: STATUS.GEWEIGERD, waarde: null, ...omhulsel,
      soort: WAAROM_NIET.LICENTIE,
      waarom: cfg.licentie,
      wat_er_nodig_is: 'afzonderlijke toestemming van RVO voor hergebruik in een commercieel rapport',
    };
  }
  if (doel !== 'KLANTRAPPORT' && !cfg.mag_intern) {
    return {
      status: STATUS.GEWEIGERD, waarde: null, ...omhulsel,
      soort: WAAROM_NIET.LICENTIE, waarom: cfg.licentie,
    };
  }

  /* 2 · het object */
  const id = vbo_id ? String(vbo_id).trim() : null;
  if (!id || !VBO_ID_VORM.test(id)) {
    return {
      status: STATUS.ONBEKEND, waarde: null, ...omhulsel,
      soort: WAAROM_NIET.GEEN_OBJECT,
      waarom: id
        ? `'${id}' past niet op de vorm die de dienst eist (zestien cijfers, `
          + `${VBO_ID_VORM.source})`
        : 'er is geen BAG-verblijfsobjectidentificatie in deze aanvraag; de dienst kent alleen een '
          + 'route op het adresseerbaar object',
    };
  }

  /* 3 · de sleutel */
  if (!adapter && !cfg.sleutel_aanwezig) {
    return {
      status: STATUS.ONBEKEND, waarde: null, ...omhulsel,
      soort: WAAROM_NIET.SLEUTEL,
      waarom: `${cfg.sleutelnaam} is niet gezet. Gemeten op 6 december 2026: de dienst is `
        + 'bereikbaar zonder sleutel (GET /api/v5/Ping gaf HTTP 200 "Pong") en de labelroute gaf '
        + 'HTTP 401 met "Valid API key required to access this resource." De dienst doet het dus; '
        + 'wat ontbreekt is de sleutel.',
      wat_er_nodig_is: `een sleutel aanvragen op ${cfg.aanvraagpagina} en als ${cfg.sleutelnaam} `
        + 'in de omgeving zetten',
      wat_dit_niet_betekent: 'dit is GEEN uitspraak dat dit gebouw geen energielabel heeft.',
    };
  }

  /* 4 · de opvraging, met de cache van dit proces ervoor */
  const sleutel = `${cfg.basis}|${id}`;
  let rauw = CACHE.get(sleutel);
  if (rauw === undefined) {
    const bron = adapter || maakHttpAdapter({ sleutel: process.env[cfg.sleutelnaam], cfg });
    rauw = await bron.haal(id);
    /* ALLEEN EEN GESLAAGD ANTWOORD GAAT IN DE CACHE, en dat is geen nettigheid
       maar een gemeten defect: de eerste versie zette elke uitkomst weg, ook
       een HTTP 503. Een TIJDELIJKE fout die in de cache staat, geeft bij de
       volgende vraag dezelfde fout zonder dat er iets is opgevraagd — en dan
       is `opnieuw_proberen_heeft_zin` een belofte die de cache zelf breekt.
       De toets "een dienstfout komt als FOUT terug met de foutsoort" ving dit:
       de 401-tak las de gecachte 503 en kwam uit op TIJDELIJK. */
    if (rauw.ok) CACHE.set(sleutel, rauw);
  }

  if (!rauw.ok) {
    const soort = foutsoortVan(rauw.status);
    return {
      status: STATUS.FOUT, waarde: null, ...omhulsel,
      soort: WAAROM_NIET.DIENST,
      http_status: rauw.status,
      foutsoort: soort,
      waarom: rauw.waarom
        || `de dienst antwoordde met HTTP ${rauw.status}`
          + (rauw.body?.detail ? `: ${rauw.body.detail}` : ''),
      opnieuw_proberen_heeft_zin: soort === FOUTSOORT.TIJDELIJK,
    };
  }

  /* 5 · de vorm */
  const vorm = keurAntwoordvorm(rauw.body);
  if (!vorm.ok) {
    return {
      status: STATUS.FOUT, waarde: null, ...omhulsel,
      soort: WAAROM_NIET.VORM, waarom: vorm.waarom,
      afwijkingen: vorm.afwijkingen || null,
    };
  }
  if (!vorm.rijen.length) {
    return {
      status: STATUS.ONBEKEND, waarde: null, ...omhulsel,
      soort: WAAROM_NIET.NIET_GEVONDEN,
      waarom: 'de dienst kent geen geregistreerd energielabel voor dit object',
      wat_dit_niet_betekent: 'een ontbrekend label is geen slecht label.',
    };
  }

  /* 6 · de exacte match, dan het label */
  const redenen = [];
  for (const rij of vorm.rijen) {
    const match = keurObjectmatching(rij, { vbo_id: id, pand_id });
    if (!match.ok) { redenen.push(match.waarom); continue; }
    const label = labelUitRij(rij, { peildatum });
    if (!label.ok) { redenen.push(label.waarom); continue; }
    return {
      status: STATUS.GEMETEN,
      waarde: {
        ...label.label,
        gematcht_op: match.op,
        let_op: label.let_op,
      },
      ...omhulsel,
      herkomst: HERKOMST.VASTGESTELD_FEIT,
      dataversie: dataversieVan(vorm.rijen),
      registraties: vorm.rijen.length,
    };
  }

  return {
    status: STATUS.ONBEKEND, waarde: null, ...omhulsel,
    soort: WAAROM_NIET.ONBEVESTIGD,
    waarom: `de dienst gaf ${vorm.rijen.length} registratie(s) en geen daarvan bevestigt dit `
      + `object: ${[...new Set(redenen)].join('; ')}`,
    dataversie: dataversieVan(vorm.rijen),
  };
}

/* ============================================================================
   DE TIEN PUNTEN VAN §52, MET DE PLAATS WAAR ZIJ STAAN
   ----------------------------------------------------------------------------
   DIT IS GEEN SAMENVATTING MAAR EEN MEETPUNT. `test/ep-online.test.mjs` leest
   deze tabel en controleert per post dat de genoemde naam in dit bestand
   werkelijk bestaat. Een post die naar een functie wijst die er niet is, wordt
   daar rood — anders veroudert deze tabel zonder dat iets het merkt.
   ========================================================================== */
export const DEKKING_52 = Object.freeze({
  configuratie: { waar: 'configuratie', wat: 'basis-URL, sleutelnaam, tijdslimiet, licentiepositie' },
  authenticatie: { waar: 'authenticatie', wat: 'Authorization-kop, gemeten uit securitySchemes' },
  exacte_objectmatching: { waar: 'keurObjectmatching', wat: 'BAGVerblijfsobjectID vóór BAGPandIDs' },
  energielabels: { waar: 'labelUitRij', wat: 'labelklasse plus de NTA 8800-grootheden' },
  dataversies: { waar: 'dataversieVan', wat: 'registratie- en opnamedatum per rij' },
  foutafhandeling: { waar: 'foutsoortVan', wat: 'TIJDELIJK tegenover PERMANENT, en de 401 is permanent' },
  licentiepoorten: { waar: 'energielabel', wat: 'RECHTEN.ep_online vóór de opvraging, niet erna' },
  caching: { waar: 'leegCache', wat: 'binnen één proces; geen kopie op schijf onder een gesloten licentie' },
  rapportage_integratie: { waar: 'energielabel', wat: 'het omhulsel van bronnen.mjs: STATUS, HERKOMST, bron' },
  gebiedsaggregatie: { waar: 'gebiedsaggregatie', wat: 'niet toegestaan, met de grond en de handeling' },
});
