#!/usr/bin/env node
/* ============================================================================
   HET OAUTH-CONTRACT VOOR SEARCH CONSOLE EN GA4 — VOORBEREID, NIET UITGEVOERD
   ----------------------------------------------------------------------------
     node scripts/seo/analytics/oauth-contract.mjs [--json]

   §54 vraagt: "Bereid OAuth-configuratie en activeringsprocedures voor." Dit
   bestand IS die voorbereiding, en het is met opzet DATA en geen client.

   ER WORDT GEEN ENKELE AANROEP GEDAAN

   Geen fetch, geen import van een Google-bibliotheek, geen tokenverzoek, geen
   sleutelaanvraag. Dat is geen gemak maar een grens: een tokenverzoek is een
   handeling buiten dit platform en §5 van de opdracht zet dat bij de
   handelingen die volledig worden VOORBEREID en niet ongeautoriseerd
   uitgevoerd. Een toets in `test/oauth-contract.test.mjs` controleert dat dit
   bestand geen netwerkaanroep bevat, zodat de belofte niet alleen in dit
   commentaar staat.

   WAAR DE WAARDEN VANDAAN KOMEN, PER STUK

   De zes variabelennamen zijn GEMETEN in twee bestanden:
     · `intelligence/.env.voorbeeld` regels 53-55 en 58-60
     · `scripts/activeer.mjs` regels 146 en 158, als `variabelen` bij de
       koppelingen `gsc` en `ga4`, beide met `eis: 'INT-05'`

   De scopes, het dienstaccount, de machtiging en de volgorde van handelingen
   komen uit `intelligence/docs/R2-GSC-TOEGANG.md`. Dat document is in deze
   sessie gelezen; de daar genoemde API-methodenamen (`searchanalytics.query`,
   `sites.get`, `sites.list`) staan hieronder MET die herkomst en zijn in deze
   sessie niet zelf tegen een API gemeten. Er is hier geen enkele endpoint-URL
   bedacht.

   HET ONBESLISTE PUNT BLIJFT ONBESLIST

   Het propertytype is in de repository tegenstrijdig vastgelegd: `§2` van
   `R2-GSC-TOEGANG.md` verdedigt de URL-prefix `https://www.vibeenergy.nl/`, en
   het bijgewerkte blok in §4b van hetzelfde document plus §5 van
   `docs/seo-meetplan-en-analytics.md` zeggen domeinproperty
   `sc-domain:vibeenergy.nl`. Dat is een eigenaarsbesluit en het staat hier als
   een BESLUIT DAT DE DIRECTIE MOET NEMEN, niet als een keuze die deze laag
   maakt. Een verkeerd propertytype geeft 403 of 404 op een property die wél
   bestaat, en dat leest als "geen data" in plaats van "verkeerde identiteit".
   ============================================================================ */
import { pathToFileURL } from 'node:url';

/* ============================================================================
   DE ZES VARIABELEN — GEMETEN NAMEN, GEEN VERZONNEN NAMEN
   ----------------------------------------------------------------------------
   De namen staan hier LETTERLIJK zoals ze in de twee bronnen staan. Een naam
   die hier afwijkt van de bron, is een naam waarmee de activeringsprocedure op
   een andere variabele kijkt dan de code leest — en dan staat de koppeling op
   'niet geconfigureerd' terwijl de sleutel er is.
   ========================================================================== */
export const VARIABELEN = Object.freeze([
  {
    naam: 'INTEL_GSC_CLIENT_EMAIL',
    dienst: 'SEARCH_CONSOLE',
    soort: 'het e-mailadres van het dienstaccount',
    gemeten_in: ['intelligence/.env.voorbeeld:53', 'scripts/activeer.mjs:146'],
    geheim: false,
  },
  {
    naam: 'INTEL_GSC_PRIVATE_KEY',
    dienst: 'SEARCH_CONSOLE',
    soort: 'de private sleutel (PEM) van het dienstaccount',
    gemeten_in: ['intelligence/.env.voorbeeld:54', 'scripts/activeer.mjs:146'],
    geheim: true,
  },
  {
    naam: 'INTEL_GSC_SITE_URL',
    dienst: 'SEARCH_CONSOLE',
    soort: 'de property-identiteit; bij een domeinproperty LETTERLIJK sc-domain:<domein>',
    gemeten_in: ['intelligence/.env.voorbeeld:55', 'scripts/activeer.mjs:146'],
    geheim: false,
  },
  {
    naam: 'INTEL_GA4_PROPERTY_ID',
    dienst: 'GA4',
    soort: 'het numerieke property-id van de GA4-property',
    gemeten_in: ['intelligence/.env.voorbeeld:58', 'scripts/activeer.mjs:158'],
    geheim: false,
  },
  {
    naam: 'INTEL_GA4_CLIENT_EMAIL',
    dienst: 'GA4',
    soort: 'het e-mailadres van het dienstaccount',
    gemeten_in: ['intelligence/.env.voorbeeld:59', 'scripts/activeer.mjs:158'],
    geheim: false,
  },
  {
    naam: 'INTEL_GA4_PRIVATE_KEY',
    dienst: 'GA4',
    soort: 'de private sleutel (PEM) van het dienstaccount',
    gemeten_in: ['intelligence/.env.voorbeeld:60', 'scripts/activeer.mjs:158'],
    geheim: true,
  },
]);

/* ============================================================================
   DE SCOPES — ÉÉN PER DIENST, BEIDE READ-ONLY
   ========================================================================== */
export const SCOPES = Object.freeze({
  SEARCH_CONSOLE: {
    scope: 'https://www.googleapis.com/auth/webmasters.readonly',
    herkomst: 'intelligence/docs/R2-GSC-TOEGANG.md §3',
    niet: 'https://www.googleapis.com/auth/webmasters',
    waarom_niet:
      'de schrijfscope staat sitemap-inzending en het verwijderen van property-eigenaren toe, en '
      + 'dit platform doet geen van beide. R2-GSC-TOEGANG.md §3 noemt bovendien een bestaande poort '
      + 'die faalt als iemand de Indexing API of sitemap-inzending alsnog inbouwt; het bredere scope '
      + 'aanvragen zou die poort zinloos maken',
  },
  GA4: {
    scope: 'https://www.googleapis.com/auth/analytics.readonly',
    herkomst: 'intelligence/docs/R2-GSC-TOEGANG.md §3, laatste alinea',
    niet: 'https://www.googleapis.com/auth/analytics.edit',
    waarom_niet: 'er wordt niets in de GA4-configuratie gewijzigd; lezen is alles wat §54 vraagt',
  },
});

/* ============================================================================
   HET SOORT SLEUTEL — EN DE REDEN DAT ER TWEE PADEN ZIJN
   ----------------------------------------------------------------------------
   DIT IS GEEN DOMEINDELEGATIE. Domeindelegatie (een dienstaccount dat namens
   een gebruiker in een Workspace-domein handelt) is hier NIET nodig en zou te
   ruim zijn: Search Console-toegang wordt BINNEN Search Console per property
   gegeven, niet via een IAM-rol en niet via een domeinbrede delegatie. Een
   dienstaccount met domeindelegatie zou toegang tot ALLE properties van alle
   gebruikers in het domein kunnen krijgen; wat hier nodig is, is leesinzage in
   precies één property.
   ========================================================================== */
export const SLEUTELSOORT = Object.freeze({
  soort: 'dienstaccount (service account) ZONDER domeindelegatie',
  domeindelegatie: false,
  waarom_geen_domeindelegatie:
    'Search Console-toegang wordt binnen Search Console per property verleend (Instellingen → '
    + 'Gebruikers en machtigingen), niet via IAM en niet via een domeinbrede delegatie. '
    + 'Domeindelegatie zou het account toegang kunnen geven tot elke property van elke gebruiker in '
    + 'het domein, terwijl er leesinzage in één property nodig is.',
  machtiging_in_search_console: 'Beperkt (Restricted)',
  waarom_beperkt:
    'Beperkt is volgens R2-GSC-TOEGANG.md §4b voldoende voor searchanalytics.query en sites.get. '
    + 'Volledig en Eigenaar kunnen gebruikers verwijderen en de property ontverifiëren.',
  twee_paden: [
    {
      naam: 'WORKLOAD IDENTITY (geen sleutelbestand)',
      waar: 'Cloud Run Job, dagelijks via Cloud Scheduler',
      voordeel: 'er bestaat geen langlevende private key die kan lekken',
      variabelen_nodig: [],
      let_op:
        'R2-GSC-TOEGANG.md §5 noteert dat INTEL_GOOGLE_AUTH=workload-identity in het manifest staat '
        + 'maar door GEEN ENKELE regel code wordt gelezen. Dat is werk voor de implementatieronde, '
        + 'geen bestaande voorziening.',
      herkomst: 'intelligence/docs/R2-GSC-TOEGANG.md §5',
    },
    {
      naam: 'LANGLEVENDE PRIVATE KEY in omgevingsvariabelen',
      waar: 'Railway, of lokaal',
      nadeel:
        'Railway heeft geen OIDC-identity-token en geen tokenendpoint (gemeten volgens '
        + 'R2-GSC-TOEGANG.md §5), dus workload identity federation is daar onmogelijk. Wat overblijft '
        + 'is een private key in een variabele.',
      variabelen_nodig: [
        'INTEL_GSC_CLIENT_EMAIL', 'INTEL_GSC_PRIVATE_KEY', 'INTEL_GSC_SITE_URL',
        'INTEL_GA4_PROPERTY_ID', 'INTEL_GA4_CLIENT_EMAIL', 'INTEL_GA4_PRIVATE_KEY',
      ],
      extra_risico:
        'R2-GSC-TOEGANG.md §5 noteert gemeten dat de statische site de hele repository vanaf de '
        + 'wortel serveert (https://www.vibeenergy.nl/package.json geeft HTTP 200). Een sleutel in '
        + 'een bestand in de boom is daarmee een sleutel op het publieke web.',
      herkomst: 'intelligence/docs/R2-GSC-TOEGANG.md §5',
    },
  ],
});

/* ============================================================================
   DE PROPERTY-IDENTITEIT — EEN OPEN DIRECTIEBESLUIT, GEEN KEUZE VAN DEZE LAAG
   ========================================================================== */
export const PROPERTY_BESLUIT = Object.freeze({
  status: 'OPEN — DIRECTIEBESLUIT',
  kandidaten: [
    {
      waarde: 'sc-domain:vibeenergy.nl',
      soort: 'domeinproperty',
      dekt: 'apex en www, http en https, en alle subdomeinen',
      bron: 'intelligence/docs/R2-GSC-TOEGANG.md §4b (bijgewerkt 1 november 2026) en docs/seo-meetplan-en-analytics.md §5',
      let_op:
        'een domeinproperty bestaat in de API NIET onder een https-URL; INTEL_GSC_SITE_URL moet dan '
        + 'letterlijk sc-domain:vibeenergy.nl bevatten',
    },
    {
      waarde: 'https://www.vibeenergy.nl/',
      soort: 'URL-prefix',
      dekt: 'alleen die host en dat schema',
      bron: 'intelligence/docs/R2-GSC-TOEGANG.md §2 en intelligence/deploy/analytics-cloudrun-job.yaml',
      let_op: 'mengt geen subdomeinen, maar is volgens §4b van hetzelfde document achterhaald',
    },
  ],
  waarom_niet_hier_beslist:
    'twee documenten in deze repository spreken elkaar tegen en geen van beide is uit de code of uit '
    + 'productie te beslissen. Een keuze maken zou een besluit verzinnen; een verkeerd type geeft 403 '
    + 'of 404 op een property die wél bestaat, en dat leest als "geen data" in plaats van als '
    + '"verkeerde identiteit".',
});

/* ============================================================================
   DE STAPPEN DIE DE DIRECTIE MOET ZETTEN
   ----------------------------------------------------------------------------
   Elke stap draagt WIE hem kan zetten, want dat is precies waar het in
   R2-GSC-TOEGANG.md §7 op vastloopt: de GCP-stappen kan een operator met
   roles/owner zelf, en de Search Console-stap vraagt iemand met
   eigenaarsrechten op de property. Dat zijn twee verschillende bevoegdheden,
   en ze worden vaak verward.
   ========================================================================== */
export const STAPPEN = Object.freeze([
  {
    nr: 1,
    wat: 'het propertytype vaststellen: sc-domain:vibeenergy.nl of https://www.vibeenergy.nl/',
    wie: 'de eigenaar van de Search Console-property',
    blokkeert: 'alles — zonder deze keuze is INTEL_GSC_SITE_URL niet te vullen',
    omkeerbaar: true,
  },
  {
    nr: 2,
    wat: "de API's inschakelen in het GCP-project: searchconsole, en analyticsdata zodra GA4 erbij komt",
    wie: 'een operator met roles/owner op het GCP-project',
    blokkeert: 'elke aanroep; R2-GSC-TOEGANG.md §4a meldt dat ze nu uit staan',
    omkeerbaar: true,
  },
  {
    nr: 3,
    wat: 'een dienstaccount aanwijzen of aanmaken, en besluiten welk van de twee paden uit SLEUTELSOORT geldt',
    wie: 'een operator met roles/owner op het GCP-project',
    blokkeert: 'de authenticatie',
    omkeerbaar: true,
    let_op:
      'R2-GSC-TOEGANG.md §4b meldt gemeten dat het project PRECIES ÉÉN dienstaccount bevat '
      + '(intel-backup-schrijver@…) en dat het eerder genoemde vibe-analytics-ingest NOOIT is '
      + 'aangemaakt. Dat was een voornemen dat in latere documenten als feit is herhaald.',
  },
  {
    nr: 4,
    wat: 'het dienstaccount in SEARCH CONSOLE toevoegen aan de property met machtiging Beperkt',
    wie: 'iemand met EIGENAARSRECHTEN op de Search Console-property — een andere bevoegdheid dan een GCP-rol',
    blokkeert: 'elke GSC-aanroep; zonder deze stap geeft de API 403 ongeacht de IAM-rollen',
    omkeerbaar: true,
    is_de_autorisatiegrens: true,
  },
  {
    nr: 5,
    wat: 'het dienstaccount in GA4 toevoegen als Lezer op de property, en INTEL_GA4_PROPERTY_ID vullen',
    wie: 'een beheerder van de GA4-property',
    blokkeert: 'elke GA4-aanroep',
    omkeerbaar: true,
    let_op:
      'docs/seo-meetplan-en-analytics.md §1 en §4 melden gemeten dat er GEEN GA4-meet-id in de '
      + 'codebase staat en dat onbekend is of er een GA4-property achter de GTM-container hangt. '
      + 'Mogelijk bestaat de property nog niet.',
  },
  {
    nr: 6,
    wat: 'de zes variabelen zetten in de omgeving van de uitvoerder (of nul variabelen bij workload identity)',
    wie: 'een operator met toegang tot die omgeving',
    blokkeert: 'de activeringscontrole in scripts/activeer.mjs',
    omkeerbaar: true,
  },
  {
    nr: 7,
    wat: 'één dag ophalen en de dekking vastleggen, zodat elke periode buiten de dekking ONBEKEND blijft',
    wie: 'de implementatieronde',
    blokkeert: 'de overgang van ONTBREEKT naar een gemeten getal',
    omkeerbaar: true,
    let_op:
      'R2-GSC-TOEGANG.md §6 meldt dat intel.analytics_dekking nu 0 rijen en GEEN schrijver heeft. '
      + 'Zonder die tabel is "geen rij" niet van "nul vertoningen" te onderscheiden.',
  },
]);

/* ============================================================================
   DE API-METHODEN — EN DE LAAG DIE ZE AL IMPLEMENTEERT
   ----------------------------------------------------------------------------
   HIER STOND EEN ONDERSCHATTING, en dat is in deze sessie nagemeten. De
   herkomst bij deze lijst luidde: "genoemd in dat document, in deze sessie niet
   zelf tegen een API gemeten". Dat las als "er is nog niets", terwijl
   `intelligence/src/analytics/gsc.ts` die endpoints AL implementeert:

     regel 113  SITES_URL            de sites-lijst
     regel 114  ZOEK_URL             de basis voor searchAnalytics
     regel 365  ontdekProperties()   leest de sites-lijst
     regel 566  haalZoekvragen()     stuurt een searchAnalytics-vraag
     regel 663  haalPropertyTotaal() idem, voor het totaal
     regel 755  synchroniseerGsc()   de hele keten, met een blokkadepad

   EN DIE LAAG HEEFT AL EEN METING, in zijn eigen kop (regel 35-53): op
   1 november 2026 gaf een JWT-token voor beide scopes OK en gaf
   `GET /webmasters/v3/sites` HTTP 403 — "Search Console API has not been used
   in project … before or it is disabled". Dat zijn TWEE onderscheiden
   blokkades: de API staat uit, EN het dienstaccount staat niet in de property.

   WAT DIT WEL EN NIET REPAREERT, eerlijk benoemd. Het samenvoegen van de twee
   analyticslagen tot één implementatie vraagt wijzigingen in `intelligence/`,
   en dat gebied is in deze ronde van niemand. Wat hier WEL gebeurt, is dat deze
   oplevering niet langer zwakker rapporteert dan wat er staat: de bestaande
   laag wordt bij bestand en regel genoemd, en de eigen toets wordt ROOD zodra
   die verwijzing niet meer klopt. Daarmee kan het verschil tussen de twee lagen
   niet meer ONGEMERKT groeien.
   ========================================================================== */
export const BESTAANDE_GSC_LAAG = Object.freeze({
  bestand: 'intelligence/src/analytics/gsc.ts',
  /* ANKERS DIE IN DAT BESTAND MOETEN VOORKOMEN. Zij staan hier als STRINGS en
     worden door de toets in het bestand opgezocht; verdwijnt een anker, dan is
     deze verwijzing onwaar geworden en hoort de toets rood te zijn in plaats
     van dat dit commentaar stil achterhaald raakt.

     DIT ZIJN CODENAMEN EN GEEN ENDPOINT-PADEN, en dat is met opzet. Dit bestand
     mag geen googleapis.com-pad dragen dat hier niet is gemeten — de eigen
     toets dwingt dat af en `scripts/activeer.mjs` legt in zijn kop uit waarom:
     een verzonnen pad geeft 404 en stuurt de lezer naar de autorisatie in
     plaats van naar de naam. Een variabelenaam uit die laag is net zo hard te
     controleren en nodigt niemand uit hem als URL te gebruiken. */
  ankers: Object.freeze([
    'SITES_URL',
    'ZOEK_URL',
    'searchAnalytics',
    'ontdekProperties',
    'haalZoekvragen',
    'synchroniseerGsc',
  ]),
  gemeten_in_die_laag:
    'de kop van dat bestand legt een meting van 1 november 2026 vast: JWT-token voor '
    + 'webmasters.readonly en analytics.readonly beide OK, en GET /webmasters/v3/sites HTTP 403 met '
    + 'twee onderscheiden oorzaken (de API staat uit in het GCP-project, EN het dienstaccount staat '
    + 'niet in de Search Console-property)',
  heeft_ook: Object.freeze(['een CLI', 'een schema (migraties 0006 en 0050)', 'drie toetsbestanden']),
  wat_hier_niet_is_gedaan:
    'de twee analyticslagen zijn NIET samengevoegd tot één implementatie. Dat vraagt wijzigingen in '
    + 'intelligence/, buiten het eigendom van deze laag. Wat hier is gedaan, is de onderschatting '
    + 'weghalen en de verwijzing toetsbaar maken, zodat de twee lagen niet ongemerkt uiteenlopen.',
});

export const GENOEMDE_API_METHODEN = Object.freeze({
  herkomst:
    'intelligence/docs/R2-GSC-TOEGANG.md §4b en §7 noemt ze; intelligence/src/analytics/gsc.ts '
    + 'IMPLEMENTEERT ze (zie BESTAANDE_GSC_LAAG). In DIT script is geen enkele API-aanroep gedaan.',
  search_console: ['searchanalytics.query', 'sites.get', 'sites.list'],
  reeds_geimplementeerd_in: 'intelligence/src/analytics/gsc.ts',
  ga4: [],
  ga4_waarom_leeg:
    'in deze sessie is geen GA4-methodenaam in deze repository teruggevonden. Er wordt er geen '
    + 'verzonnen; de implementatieronde leest hem uit de officiële documentatie.',
});

export const CONTRACT = Object.freeze({
  eis: 'INT-05',
  paragraaf: '§54 van docs/strategisch-dossier/01-opdracht-final-completion.md',
  stand: 'VOORBEREID — NIET GEACTIVEERD',
  er_is_geen_aanroep_gedaan: true,
  variabelen: VARIABELEN,
  scopes: SCOPES,
  sleutelsoort: SLEUTELSOORT,
  property: PROPERTY_BESLUIT,
  stappen: STAPPEN,
  api_methoden: GENOEMDE_API_METHODEN,
  bestaande_laag: BESTAANDE_GSC_LAAG,
});

/* ============================================================================
   DE STAND VAN DE ZES VARIABELEN — NAMEN, NOOIT WAARDEN
   ----------------------------------------------------------------------------
   Deze functie zegt per variabele GEZET of ONTBREEKT en drukt nooit een waarde
   af, ook niet afgekort. Een geheim dat ergens half wordt afgedrukt, staat
   daarna in een logbestand; `scripts/dev-server.mjs` legt in zijn kop uit
   hoeveel logbestanden op deze machine daardoor al een geldig geheim droegen.
   ========================================================================== */
export function standVanVariabelen(env = process.env) {
  const rijen = VARIABELEN.map((v) => ({
    naam: v.naam,
    dienst: v.dienst,
    soort: v.soort,
    geheim: v.geheim,
    gezet: typeof env[v.naam] === 'string' && env[v.naam].trim() !== '',
    gemeten_in: v.gemeten_in,
  }));
  const gezet = rijen.filter((r) => r.gezet).length;
  return {
    gemeten_op: new Date().toISOString(),
    aantal: rijen.length,
    gezet,
    ontbreekt: rijen.length - gezet,
    volledig: gezet === rijen.length,
    variabelen: rijen,
    /* GEEN WAARDE, OOK NIET VERKORT. */
    waarden_afgedrukt: false,
  };
}

/* ================================================================== CLI === */
function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('--json')) {
    console.log(JSON.stringify({ contract: CONTRACT, stand: standVanVariabelen() }, null, 2));
    process.exit(0);
  }

  console.log('='.repeat(78));
  console.log('OAUTH-CONTRACT VOOR SEARCH CONSOLE EN GA4 — VOORBEREID, NIET UITGEVOERD');
  console.log('='.repeat(78));
  console.log(`eis                ${CONTRACT.eis}  ·  ${CONTRACT.paragraaf}`);
  console.log(`stand              ${CONTRACT.stand}`);
  console.log('er is in dit script GEEN enkele OAuth-aanroep en GEEN sleutelaanvraag gedaan');

  console.log(`\n${'-'.repeat(78)}`);
  console.log('WAT ER AL BESTAAT — EN DIT CONTRACT RAPPORTEERT NIET ZWAKKER DAN DAT');
  console.log('-'.repeat(78));
  console.log(`  bestand            ${BESTAANDE_GSC_LAAG.bestand}`);
  console.log(`  implementeert      ${BESTAANDE_GSC_LAAG.ankers.join(' · ')}`);
  console.log(`  heeft ook          ${BESTAANDE_GSC_LAAG.heeft_ook.join(' · ')}`);
  console.log(`  gemeten daar       ${BESTAANDE_GSC_LAAG.gemeten_in_die_laag}`);
  console.log(`  NIET gedaan        ${BESTAANDE_GSC_LAAG.wat_hier_niet_is_gedaan}`);

  console.log(`\n${'-'.repeat(78)}`);
  console.log('SCOPES — één per dienst, beide read-only');
  console.log('-'.repeat(78));
  for (const [dienst, s] of Object.entries(SCOPES)) {
    console.log(`\n  ${dienst}`);
    console.log(`    scope        ${s.scope}`);
    console.log(`    NIET         ${s.niet}`);
    console.log(`    waarom niet  ${s.waarom_niet}`);
    console.log(`    herkomst     ${s.herkomst}`);
  }

  console.log(`\n${'-'.repeat(78)}`);
  console.log('SOORT SLEUTEL');
  console.log('-'.repeat(78));
  console.log(`  soort              ${SLEUTELSOORT.soort}`);
  console.log(`  domeindelegatie    ${SLEUTELSOORT.domeindelegatie ? 'JA' : 'NEE'}`);
  console.log(`  waarom geen        ${SLEUTELSOORT.waarom_geen_domeindelegatie}`);
  console.log(`  machtiging in GSC  ${SLEUTELSOORT.machtiging_in_search_console}`);
  for (const p of SLEUTELSOORT.twee_paden) {
    console.log(`\n  pad: ${p.naam}`);
    console.log(`    waar             ${p.waar}`);
    console.log(`    variabelen       ${p.variabelen_nodig.length ? p.variabelen_nodig.join(', ') : 'geen'}`);
    if (p.voordeel) console.log(`    voordeel         ${p.voordeel}`);
    if (p.nadeel) console.log(`    nadeel           ${p.nadeel}`);
    if (p.let_op) console.log(`    LET OP           ${p.let_op}`);
  }

  console.log(`\n${'-'.repeat(78)}`);
  console.log(`PROPERTY — ${PROPERTY_BESLUIT.status}`);
  console.log('-'.repeat(78));
  for (const k of PROPERTY_BESLUIT.kandidaten) {
    console.log(`\n  ${k.waarde}   (${k.soort})`);
    console.log(`    dekt     ${k.dekt}`);
    console.log(`    bron     ${k.bron}`);
    console.log(`    let op   ${k.let_op}`);
  }
  console.log(`\n  waarom hier niet beslist: ${PROPERTY_BESLUIT.waarom_niet_hier_beslist}`);

  console.log(`\n${'-'.repeat(78)}`);
  console.log('DE ZES VARIABELEN — NAMEN EN STAND, NOOIT WAARDEN');
  console.log('-'.repeat(78));
  const stand = standVanVariabelen();
  for (const v of stand.variabelen) {
    console.log(`  ${v.gezet ? 'GEZET     ' : 'ONTBREEKT '} ${v.naam.padEnd(24)} ${v.dienst.padEnd(16)}${v.geheim ? 'GEHEIM' : ''}`);
    console.log(`             ${v.soort}`);
    console.log(`             gemeten in: ${v.gemeten_in.join(' · ')}`);
  }
  console.log(`\n  ${stand.gezet} van ${stand.aantal} gezet; ${stand.ontbreekt} ontbreekt. Er is geen waarde afgedrukt.`);

  console.log(`\n${'-'.repeat(78)}`);
  console.log('DE STAPPEN DIE DE DIRECTIE MOET ZETTEN');
  console.log('-'.repeat(78));
  for (const s of STAPPEN) {
    console.log(`\n  ${s.nr}. ${s.wat}`);
    console.log(`     wie          ${s.wie}`);
    console.log(`     blokkeert    ${s.blokkeert}`);
    if (s.is_de_autorisatiegrens) console.log('     DIT IS DE AUTORISATIEGRENS — een GCP-rol geeft hier geen toegang');
    if (s.let_op) console.log(`     LET OP       ${s.let_op}`);
  }

  console.log(`\n${'-'.repeat(78)}`);
  console.log('API-METHODEN DIE HET BRONDOCUMENT NOEMT');
  console.log('-'.repeat(78));
  console.log(`  Search Console   ${GENOEMDE_API_METHODEN.search_console.join(', ')}`);
  console.log(`  GA4              ${GENOEMDE_API_METHODEN.ga4.length ? GENOEMDE_API_METHODEN.ga4.join(', ') : 'LEEG'}`);
  console.log(`                   ${GENOEMDE_API_METHODEN.ga4_waarom_leeg}`);
  console.log(`  herkomst         ${GENOEMDE_API_METHODEN.herkomst}`);
  process.exit(0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
