/* ============================================================================
   GEBIEDEN · RESOLUTIE — VAN NAAM, CODE OF PUNT NAAR EEN ENTITEIT, MET DE
   ONZEKERHEID ERBIJ
   ----------------------------------------------------------------------------
   AREA-04. Resolutie is hier nooit "de beste treffer". Zij levert één van vier
   uitkomsten:

     EENDUIDIG    precies één gebied, met de wijze waarop het is gevonden
     MEERDUIDIG   meer dan één kandidaat; bevestiging_nodig staat op true en er
                  wordt GEEN keuze gemaakt
     GEEN         niets gevonden, met de reden en eventueel suggesties
     GEWEIGERD    de vraag zelf is niet te stellen (verkeerd stelsel, geen bron)

   ────────────────────── GEMETEN OP 30 NOVEMBER 2026 ────────────────────────
   · 'BERGEN' IS DE REDEN DAT DEZE LAAG BESTAAT. In jaargang 2026 heet geen
     enkele gemeente 'Bergen': het CBS draagt 'Bergen (NH.)' (GM0373) en
     'Bergen (L.)' (GM0893). De adapter zoekt op een exacte naam en antwoordde
     daarom letterlijk: "'Bergen' staat niet in de 342 gemeente-gebieden van
     jaarcode 2026". Dat is een ONTERECHTE NUL — de vraag was niet onjuist,
     hij was meerduidig. Deze laag levert daar twee kandidaten.

   · DE EIGEN REGISTERS SPELLEN HET ACHTERVOEGSEL ANDERS. Gemeten:
     data/geo/gemeenten.json draagt 'Bergen (NH)' en 'Bergen (L)' — zonder
     punt. Vergelijken gebeurt daarom op een platte vorm zonder leestekens.

   · WIJK EN BUURT ZIJN NIET OP CODE OP TE VRAGEN. `statcode` is bij deze
     dienst niet bevraagbaar (HTTP 400, gemeten) en het filteren gebeurt dus
     lokaal op één pagina. Gemeten op wijk_labelpoint en buurt_labelpoint,
     jaarcode 2025: beide geven numberReturned 1000 MET een next-link, dus de
     rubriek past niet op één pagina van 1000. Een code levert daarom wel de
     IDENTITEIT (die zit in de code zelf, gemeten op BU02021682 ⊂ WK020216 ⊂
     GM0202) maar geen grens. Dat staat in het antwoord en wordt niet stil
     verzwegen.

   · DE ADAPTER NOEMT DE JAARGANG `jaarcode`. Deze laag noemt hem `jaargang`,
     omdat een jaargang van een gebiedsindeling iets anders is dan een los
     getal. Op de grens wordt hij omgezet; wie dat vergeet, krijgt STIL de
     standaardwaarde 'dit jaar' van de adapter. Die fout is in deze werkstroom
     gemaakt en door `resolutie.test.mjs` gevonden — de toets controleert nu
     expliciet dat er `jaarcode` naar de adapter gaat.

   · DE LOCATIESERVER IS EEN RESOLVER EN GEEN BRON. data/geo/gemeenten.json en
     data/geo/plaatsresolutie.json komen daarvandaan en die dienst draagt geen
     licentieverklaring (RECHTEN.pdok_locatieserver, klantrapport: false).
     Een naam uit dat register mag de sleutel bepalen, maar niet als veld in
     een klantdocument. Elk antwoord draagt daarom `weergave_toegestaan`.
   ========================================================================== */
import { STATUS, HERKOMST } from '../bronnen.mjs';
import { gebied as cbsGebied } from '../adapters/cbs-gebiedsindelingen.mjs';
import { SOORTEN, herkenCode, naarStatcode } from './stelsels.mjs';
import { maakGebied, plat, kernnaam } from './entiteiten.mjs';

export const ZEKERHEID = {
  EENDUIDIG: 'EENDUIDIG',
  MEERDUIDIG: 'MEERDUIDIG',
  GEEN: 'GEEN',
  GEWEIGERD: 'GEWEIGERD',
};

export const WIJZE = {
  CODE: 'CODE',
  NAAM_EXACT: 'NAAM_EXACT',
  NAAM_KERN: 'NAAM_KERN',
  ALIAS: 'ALIAS',
  PUNT: 'PUNT',
};

/* Rubrieken die CBS Gebiedsindelingen wél per code kan leveren, omdat hun
   jaargang op één pagina past. Gemeten: gemeente 342, provincie 12; wijk en
   buurt meer dan 1000 (volle pagina met next-link). */
export const CODEROUTE_MOGELIJK = { gemeente: true, provincie: true, wijk: false, buurt: false };

function antwoord(zekerheid, over = {}) {
  const status = {
    [ZEKERHEID.EENDUIDIG]: STATUS.GEMETEN,
    [ZEKERHEID.MEERDUIDIG]: STATUS.ONBEKEND,
    [ZEKERHEID.GEEN]: STATUS.ONBEKEND,
    [ZEKERHEID.GEWEIGERD]: STATUS.GEWEIGERD,
  }[zekerheid];
  return {
    status,
    zekerheid,
    gebied: null,
    kandidaten: [],
    bevestiging_nodig: zekerheid === ZEKERHEID.MEERDUIDIG,
    wijze: null,
    waarom: null,
    suggesties: [],
    ...over,
  };
}

/** De kandidaatvorm: genoeg om te kiezen, te weinig om voor een gebied door te gaan. */
function kandidaat(bron, { soort, weergave_toegestaan = true }) {
  const code = bron.statcode || bron.identificatie || (bron.gemeentecode ? `GM${bron.gemeentecode}` : null);
  const naam = bron.statnaam || bron.naam_officieel || bron.naam || null;
  return {
    soort,
    identificatie: code,
    naam,
    naam_kern: kernnaam(naam),
    jaargang: bron.jaarcode ?? bron.jaargang ?? null,
    geldig_van: bron.startdatum || null,
    geldig_tot: bron.einddatum || null,
    ouder_hint: bron.provinciecode ? { soort: 'provincie', identificatie: bron.provinciecode, naam: bron.provincie || null } : null,
    weergave_toegestaan,
  };
}

/**
 * Een naam oplossen binnen een lijst, in drie trappen en zonder te kiezen.
 *
 * De trappen zijn er omdat zij verschillende dingen betekenen. Een exacte
 * treffer is een treffer. Een treffer op de KERNNAAM ('Bergen' in 'Bergen
 * (NH.)') is een gedeeltelijke naam die op meer gebieden past, en dat is geen
 * reden om te kiezen maar om te vragen.
 *
 * @param {Array} lijst   kenmerken uit de bron of rijen uit een eigen register
 * @param {object} opties
 * @param {string} opties.naam
 * @param {string} opties.soort
 * @param {function} [opties.aliassenVan]  rij → string[] met aliassen
 * @param {boolean} [opties.weergave_toegestaan]
 */
export function resolveerNaamInLijst(lijst, {
  naam, soort, aliassenVan = null, weergave_toegestaan = true,
} = {}) {
  if (!SOORTEN[soort]) {
    return antwoord(ZEKERHEID.GEWEIGERD, { waarom: `'${soort}' is geen bekende gebiedssoort` });
  }
  const gevraagd = plat(naam);
  if (!gevraagd) {
    return antwoord(ZEKERHEID.GEWEIGERD, { waarom: 'een lege naam is geen vraag' });
  }
  const rijen = Array.isArray(lijst) ? lijst.filter(Boolean) : [];
  if (!rijen.length) {
    return antwoord(ZEKERHEID.GEEN, { waarom: 'de meegegeven lijst is leeg; dat is geen uitspraak over het register' });
  }
  const naamVan = (r) => r.statnaam || r.naam_officieel || r.naam || '';

  const exact = rijen.filter((r) => plat(naamVan(r)) === gevraagd);
  const perAlias = aliassenVan
    ? rijen.filter((r) => (aliassenVan(r) || []).some((a) => plat(a) === gevraagd))
    : [];
  const perKern = rijen.filter((r) => plat(kernnaam(naamVan(r))) === gevraagd);

  for (const [wijze, treffers] of [
    [WIJZE.NAAM_EXACT, exact],
    [WIJZE.ALIAS, perAlias],
    [WIJZE.NAAM_KERN, perKern],
  ]) {
    if (!treffers.length) continue;
    const kandidaten = treffers.map((r) => kandidaat(r, { soort, weergave_toegestaan }));
    if (kandidaten.length === 1) {
      return antwoord(ZEKERHEID.EENDUIDIG, { wijze, kandidaten, gebied: null });
    }
    return antwoord(ZEKERHEID.MEERDUIDIG, {
      wijze, kandidaten,
      waarom:
        wijze === WIJZE.NAAM_KERN
          ? `'${naam}' is de kernnaam van ${kandidaten.length} ${soort}n: ` +
            `${kandidaten.map((k) => `${k.naam} (${k.identificatie})`).join(' en ')}. ` +
            'Geef de volledige naam of de code; er wordt niet gekozen.'
          : `'${naam}' past op ${kandidaten.length} ${soort}n: ` +
            `${kandidaten.map((k) => `${k.naam} (${k.identificatie})`).join(' en ')}`,
    });
  }

  /* Niets gevonden. Dan wél zichtbaar maken wat er in de buurt staat, maar als
     SUGGESTIE — een lijst om uit te kiezen, niet een antwoord. */
  const suggesties = rijen
    .filter((r) => plat(kernnaam(naamVan(r))).startsWith(gevraagd) || plat(naamVan(r)).startsWith(gevraagd))
    .slice(0, 5)
    .map((r) => kandidaat(r, { soort, weergave_toegestaan }));
  return antwoord(ZEKERHEID.GEEN, {
    waarom: `'${naam}' komt niet voor in de ${rijen.length} ${soort}n die zijn meegegeven`,
    suggesties,
  });
}

/**
 * Een code oplossen: puur, zonder netwerk.
 *
 * Dit is de vertaling die vandaag in `engine.mjs` inline staat, nu met een
 * antwoord in plaats van een stille aanname. De identiteit komt uit de code;
 * naam en geldigheid moeten bij de bron worden opgehaald, en daarom staat in
 * het antwoord wat er nog ontbreekt.
 */
export function resolveerCode(ruw, { soort = null, jaargang = null } = {}) {
  const h = herkenCode(ruw, { soort });
  if (!h.ok) return antwoord(ZEKERHEID.GEWEIGERD, { waarom: h.waarom, wijze: WIJZE.CODE, kandidaat_soorten: h.kandidaat_soorten || null });
  const s = naarStatcode(ruw, { soort: h.soort });
  const statcode = s.ok ? s.statcode : null;
  const jg = jaargang ?? h.jaargang ?? null;
  if (jaargang && h.jaargang && Number(jaargang) !== h.jaargang) {
    return antwoord(ZEKERHEID.GEWEIGERD, {
      wijze: WIJZE.CODE,
      waarom: `'${ruw}' draagt jaargang ${h.jaargang} en u vraagt jaargang ${jaargang}; dat zijn twee vragen`,
    });
  }
  const codeRoute = CODEROUTE_MOGELIJK[h.soort];
  return antwoord(ZEKERHEID.EENDUIDIG, {
    wijze: WIJZE.CODE,
    verwijzing: {
      soort: h.soort, identificatie: h.code, statcode, stelsel: h.stelsel, jaargang: jg,
    },
    grens_opvraagbaar: codeRoute === undefined ? false : codeRoute,
    waarom: codeRoute === false
      ? `de identiteit staat vast, maar de grens van een ${h.soort} is bij CBS Gebiedsindelingen niet ` +
        'op code op te vragen: statcode is niet bevraagbaar en de jaargang past niet op één pagina ' +
        '(gemeten: 1000 features met een next-link). Gebruik een punt voor de geometrie.'
      : null,
  });
}

/** Een gebiedswaarde van de CBS-adapter naar een entiteit. */
export function uitAdapterWaarde(waarde, { bron = null, bron_url = null, mag = null } = {}) {
  const w = waarde || {};
  if (!w.identificatie) return { ok: false, waarom: 'de adapterwaarde draagt geen identificatie' };
  return maakGebied({
    soort: w.rubriek,
    identificatie: w.identificatie,
    naam: w.naam,
    jaargang: w.jaarcode ?? null,
    geldig_van: w.startdatum || null,
    geldig_tot: w.einddatum || null,
    bron: bron || 'CBS Gebiedsindelingen (PDOK OGC API Features)',
    bron_url,
    mag,
    herkomst: HERKOMST.VASTGESTELD_FEIT,
    extra: {
      identificatie_jaar_bron: w.identificatie_jaar || null,
      stelsel_geometrie: w.stelsel || null,
      bbox: w.bbox || null,
      geometrie: w.geometrie || null,
    },
  });
}

/**
 * De volledige resolutie: code, naam of punt.
 *
 * Het netwerk wordt alleen geraakt waar dat nodig is, en nooit voor een vraag
 * die zonder netwerk al onbeantwoordbaar is.
 *
 * @param {object} vraag
 * @param {string} vraag.soort
 * @param {string} [vraag.code]
 * @param {string} [vraag.naam]
 * @param {number[]} [vraag.punt]   [x, y]
 * @param {string} [vraag.stelsel]  'RD' (standaard) of 'WGS84'
 * @param {number} [vraag.jaargang]
 * @param {object} [omgeving]
 * @param {function} [omgeving.zoeker]      de CBS-adapter; injecteerbaar voor tests
 * @param {object}   [omgeving.register]    { gemeenten, provincies } uit data/geo
 * @param {boolean}  [omgeving.metGeometrie]
 */
export async function resolveerGebied({
  soort, code = null, naam = null, punt = null, stelsel = 'RD',
  jaargang = new Date().getFullYear(), historisch = false,
} = {}, {
  zoeker = cbsGebied, register = null, metGeometrie = false,
} = {}) {
  if (!SOORTEN[soort]) {
    return antwoord(ZEKERHEID.GEWEIGERD, { waarom: `'${soort}' is geen bekende gebiedssoort; bekend zijn: ${Object.keys(SOORTEN).join(', ')}` });
  }
  if (!code && !naam && !Array.isArray(punt)) {
    return antwoord(ZEKERHEID.GEWEIGERD, {
      waarom: 'geef een code, een naam of een punt; zonder sleutel is elke treffer willekeurig',
    });
  }
  if (soort === 'land') {
    return antwoord(ZEKERHEID.GEWEIGERD, {
      waarom:
        'voor een land is in deze repo geen gebiedsbron gemeten (CBS Gebiedsindelingen heeft geen ' +
        'landcollectie); gebruik LAND_NL uit entiteiten.mjs',
    });
  }
  if (soort === 'bedrijventerrein') {
    return antwoord(ZEKERHEID.GEWEIGERD, {
      waarom:
        'een bedrijventerrein komt niet uit CBS Gebiedsindelingen maar uit IBIS ' +
        '(data/bewijs/bedrijventerreinen.json, gesleuteld op de kale gemeentecode); gebruik ' +
        'uitIbisTerrein() en resolveerNaamInLijst() op de terreinen van die gemeente',
    });
  }

  /* ---- 1 · een punt. De enige route die bij wijk en buurt werkt. ---- */
  if (Array.isArray(punt)) {
    const a = await zoeker({ rubriek: soort, punt, stelsel, jaarcode: jaargang, metGeometrie, historisch });
    return uitAdapterAntwoord(a, { soort, wijze: WIJZE.PUNT });
  }

  /* ---- 2 · een code ---- */
  if (code) {
    const c = resolveerCode(code, { soort, jaargang });
    if (c.zekerheid !== ZEKERHEID.EENDUIDIG) return c;
    if (!c.grens_opvraagbaar) return c;
    const a = await zoeker({ rubriek: soort, statcode: c.verwijzing.statcode, jaarcode: jaargang, metGeometrie, historisch });
    const uit = uitAdapterAntwoord(a, { soort, wijze: WIJZE.CODE });
    return { ...uit, verwijzing: c.verwijzing };
  }

  /* ---- 3 · een naam. Lokaal, want de bron kan niet op naam filteren. ---- */
  const lijst = lijstUitRegister(soort, register);
  if (!lijst.ok) return antwoord(ZEKERHEID.GEWEIGERD, { waarom: lijst.waarom });
  const n = resolveerNaamInLijst(lijst.rijen, {
    naam, soort,
    aliassenVan: (r) => r.aliassen || [],
    weergave_toegestaan: lijst.weergave_toegestaan,
  });
  if (n.zekerheid !== ZEKERHEID.EENDUIDIG) return n;
  /* Eén kandidaat uit het eigen register: nu pas naar de bron, en met de CODE
     als sleutel. De naam uit dat register mag immers geen veld worden. */
  const k = n.kandidaten[0];
  const a = await zoeker({ rubriek: soort, statcode: k.identificatie, jaarcode: jaargang, metGeometrie, historisch });
  const uit = uitAdapterAntwoord(a, { soort, wijze: n.wijze });
  return { ...uit, kandidaten: n.kandidaten };
}

function uitAdapterAntwoord(a, { soort, wijze }) {
  if (!a || typeof a !== 'object') {
    return antwoord(ZEKERHEID.GEEN, { wijze, waarom: 'de bron gaf geen antwoord in de verwachte vorm' });
  }
  if (a.status === STATUS.GEWEIGERD) {
    return { ...antwoord(ZEKERHEID.GEWEIGERD, { wijze, waarom: a.waarom }), bron: a.bron, bron_url: a.bron_url };
  }
  if (a.status === STATUS.FOUT) {
    /* Een storing is geen leeg register. Dit mag NOOIT als 'niet gevonden'
       eindigen; dat is dezelfde regel als in bronnen.mjs. */
    return {
      ...antwoord(ZEKERHEID.GEEN, { wijze, waarom: a.waarom }),
      status: STATUS.FOUT, bron: a.bron, bron_url: a.bron_url,
    };
  }
  if (a.status === STATUS.GEMETEN && a.waarde) {
    const e = uitAdapterWaarde(a.waarde, { bron: a.bron, bron_url: a.bron_url, mag: a.mag });
    if (!e.ok) return antwoord(ZEKERHEID.GEEN, { wijze, waarom: e.waarom });
    return {
      ...antwoord(ZEKERHEID.EENDUIDIG, { wijze }),
      gebied: e.gebied,
      kandidaten: [kandidaat({ ...a.waarde, statcode: a.waarde.identificatie, statnaam: a.waarde.naam }, { soort })],
      voorbehoud: a.voorbehoud || null,
      bron: a.bron, bron_url: a.bron_url, mag: a.mag,
    };
  }
  if (Array.isArray(a.kandidaten) && a.kandidaten.length > 1) {
    return {
      ...antwoord(ZEKERHEID.MEERDUIDIG, { wijze, waarom: a.waarom }),
      kandidaten: a.kandidaten.map((k) => kandidaat({ statcode: k.identificatie, statnaam: k.naam }, { soort })),
    };
  }
  return {
    ...antwoord(ZEKERHEID.GEEN, { wijze, waarom: a.waarom || 'de bron kent dit gebied niet' }),
    verlopen: a.verlopen || null,
    suggestie_jaargang: a.suggestie?.jaarcode ?? null,
    bron: a.bron, bron_url: a.bron_url,
  };
}

/* Welke eigen lijst hoort bij welke soort? Alleen gemeente en provincie hebben
   er een; voor wijk en buurt draagt deze repo GEEN register (gemeten: data/geo
   bevat bestuurlijke-gebieden.json, bron.json, gemeenten.json,
   plaatsresolutie.json en provincies.json). Dat is een weigering en geen nul. */
function lijstUitRegister(soort, register) {
  if (!register) {
    return { ok: false, waarom: 'er is geen register meegegeven; een naam is zonder lijst niet op te lossen' };
  }
  if (soort === 'gemeente') {
    const rijen = register.bestuurlijk?.per_gemeente
      ? Object.entries(register.bestuurlijk.per_gemeente).map(([code, v]) => ({
        gemeentecode: code, naam: v.naam, provincie: v.provincie, aliassen: [],
      }))
      : (register.gemeenten?.gemeenten || register.gemeenten || []);
    if (!rijen.length) return { ok: false, waarom: 'het meegegeven gemeenteregister is leeg' };
    /* Bestuurlijke Gebieden (Kadaster) draagt CC BY 4.0 en mag wél in een
       document; de Locatieserver niet. Welke van de twee het is, bepaalt of de
       naam mag worden weergegeven. */
    return { ok: true, rijen, weergave_toegestaan: Boolean(register.bestuurlijk?.per_gemeente) };
  }
  if (soort === 'provincie') {
    const rijen = (register.provincies?.provincies || register.provincies || []).map((p) => ({
      statcode: p.provinciecode, naam: p.naam, aliassen: p.aliassen || [],
    }));
    if (!rijen.length) return { ok: false, waarom: 'het meegegeven provincieregister is leeg' };
    return { ok: true, rijen, weergave_toegestaan: false };
  }
  return {
    ok: false,
    waarom:
      `deze repo draagt geen ${soort}register, dus een ${soort} is niet op naam op te lossen. ` +
      `Gebruik een punt (de enige route die bij ${soort} werkt) of een WK/BU-code.`,
  };
}
