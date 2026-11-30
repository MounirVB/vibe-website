/* ============================================================================
   SYNC — ACTUALITEIT PER BRON EN PER DATASET
   ----------------------------------------------------------------------------
   Drie vragen, in deze volgorde: wanneer is deze dataset voor het laatst
   gemeten, hoe lang mag hij meegaan, en wat gebeurt er als hij verloopt.

   WAAROM DIT NIET EEN TWEEDE ACTUALITEITSLAAG IS.
   `integratiebeheer.mjs` kan dit al: het draagt per bron een
   `actualisatie: { dagen, grond }`, en `isVerouderd()`, `statusVan()` en
   `actualiteitswaarschuwingen()` rekenen daarmee. Alleen: die functies lezen
   een LOOPTIJDSTAAT — een object met `laatste_ok` per bron, bijgehouden door
   een synchronisatieproces. Dat proces draait hier niet. Gevolg: in deze
   repository is die staat leeg, en dan geeft `statusVan()` voor élke bron
   GECONFIGUREERD ("alles staat klaar, er is nog nooit gesynchroniseerd") —
   terwijl er gecommitte bewijsbestanden op schijf staan met een ophaaldatum
   van 10 oktober.

   DIT BESTAND SLUIT DAT GAT MET `staatUitSchijf()`. De meetdatum die in de
   dataset zelf staat, wordt de `laatste_ok` van zijn bron, en de inhoudshash
   van `actualisatie.mjs` wordt de `dataversie`. Daarna werkt de bestaande
   laag op de werkelijke toestand, en hoeft hier niets te worden nagebouwd.

   DE BEVINDING DIE DIT OPLEVERT, EN WAAROM ZIJ HET NUT DRAAGT.
   `isVerouderd()` geeft met opzet `false` wanneer er nooit is gesynchroniseerd
   — "nooit gesynchroniseerd is GECONFIGUREERD, niet VEROUDERD". Dat is in die
   module een juiste keuze: een poort die vuurt op een bron die nog nooit heeft
   gelopen, vuurt bij elke verse installatie. Maar een DATASET die op schijf
   staat zonder meetdatum valt daarmee in een gat: hij is niet verouderd, hij
   is niet actueel, en hij komt in geen enkele lijst voor. Deze laag geeft die
   bestanden een eigen oordeel — GEEN_MEETDATUM — en noemt ze met naam. Stil
   als actueel behandelen is de enige uitkomst die hier verboden is.
   ========================================================================== */
import { BRONREGISTER, bronsleutels, beginstaat, meldGeslaagd, statusVan, isVerouderd, ouderdomDagen, GROND } from '../rapport/integratiebeheer.mjs';
import { INTEGRATIESTATUS } from '../rapport/contracten.mjs';
import { inhoudshash, actualiteitswaarschuwingen } from '../rapport/actualisatie.mjs';
import { datasets, datasetgebruik, datasetBronnen, bouwGraaf } from './graaf.mjs';
import { herkomstVan, leesDataset } from './datasetherkomst.mjs';

const DAG_MS = 24 * 60 * 60 * 1000;

/**
 * De peildag als MOMENT: middernacht UTC van de dag waarin `nu` valt.
 *
 * WAAROM DIT GEEN COSMETICA IS. De meetdatums in de datasets zijn dagen
 * (`2026-10-10`), en zij worden gelezen als `…T00:00:00Z`. Wanneer de peilzijde
 * de KLOK gebruikt, schuift elk ouderdomsgetal binnen dezelfde peildag mee:
 * dezelfde bron stond vanmorgen op 21,6 dagen te laat en vanmiddag op 21,7,
 * terwijl de uitvoer in beide gevallen `peildatum 2026-11-30` boven zich heeft.
 * Een lezer die dat getal nameet, vindt het dan mis — en dat is schadelijker
 * dan geen getal. Met middernacht UTC is het verschil tussen twee dagen een
 * heel aantal dagen, en is elk getal binnen de peildag reproduceerbaar.
 *
 * `peildatum` in de uitvoer komt uit dezelfde UTC-dag (`toISOString()`), dus
 * de twee kunnen niet uiteenlopen.
 */
export function peilmoment(nu = Date.now()) {
  const d = new Date(nu);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/** Het oordeel per dataset. Vijf waarden, en het verschil doet ertoe. */
export const ACTUALITEIT = {
  ACTUEEL: 'ACTUEEL',                 // meetdatum bekend en binnen de houdbaarheid
  VEROUDERD: 'VEROUDERD',             // meetdatum bekend en voorbij de houdbaarheid
  GEEN_HOUDBAARHEID: 'GEEN_HOUDBAARHEID', // meetdatum bekend, maar de bron heeft geen klok
  GEEN_MEETDATUM: 'GEEN_MEETDATUM',   // noemt een bron, maar geen moment. DE BEVINDING.
  GEEN_HERKOMST: 'GEEN_HERKOMST',     // noemt geen bron en geen datum: redactie of configuratie
};

/* ======================================================= de staat uit de data */

/**
 * Een looptijdstaat voor `integratiebeheer.mjs`, gevuld uit de bestanden op
 * schijf in plaats van uit een synchronisatieproces.
 *
 * `dataversie` is de ECHTE inhoudshash uit `actualisatie.mjs` en geen
 * plaatshouder. Daardoor kan `actualiseer()` straks met deze staat vergelijken
 * en zien dat er niets is gewijzigd — dat is precies de short-circuit waar die
 * module op is gebouwd.
 *
 * Bronnen die `meldGeslaagd()` WEIGERT (TenneT staat vast op UITGESCHAKELD,
 * want een geslaagde synchronisatie vastleggen zou betekenen dat wij data
 * hebben opgehaald die wij niet mogen hebben) komen terug in `geweigerd`, met
 * de reden. Niet stil overslaan: het is een juridische grens en geen detail.
 */
export function staatUitSchijf({ nu = peilmoment() } = {}) {
  nu = peilmoment(nu);              // de peildag is de eenheid; zie peilmoment()
  const staat = beginstaat();
  const ds = datasetBronnen();
  const geweigerd = [];
  const gebruikt = [];

  /* Per bron de OUDSTE meetdatum van zijn datasets. Een bron met twee
     bestanden is zo oud als zijn oudste bestand: de rapportage gebruikt ze
     allebei, en het jongste bestand maakt het oudste niet actueel. */
  const perBron = new Map();
  for (const d of ds.values()) {
    for (const bron of d.sleutels || []) {
      const h = herkomstVan(d.dataset);
      if (!h.oudste) continue;
      const vorig = perBron.get(bron);
      if (!vorig || h.oudste < vorig.datum) {
        perBron.set(bron, { datum: h.oudste, dataset: d.dataset });
      }
    }
  }

  for (const [bron, info] of perBron) {
    const t = Date.parse(`${info.datum}T00:00:00Z`);
    if (!Number.isFinite(t)) continue;
    const json = leesDataset(info.dataset);
    try {
      meldGeslaagd(staat, bron, { dataversie: inhoudshash(json), nu: t });
      gebruikt.push({ bron, datum: info.datum, dataset: info.dataset });
    } catch (e) {
      geweigerd.push({ bron, dataset: info.dataset, waarom: e.message });
    }
  }
  return { staat, gebruikt, geweigerd, nu };
}

/* ================================================================ per dataset */

/** De houdbaarheid die bij een dataset hoort, uit het register van zijn bron. */
function houdbaarheidVan(sleutels) {
  for (const s of sleutels) {
    const dagen = BRONREGISTER[s]?.actualisatie?.dagen;
    if (dagen) return { dagen, grond: BRONREGISTER[s].actualisatie.grond, bron: s };
  }
  const eerste = sleutels[0];
  return {
    dagen: null,
    grond: eerste ? (BRONREGISTER[eerste]?.actualisatie?.grond || GROND.GEEN_KLOK) : GROND.GEEN_KLOK,
    bron: eerste || null,
  };
}

/**
 * Actualiteit per dataset: wanneer gemeten, hoe lang houdbaar, en wat er
 * omvalt als hij verloopt.
 *
 * `gevolg_bij_verval` komt uit de graaf en het register en wordt hier niet
 * opnieuw bedacht: het is het gevolg van de BRON die dit bestand levert.
 */
export function actualiteitPerDataset({ nu = peilmoment(), graaf = null } = {}) {
  nu = peilmoment(nu);              // ook een meegegeven klok wordt een peildag
  const g = graaf || bouwGraaf();
  const gebruik = g.datasets;
  const ds = g.datasetbronnen;
  const uit = [];

  for (const pad of datasets()) {
    const h = herkomstVan(pad);
    const info = ds.get(pad);
    const sleutels = info?.sleutels || [];
    const hb = houdbaarheidVan(sleutels);
    const ouderdom = h.oudste
      ? Math.round(((nu - Date.parse(`${h.oudste}T00:00:00Z`)) / DAG_MS) * 10) / 10
      : null;

    let oordeel;
    if (!h.oudste && !sleutels.length && h.soort === 'GEEN_HERKOMST') oordeel = ACTUALITEIT.GEEN_HERKOMST;
    else if (!h.oudste) oordeel = ACTUALITEIT.GEEN_MEETDATUM;
    else if (!hb.dagen) oordeel = ACTUALITEIT.GEEN_HOUDBAARHEID;
    else oordeel = ouderdom > hb.dagen ? ACTUALITEIT.VEROUDERD : ACTUALITEIT.ACTUEEL;

    const bronInfo = hb.bron ? g.bronnen.get(hb.bron) : null;
    uit.push({
      dataset: pad,
      oordeel,
      meetdatum: h.oudste,
      meetvelden: h.datums.map((d) => `${d.veld}=${d.waarde}`),
      ouderdom_dagen: ouderdom,
      houdbaarheid_dagen: hb.dagen,
      houdbaarheid_grond: hb.grond,
      bron: hb.bron,
      bovenstrooms: info?.bovenstrooms || [],
      gelezen_door: gebruik.get(pad)?.gelezen_door || [],
      geschreven_door: gebruik.get(pad)?.geschreven_door || [],
      /* Wat er gebeurt bij verval is NIET hetzelfde als wat er gebeurt bij
         wegvallen. Een verouderd bestand blijft werken en toont oude getallen;
         daarom staat hier het gevolg van de BRON erbij én de nadrukkelijke
         toevoeging dat verval geen storing is. */
      gevolg_van_wegvallen: hb.bron ? BRONREGISTER[hb.bron]?.gevolg || null : null,
      bij_verval: h.oudste
        ? 'het bestand blijft werken en de rapportage blijft GEREED; de getallen zijn dan oud '
          + 'zonder dat het document dat zegt'
        : 'niet te bepalen: zonder meetdatum is er geen moment waarop dit bestand verloopt',
      modules: bronInfo ? bronInfo.modules.map((m) => m.module) : [],
      generatoren: bronInfo ? bronInfo.generatoren : [],
    });
  }
  return uit;
}

/* =================================================================== per bron */

/**
 * Actualiteit per bron, met de bestaande laag als rekenkern.
 *
 * `statusVan()` en `actualiteitswaarschuwingen()` komen onveranderd uit
 * `integratiebeheer.mjs` en `actualisatie.mjs`; wat deze functie toevoegt is de
 * STAAT waarmee zij gevoed worden en de datasets waarop dat oordeel rust.
 */
export function actualiteitPerBron({ nu = peilmoment(), omgeving = process.env, graaf = null } = {}) {
  /* Normaliseren GEBEURT HIER en niet alleen in de standaardwaarde: anders
     geeft dezelfde peildatum vanmorgen en vanmiddag verschillende getallen
     zodra een aanroeper zelf een moment meegeeft. */
  nu = peilmoment(nu);
  const g = graaf || bouwGraaf();
  const { staat, geweigerd } = staatUitSchijf({ nu });
  const ds = g.datasetbronnen;

  const perBron = new Map();
  for (const d of ds.values()) {
    for (const bron of d.sleutels || []) {
      if (!perBron.has(bron)) perBron.set(bron, []);
      perBron.get(bron).push(d.dataset);
    }
  }

  const rijen = bronsleutels().map((s) => {
    const b = BRONREGISTER[s];
    const eigenDatasets = perBron.get(s) || [];
    const metingen = eigenDatasets.map((p) => herkomstVan(p));
    const oudste = metingen.map((m) => m.oudste).filter(Boolean).sort()[0] || null;
    const zonderDatum = metingen.filter((m) => !m.oudste).map((m) => m.dataset);
    const oud = ouderdomDagen(s, staat, nu);
    const info = g.bronnen.get(s);

    return {
      bron: s,
      naam: b.naam,
      status: statusVan(s, staat, { nu, omgeving }),
      opslag: b.opslag,
      datasets: eigenDatasets,
      datasets_zonder_meetdatum: zonderDatum,
      meetdatum: oudste,
      ouderdom_dagen: oud === null ? null : Math.round(oud * 10) / 10,
      houdbaarheid_dagen: b.actualisatie?.dagen ?? null,
      houdbaarheid_grond: b.actualisatie?.grond ?? GROND.GEEN_KLOK,
      verouderd: isVerouderd(s, staat, nu),
      te_laat_dagen: b.actualisatie?.dagen && oud !== null
        ? Math.round((oud - b.actualisatie.dagen) * 10) / 10
        : null,
      gevolg_van_wegvallen: b.gevolg,
      modules: info ? info.modules.map((m) => m.module) : [],
      generatoren: info ? info.generatoren : [],
      /* HET GAT WAAR DIT BESTAND VOOR BESTAAT. Een bron met een gecommitte
         kopie zonder meetdatum krijgt van `statusVan()` GECONFIGUREERD, en dat
         leest als "klaar om te gebruiken". Hier staat erbij dat er geen
         meetmoment is, zodat niemand dat als actueel leest. */
      oordeel: zonderDatum.length && !oudste
        ? ACTUALITEIT.GEEN_MEETDATUM
        : !oudste
          ? (eigenDatasets.length ? ACTUALITEIT.GEEN_MEETDATUM : ACTUALITEIT.GEEN_HERKOMST)
          : !b.actualisatie?.dagen
            ? ACTUALITEIT.GEEN_HOUDBAARHEID
            : isVerouderd(s, staat, nu) ? ACTUALITEIT.VEROUDERD : ACTUALITEIT.ACTUEEL,
      wat_nu: null,
    };
  });

  for (const r of rijen) r.wat_nu = watNu(r);

  return {
    nu: new Date(nu).toISOString().slice(0, 10),
    rijen,
    /* De bestaande waarschuwingslijst, nu op een gevulde staat. Zonder
       `staatUitSchijf()` is deze lijst altijd leeg, en dan lijkt elke bron in
       orde. */
    waarschuwingen: actualiteitswaarschuwingen(staat, { nu, omgeving }),
    geweigerd,
  };
}

function watNu(r) {
  switch (r.oordeel) {
    case ACTUALITEIT.VEROUDERD:
      return `${r.bron} opnieuw ophalen (${r.te_laat_dagen} dagen te laat). Bij een gelijke `
        + 'inhoudshash wordt er niets hergenereerd; zie invalidatie.mjs.';
    case ACTUALITEIT.GEEN_MEETDATUM:
      return 'een meetdatum aan dit bestand toevoegen (`ophaaldatum` of `bron_datum`). Zonder '
        + 'meetdatum is er geen enkele manier om te zien of dit gegeven nog klopt, en dan wordt het '
        + 'nooit ververst.';
    case ACTUALITEIT.GEEN_HOUDBAARHEID:
      return `de meetdatum is bekend (${r.meetdatum}), maar het register geeft deze bron geen `
        + 'actualisatiefrequentie. Zolang dat zo is, verloopt hij nooit en komt hij in geen '
        + 'enkele waarschuwing voor.';
    case ACTUALITEIT.GEEN_HERKOMST:
      return 'geen actie: deze bron levert vandaag geen bestand, dus er is niets te verversen.';
    default:
      return `geen actie tot ${r.houdbaarheid_dagen} dagen na ${r.meetdatum}.`;
  }
}

/* ================================================================ samenvatting */

export function actualiteitSamenvatting(opties = {}) {
  const perBron = actualiteitPerBron(opties);
  const perDataset = actualiteitPerDataset(opties);
  const tel = (lijst, oordeel) => lijst.filter((r) => r.oordeel === oordeel).length;
  return {
    peildatum: perBron.nu,
    bronnen: {
      actueel: tel(perBron.rijen, ACTUALITEIT.ACTUEEL),
      verouderd: tel(perBron.rijen, ACTUALITEIT.VEROUDERD),
      geen_meetdatum: tel(perBron.rijen, ACTUALITEIT.GEEN_MEETDATUM),
      geen_houdbaarheid: tel(perBron.rijen, ACTUALITEIT.GEEN_HOUDBAARHEID),
      geen_herkomst: tel(perBron.rijen, ACTUALITEIT.GEEN_HERKOMST),
    },
    datasets: {
      totaal: perDataset.length,
      actueel: tel(perDataset, ACTUALITEIT.ACTUEEL),
      verouderd: tel(perDataset, ACTUALITEIT.VEROUDERD),
      geen_meetdatum: tel(perDataset, ACTUALITEIT.GEEN_MEETDATUM),
      geen_houdbaarheid: tel(perDataset, ACTUALITEIT.GEEN_HOUDBAARHEID),
      geen_herkomst: tel(perDataset, ACTUALITEIT.GEEN_HERKOMST),
    },
    verouderde_bronnen: perBron.rijen.filter((r) => r.oordeel === ACTUALITEIT.VEROUDERD)
      .map((r) => ({ bron: r.bron, te_laat_dagen: r.te_laat_dagen, gevolg: r.gevolg_van_wegvallen, modules: r.modules })),
    datasets_zonder_meetdatum: perDataset.filter((r) => r.oordeel === ACTUALITEIT.GEEN_MEETDATUM)
      .map((r) => ({ dataset: r.dataset, bron: r.bron, gelezen_door: r.gelezen_door.length })),
    statusverdeling: perBron.rijen.reduce((acc, r) => {
      acc[r.status] = (acc[r.status] || 0) + 1;
      return acc;
    }, {}),
    status_actief: INTEGRATIESTATUS.ACTIEF,
  };
}
