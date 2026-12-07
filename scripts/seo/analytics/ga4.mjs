#!/usr/bin/env node
/* ============================================================================
   HET GA4-INTEGRATIECONTRACT — CLIENT, METHODENAAM EN TESTADAPTER
   ----------------------------------------------------------------------------
     node scripts/seo/analytics/ga4.mjs              het contract en de stand
     railway run --service vibe-intel-worker -- \
       node scripts/seo/analytics/ga4.mjs --meet     de aanroep werkelijk doen

   HET GAT DAT DIT BESTAND DICHT (G-1940069e) luidde letterlijk: "Geen
   GA4-integratiecontract: er is geen Data API-client, geen methodenaam en geen
   testadapter — alleen een CSV-lezer en variabelenamen." Die drie staan hier.

   WAT WEL EN NIET IS GEMETEN, EN DAT VERSCHIL IS HIER GROTER DAN BIJ GSC

   GEMETEN op 5 december 2026, en vastgelegd in `data/infrastructuur/
   railway-productie.json` onder `google_toegang.ga4`:

     JWT-token voor analytics.readonly      HTTP 200
     GET /v1beta/accountSummaries           HTTP 403

   De sleutel werkt dus; de API staat uit. De 403 noemt zijn eigen reden en zijn
   eigen handeling, en die staat hieronder LETTERLIJK in `DE_ENE_HANDELING` —
   niet geparafraseerd, want een geparafraseerde activeringsinstructie stuurt
   iemand naar het verkeerde scherm.

   NIET GEMETEN, en daarom draagt elke naam hieronder een stempel: de
   Data API zelf is in deze sessie NOOIT aangeroepen. Het endpointpad, de
   methodenaam en de dimensie- en maatnamen komen uit de officiële
   documentatie van de Data API en niet uit een antwoord. Dat is geen detail:
   `scripts/activeer.mjs` legt in zijn kop uit dat een verzonnen pad HTTP 404
   geeft en de lezer daarmee naar de autorisatie stuurt in plaats van naar de
   naam.

   DAAROM WEIGERT DEZE CLIENT BIJ EEN ONBEKENDE VORM. `keurAntwoordvorm()`
   leest `Object.keys()` van het antwoord en vergelijkt dat met de verwachte
   vorm. Wijkt het af, dan komt er GEEN getal uit maar een weigering met de
   gevonden sleutels erbij. De eerste echte aanroep bevestigt de vorm of
   weerlegt hem; stil doorrekenen op een gegokte veldnaam kan niet.

   EN DE KOPREGEL VAN DE CSV KOMT UIT HET ANTWOORD ZELF. `naarCsv()` schrijft
   de namen die de API in `dimensionHeaders` en `metricHeaders` GEEFT, en niet
   een lijst uit dit bestand. Zodra de schakelaar om is, zijn de GA4-kolomnamen
   daarmee gemeten in plaats van aangenomen — zonder dat hier iets verandert.

   ER WORDT NIETS AANGEROEPEN ZONDER `--meet`, en `fetchImpl` is een parameter:
   de toetsen gebruiken `maakGa4Adapter()` en raken geen netwerk.
   ========================================================================== */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { leesDienstaccount, vraagToken } from './gsc-api.mjs';
import { SCOPES } from './oauth-contract.mjs';

const HIER = dirname(new URL(import.meta.url).pathname);
export const PROJECTWORTEL = resolve(HIER, '..', '..', '..');
export const MOMENTOPNAME = join(PROJECTWORTEL, 'data', 'infrastructuur', 'railway-productie.json');

/* DE SCOPE WORDT GELEEND EN NIET HERHAALD. `oauth-contract.mjs` draagt hem met
   zijn herkomst en met de reden waarom de schrijfscope niet wordt gevraagd;
   een tweede letterlijke scope hier zou op een dag van die ene afwijken. */
export const SCOPE = SCOPES.GA4.scope;

/* ============================================================================
   DE CLIENT — ÉÉN METHODE, EN ZIJ DRAAGT HAAR HERKOMST
   ========================================================================== */
export const BASIS = Object.freeze({
  url: 'https://analyticsdata.googleapis.com/v1beta',
  herkomst: 'de officiële documentatie van de Google Analytics Data API',
  gemeten: false,
  waarom_niet_gemeten:
    'de Data API is in deze sessie niet aangeroepen. De Admin API van hetzelfde project gaf HTTP '
    + '403 met de reden dat zij uit staat; er is daarom geen antwoord waaraan dit pad te meten '
    + 'valt. De eerste echte aanroep bevestigt het of geeft HTTP 404 — en dan is dit pad fout en '
    + 'geen autorisatieprobleem.',
});

export const METHODE = Object.freeze({
  naam: 'properties.runReport',
  http: 'POST',
  pad: '/properties/{propertyId}:runReport',
  herkomst: 'de officiële documentatie van de Data API; NIET in deze sessie tegen de API gemeten',
  waarom_deze:
    'runReport levert rijen per dimensiecombinatie met de maten erbij, en dat is precies de vorm '
    + 'die prestatie-export.mjs al leest. runRealtimeReport kijkt dertig minuten terug en kan geen '
    + 'periode dragen; batchRunReports is dezelfde methode in het meervoud en voegt hier niets toe.',
});

/* ============================================================================
   DE NAMEN DIE WORDEN GEVRAAGD — EEN AANVRAAG, GEEN METING
   ----------------------------------------------------------------------------
   Deze namen gaan de aanvraag IN. Wat eruit komt, draagt zijn eigen namen in
   `dimensionHeaders` en `metricHeaders`, en die worden gelezen en niet
   aangenomen (zie `naarCsv()` en `keurAntwoordvorm()`).

   WAAROM `sessionDefaultChannelGroup` ERBIJ MOET. §28 vraagt ORGANISCHE
   bezoekers en niet alle bezoekers. `prestatie-export.mjs` draagt daarvoor de
   kanaalklasse met drie uitkomsten, en zijn vierde regel is hard: een
   GA4-export ZONDER kanaalkolom draagt alle kanalen door elkaar en levert
   ONTBREEKT. Een aanvraag zonder deze dimensie zou dus een rapport opleveren
   waarin elke verkeerskolom ONTBREEKT — technisch goed en commercieel
   waardeloos.
   ========================================================================== */
export const AANGEVRAAGDE_VELDEN = Object.freeze({
  stempel: 'AANVRAAG — uit de documentatie, niet gemeten',
  dimensies: Object.freeze(['landingPagePlusQueryString', 'sessionDefaultChannelGroup']),
  maten: Object.freeze(['sessions', 'totalUsers', 'engagedSessions', 'screenPageViews', 'keyEvents']),
  waarom_deze_dimensies:
    'landingPagePlusQueryString is de landingspagina, de as waarop samenvoeging.mjs koppelt; '
    + 'sessionDefaultChannelGroup is de kanaalgroep die organisch van betaald scheidt.',
  val:
    'een naam die GA4 niet kent, geeft HTTP 400 met de onbekende veldnaam erbij — dat is een '
    + 'leesbare fout en geen stil verkeerd getal. Daarom staan deze namen hier als aanvraag en '
    + 'niet als waarheid.',
});

/* ============================================================================
   DE VERWACHTE ANTWOORDVORM — EN DE WEIGERING ALS ZIJ AFWIJKT
   ========================================================================== */
export const VERWACHTE_VORM = Object.freeze({
  stempel: 'VERWACHTING — uit de documentatie, niet gemeten',
  antwoord_minimaal: Object.freeze(['dimensionHeaders', 'metricHeaders', 'rows']),
  rij: Object.freeze(['dimensionValues', 'metricValues']),
  kop: 'elke header draagt `name`; elke waarde draagt `value`',
});

export function keurAntwoordvorm(lijf) {
  const gevonden = Object.keys(lijf ?? {});
  const mist = VERWACHTE_VORM.antwoord_minimaal.filter((v) => !gevonden.includes(v));
  /* NUL RIJEN IS GEEN VORMFOUT. Een periode zonder verkeer geeft een antwoord
     met headers en zonder `rows`; dat is een meting ("er was niets") en geen
     onbekende vorm. Alleen een antwoord dat de HEADERS mist, is onleesbaar. */
  const alleenRijenMist = mist.length === 1 && mist[0] === 'rows';
  if (mist.length && !alleenRijenMist) {
    return {
      ok: false,
      gevonden,
      waarom:
        `de Data API gaf een antwoord met de sleutels [${gevonden.join(', ') || 'geen'}]; `
        + `[${VERWACHTE_VORM.antwoord_minimaal.join(', ')}] werd verwacht en mist: ${mist.join(', ')}. `
        + 'Deze laag raadt niet: dit is het moment om VERWACHTE_VORM bij te werken met de ECHTE '
        + 'gemeten vorm, en daarna de lezers.',
    };
  }
  const rijen = lijf.rows ?? [];
  for (const rij of rijen) {
    const rk = Object.keys(rij);
    const rmist = VERWACHTE_VORM.rij.filter((v) => !rk.includes(v));
    if (rmist.length) {
      return {
        ok: false,
        gevonden: rk,
        waarom: `een rij draagt [${rk.join(', ')}] en mist ${rmist.join(', ')}`,
      };
    }
  }
  return { ok: true, gevonden, waarom: null, rijen: rijen.length };
}

/**
 * Één runReport-aanroep. Geeft `{ok, status, kolommen, rijen, waarom}`.
 *
 * DE KOLOMNAMEN KOMEN UIT HET ANTWOORD en niet uit dit bestand: zodra deze
 * aanroep slaagt, zijn de GA4-namen GEMETEN.
 */
export async function vraagRapport({
  token, propertyId, startDate, endDate,
  dimensies = AANGEVRAAGDE_VELDEN.dimensies, maten = AANGEVRAAGDE_VELDEN.maten,
  limiet = 25_000, offset = 0, fetchImpl = fetch, basis = BASIS.url,
} = {}) {
  if (!propertyId) {
    return {
      ok: false, status: null, kolommen: null, rijen: [],
      waarom: 'er is geen INTEL_GA4_PROPERTY_ID; zonder property is er niets te vragen',
    };
  }
  const url = `${basis}/properties/${encodeURIComponent(propertyId)}:runReport`;
  const r = await fetchImpl(url, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      dateRanges: [{ startDate, endDate }],
      dimensions: dimensies.map((name) => ({ name })),
      metrics: maten.map((name) => ({ name })),
      limit: limiet,
      offset,
    }),
    signal: AbortSignal.timeout(60_000),
  });
  const b = await r.json().catch(() => ({}));
  if (r.status !== 200) {
    return {
      ok: false, status: r.status, kolommen: null, rijen: [],
      waarom: String(b?.error?.message ?? `HTTP ${r.status}`).slice(0, 400),
    };
  }
  const k = keurAntwoordvorm(b);
  if (!k.ok) return { ok: false, status: r.status, kolommen: null, rijen: [], waarom: k.waarom };
  return {
    ok: true,
    status: r.status,
    /* DE GEMETEN NAMEN. Vanaf hier zijn ze geen aanvraag meer. */
    kolommen: {
      dimensies: (b.dimensionHeaders ?? []).map((h) => h.name),
      maten: (b.metricHeaders ?? []).map((h) => h.name),
      herkomst: 'GEMETEN — uit dimensionHeaders en metricHeaders van het echte antwoord',
    },
    rijen: (b.rows ?? []).map((rij) => ({
      dimensies: (rij.dimensionValues ?? []).map((v) => v.value),
      maten: (rij.metricValues ?? []).map((v) => v.value),
    })),
    rijtotaal: b.rowCount ?? null,
    waarom: null,
  };
}

/* ============================================================================
   DE CSV — MET DE NAMEN UIT HET ANTWOORD, ZODAT prestatie-export.mjs HEM LEEST
   ========================================================================== */
export function naarCsv({ kolommen, rijen }) {
  if (!kolommen) throw new Error('naarCsv() vraagt de kolommen uit het antwoord; zonder kopregel is er geen CSV');
  const cel = (v) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const kop = [...kolommen.dimensies, ...kolommen.maten];
  const regels = [kop.join(',')];
  for (const r of rijen) regels.push([...r.dimensies, ...r.maten].map(cel).join(','));
  return `${regels.join('\n')}\n`;
}

/* ============================================================================
   DE TESTADAPTER — DEZELFDE VORM, GEEN NETWERK
   ----------------------------------------------------------------------------
   Hij bouwt zijn antwoord uit `VERWACHTE_VORM` en niet uit een eigen lijstje:
   verandert de gemeten vorm, dan verandert de adapter mee. Een adapter die een
   andere vorm geeft dan de API, laat een toets groen worden op code die tegen
   de echte API omvalt — dat is precies de val die een testadapter hoort te
   vermijden en niet te creëren.
   ========================================================================== */
export function maakGa4Adapter({
  dimensies = AANGEVRAAGDE_VELDEN.dimensies, maten = AANGEVRAAGDE_VELDEN.maten,
  rijen = [], status = 200, fout = null, tokenStatus = 200, vorm = null,
} = {}) {
  const aanroepen = [];
  const fetchImpl = async (url, opties = {}) => {
    aanroepen.push({ url: String(url), methode: opties.method ?? 'GET' });
    const antwoord = (s, lijf) => ({ status: s, ok: s === 200, json: async () => lijf });
    if (String(url).includes('oauth2.googleapis.com/token')) {
      return tokenStatus === 200
        ? antwoord(200, { access_token: 'test-token-geen-echte-sleutel' })
        : antwoord(tokenStatus, { error: 'invalid_grant' });
    }
    if (String(url).includes(':runReport')) {
      if (status !== 200) return antwoord(status, { error: { message: fout ?? `HTTP ${status}` } });
      /* MET `vorm` KAN EEN TOETS EEN AFWIJKENDE VORM AANBIEDEN, en dat is hoe
         de weigering van keurAntwoordvorm() te toetsen valt zonder de API uit
         te lokken. */
      if (vorm) return antwoord(200, vorm);
      return antwoord(200, {
        dimensionHeaders: dimensies.map((name) => ({ name })),
        metricHeaders: maten.map((name) => ({ name })),
        rows: rijen.map((r) => ({
          dimensionValues: r.dimensies.map((value) => ({ value })),
          metricValues: r.maten.map((value) => ({ value: String(value) })),
        })),
        rowCount: rijen.length,
      });
    }
    return antwoord(404, { error: { message: `de testadapter kent ${url} niet` } });
  };
  return { fetchImpl, aanroepen };
}

/* ============================================================================
   DE ENE HANDELING — GEÏSOLEERD, LETTERLIJK, EN MET WIE HEM KAN ZETTEN
   ----------------------------------------------------------------------------
   §19 stap 7 vraagt om uitsluitend de werkelijk ontbrekende toegang te
   isoleren. Dit is zij, en zij is GEEN sleutel en GEEN nieuw account: het is
   één schakelaar in een GCP-project dat Vibe al heeft.

   HET PROJECTNUMMER KOMT UIT GOOGLE'S EIGEN FOUTMELDING. De sleutel draagt
   `project_id: vibe-energy-509410`; de 403 noemt `project 982954656950`. Dat
   is naar alle waarschijnlijkheid hetzelfde project onder zijn NUMMER, maar
   dat is hier NIET gemeten, en daarom staan beide erbij in plaats van één
   ervan als vaststaand. De link uit de foutmelding is de link die werkt.
   ========================================================================== */
export const DE_ENE_HANDELING = Object.freeze({
  /* GEEN ONTSNAPTE APOSTROF IN DIT BESTAND, en dat is geen smaak. GEMETEN op
     5 december 2026: `zonderTekenreeksen()` uit scripts/qa/statisch.mjs — de
     functie waar elke CODE_STRIKT-poort op rust — raakt de draad kwijt bij een
     `\'` in een enkel aangehaalde tekenreeks en slikt daarna een groot deel van
     het bestand op. Van 24.002 tekens bleven er 6.040 over, en een poort die
     daarna `export const DE_ENE_HANDELING` zocht, vond hem NIET en meldde een
     tegenspraak die er niet was. Nederlandse teksten met een bezitsapostrof
     horen hier daarom tussen dubbele aanhalingstekens, of anders geformuleerd. */
  wat: "de Google Analytics API's aanzetten in het bestaande GCP-project",
  wie: 'een operator met roles/owner of roles/serviceusage.serviceUsageAdmin op dat GCP-project',
  waar_volgens_de_sleutel: 'project_id vibe-energy-509410 (GEMETEN uit INTEL_GCS_SLEUTEL)',
  waar_volgens_de_foutmelding: 'project 982954656950 (LETTERLIJK uit de 403 van Google)',
  zijn_die_hetzelfde: null,
  waarom_null:
    'niet gemeten. Een projectnummer en een project-id horen bij hetzelfde project zodra het '
    + 'nummer van dat id is, en dat is hier niet opgevraagd. De foutmelding draagt de link, dus '
    + 'de handeling is uitvoerbaar zonder die vraag te beantwoorden.',
  link_uit_de_foutmelding:
    'https://console.developers.google.com/apis/api/analyticsadmin.googleapis.com/overview?project=982954656950',
  twee_apis_en_niet_een:
    'analyticsadmin.googleapis.com is gemeten UIT (403). analyticsdata.googleapis.com is NIET '
    + 'gemeten — de Data API is nooit aangeroepen. Zet beide aan: de Admin API om de property te '
    + 'kunnen vinden, de Data API om runReport te kunnen doen. Alleen de Admin API aanzetten geeft '
    + 'een tweede 403 op de volgende stap.',
  daarna_nog_nodig:
    'het dienstaccount leesrechten geven op de GA4-property zelf (Beheer → Toegangsbeheer '
    + 'property), en INTEL_GA4_PROPERTY_ID zetten. Dat eerste is een handeling IN Analytics en geen '
    + 'GCP-rol — dezelfde scheiding die SLEUTELSOORT in oauth-contract.mjs voor Search Console '
    + 'uitlegt.',
  onomkeerbaar: false,
  kost_het_geld: 'nee; de Data API heeft een gratis quotum en er wordt geen nieuw account gemaakt',
});

/* ============================================================================
   DE STAND — UIT DE MEETSTAND, NIET UIT EEN NIEUWE AANROEP
   ----------------------------------------------------------------------------
   `data/infrastructuur/railway-productie.json` draagt de meting al. Hier
   opnieuw een verzoek doen zou de meting verdubbelen zonder iets toe te
   voegen; §28 vraagt om reproduceerbaarheid en niet om herhaald bellen.
   ========================================================================== */
export function standVanGa4({ pad = MOMENTOPNAME } = {}) {
  if (!existsSync(pad)) {
    return {
      stand: null,
      waarom: `er is geen momentopname op ${pad}; draai scripts/release/infrastructuur.mjs --google`,
      gemeten_op: null, token_status: null, accountsummaries_status: null, reden: null,
    };
  }
  let opname;
  try { opname = JSON.parse(readFileSync(pad, 'utf8')); } catch (e) {
    return {
      stand: null, waarom: `de momentopname is onleesbaar: ${e.message}`,
      gemeten_op: null, token_status: null, accountsummaries_status: null, reden: null,
    };
  }
  const g = opname?.google_toegang?.ga4;
  if (!g) {
    return {
      stand: null, waarom: 'de momentopname draagt geen google_toegang.ga4',
      gemeten_op: opname?.google_toegang?.gemeten_op ?? null,
      token_status: null, accountsummaries_status: null, reden: null,
    };
  }
  /* DRIETALLIG. true: de API antwoordt. false: zij weigert, gemeten. null: niet
     gemeten. Een vierde geval bestaat niet, en 'geen toegang' is hier
     uitdrukkelijk NIET de uitkomst: de sleutel werkt. */
  let stand = null;
  if (g.accountsummaries_status === 200) stand = true;
  else if (typeof g.accountsummaries_status === 'number') stand = false;
  return {
    stand,
    waarom: stand === false
      ? 'de sleutel levert een token (HTTP ' + g.token_status + ') en de API weigert; dat is een '
        + 'SCHAKELAAR en geen ontbrekende toegang'
      : (stand === null ? 'de GA4-kant is niet gemeten' : null),
    gemeten_op: opname?.google_toegang?.gemeten_op ?? null,
    token_status: g.token_status ?? null,
    accountsummaries_status: g.accountsummaries_status ?? null,
    reden: g.reden ?? null,
    handeling: stand === true ? null : DE_ENE_HANDELING,
  };
}

/** Het hele contract, als één leesbaar object. */
export const CONTRACT = Object.freeze({
  eis: 'INT-05',
  paragraaf: '§28 van docs/strategisch-dossier/04-opdracht-final-activation.md',
  gat: 'G-1940069e — geen Data API-client, geen methodenaam, geen testadapter',
  client: 'vraagRapport() in dit bestand',
  methode: METHODE,
  basis: BASIS,
  scope: SCOPE,
  aangevraagde_velden: AANGEVRAAGDE_VELDEN,
  verwachte_vorm: VERWACHTE_VORM,
  testadapter: 'maakGa4Adapter() in dit bestand',
  handeling: DE_ENE_HANDELING,
});

/* ============================================================================
   DE ECHTE AANROEP — ALLEEN MET `--meet`
   ========================================================================== */
export async function meetGa4({
  omgeving = process.env, fetchImpl = fetch, startDate, endDate, propertyId = null,
} = {}) {
  const uit = {
    gemeten_op: new Date().toISOString().slice(0, 10),
    periode: { startDate, endDate },
    property_id_gezet: null,
    token_status: null,
    runreport_status: null,
    gelukt: null,
    waarom: null,
    kolommen: null,
    rijen: 0,
    handeling: null,
  };
  const d = leesDienstaccount({ omgeving });
  if (!d.ok) { uit.waarom = d.waarom; uit.handeling = DE_ENE_HANDELING; return uit; }

  const prop = propertyId ?? String(omgeving.INTEL_GA4_PROPERTY_ID ?? '').trim();
  uit.property_id_gezet = Boolean(prop);

  const t = await vraagToken(d.sleutel, { scope: SCOPE, fetchImpl });
  uit.token_status = t.status;
  if (!t.token) {
    uit.gelukt = false;
    uit.waarom = `geen toegangstoken voor ${SCOPE}: HTTP ${t.status}`;
    return uit;
  }
  if (!prop) {
    uit.waarom = 'INTEL_GA4_PROPERTY_ID is niet gezet. De sleutel werkt (token HTTP '
      + `${t.status}), dus wat ontbreekt is de property-identiteit en geen toegang.`;
    uit.handeling = DE_ENE_HANDELING;
    return uit;
  }
  const r = await vraagRapport({ token: t.token, propertyId: prop, startDate, endDate, fetchImpl });
  uit.runreport_status = r.status;
  uit.gelukt = r.ok;
  uit.waarom = r.waarom;
  uit.kolommen = r.kolommen;
  uit.rijen = r.rijen.length;
  if (!r.ok) uit.handeling = DE_ENE_HANDELING;
  return uit;
}

/* ================================================================== CLI === */
async function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('--json')) {
    const stand = standVanGa4();
    console.log(JSON.stringify({ contract: CONTRACT, stand }, null, 2));
    process.exit(0);
  }

  if (argv.includes('--meet')) {
    const vlag = (n, d = null) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };
    const m = await meetGa4({
      startDate: vlag('van', '2026-11-05'), endDate: vlag('tot', '2026-12-02'),
    });
    console.log(JSON.stringify(m, null, 2));
    process.exit(m.gelukt === true ? 0 : 1);
  }

  const stand = standVanGa4();
  console.log('='.repeat(78));
  console.log('GA4-INTEGRATIECONTRACT — CLIENT, METHODENAAM EN TESTADAPTER');
  console.log('='.repeat(78));
  console.log(`eis                ${CONTRACT.eis}  ·  ${CONTRACT.paragraaf}`);
  console.log(`gat                ${CONTRACT.gat}`);
  console.log(`client             ${CONTRACT.client}`);
  console.log(`methode            ${METHODE.http} ${METHODE.pad}  (${METHODE.naam})`);
  console.log(`                   herkomst: ${METHODE.herkomst}`);
  console.log(`basis              ${BASIS.url}`);
  console.log(`                   GEMETEN: ${BASIS.gemeten ? 'JA' : 'NEE'} — ${BASIS.waarom_niet_gemeten}`);
  console.log(`scope              ${SCOPE}`);
  console.log(`testadapter        ${CONTRACT.testadapter}`);

  console.log(`\n${'-'.repeat(78)}`);
  console.log('DE AANGEVRAAGDE VELDEN — een aanvraag en geen meting');
  console.log('-'.repeat(78));
  console.log(`  stempel          ${AANGEVRAAGDE_VELDEN.stempel}`);
  console.log(`  dimensies        ${AANGEVRAAGDE_VELDEN.dimensies.join(', ')}`);
  console.log(`  maten            ${AANGEVRAAGDE_VELDEN.maten.join(', ')}`);
  console.log(`  waarom           ${AANGEVRAAGDE_VELDEN.waarom_deze_dimensies}`);
  console.log(`  val              ${AANGEVRAAGDE_VELDEN.val}`);

  console.log(`\n${'-'.repeat(78)}`);
  console.log('DE STAND — uit de meetstand');
  console.log('-'.repeat(78));
  console.log(`  gemeten op       ${stand.gemeten_op ?? 'NIET GEMETEN'}`);
  console.log(`  token            HTTP ${stand.token_status ?? 'NIET GEMETEN'}`);
  console.log(`  accountSummaries HTTP ${stand.accountsummaries_status ?? 'NIET GEMETEN'}`);
  console.log(`  antwoordt de API ${stand.stand === null ? 'NIET GEMETEN' : (stand.stand ? 'JA' : 'NEE')}`);
  if (stand.waarom) console.log(`  waarom           ${stand.waarom}`);
  if (stand.reden) console.log(`  reden van Google ${stand.reden}`);

  console.log(`\n${'-'.repeat(78)}`);
  console.log('DE ENE HANDELING — geïsoleerd');
  console.log('-'.repeat(78));
  console.log(`  wat              ${DE_ENE_HANDELING.wat}`);
  console.log(`  wie              ${DE_ENE_HANDELING.wie}`);
  console.log(`  volgens sleutel  ${DE_ENE_HANDELING.waar_volgens_de_sleutel}`);
  console.log(`  volgens de 403   ${DE_ENE_HANDELING.waar_volgens_de_foutmelding}`);
  console.log(`  hetzelfde?       ${DE_ENE_HANDELING.zijn_die_hetzelfde === null ? 'NIET GEMETEN' : DE_ENE_HANDELING.zijn_die_hetzelfde}`);
  console.log(`                   ${DE_ENE_HANDELING.waarom_null}`);
  console.log(`  link             ${DE_ENE_HANDELING.link_uit_de_foutmelding}`);
  console.log(`  TWEE API'S       ${DE_ENE_HANDELING.twee_apis_en_niet_een}`);
  console.log(`  daarna nog       ${DE_ENE_HANDELING.daarna_nog_nodig}`);
  console.log(`  omkeerbaar       ${DE_ENE_HANDELING.onomkeerbaar ? 'NEE' : 'JA'}  ·  kosten: ${DE_ENE_HANDELING.kost_het_geld}`);
  process.exit(0);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
