#!/usr/bin/env node
/* ============================================================================
   DE ECHTE SEARCH CONSOLE-EXPORT — MET DE SLEUTEL DIE ER AL STAAT
   ----------------------------------------------------------------------------
     railway run --service vibe-intel-worker -- \
       node scripts/seo/analytics/gsc-api.mjs --meet

     --meet              de property, de vorm en de totalen meten
     --csv <pad>         de pagina-export als CSV wegschrijven
     --schrijf           de meting in data/seo/analytics/ vastleggen
     --dagen <n>         de periode (standaard 28, eindigend 3 dagen terug)
     --json              de uitkomst als JSON

   WAAROM DIT BESTAND BESTAAT, EN WAAROM HET NIET oauth-contract.mjs IS

   `oauth-contract.mjs` is met opzet DATA zonder aanroep; zijn eigen toets
   controleert dat er geen `fetch` in staat. Die grens blijft. Wat er tot 5
   december 2026 ontbrak, was de andere kant: een laag die de aanroep WEL doet,
   zodat de kolomnamen in `prestatie-export.mjs` niet langer INFERRED hoeven te
   zijn.

   DE GROND DAARVOOR IS GEMETEN EN NIET AANGENOMEN. `data/infrastructuur/
   railway-productie.json` draagt onder `google_toegang` de meting van 5
   december 2026: JWT-token HTTP 200 en `GET /webmasters/v3/sites` HTTP 200 met
   één property, `sc-domain:vibeenergy.nl`, machtiging `siteFullUser`. Search
   Console is dus GEEN externe blokkade; er valt niets aan te vragen.

   WAT HIER WEL EN NIET WORDT GEMETEN — EN DAT ONDERSCHEID IS HET HELE PUNT

   Deze laag haalt de export via de API. Daarmee worden de VELDNAMEN VAN DE API
   gemeten (`API_VELDNAMEN`, hieronder). Zij worden NIET de kopregel van een
   CSV die iemand uit de Search Console-interface downloadt: dat is een tweede,
   ander artefact, en die kopregel is hier NIET gemeten. In
   `prestatie-export.mjs` staan beide daarom apart —
   `KOLOMHERKOMST.GEMETEN_API` tegenover `KOLOMHERKOMST.INFERRED_INTERFACE`.
   Wie dat verschil wegpoetst, zet een gemeten stempel op een naam die niemand
   heeft gezien, en dat is de val die dit hele onderdeel moet voorkomen.

   EEN SLEUTELWAARDE WORDT NOOIT AFGEDRUKT, OOK NIET VERKORT. De sleutel wordt
   gelezen, ontleed en gebruikt; wat deze laag afdrukt is het dienstaccount
   DOMEIN en het GCP-project, want die staan ook al in de momentopname.

   ER WORDT NIETS GESCHREVEN ZONDER `--schrijf`, en er gaat geen verzoek naar
   buiten zonder `--meet`. `fetchImpl` is een parameter: de toetsen geven een
   eigen functie mee en raken het netwerk niet.
   ========================================================================== */
import { writeFileSync, mkdirSync, existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import {
  GSC_AFNEMERS, GSC_HOSTEN, GSC_PROFIELEN, GSC_SCOPE, GSC_TOKEN_URL,
  haalSites, kiesBasis, vraagSearchAnalytics, wisselToken,
} from '../../../intelligence/src/analytics/gsc-client.ts';

const HIER = dirname(new URL(import.meta.url).pathname);
export const PROJECTWORTEL = resolve(HIER, '..', '..', '..');
export const METINGMAP = join(PROJECTWORTEL, 'data', 'seo', 'analytics');

/* ============================================================================
   ÉÉN CLIENT, TWEE LAGEN — DE NAAD VAN G-bb39b86f IS GEDICHT
   ----------------------------------------------------------------------------
   HIER STOND EEN GEDEELDE CONSTANTE EN DIE WAS NIET GENOEG. `BASIS` benoemde
   de tweede host met bestand en regelnummer, en een toets werd rood zodra die
   verwijzing onwaar werd. Dat maakte de naad ZICHTBAAR; dicht was zij niet.
   Er bleven twee JWT-ondertekenaars, twee URL-opbouwen en twee stellen
   tijdslimieten voor dezelfde drie API-aanroepen.

   De aanroepen staan nu één keer, in `intelligence/src/analytics/gsc-client.ts`,
   en deze laag leest daaruit. De kop van dat bestand draagt de vier metingen
   waarom de client daar leeft en niet hier: `scripts/` zit niet in de
   uitrolboom van de intelligence-diensten, dus kan het veilig ÉÉN kant op
   lezen en niet terug.

   HET GEDRAG VAN DEZE LAAG IS ONVERANDERD. `GSC_PROFIELEN.scripts` draagt de
   host die hier stond — www.googleapis.com, GEMETEN werkend op 5 december
   2026 — en de tijdslimieten die hier stonden: token 25s, sites 25s, query
   60s. Zonder `SEO_GSC_BASIS_URL` of `GSC_BASIS_URL` verandert er niets.

   DE TWEE HOSTEN ZIJN GEEN SMAAKVERSCHIL en daarom is `BASIS` niet simpelweg
   weg. Zij horen bij twee standen van een EXTERNE configuratie: de TS-host
   geeft HTTP 403 tenzij searchconsole.googleapis.com in het GCP-project aan
   staat. Of de productiedienst die API intussen wél heeft ingeschakeld, is
   NIET GEMETEN. Daarom zet deze eenmaking geen van beide lagen om; zij maakt
   het omzetten alleen mogelijk, als handeling met een eigen variabele.
   ========================================================================== */
const PROFIEL = GSC_PROFIELEN.scripts;

/** De basis-URL van DEZE laag, met de herkomst erbij. Geen moduleconstante. */
export function basisUrl(omgeving = process.env) {
  return kiesBasis('scripts', omgeving);
}

export const BASIS = Object.freeze({
  /* BLIJFT EEN TEKENREEKS, want er zijn lezers die hem zo gebruiken. Dit is de
     PROFIELSTANDAARD; wat er werkelijk wordt aangeroepen komt uit
     `basisUrl()`, want een variabele kan hem omzetten en een moduleconstante
     zou die omzetting niet kunnen zien. */
  gebruikt: PROFIEL.basis,
  herkomst: 'GEMETEN op 5 december 2026 — token HTTP 200, GET /sites HTTP 200, '
    + 'searchAnalytics/query HTTP 200',
  /* DE NAAD IS GEDICHT EN DIT VELD ZEGT WAAR DE ENE CLIENT STAAT, niet meer
     waar een tweede implementatie staat. Een regelnummer staat er met opzet
     NIET meer bij: een sonde op een regelnummer veroudert bij de eerste
     bewerking, en de eigenschap die telt is dat beide lagen dit bestand
     importeren. */
  client: 'intelligence/src/analytics/gsc-client.ts',
  afnemers: GSC_AFNEMERS,
  tweede_host_in_deze_repository: GSC_HOSTEN.SEARCHCONSOLE,
  tweede_host_waar: 'intelligence/src/analytics/gsc-client.ts (GSC_HOSTEN.SEARCHCONSOLE, '
    + 'de standaard van GSC_PROFIELEN.intelligence)',
  waarom_twee_profielen:
    'de twee hosten horen bij twee standen van een EXTERNE configuratie en niet bij een '
    + 'voorkeur. De TS-laag meet op searchconsole.googleapis.com HTTP 403 tenzij die API in het '
    + 'GCP-project aan staat; of dat in de uitgerolde dienst inmiddels zo is, is NIET GEMETEN. '
    + 'Beide lagen houden daarom hun huidige host als standaard, en omzetten is een handeling.',
  omzetsleutel_deze_laag: PROFIEL.sleutel,
});

export const TOKEN_URL = GSC_TOKEN_URL;
export const SCOPE = GSC_SCOPE;

/* ============================================================================
   DE VELDNAMEN VAN DE API — GEMETEN, MET DATUM EN WIJZE
   ----------------------------------------------------------------------------
   Gemeten op 5 december 2026 tegen sc-domain:vibeenergy.nl over de periode
   2026-11-04 t/m 2026-12-02, met `Object.keys()` op het antwoord en op de
   eerste rij — niet door een veldnaam te gokken en te kijken of er een getal
   uit kwam.

   DE VIERDE REGEL IS DE BELANGRIJKSTE EN DE MINST VERWACHTE: een vraag ZONDER
   dimensies geeft één rij die GEEN `keys` draagt. Code die `rij.keys[0]` leest
   zonder dat te weten, valt daar om — en juist die rij is het gezaghebbende
   totaal.
   ========================================================================== */
export const API_VELDNAMEN = Object.freeze({
  herkomst: 'GEMETEN 2026-12-05 met Object.keys() op het echte antwoord van '
    + 'POST {basis}/sites/{property}/searchAnalytics/query',
  antwoord: Object.freeze(['rows', 'responseAggregationType']),
  rij_met_dimensie: Object.freeze(['keys', 'clicks', 'impressions', 'ctr', 'position']),
  rij_zonder_dimensie: Object.freeze(['clicks', 'impressions', 'ctr', 'position']),
  aggregatietypen: Object.freeze({
    page: 'byPage',
    query: 'byProperty',
    date: 'byProperty',
    geen: 'byProperty',
  }),
  let_op:
    'een vraag zonder dimensies levert één rij ZONDER `keys`. Dat is de rij met het '
    + 'GEZAGHEBBENDE totaal van de property, en zij heeft geen dimensiewaarde om op te hangen.',
});

/* ============================================================================
   DE MAATEENHEDEN — WAT `ctr` EN `position` WERKELIJK ZIJN
   ----------------------------------------------------------------------------
   GEMETEN op de eerste rij van de pagina-export: ctr 0.148... bij 84 klikken
   en 566 vertoningen. 84/566 = 0.1484..., dus `ctr` is een BREUK en geen
   percentage. Wie hem als percentage leest, rapporteert 0,15% waar 14,8%
   staat — een factor 100 de verkeerde kant op, en precies het soort fout dat
   niemand in een tabel opmerkt.
   ========================================================================== */
export const MAATSOORT = Object.freeze({
  clicks: { soort: 'GEHEEL_GETAL', optelbaar: true },
  impressions: { soort: 'GEHEEL_GETAL', optelbaar: true },
  ctr: {
    soort: 'BREUK_0_TOT_1',
    optelbaar: false,
    gemeten: 'ctr 0.14840989399293286 bij clicks 84 en impressions 566; 84/566 = 0.14840989...',
  },
  position: { soort: 'GEMIDDELDE', optelbaar: false },
});

/* ============================================================================
   DE RIJGRENS — GEMETEN DOOR TE BLADEREN, NIET OVERGENOMEN
   ----------------------------------------------------------------------------
   `GSC_AFKAPGRENS` in `scripts/seo/gsc-import.mjs` is 1.000 en geldt voor de
   INDEXERINGSexport. Voor de API is dat getal niet van toepassing: de API
   neemt `rowLimit` en `startRow`. Deze laag BLADERT daarom tot er minder rijen
   terugkomen dan gevraagd, en zet `volledig: true` pas als dat werkelijk is
   gebeurd. Zonder bladeren is elke telling een ONDERGRENS, en dan heet zij ook
   zo.
   ========================================================================== */
export const RIJGRENS_PER_VRAAG = 25_000;
export const RIJGRENS_HERKOMST =
  'de API neemt rowLimit en startRow; deze laag bladert tot een antwoord minder rijen draagt dan '
  + 'gevraagd. De afkapgrens van scripts/seo/gsc-import.mjs (1.000) geldt voor de '
  + 'INDEXERINGSexport en niet voor deze route.';

/* ============================================================================
   DE SLEUTEL LEZEN — EN NOOIT AFDRUKKEN
   ========================================================================== */
export function leesDienstaccount({ omgeving = process.env } = {}) {
  const ruw = String(omgeving.INTEL_GCS_SLEUTEL ?? '').trim();
  if (!ruw) {
    return {
      ok: false,
      waarom: 'INTEL_GCS_SLEUTEL is niet gezet. Deze laag hoort met de bestaande configuratie te '
        + 'draaien: railway run --service vibe-intel-worker -- node scripts/seo/analytics/gsc-api.mjs --meet',
      sleutel: null, project: null, domein: null,
    };
  }
  let s;
  try { s = JSON.parse(ruw); } catch (e) {
    return {
      ok: false,
      waarom: `INTEL_GCS_SLEUTEL is geen geldige JSON: ${e.message}`,
      sleutel: null, project: null, domein: null,
    };
  }
  if (!s.client_email || !s.private_key) {
    return {
      ok: false,
      waarom: 'de sleutel draagt geen client_email of geen private_key; dat is geen dienstaccount',
      sleutel: null, project: s.project_id ?? null, domein: null,
    };
  }
  return {
    ok: true,
    waarom: null,
    sleutel: s,
    project: s.project_id ?? null,
    /* HET DOMEIN EN NIET HET ADRES: het domein staat ook in de momentopname en
       zegt genoeg om te weten welk account dit is. */
    domein: String(s.client_email).split('@')[1] ?? null,
  };
}

/**
 * Een toegangstoken voor één scope. Geeft de STATUS terug en nooit de sleutel.
 *
 * DE ONDERTEKENING STAAT IN DE ENE CLIENT. Wat hier blijft is de UITKOMSTVORM
 * van deze laag, en die blijft letterlijk gelijk: `{status, token,
 * heeft_token, fout}` en GEEN `ok`. Dat is geen schoonheidsfout maar een
 * gemeten contract — `scripts/seo/gsc-import.mjs` schrijft in zijn eigen
 * commentaar op dat het eerst `tk.ok` las, `undefined` kreeg en toen
 * "de token-uitgifte weigerde: HTTP 200" meldde. Dat veld er nu stil bij
 * zetten zou die val heropenen.
 *
 * @param {object} sleutel  het ontlede dienstaccount
 * @param {object} [opties]
 * @param {string} [opties.scope]
 * @param {Function} [opties.fetchImpl]  injecteerbaar; de toetsen raken geen netwerk
 */
export async function vraagToken(sleutel, { scope = SCOPE, fetchImpl = fetch, nu = Date.now() } = {}) {
  const u = await wisselToken(
    { clientEmail: sleutel.client_email, privateKey: sleutel.private_key },
    {
      scope,
      /* `nu` IS HIER IN MILLISECONDEN EN IN DE CLIENT IN SECONDEN, en die
         omrekening staat daarom op de grens en niet in beide lagen. Elke
         aanroeper van deze functie geeft nog steeds milliseconden mee. */
      nuSeconden: Math.floor(nu / 1000),
      fetchImpl,
      tijdslimietMs: PROFIEL.tijdslimiet.token,
    },
  );
  return {
    status: u.status,
    token: u.token,
    /* GEEN TOKEN AFDRUKKEN. `heeft_token` is wat een logregel nodig heeft. */
    heeft_token: u.heeftToken,
    fout: u.fout,
  };
}

/** De properties waar dit dienstaccount bij mag. */
export async function vraagProperties(
  { token, fetchImpl = fetch, basis = null, omgeving = process.env } = {},
) {
  const b0 = basis ?? basisUrl(omgeving).basis;
  const a = await haalSites({
    token, basis: b0, fetchImpl, tijdslimietMs: PROFIEL.tijdslimiet.sites,
  });
  const b = a.lijf ?? {};
  return {
    status: a.status,
    ok: a.status === 200,
    properties: (b.siteEntry ?? []).map((s) => ({ property: s.siteUrl, machtiging: s.permissionLevel })),
    fout: a.status === 200 ? null : String(b?.error?.message ?? '').slice(0, 300),
  };
}

/* ============================================================================
   ÉÉN VRAAG AAN searchAnalytics.query
   ----------------------------------------------------------------------------
   DE VORM VAN HET ANTWOORD WORDT GEKEURD EN NIET AANGENOMEN. Draagt een rij
   een andere sleutelverzameling dan `API_VELDNAMEN`, dan WEIGERT deze laag met
   de gevonden sleutels erbij — dezelfde regel als de kopregelweigering in
   `prestatie-export.mjs`. Raden is hier erger dan weigeren: een stil verkeerd
   gelezen veld levert verkeerscijfers onder de verkeerde naam.
   ========================================================================== */
export function keurRijvorm(rij, { metDimensie }) {
  const verwacht = metDimensie ? API_VELDNAMEN.rij_met_dimensie : API_VELDNAMEN.rij_zonder_dimensie;
  const gevonden = Object.keys(rij);
  const mist = verwacht.filter((v) => !gevonden.includes(v));
  const extra = gevonden.filter((g) => !verwacht.includes(g));
  if (!mist.length && !extra.length) return { ok: true, waarom: null, gevonden };
  return {
    ok: false,
    gevonden,
    waarom:
      `de API gaf een rij met de sleutels [${gevonden.join(', ')}] waar [${verwacht.join(', ')}] `
      + `is gemeten${mist.length ? `; mist: ${mist.join(', ')}` : ''}`
      + `${extra.length ? `; onbekend: ${extra.join(', ')}` : ''}. Deze laag raadt niet: werk `
      + 'API_VELDNAMEN bij met de NIEUWE gemeten vorm, en pas daarna de lezers aan.',
  };
}

export async function vraagPrestaties({
  token, property, startDate, endDate, dimensions = [], rowLimit = RIJGRENS_PER_VRAAG,
  startRow = 0, type = 'web', fetchImpl = fetch, basis = null, omgeving = process.env,
} = {}) {
  if (!property) throw new Error('vraagPrestaties() vraagt een property; zonder property is er niets te vragen');
  /* HET LICHAAM WORDT HIER SAMENGESTELD, met dezelfde zes velden in dezelfde
     volgorde als voorheen. De andere laag vraagt iets anders — vijf dimensies
     en `dataState` in plaats van `type` en `startRow` — en dat is zijn vraag
     en niet een naad. Zou de client het lichaam bouwen, dan zou de eenmaking
     stil de vraag van een van beide lagen veranderen. */
  const r = await vraagSearchAnalytics({
    token,
    basis: basis ?? basisUrl(omgeving).basis,
    property,
    vraag: { startDate, endDate, dimensions, rowLimit, startRow, type },
    fetchImpl,
    tijdslimietMs: PROFIEL.tijdslimiet.query,
  });
  const b = r.lijf ?? {};
  if (r.status !== 200) {
    return {
      ok: false, status: r.status, rijen: [], aggregatie: null,
      waarom: String(b?.error?.message ?? `HTTP ${r.status}`).slice(0, 300),
    };
  }
  const rijen = b.rows ?? [];
  const metDimensie = dimensions.length > 0;
  for (const rij of rijen) {
    const k = keurRijvorm(rij, { metDimensie });
    if (!k.ok) return { ok: false, status: r.status, rijen: [], aggregatie: null, waarom: k.waarom };
  }
  return {
    ok: true, status: r.status, rijen, aggregatie: b.responseAggregationType ?? null, waarom: null,
  };
}

/**
 * Bladert tot de API minder rijen geeft dan gevraagd. `volledig` is pas waar
 * als dat werkelijk is gebeurd; anders heet de telling ONDERGRENS.
 */
export async function haalAlleRijen(opties) {
  const { rowLimit = RIJGRENS_PER_VRAAG, maxVragen = 20 } = opties;
  const alles = [];
  let startRow = 0;
  let aggregatie = null;
  let vragen = 0;
  for (; vragen < maxVragen; vragen += 1) {
    const u = await vraagPrestaties({ ...opties, rowLimit, startRow });
    if (!u.ok) return { ok: false, rijen: alles, volledig: false, vragen: vragen + 1, waarom: u.waarom, aggregatie };
    aggregatie = u.aggregatie;
    alles.push(...u.rijen);
    if (u.rijen.length < rowLimit) {
      return { ok: true, rijen: alles, volledig: true, vragen: vragen + 1, waarom: null, aggregatie };
    }
    startRow += u.rijen.length;
  }
  return {
    ok: true, rijen: alles, volledig: false, vragen,
    waarom: `na ${maxVragen} vragen gaf de API nog steeds volle pagina's; de telling is een ONDERGRENS`,
    aggregatie,
  };
}

/* ============================================================================
   DE PERIODE — EN WAAROM ZIJ NIET TOT VANDAAG LOOPT
   ----------------------------------------------------------------------------
   Search Console levert de laatste dagen onvolledig aan. Een periode die tot
   vandaag loopt, laat de laatste dagen structureel te laag zien, en in een
   maandvergelijking leest dat als een daling. De standaard eindigt daarom drie
   dagen terug. Dat is een KEUZE en geen meting, en zij staat in de uitkomst
   zodat niemand haar voor een gemeten grens aanziet.
   ========================================================================== */
export const EINDVERSCHUIVING_DAGEN = 3;
export const EINDVERSCHUIVING_WAAROM =
  'Search Console levert de laatste dagen onvolledig aan. De periode eindigt daarom '
  + `${EINDVERSCHUIVING_DAGEN} dagen voor vandaag. Dit is een gekozen marge en geen gemeten grens.`;

export function periode({ dagen = 28, nu = Date.now() } = {}) {
  const dag = 86_400_000;
  const eind = new Date(nu - EINDVERSCHUIVING_DAGEN * dag).toISOString().slice(0, 10);
  const start = new Date(nu - (EINDVERSCHUIVING_DAGEN + dagen - 1) * dag).toISOString().slice(0, 10);
  return { startDate: start, endDate: eind, dagen, eindverschuiving_dagen: EINDVERSCHUIVING_DAGEN };
}

/* ============================================================================
   BRANDED EN NON-BRANDED — §28 VRAAGT HET NON-BRANDED DEEL APART
   ----------------------------------------------------------------------------
   Een zoekvraag is BRANDED als zij de merknaam draagt. Het register hieronder
   staat hier als een LIJST van merkvormen en niet als een reguliere expressie
   met een slim patroon: een patroon dat 'vibe' los herkent, rekent 'vibe
   coding' tot het merk en dat is het niet.

   DRIE KLASSEN EN NIET TWEE, dezelfde regel als bij de kanaalklasse in
   `prestatie-export.mjs`. Een zoekvraag die niet te lezen is (de API geeft
   voor zeldzame vragen een lege sleutel) is ONBEKEND, en een onbekende
   zoekvraag maakt het non-branded totaal een ONDERGRENS in plaats van stil mee
   te tellen.

   WAAROM DIT HIER STAAT EN NIET IN EEN DATABESTAND: het is een uitspraak over
   het MERK en niet over de data, en zij hoort bij de laag die de zoekvragen
   leest. `data/seo/` draagt uitspraken over de site.
   ========================================================================== */
export const MERKVORMEN = Object.freeze([
  'vibe energy', 'vibeenergy', 'vibe-energy', 'vibe energie', 'vibenergy',
  'vibe energy nl', 'vibeenergy.nl', 'www.vibeenergy.nl',
]);

export const MERKKLASSE = Object.freeze({
  BRANDED: 'BRANDED', NON_BRANDED: 'NON_BRANDED', ONBEKEND: 'ONBEKEND',
});

export function merkklasse(zoekvraag) {
  const n = String(zoekvraag ?? '').trim().toLowerCase();
  if (!n) {
    return {
      klasse: MERKKLASSE.ONBEKEND,
      waarom: 'de API gaf een rij zonder leesbare zoekvraag; zonder tekst is branded niet van '
        + 'non-branded te scheiden',
    };
  }
  if (MERKVORMEN.some((m) => n.includes(m))) return { klasse: MERKKLASSE.BRANDED, waarom: null };
  return { klasse: MERKKLASSE.NON_BRANDED, waarom: null };
}

/** Telt klikken en vertoningen per merkklasse. Geen enkele deling, geen gemiddelde. */
export function splitsNaarMerk(rijen) {
  const leeg = () => ({ klikken: 0, vertoningen: 0, zoekvragen: 0 });
  const uit = {
    [MERKKLASSE.BRANDED]: leeg(),
    [MERKKLASSE.NON_BRANDED]: leeg(),
    [MERKKLASSE.ONBEKEND]: leeg(),
  };
  for (const rij of rijen) {
    const { klasse } = merkklasse(rij.keys?.[0]);
    uit[klasse].klikken += Number(rij.clicks ?? 0);
    uit[klasse].vertoningen += Number(rij.impressions ?? 0);
    uit[klasse].zoekvragen += 1;
  }
  return uit;
}

/* ============================================================================
   DE CSV — MET DE GEMETEN API-NAMEN ALS KOPREGEL, EN DAT STAAT ER OOK BIJ
   ----------------------------------------------------------------------------
   Deze CSV is leesbaar voor `prestatie-export.mjs`, want `page`, `clicks`,
   `impressions`, `ctr` en `position` staan in zijn KOLOMNAMEN. Dat is geen
   toeval en ook geen bewijs over de interface: het zijn de namen die de API
   GEEFT. Een CSV die iemand uit de interface downloadt, kan andere koppen
   dragen; dit bestand doet geen uitspraak daarover.
   ========================================================================== */
export const CSV_KOPREGEL = Object.freeze(['page', 'clicks', 'impressions', 'ctr', 'position']);

/* EN DE KOPREGEL VOOR DE ZOEKVRAGEN, met `query` als eerste kolom. Die kolom
   maakt van hetzelfde bestand een ANDER artefact: `leesPrestatieObject()`
   weigert het voor pagina-attributie (profiel
   `gsc-prestaties-zoekopdrachten`, bruikbaar: false) en
   `leesZoekintentie()` leest het wel. Dat onderscheid is niet van deze laag
   maar van Search Console zelf: een zoekvraag en een landingspagina staan in
   twee tabbladen en de kruistabel zit niet in de export. */
export const CSV_KOPREGEL_ZOEKVRAGEN = Object.freeze(['query', 'clicks', 'impressions', 'ctr', 'position']);

export function naarCsv(rijen, { kopregel = CSV_KOPREGEL } = {}) {
  const cel = (v) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const uit = [kopregel.join(',')];
  for (const r of rijen) {
    uit.push([
      cel(r.keys?.[0] ?? ''), cel(r.clicks), cel(r.impressions), cel(r.ctr), cel(r.position),
    ].join(','));
  }
  return `${uit.join('\n')}\n`;
}

/* ============================================================================
   DE TESTADAPTER — DEZELFDE VORM, GEEN NETWERK
   ----------------------------------------------------------------------------
   Een adapter die een ANDERE vorm geeft dan de API, laat een toets groen worden
   op code die tegen de echte API omvalt. Daarom bouwt deze adapter zijn rijen
   uit `API_VELDNAMEN` en niet uit een eigen lijstje: wijzigt de gemeten vorm,
   dan wijzigt de adapter mee.
   ========================================================================== */
export function maakGscAdapter({ properties = [], perVraag = new Map(), tokenStatus = 200 } = {}) {
  const aanroepen = [];
  const rij = (dimensiewaarde, m) => {
    const basisrij = dimensiewaarde === null
      ? {} : { keys: Array.isArray(dimensiewaarde) ? dimensiewaarde : [dimensiewaarde] };
    for (const veld of ['clicks', 'impressions', 'ctr', 'position']) basisrij[veld] = m[veld] ?? 0;
    return basisrij;
  };
  const fetchImpl = async (url, opties = {}) => {
    aanroepen.push({ url: String(url), methode: opties.method ?? 'GET' });
    /* `text()` STAAT ERBIJ OMDAT DE ECHTE API HEM HEEFT. De ene client leest
       het antwoord via `text()` wanneer dat bestaat — de TS-laag heeft de
       ruwe tekst nodig om een 403 van Google te kunnen classificeren — en
       valt op `json()` terug wanneer niet. Een adapter die alleen `json()`
       aanbiedt, zou dus de TERUGVALWEG toetsen en niet de weg die in
       productie wordt gelopen. */
    const antwoord = (status, lijf) => ({
      status,
      ok: status === 200,
      json: async () => lijf,
      text: async () => JSON.stringify(lijf),
    });
    if (String(url) === TOKEN_URL) {
      return tokenStatus === 200
        ? antwoord(200, { access_token: 'test-token-geen-echte-sleutel' })
        : antwoord(tokenStatus, { error: 'invalid_grant' });
    }
    if (String(url).endsWith('/sites')) return antwoord(200, { siteEntry: properties });
    if (String(url).includes('/searchAnalytics/query')) {
      const vraag = JSON.parse(opties.body);
      const sleutel = (vraag.dimensions ?? []).join('+') || 'geen';
      const bron = perVraag.get(sleutel);
      if (!bron) return antwoord(200, { rows: [], responseAggregationType: 'byProperty' });
      const alles = bron.rijen.map((r) => rij(r.dimensie ?? null, r));
      const deel = alles.slice(vraag.startRow ?? 0, (vraag.startRow ?? 0) + vraag.rowLimit);
      return antwoord(200, {
        rows: deel,
        responseAggregationType: bron.aggregatie ?? API_VELDNAMEN.aggregatietypen[sleutel] ?? 'byProperty',
      });
    }
    return antwoord(404, { error: { message: `de testadapter kent ${url} niet` } });
  };
  return { fetchImpl, aanroepen };
}

/* ============================================================================
   DE METING — ÉÉN RONDE, VIER VRAGEN, EN PER GETAL DE HERKOMST
   ----------------------------------------------------------------------------
   `vragen` staat in de uitkomst omdat §28 om REPRODUCEERBAARHEID vraagt: wie
   de meting wil overdoen, moet weten hoeveel verzoeken er zijn gedaan en met
   welke periode.

   HET PAGINATOTAAL IS NIET HET PROPERTYTOTAAL, EN DAT IS GEMETEN
   De API geeft bij `dimensions: ['page']` aggregatie `byPage` en bij een vraag
   zonder dimensies `byProperty`. Die twee tellen verschillend, en de richting
   van het verschil is niet vast: GEMETEN op 5 december 2026 over 28 dagen gaf
   byProperty 127 klikken en 14.548 vertoningen, en de som over 333 pagina's
   129 klikken en 15.349 vertoningen — de paginasom lag HOGER. Dat kan, want
   één zoekresultaatpagina kan meer dan één van onze URL's tonen en byPage
   telt die vertoning dan per URL.

   Deze laag noemt dat verschil daarom AGGREGATIEVERSCHIL en nooit 'afgekapt',
   en zij beweert geen richting: die twee woorden sturen de lezer naar twee
   verschillende handelingen, en een verzonnen richting naar een derde.
   ========================================================================== */
export async function meetEchteExport({
  omgeving = process.env, fetchImpl = fetch, dagen = 28, nu = Date.now(),
  property = null, basis = null,
} = {}) {
  const p = periode({ dagen, nu });
  /* DE HOST STAAT IN DE UITKOMST MET ZIJN HERKOMST, en dat is niet decoratie:
     na de eenmaking kan een variabele hem omzetten, en een meting die alleen
     de URL noemt laat de lezer niet zien of dat de standaard van deze laag
     was of iemands ingreep. `geweigerd` is de derde uitkomst: een gezette
     maar onbruikbare waarde valt terug op de standaard MET de reden erbij. */
  const keuze = basisUrl(omgeving);
  const gebruikteBasis = basis ?? keuze.basis;
  const uit = {
    gemeten_op: new Date(nu).toISOString().slice(0, 10),
    basis_url: gebruikteBasis,
    basis_herkomst: basis ? 'MEEGEGEVEN' : keuze.herkomst,
    basis_geweigerd: basis ? null : keuze.geweigerd,
    gedeelde_client: 'intelligence/src/analytics/gsc-client.ts',
    periode: p,
    eindverschuiving_waarom: EINDVERSCHUIVING_WAAROM,
    sleutel_aanwezig: null,
    gcp_project: null,
    dienstaccount_domein: null,
    token_status: null,
    properties: [],
    property: null,
    vragen: 0,
    /* DRIETALLIG: true gemeten, false gemeten en geweigerd, null niet gemeten. */
    gelukt: null,
    waarom: null,
    totaal: null,
    paginas: { aantal: null, volledig: null, klikken: null, vertoningen: null, aggregatie: null },
    zoekvragen: { aantal: null, volledig: null, per_merk: null, aggregatie: null },
    dagen_in_reeks: null,
    aggregatieverschil: null,
    veldnamen: API_VELDNAMEN,
    sleutelwaarde_afgedrukt: false,
    rijen: { paginas: [], zoekvragen: [], reeks: [] },
  };

  const d = leesDienstaccount({ omgeving });
  uit.sleutel_aanwezig = d.ok ? true : Boolean(String(omgeving.INTEL_GCS_SLEUTEL ?? '').trim());
  uit.gcp_project = d.project;
  uit.dienstaccount_domein = d.domein;
  if (!d.ok) { uit.gelukt = null; uit.waarom = d.waarom; return uit; }

  const t = await vraagToken(d.sleutel, { fetchImpl });
  uit.token_status = t.status;
  uit.vragen += 1;
  if (!t.token) {
    uit.gelukt = false;
    uit.waarom = `geen toegangstoken: HTTP ${t.status}${t.fout ? ` — ${t.fout}` : ''}`;
    return uit;
  }

  const lijst = await vraagProperties({ token: t.token, fetchImpl, basis: gebruikteBasis });
  uit.vragen += 1;
  uit.properties = lijst.properties;
  if (!lijst.ok) {
    uit.gelukt = false;
    uit.waarom = `GET /sites gaf HTTP ${lijst.status}: ${lijst.fout}`;
    return uit;
  }
  /* DE PROPERTY WORDT NIET GEKOZEN MAAR GELEZEN. Draagt de omgeving
     INTEL_GSC_SITE_URL en staat die property in de lijst, dan is dat hem;
     draagt de lijst precies één property, dan is er niets te kiezen. Meer dan
     één property zonder aangewezen keuze is een WEIGERING en geen gok: de
     verkeerde property leest als 'geen data'. */
  const gevraagd = property || String(omgeving.INTEL_GSC_SITE_URL ?? '').trim() || null;
  const namen = lijst.properties.map((x) => x.property);
  /* DE VOLGORDE VAN DEZE DRIE TAKKEN IS DOOR EEN EIGEN TOETS GECORRIGEERD, en
     de fout die zij vond hoort hier te blijven staan: de eerste versie viel bij
     een AANGEWEZEN property die niet in de lijst stond terug op `namen.length
     === 1`, en koos dan stil de enige property die er wél was. Dat is precies
     de val die deze functie moest dichten — iemand wijst sc-domain:fout.nl aan,
     krijgt de cijfers van een andere site, en niets in de uitvoer zegt dat.
     Een aanwijzing die niet klopt is daarom een WEIGERING, en de terugval op
     'er is er maar één' geldt alleen zonder aanwijzing. */
  if (gevraagd) {
    if (namen.includes(gevraagd)) uit.property = gevraagd;
  } else if (namen.length === 1) uit.property = namen[0];
  if (!uit.property) {
    uit.gelukt = false;
    uit.waarom = gevraagd
      ? `de aangewezen property ${gevraagd} staat niet in de ${namen.length} properties van dit `
        + 'dienstaccount; er wordt niet een andere gekozen'
      : `dit dienstaccount draagt ${namen.length} properties en er is geen aangewezen keuze. Zet `
        + 'INTEL_GSC_SITE_URL of geef --property mee; de verkeerde property leest als "geen data".';
    return uit;
  }

  const vraag = {
    token: t.token, property: uit.property, fetchImpl, basis: gebruikteBasis,
    startDate: p.startDate, endDate: p.endDate,
  };

  /* 1 — HET GEZAGHEBBENDE TOTAAL. Zonder dimensies, dus byProperty. */
  const totaal = await vraagPrestaties({ ...vraag, dimensions: [], rowLimit: 1 });
  uit.vragen += 1;
  if (!totaal.ok) { uit.gelukt = false; uit.waarom = `searchAnalytics.query (totaal): ${totaal.waarom}`; return uit; }
  const tr = totaal.rijen[0] ?? null;
  uit.totaal = tr
    ? {
      klikken: tr.clicks, vertoningen: tr.impressions, ctr: tr.ctr, positie: tr.position,
      aggregatie: totaal.aggregatie,
      soort: 'GEZAGHEBBEND — de API telt deze rij zelf op over de property',
    }
    : null;
  if (!tr) {
    uit.gelukt = true;
    uit.waarom = 'de API gaf HTTP 200 met NUL rijen over deze periode. Dat is een meting en geen '
      + 'fout: er was geen zoekverkeer, of de property draagt deze periode nog niet.';
  }

  /* 2 — DE PAGINA'S. */
  const paginas = await haalAlleRijen({ ...vraag, dimensions: ['page'] });
  uit.vragen += paginas.vragen;
  if (!paginas.ok) { uit.gelukt = false; uit.waarom = `searchAnalytics.query (pagina's): ${paginas.waarom}`; return uit; }
  uit.paginas = {
    aantal: paginas.rijen.length,
    volledig: paginas.volledig,
    klikken: paginas.rijen.reduce((s, r) => s + Number(r.clicks ?? 0), 0),
    vertoningen: paginas.rijen.reduce((s, r) => s + Number(r.impressions ?? 0), 0),
    aggregatie: paginas.aggregatie,
  };
  uit.rijen.paginas = paginas.rijen;

  /* 3 — DE ZOEKVRAGEN, voor de branded/non-branded splitsing van §28. */
  const vragenRij = await haalAlleRijen({ ...vraag, dimensions: ['query'] });
  uit.vragen += vragenRij.vragen;
  if (!vragenRij.ok) { uit.gelukt = false; uit.waarom = `searchAnalytics.query (zoekvragen): ${vragenRij.waarom}`; return uit; }
  uit.zoekvragen = {
    aantal: vragenRij.rijen.length,
    volledig: vragenRij.volledig,
    per_merk: splitsNaarMerk(vragenRij.rijen),
    aggregatie: vragenRij.aggregatie,
    /* WAAROM DE NON-BRANDED SOM EEN ONDERGRENS IS, altijd. Search Console laat
       zeldzame zoekvragen uit de lijst weg om gebruikers niet te kunnen
       identificeren; de som over de zoekvragen is daarom lager dan het
       propertytotaal. Dat is geen afkapping door deze laag. */
    waarom_ondergrens:
      'Search Console laat zeldzame zoekvragen uit de zoekvraaglijst weg. De som over de '
      + 'zoekvragen is daarom een ONDERGRENS van het propertytotaal, ook bij volledig bladeren.',
  };
  uit.rijen.zoekvragen = vragenRij.rijen;

  /* 4 — DE DAGREEKS, zodat de periode zelf na te lopen is. */
  const reeks = await haalAlleRijen({ ...vraag, dimensions: ['date'], rowLimit: 1000 });
  uit.vragen += reeks.vragen;
  if (reeks.ok) {
    uit.dagen_in_reeks = reeks.rijen.length;
    uit.rijen.reeks = reeks.rijen;
  }

  if (uit.totaal && uit.paginas.klikken !== null) {
    uit.aggregatieverschil = {
      klikken: uit.totaal.klikken - uit.paginas.klikken,
      vertoningen: uit.totaal.vertoningen - uit.paginas.vertoningen,
      waarom:
        `de pagina-export draagt aggregatie ${uit.paginas.aggregatie} en het totaal `
        + `${uit.totaal.aggregatie}. Die twee tellen verschillend, in BEIDE richtingen: één `
        + "zoekresultaatpagina kan meer dan één URL van deze site tonen, en byPage telt die "
        + 'vertoning dan per URL. Dit verschil heet AGGREGATIEVERSCHIL en nooit "afgekapt"; of er '
        + 'werkelijk is afgekapt staat los in het veld `afgekapt`.',
      afgekapt: !paginas.volledig,
    };
  }
  if (uit.gelukt === null) uit.gelukt = true;
  return uit;
}

/* ============================================================================
   DE METING WEGSCHRIJVEN — AGGREGATEN WEL, DE RIJEN NIET
   ----------------------------------------------------------------------------
   DIT IS EEN BEWUSTE GRENS EN ZIJ STAAT HIER OMDAT ZIJ NIET VANZELFSPREKEND IS.
   `oauth-contract.mjs` §5 legt een meting vast die hier zwaar weegt: de
   statische site serveert de repository vanaf de wortel —
   https://www.vibeenergy.nl/package.json geeft HTTP 200. Alles in `data/` staat
   daarmee op het publieke web.

   Wat er wél wordt vastgelegd: de VORM (statuscodes, veldnamen, aggregatie),
   de PERIODE en de TOTALEN. Die zijn nodig om §28 na te lopen en zij verraden
   geen posities per pagina en geen zoekvragen.

   Wat er NIET wordt vastgelegd: de rijen zelf. Een volledige zoekvraaglijst
   van een concurrentgevoelige markt op een publiek pad is geen meetartefact
   maar een weggeefactie. Wie de rijen nodig heeft, schrijft ze met `--csv
   <pad>` naar een pad dat hij zelf kiest, buiten de gepubliceerde boom.
   ========================================================================== */
export function metingZonderRijen(meting) {
  const { rijen, ...rest } = meting;
  return {
    ...rest,
    rijen_vastgelegd: false,
    waarom_geen_rijen:
      'de statische site serveert deze repository vanaf de wortel (gemeten in '
      + 'oauth-contract.mjs §5: https://www.vibeenergy.nl/package.json geeft HTTP 200). Een '
      + 'volledige pagina- en zoekvraaglijst in data/ staat daarmee op het publieke web. De '
      + 'aggregaten zijn genoeg om §28 na te lopen; de rijen schrijft u met --csv naar een pad '
      + 'buiten de gepubliceerde boom.',
  };
}

export function schrijfMeting(meting, { map = METINGMAP } = {}) {
  if (!existsSync(map)) mkdirSync(map, { recursive: true });
  const pad = join(map, 'gsc-meting.json');
  writeFileSync(pad, `${JSON.stringify(metingZonderRijen(meting), null, 2)}\n`);
  return pad;
}

export function leesMeting({ map = METINGMAP } = {}) {
  const pad = join(map, 'gsc-meting.json');
  if (!existsSync(pad)) {
    return { ok: false, waarom: `er is geen GSC-meting op ${pad}; draai gsc-api.mjs --meet --schrijf`, meting: null, pad };
  }
  try {
    return { ok: true, waarom: null, meting: JSON.parse(readFileSync(pad, 'utf8')), pad };
  } catch (e) {
    return { ok: false, waarom: `de GSC-meting is onleesbaar: ${e.message}`, meting: null, pad };
  }
}

/* ================================================================== CLI === */
async function main() {
  const argv = process.argv.slice(2);
  const vlag = (n, d = null) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };

  if (argv.includes('--help') || argv.includes('-h') || !argv.length) {
    console.log(`DE ECHTE SEARCH CONSOLE-EXPORT

  railway run --service vibe-intel-worker -- \\
    node scripts/seo/analytics/gsc-api.mjs --meet [--schrijf] [--csv <pad>]

  --meet          de property, de vorm en de totalen meten (doet verzoeken)
  --schrijf       de meting (zonder rijen) in ${METINGMAP.replace(PROJECTWORTEL, '.')} vastleggen
  --csv <pad>     de pagina-export als CSV wegschrijven, leesbaar voor prestatie-export.mjs
  --csv-zoekvragen <pad>
                  de zoekvraag-export als CSV wegschrijven, leesbaar voor
                  prestatie-export.mjs --zoekintentie
  --dagen <n>     de periode, standaard 28 dagen, eindigend ${EINDVERSCHUIVING_DAGEN} dagen terug
  --property <p>  de property aanwijzen wanneer het account er meer dan één draagt
  --json          de uitkomst als JSON

ZONDER --meet gaat er geen enkel verzoek naar buiten. Er wordt nooit een
sleutelwaarde afgedrukt.`);
    process.exit(0);
  }

  if (!argv.includes('--meet')) {
    console.error('geef --meet mee om te meten, of --help voor de uitleg');
    process.exit(2);
  }

  const dagen = Number(vlag('dagen', '28'));
  const m = await meetEchteExport({ dagen, property: vlag('property') });

  if (argv.includes('--json')) {
    console.log(JSON.stringify(argv.includes('--rijen') ? m : metingZonderRijen(m), null, 2));
  } else {
    console.log('='.repeat(78));
    console.log('SEARCH CONSOLE — ECHTE EXPORT');
    console.log('='.repeat(78));
    console.log(`basis            ${m.basis_url}`);
    console.log(`periode          ${m.periode.startDate} t/m ${m.periode.endDate} (${m.periode.dagen} dagen)`);
    console.log(`GCP-project      ${m.gcp_project ?? 'NIET GEMETEN'}`);
    console.log(`dienstaccount    ${m.dienstaccount_domein ?? 'NIET GEMETEN'}  (geen sleutelwaarde afgedrukt)`);
    console.log(`token            HTTP ${m.token_status ?? 'NIET GEMETEN'}`);
    console.log(`properties       ${m.properties.map((p) => `${p.property} (${p.machtiging})`).join(', ') || 'geen'}`);
    console.log(`gekozen property ${m.property ?? 'GEEN'}`);
    console.log(`verzoeken        ${m.vragen}`);
    console.log(`gelukt           ${m.gelukt === null ? 'NIET GEMETEN' : (m.gelukt ? 'JA' : 'NEE')}`);
    if (m.waarom) console.log(`waarom           ${m.waarom}`);
    if (m.totaal) {
      console.log(`\nTOTAAL (${m.totaal.aggregatie})`);
      console.log(`  klikken        ${m.totaal.klikken}`);
      console.log(`  vertoningen    ${m.totaal.vertoningen}`);
      console.log(`  ctr            ${m.totaal.ctr}  (BREUK, geen percentage)`);
      console.log(`  positie        ${m.totaal.positie}`);
    }
    console.log(`\nPAGINA'S (${m.paginas.aggregatie ?? 'NIET GEMETEN'})`);
    console.log(`  aantal         ${m.paginas.aantal ?? 'NIET GEMETEN'}${m.paginas.volledig === false ? ' — ONDERGRENS' : ''}`);
    console.log(`  klikken        ${m.paginas.klikken ?? 'NIET GEMETEN'}`);
    console.log(`  vertoningen    ${m.paginas.vertoningen ?? 'NIET GEMETEN'}`);
    if (m.aggregatieverschil) {
      console.log(`  AGGREGATIEVERSCHIL met het totaal: ${m.aggregatieverschil.klikken} klikken, `
        + `${m.aggregatieverschil.vertoningen} vertoningen — dit is geen afkapping`);
    }
    console.log('\nZOEKVRAGEN');
    console.log(`  aantal         ${m.zoekvragen.aantal ?? 'NIET GEMETEN'}`);
    if (m.zoekvragen.per_merk) {
      for (const [k, v] of Object.entries(m.zoekvragen.per_merk)) {
        console.log(`  ${k.padEnd(13)} ${v.zoekvragen} zoekvragen · ${v.klikken} klikken · ${v.vertoningen} vertoningen`);
      }
    }
    console.log(`  dagen in reeks ${m.dagen_in_reeks ?? 'NIET GEMETEN'}`);
  }

  const csv = vlag('csv');
  if (csv && m.rijen.paginas.length) {
    writeFileSync(resolve(csv), naarCsv(m.rijen.paginas));
    console.error(`pagina-export weggeschreven: ${resolve(csv)} (${m.rijen.paginas.length} rijen)`);
  }
  const csvZ = vlag('csv-zoekvragen');
  if (csvZ && m.rijen.zoekvragen.length) {
    writeFileSync(resolve(csvZ), naarCsv(m.rijen.zoekvragen, { kopregel: CSV_KOPREGEL_ZOEKVRAGEN }));
    console.error(`zoekvraag-export weggeschreven: ${resolve(csvZ)} (${m.rijen.zoekvragen.length} rijen) — `
      + 'lees hem met: node scripts/seo/analytics/prestatie-export.mjs --zoekintentie <pad>');
  }
  if (argv.includes('--schrijf')) {
    const pad = schrijfMeting(m);
    console.error(`meting vastgelegd (zonder rijen): ${pad}`);
  }
  process.exit(m.gelukt === true ? 0 : 1);
}

/* ============================================================================
   DE HOOFDMODULEGRENDEL — MET realpathSync AAN BEIDE KANTEN
   ----------------------------------------------------------------------------
   HIER STOND `pathToFileURL(process.argv[1])` TEGEN `import.meta.url`, EN DAT
   IS DEZELFDE VORM DIE IN DEZE BOOM ZEVENTIEN ONWARE BEVINDINGEN HEEFT
   GEDRAGEN. Node geeft `import.meta.url` als het ECHTE pad en `process.argv[1]`
   zoals de aanroeper het typte. Loopt er één symlink in het pad — en deze boom
   draait met `node_modules` als symlink en met ~55 werkbomen — dan zijn de twee
   tekenreeksen verschillend terwijl het hetzelfde bestand is, en draait `main()`
   niet. De spiegelfout is even erg: twee verschillende bestanden die via een
   link hetzelfde pad noemen.

   `realpathSync` AAN BEIDE KANTEN lost beide op, en de `try` eromheen is geen
   versiering: `realpathSync` gooit op een pad dat niet bestaat, en dan is de
   juiste uitkomst "dit is niet het hoofdmodule" en niet een harde fout bij het
   importeren van deze module door een ander script.
   ========================================================================== */
function isHoofdmodule() {
  const argv1 = process.argv[1];
  if (!argv1) return false;
  try {
    return realpathSync(new URL(import.meta.url).pathname) === realpathSync(argv1);
  } catch {
    return false;
  }
}

if (isHoofdmodule()) await main();
