#!/usr/bin/env node
/* ============================================================================
   KOSTENMODEL — §38, IN GEMETEN EENHEDEN EN NIET IN VERZONNEN EURO'S
   ----------------------------------------------------------------------------
   node scripts/sync/kostenmodel.mjs [--json]

   §38 vraagt een onderbouwd operationeel kostenmodel voor 100, 1.000 en 10.000
   rapportages per maand plus twaalf andere posten, met GEMETEN verwerkingstijden
   en opslagvolumes en met "beschikbare prijsinformatie". Hij eindigt met twee
   regels die de vorm van dit bestand bepalen:

       "Markeer onbevestigde kosten als schattingen."
       "Geen fictieve nauwkeurigheid."

   EN HIER IS DE MEETUITKOMST DIE ALLES BEPAALT. In deze repository staat GEEN
   ENKELE externe prijs. Niet voor hosting, niet voor e-mailverzending, niet voor
   een CRM, niet voor monitoring, niet voor een API. Wat er wél staat, is het
   omgekeerde, en het staat er expliciet:

     docs/implementatie-fase1/register-a-fase1.md r178-185
       "externe API-aanroepen | € 0 | vijf aanroepen — adres, verblijfsobject,
        pand, dak, opbrengst — alle gratis en zonder abonnement"
       "Kosten van register A samen: € 0. Geen abonnement, geen sleutel, geen
        overeenkomst."
     docs/implementatie-fase0/fase1-specificatie.md r134-145
       "menselijke verificatie | de dominante post"
       "Bij 100 aanvragen per maand is de techniek vrijwel gratis en is de mens
        de kostenpost."

   De enige bedragen in de repository zijn (a) de interne verkoopstaffels van
   Vibe Energy, die ALLE SESTIEN op `ONTBREEKT` staan en waarvan zes
   `zichtbaarheid: INTERN` dragen, en (b) de SPRILA-subsidiebedragen van RVO.
   Het eerste mag van §5 niet gepubliceerd worden en het tweede is een subsidie
   en geen kostenpost. Beide blijven dus BUITEN dit model.

   DAAROM REKENT DIT MODEL IN EENHEDEN EN NIET IN GELD:

     rekenseconden    gemeten verwerkingstijd × aantal
     bytes            gemeten artefactgrootte × aantal × bewaartermijn
     verzoeken        gemeten externe aanroepen × aantal

   Dat zijn de drie grootheden waarin elke aanbieder van rekenkracht, opslag en
   verkeer factureert. Wie een tarief heeft, vermenigvuldigt. Wie er geen heeft
   — en in déze sessie is er geen gemeten — vult geen getal in. Een model dat
   "circa € 40 per maand" zegt zonder een gemeten tarief, is precies de fictieve
   nauwkeurigheid die §38 verbiedt.

   ELKE INVOERWAARDE DRAAGT ZIJN HERKOMST. `bron` is het pad en de regel waar
   het getal is gelezen, of de opdracht waarmee het in deze sessie is gemeten.
   Een waarde zonder herkomst kan niet in dit bestand staan: `invoer()` weigert
   hem.
   ========================================================================== */
import { fileURLToPath } from 'node:url';

/** De drie zekerheidsklassen. Een vierde bestaat niet. */
export const ZEKERHEID = {
  GEMETEN: 'GEMETEN',          // in deze repository gelezen of in deze sessie gemeten
  SCHATTING: 'SCHATTING',      // afgeleid uit een gemeten getal, met de afleiding erbij
  NIET_GEMETEN: 'NIET_GEMETEN', // onbekend; blijft leeg, met de reden
};

/**
 * Eén invoerwaarde met zijn herkomst.
 *
 * `bron` is VERPLICHT en dat is de hele poort van dit bestand. Een getal zonder
 * herkomst is in een kostenmodel niet van een gok te onderscheiden, en een
 * directie die erop beslist, beslist dan op niets.
 */
export function invoer({ sleutel, waarde, eenheid, zekerheid, bron, waarom = null }) {
  if (!sleutel) throw new Error('een invoerwaarde zonder sleutel is niet terug te vinden');
  if (!Object.hasOwn(ZEKERHEID, zekerheid)) {
    throw new Error(`'${zekerheid}' is geen ZEKERHEID; bekend zijn ${Object.keys(ZEKERHEID).join(', ')}`);
  }
  if (zekerheid !== ZEKERHEID.NIET_GEMETEN && (waarde === null || waarde === undefined)) {
    throw new Error(`${sleutel} is ${zekerheid} maar heeft geen waarde; dan is hij NIET_GEMETEN`);
  }
  if (zekerheid === ZEKERHEID.NIET_GEMETEN && waarde !== null && waarde !== undefined) {
    throw new Error(`${sleutel} is NIET_GEMETEN maar draagt wél een waarde (${waarde}); dat is een schatting `
      + 'en die hoort als SCHATTING te worden gemarkeerd, met de afleiding erbij');
  }
  if (!bron) {
    throw new Error(`${sleutel} heeft geen \`bron\`. Een getal zonder pad of meetopdracht is in een kostenmodel `
      + 'niet van een gok te onderscheiden.');
  }
  if (zekerheid === ZEKERHEID.SCHATTING && !waarom) {
    throw new Error(`${sleutel} is een SCHATTING zonder \`waarom\`. §38 eist dat een onbevestigde kostenpost `
      + 'gemarkeerd is MÉT de reden; zonder reden is de markering een label.');
  }
  if (zekerheid === ZEKERHEID.NIET_GEMETEN && !waarom) {
    throw new Error(`${sleutel} is NIET_GEMETEN zonder \`waarom\`. Een leeg veld zonder reden leest als een `
      + 'vergeten veld.');
  }
  return { sleutel, waarde: waarde ?? null, eenheid, zekerheid, bron, waarom };
}

/* ============================================================================
   DE GEMETEN INVOER
   ========================================================================== */

export const INVOER = Object.freeze({
  /* ---------------------------------------------------- per rapportage ---- */
  rapportage_duur_s: invoer({
    sleutel: 'rapportage_duur_s',
    waarde: 2,
    eenheid: 's',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: 'docs/implementatie-fase1/acceptatierapport-fase1.md r19 — "circa 2 seconden per rapport, '
      + 'inclusief de hoogtemeting en de PDF"; bevestigd in register-a-fase1.md r184',
  }),
  rapportage_externe_verzoeken: invoer({
    sleutel: 'rapportage_externe_verzoeken',
    waarde: 5,
    eenheid: 'verzoeken',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: 'docs/implementatie-fase1/acceptatierapport-fase1.md r17 — "5 aanroepen, alle gratis, geen sleutel, '
      + 'geen abonnement"; register-a-fase1.md r182 noemt ten hoogste tien bij één herhaling per bron',
  }),
  rapportage_pdf_bytes_mediaan: invoer({
    sleutel: 'rapportage_pdf_bytes_mediaan',
    waarde: 152201,
    eenheid: 'B',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: 'uitvoer/voorbeelden-ronde3/*.pdf, 14 klantrapporten nagemeten in deze sessie: laagste 18.786 B, '
      + 'mediaan 152.201 B, hoogste 183.475 B',
  }),
  rapportage_bijlage_bytes_mediaan: invoer({
    sleutel: 'rapportage_bijlage_bytes_mediaan',
    waarde: 368451,
    eenheid: 'B',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: 'uitvoer/voorbeelden-ronde3/*-bijlage.pdf, 12 bijlagen nagemeten in deze sessie: laagste 302.401 B, '
      + 'mediaan 368.451 B, hoogste 408.243 B',
  }),
  rapportage_html_bytes: invoer({
    sleutel: 'rapportage_html_bytes',
    waarde: 77259,
    eenheid: 'B',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: 'uitvoer/rapporten/rapport.html, nagemeten in deze sessie',
  }),
  rapportage_momentopname_bytes: invoer({
    sleutel: 'rapportage_momentopname_bytes',
    waarde: 16620,
    eenheid: 'B',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: 'uitvoer/rapporten/momentopnamen/, 2 momentopnamen nagemeten in deze sessie: 33.239 B samen',
  }),
  bewaartermijn_dagen: invoer({
    sleutel: 'bewaartermijn_dagen',
    waarde: 7,
    eenheid: 'dagen',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: 'api/rapport/opslag.js r36-37 — `BEWAARTERMIJN_MS = 7 * 24 * 3600 * 1000`, instelbaar met '
      + 'RAPPORT_BEWAARTERMIJN_MS',
  }),
  gelijktijdig: invoer({
    sleutel: 'gelijktijdig',
    waarde: 2,
    eenheid: 'rapportages',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: 'api/rapport/wachtrij.js r34 — `RAPPORT_GELIJKTIJDIG || 2`, met de reden op r14-18: '
      + '"Chrome start per PDF een proces"',
  }),

  /* ------------------------------------------ landelijke gebiedsaggregatie */
  gebiedsprofiel_bytes_gemiddeld: invoer({
    sleutel: 'gebiedsprofiel_bytes_gemiddeld',
    waarde: 10635,
    eenheid: 'B',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: 'data/gebiedsprofielen/gemeente/, 341 bestanden nagemeten in deze sessie: som 3.626.393 B, '
      + 'min 10.534 B, max 10.709 B; index.json 111.690 B',
  }),
  gebiedsprofielen_aantal: invoer({
    sleutel: 'gebiedsprofielen_aantal',
    waarde: 341,
    eenheid: 'profielen',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: 'data/gebiedsprofielen/index.json, veld `aantal`; nageteld in deze sessie',
  }),
  gemeenten_in_register: invoer({
    sleutel: 'gemeenten_in_register',
    waarde: 342,
    eenheid: 'gemeenten',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: 'data/geo/bestuurlijke-gebieden.json, `per_gemeente`; gemeten door de validatie van de scheduler '
      + '(`gemeten: {"gemeenten":342,…}`) en door een echte PDOK-ophaalronde in deze sessie',
  }),
  gebiedsprofiel_bouw_s_dertig: invoer({
    sleutel: 'gebiedsprofiel_bouw_s_dertig',
    waarde: 3546.4,
    eenheid: 's',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: 'uitvoer/oplevering-ronde3-metingen/profielbouw-laatste-dertig.log r39 — "TIJD 3546.4 s aan '
      + 'tellingen" voor 30 gemeenten, waarvan 29 met pandtelling gebouwd',
  }),
  gebiedsprofiel_bouw_s_grootste: invoer({
    sleutel: 'gebiedsprofiel_bouw_s_grootste',
    waarde: 298.6,
    eenheid: 's',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: 'docs/RELEASE-VOORWAARDEN.md r256-261 — Súdwest-Fryslân (69.426 panden) bewaard in 298.579 ms; '
      + 'Rotterdam liep ook op 120 s in een tijdslimiet (240.010 ms, niet bewaard)',
  }),

  /* ------------------------------------------- capaciteitskaart-actualisatie */
  capaciteitskaart_bytes: invoer({
    sleutel: 'capaciteitskaart_bytes',
    waarde: 123563169,
    eenheid: 'B',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: 'docs/RELEASE-VOORWAARDEN.md r205-207 en scripts/sync/test/omgekeerd.test.mjs r346 — '
      + '`.sync/capaciteit/voorraad.json` is 123.563.169 B, in 274 ms gelezen; staat in .gitignore',
  }),

  /* ------------------------------------------------------------ SEO-herbouw */
  seo_gegenereerde_bestanden: invoer({
    sleutel: 'seo_gegenereerde_bestanden',
    waarde: 397,
    eenheid: 'bestanden',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: 'data/seo/gegenereerd.json, veld `aantal`; gelezen in deze sessie',
  }),
  seo_canonieke_urls: invoer({
    sleutel: 'seo_canonieke_urls',
    waarde: 431,
    eenheid: "URL's",
    zekerheid: ZEKERHEID.GEMETEN,
    bron: 'sitemap-nationaal.xml (81 `<url>`) + sitemap-regios.xml (350 `<url>`), nageteld in deze sessie',
  }),
  seo_kandidaten: invoer({
    sleutel: 'seo_kandidaten',
    waarde: 78,
    eenheid: 'kandidaten',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: 'scripts/seo/pseo/kandidaten.mjs::alleKandidaten(), gemeten in deze sessie: 78 kandidaten '
      + 'over 9 families, 19 ms, 0 netwerkverzoeken',
  }),
  seo_herbouw_s: invoer({
    sleutel: 'seo_herbouw_s',
    waarde: null,
    eenheid: 's',
    zekerheid: ZEKERHEID.NIET_GEMETEN,
    bron: 'gezocht in scripts/seo/bouw.mjs, genereer.mjs en sitemap.mjs en in '
      + 'uitvoer/oplevering-ronde3-metingen/',
    waarom: 'geen van die scripts legt zijn eigen duur vast en er is geen meetartefact van een volle '
      + 'generatieronde. docs/implementatie-fase0/fase1-specificatie.md r139 zegt "de keten doet 431 '
      + "pagina's in seconden\" — dat is een kwalificatie en geen getal. In déze sessie niet gedraaid: "
      + 'genereer.mjs schrijft gecommitte HTML in de repositoriewortel en daar werken andere sessies.',
  }),

  /* ------------------------------------------------------ Authority-producten */
  authority_producten: invoer({
    sleutel: 'authority_producten',
    waarde: 4,
    eenheid: 'producten',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: 'scripts/authority/maak-producten.mjs::bouwUitgifte(), gemeten in deze sessie: 4 producten, '
      + '459 bestanden, 0 bevindingen, 0 netwerkverzoeken',
  }),
  authority_bestanden: invoer({
    sleutel: 'authority_bestanden',
    waarde: 459,
    eenheid: 'bestanden',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: 'idem; `bouwUitgifte().bestanden.length`',
  }),
  authority_bouw_ms: invoer({
    sleutel: 'authority_bouw_ms',
    waarde: 258,
    eenheid: 'ms',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: 'de Authority-laag van de scheduler, gemeten over drie cycli in deze sessie: 249, 277 en 258 ms '
      + '(mediaan 258); losse aanroep van bouwUitgifte() gaf 237 ms',
  }),

  /* ---------------------------------------------------- synchronisatiecyclus */
  cyclus_taken: invoer({
    sleutel: 'cyclus_taken',
    waarde: 6,
    eenheid: 'taken',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: 'scripts/sync/scheduler/taken.mjs::taakregister(), gedraaid in deze sessie: 6 taken over '
      + '5 bronnen (cbs draagt twee registers)',
  }),
  cyclus_duur_ms_bestand: invoer({
    sleutel: 'cyclus_duur_ms_bestand',
    waarde: 1030,
    eenheid: 'ms',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: '`scripts/sync/scheduler/cli.mjs cyclus`, drie keer gedraaid in deze sessie op één werkmap: '
      + '2.338, 1.065 en 1.030 ms met 0 verzoeken naar buiten',
  }),
  cyclus_duur_ms_echt: invoer({
    sleutel: 'cyclus_duur_ms_echt',
    waarde: 9161,
    eenheid: 'ms',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: '`scripts/sync/scheduler/cli.mjs cyclus --echt`, één keer gedraaid in deze sessie: 9.161 ms, '
      + 'waarvan 7.684 ms bij PDOK, met 2 verzoeken naar buiten',
  }),
  cyclus_verzoeken_echt: invoer({
    sleutel: 'cyclus_verzoeken_echt',
    waarde: 2,
    eenheid: 'verzoeken',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: 'idem; `verslag.verzoeken_naar_buiten`, en het journaal noemt per taak de ophaalwijze: '
      + 'vijf taken BESTAND met 0 verzoeken, één taak EXTERN met 2',
  }),
  dashboardstaat_bytes: invoer({
    sleutel: 'dashboardstaat_bytes',
    waarde: 3609,
    eenheid: 'B',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: 'de werkmap van de scheduler na drie cycli, nagemeten in deze sessie: '
      + 'dashboardstaat.json 3.609 B, journaal.ndjson 159.755 B over 216 regels',
  }),

  /* -------------------------------------------------------------- back-up */
  backup_dump_bytes: invoer({
    sleutel: 'backup_dump_bytes',
    waarde: 974000,
    eenheid: 'B',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: 'intelligence/docs/PRODUCTIE.md r26-32 — nieuwste dump in gs://vibe-energy-intel-backups is '
      + '974 kB; RUNBOOK.md r124-131 meldt 772 kB en een restore in 708 ms op een lokale database',
  }),

  /* ------------------------------------------------------------- toetsing */
  suite_tests: invoer({
    sleutel: 'suite_tests',
    waarde: 2837,
    eenheid: 'tests',
    zekerheid: ZEKERHEID.GEMETEN,
    bron: 'uitvoer/oplevering-ronde3-metingen/suite.txt r3784 en r3791 — 2.837 tests in 133.773 ms, '
      + 'gedraaid op 2026-12-02T23:39:02Z',
  }),

  /* ====================================================================
     DE POSTEN WAARVOOR §38 EEN BEDRAG VRAAGT EN DE REPOSITORY ER GEEN HEEFT
     --------------------------------------------------------------------
     Alle vijf staan op NIET_GEMETEN met de reden. Dat is geen nalatigheid
     maar de uitkomst van de zoekactie: er is in deze repository op `€`,
     `EUR`, `USD`, `$`, `tarief`, `abonnement`, `per maand`, `Railway`,
     `Vercel`, `Cloudflare`, `Resend` en `hosting` gezocht, en elke
     kostenregel die gevonden werd, zei `€ 0` of `ONTBREEKT`.
     ==================================================================== */
  hosting_tarief: invoer({
    sleutel: 'hosting_tarief',
    waarde: null,
    eenheid: '€/maand',
    zekerheid: ZEKERHEID.NIET_GEMETEN,
    bron: 'railpack.json, package.json, intelligence/docs/PRODUCTIE.md r166-182',
    waarom: 'de hostingvorm is GEMETEN — Railway met `{"provider":"staticfile"}`, dat Caddy 2.11.4 '
      + 'oplevert met de repowortel als webroot, in project `authentic-eagerness` op workspace-plan '
      + '`hobby` met zes services — maar er staat nergens een bedrag. Een tarief opzoeken buiten de '
      + 'repository en als meting opschrijven zou precies de fictieve nauwkeurigheid zijn die §38 verbiedt.',
  }),
  email_tarief: invoer({
    sleutel: 'email_tarief',
    waarde: null,
    eenheid: '€/bericht',
    zekerheid: ZEKERHEID.NIET_GEMETEN,
    bron: 'api/package.json ("mailt via Resend"), api/server.js r8-14 (`RESEND_API_KEY`)',
    waarom: 'de verzendweg is gemeten (Resend, met `RESEND_STUB=1` voor toetsen) en de verzendgrenzen ook '
      + '(api/server.js r44-46: 5 per IP en 3 per e-mailadres per 10 minuten), maar er staat geen tarief '
      + 'en geen factuur in de repository.',
  }),
  crm_tarief: invoer({
    sleutel: 'crm_tarief',
    waarde: null,
    eenheid: '€/maand',
    zekerheid: ZEKERHEID.NIET_GEMETEN,
    bron: 'api/adapters/crm.js r100-107 — `maakCrmAdapter()` valt terug op modus `test` tenzij '
      + '`CRM_MODUS === "live"`; er is geen leveranciernaam en geen tarief in dit bestand',
    waarom: 'de CRM-adapter bestaat en draait standaard in testmodus; er is in deze repository geen '
      + 'CRM-leverancier gekozen en dus geen abonnement om te meten. §5 verbiedt bovendien live '
      + 'CRM-records, dus er valt in deze fase ook geen verbruik te meten.',
  }),
  monitoring_tarief: invoer({
    sleutel: 'monitoring_tarief',
    waarde: null,
    eenheid: '€/maand',
    zekerheid: ZEKERHEID.NIET_GEMETEN,
    bron: 'intelligence/docs/RUNBOOK.md r349-361 en r430',
    waarom: 'de monitoring is eigen code over negen domeinen en kost geen abonnement; wat ontbreekt is de '
      + 'EXTERNE alertbezorging, en die is niet gekozen. RUNBOOK.md r430 noemt dat gat met zoveel woorden.',
  }),
  database_tarief: invoer({
    sleutel: 'database_tarief',
    waarde: null,
    eenheid: '€/maand',
    zekerheid: ZEKERHEID.NIET_GEMETEN,
    bron: 'package.json (nul afhankelijkheden), api/package.json (alleen `express`), api/rapport/opslag.js',
    waarom: 'DIT PLATFORM HEEFT GEEN DATABASE. De persistentie is het bestandssysteem: één map per '
      + 'rapportage onder `RAPPORT_OPSLAG` (standaard `.rapporten`) met vijf artefacten, plus JSON-registers '
      + 'onder `data/`. De enige PostgreSQL in het project hoort bij `intelligence/` en dat is een ander '
      + 'subsysteem met zijn eigen service. Een databasepost voor het rapportageplatform zou een '
      + 'component opvoeren die niet bestaat.',
  }),
  onderhoud_uurtarief: invoer({
    sleutel: 'onderhoud_uurtarief',
    waarde: null,
    eenheid: '€/uur',
    zekerheid: ZEKERHEID.NIET_GEMETEN,
    bron: 'data/prijzen/prijsstaffels.json, post `montage_uurtarief_intern`',
    waarom: 'die post staat op `ONTBREEKT` met `zichtbaarheid: INTERN`. §5 verbiedt publicatie van interne '
      + 'prijzen, dus ook als hij gevuld was, zou hij hier niet staan.',
  }),
});

/* ============================================================================
   DE REKENREGELS
   ========================================================================== */

/** De drie volumes die §38 letterlijk noemt. */
export const VOLUMES = Object.freeze([100, 1000, 10000]);

const B_PER_MB = 1024 * 1024;
const mb = (bytes) => Math.round((bytes / B_PER_MB) * 10) / 10;

/**
 * De rekenlast en de opslag van N rapportages per maand.
 *
 * TWEE OPSLAGGETALLEN EN NIET ÉÉN, want zij antwoorden op twee verschillende
 * vragen. `opslag_maand_mb` is wat er in een maand WORDT GESCHREVEN;
 * `opslag_gelijktijdig_mb` is wat er op een willekeurig moment STAAT. Alleen het
 * tweede is de schijfbehoefte, en het is bij een bewaartermijn van zeven dagen
 * ruim vier keer kleiner — wie het eerste getal als schijfbehoefte leest, koopt
 * vier keer te veel.
 *
 * DE BIJLAGE WORDT APART GETELD. Niet elke rapportage heeft er een: gemeten zijn
 * 14 klantrapporten en 12 bijlagen in dezelfde map. De som hieronder rekent met
 * één bijlage per rapportage en zegt dat erbij; dat is de bovengrens.
 */
export function perVolume(n, invoerwaarden = INVOER) {
  const w = (s) => {
    const i = invoerwaarden[s];
    if (!i) throw new Error(`onbekende invoerwaarde '${s}'`);
    return i.waarde;
  };

  const bytesPerRapportage = w('rapportage_pdf_bytes_mediaan')
    + w('rapportage_bijlage_bytes_mediaan')
    + w('rapportage_html_bytes')
    + w('rapportage_momentopname_bytes');

  const rekenseconden = n * w('rapportage_duur_s');
  const termijn = w('bewaartermijn_dagen');
  /* 30 dagen per maand en niet 30,44: een kostenmodel dat op de dag nauwkeurig
     doet terwijl de invoer "circa 2 seconden" is, draagt een nauwkeurigheid die
     hij niet heeft. Dat de deler rond is, staat hier zodat niemand hem voor een
     meting houdt. */
  const dagenPerMaand = 30;

  return {
    rapportages_per_maand: n,
    /* REKENLAST in seconden en in uren. De seconden zijn het product, de uren
       zijn er alleen om het getal leesbaar te houden. */
    rekenseconden: rekenseconden,
    rekenuren: Math.round((rekenseconden / 3600) * 100) / 100,
    /* DOORLOOPTIJD ALS ALLES SEQUENTIEEL ZOU ZIJN, gedeeld door de gemeten
       gelijktijdigheidsgrens van twee. Dit is geen belofte over doorzet: de
       grens staat op twee omdat Chrome per PDF een proces start, en de echte
       bovengrens zit bij de externe bronnen, niet bij deze machine. */
    wandkloktijd_uren_bij_grens: Math.round((rekenseconden / w('gelijktijdig') / 3600) * 100) / 100,
    externe_verzoeken: n * w('rapportage_externe_verzoeken'),
    externe_verzoeken_bovengrens: n * w('rapportage_externe_verzoeken') * 2,
    bytes_per_rapportage: bytesPerRapportage,
    opslag_maand_mb: mb(n * bytesPerRapportage),
    opslag_gelijktijdig_mb: mb(n * bytesPerRapportage * (termijn / dagenPerMaand)),
    bewaartermijn_dagen: termijn,
  };
}

/** Het volle model: de drie volumes plus de vaste posten. */
export function kostenmodel(invoerwaarden = INVOER) {
  const volumes = VOLUMES.map((n) => perVolume(n, invoerwaarden));
  const w = (s) => invoerwaarden[s].waarde;

  /* LANDELIJKE GEBIEDSAGGREGATIE. De gemeten 3.546,4 s over 30 gemeenten is de
     enige volle meetreeks die er is; opschalen naar 342 gemeenten is een
     SCHATTING en wordt zo gemarkeerd. De reeks liep bovendien juist over de
     DERTIG GROOTSTE, dus het getal is een bovengrens — en één van de dertig
     (Rotterdam) is helemaal niet gelukt. */
  const perGemeenteS = w('gebiedsprofiel_bouw_s_dertig') / 30;
  const landelijkS = perGemeenteS * w('gemeenten_in_register');

  return {
    volumes,
    landelijke_gebiedsaggregatie: {
      gemeten_reeks: `${w('gebiedsprofiel_bouw_s_dertig')} s voor 30 gemeenten, waarvan 29 gebouwd`,
      per_gemeente_s: Math.round(perGemeenteS * 10) / 10,
      landelijk_s: Math.round(landelijkS),
      landelijk_uren: Math.round((landelijkS / 3600) * 10) / 10,
      zekerheid: ZEKERHEID.SCHATTING,
      waarom: 'de gemeten reeks liep over de 30 GROOTSTE resterende gemeenten; het gemiddelde daarvan is '
        + 'hoger dan dat over alle 342. Dit is dus een bovengrens, en wat erin zit is vooral WACHTTIJD bij '
        + 'PDOK en het CBS en niet rekentijd van deze machine — twee runs van dezelfde set gaven 79,7 s en '
        + '81,4 s voor een kleinere selectie, dus de spreiding is reëel.',
      opslag_mb: mb(w('gebiedsprofielen_aantal') * w('gebiedsprofiel_bytes_gemiddeld')),
      dekking: `${w('gebiedsprofielen_aantal')} van ${w('gemeenten_in_register')} gemeenten`,
    },
    capaciteitskaart_actualisatie: {
      voorraad_mb: mb(w('capaciteitskaart_bytes')),
      zekerheid: ZEKERHEID.GEMETEN,
      let_op: 'deze bron staat in het register op UITGESCHAKELD en de map staat in .gitignore; het volume '
        + 'is dus een opslagpost en geen verkeerspost zolang die bron niet aan gaat.',
    },
    seo_herbouw: {
      bestanden: w('seo_gegenereerde_bestanden'),
      canonieke_urls: w('seo_canonieke_urls'),
      kandidaten: w('seo_kandidaten'),
      duur_s: w('seo_herbouw_s'),
      zekerheid: ZEKERHEID.NIET_GEMETEN,
      waarom: invoerwaarden.seo_herbouw_s.waarom,
    },
    authority_producten: {
      producten: w('authority_producten'),
      bestanden: w('authority_bestanden'),
      bouw_ms: w('authority_bouw_ms'),
      verzoeken: 0,
      zekerheid: ZEKERHEID.GEMETEN,
      /* 24 × 30 × 258 ms = 185.760 ms = 3,1 minuut per maand bij een uurlijkse
         cyclus. Dat is de hele rekenpost van deze laag. */
      per_maand_uurlijks_minuten: Math.round((24 * 30 * w('authority_bouw_ms') / 60000) * 10) / 10,
    },
    synchronisatie: {
      taken: w('cyclus_taken'),
      duur_ms_uit_bestanden: w('cyclus_duur_ms_bestand'),
      duur_ms_met_echte_bron: w('cyclus_duur_ms_echt'),
      verzoeken_per_echte_cyclus: w('cyclus_verzoeken_echt'),
      /* HET GETAL DAT §35 VRAAGT. Bij een uurlijkse cyclus met één externe
         bron: 24 × 30 × 2 = 1.440 verzoeken per maand naar PDOK. Dat is de
         bovengrens, want het register geeft die bron 365 dagen houdbaarheid —
         de scheduler zou hem dus één keer per jaar moeten halen, niet elk uur. */
      verzoeken_per_maand_uurlijks: 24 * 30 * w('cyclus_verzoeken_echt'),
      verzoeken_per_jaar_volgens_houdbaarheid: w('cyclus_verzoeken_echt'),
      dashboardhistorie_mb_per_jaar: mb(24 * 365 * w('dashboardstaat_bytes')),
    },
    backup: {
      dump_bytes: w('backup_dump_bytes'),
      dump_mb: mb(w('backup_dump_bytes')),
      per_maand_dagelijks_mb: mb(30 * w('backup_dump_bytes')),
      zekerheid: ZEKERHEID.GEMETEN,
      let_op: 'dit is de back-up van het intelligence-subsysteem (PostgreSQL naar Google Cloud Storage), '
        + 'niet van het rapportageplatform. Dat laatste heeft geen database en geen back-upketen — zijn '
        + 'artefacten vervallen na zeven dagen.',
    },
    onderhoud: {
      suite_tests: w('suite_tests'),
      suite_duur_s: 133.8,
      zekerheid: ZEKERHEID.GEMETEN,
      bron: 'uitvoer/oplevering-ronde3-metingen/suite.txt',
      waarom: 'de enige onderhoudspost die in eenheden te meten valt is de regressiepoort. De menselijke '
        + 'onderhoudspost is NIET GEMETEN; docs/implementatie-fase0/fase1-specificatie.md r145 noemt '
        + 'menselijke verificatie "de dominante post" en dat is in deze sessie niet in uren gemeten.',
    },
    /* ALLE POSTEN IN EURO'S, bij elkaar en met hun reden. Dit blok is de
       eerlijke kern van §38: zes van de veertien posten vragen een bedrag en
       geen van de zes heeft er een in deze repository. */
    bedragen: Object.values(invoerwaarden)
      .filter((i) => i.eenheid?.startsWith('€'))
      .map((i) => ({ sleutel: i.sleutel, eenheid: i.eenheid, waarde: i.waarde, zekerheid: i.zekerheid, waarom: i.waarom })),
    externe_bronkosten: {
      waarde: 0,
      eenheid: '€',
      zekerheid: ZEKERHEID.GEMETEN,
      bron: 'docs/implementatie-fase1/register-a-fase1.md r178-185 en acceptatierapport-fase1.md r17-18',
      waarom: 'alle vijf de bronnen van register A zijn gratis en zonder abonnement of sleutel. Dit is de '
        + 'ENIGE post in dit model met een bevestigd bedrag, en het bedrag is nul.',
    },
  };
}

/** Hoeveel invoerwaarden zijn gemeten, geschat, of leeg? De telling van §38. */
export function telling(invoerwaarden = INVOER) {
  const t = { GEMETEN: 0, SCHATTING: 0, NIET_GEMETEN: 0 };
  for (const i of Object.values(invoerwaarden)) t[i.zekerheid] += 1;
  return { ...t, totaal: Object.values(invoerwaarden).length };
}

/* ------------------------------------------------------------------- CLI */

function main() {
  const alsJson = process.argv.includes('--json');
  const m = kostenmodel();
  const t = telling();
  if (alsJson) {
    process.stdout.write(`${JSON.stringify({ invoer: INVOER, model: m, telling: t }, null, 2)}\n`);
    return;
  }
  const uit = (r = '') => process.stdout.write(`${r}\n`);
  const nf = (n) => new Intl.NumberFormat('nl-NL').format(n);

  uit('KOSTENMODEL (§38) — in gemeten eenheden');
  uit('');
  uit(`INVOER  ${t.GEMETEN} gemeten · ${t.SCHATTING} schatting · ${t.NIET_GEMETEN} niet gemeten (van ${t.totaal})`);
  /* DE SCHATTING ZIT IN EEN AFGELEIDE WAARDE EN NIET IN DE INVOER, en zonder
     deze regel leest "0 schatting" alsof er niets geschat is. */
  uit('        de enige SCHATTING in dit model is de opschaling van de gebiedsaggregatie van 30 naar '
    + '342 gemeenten; alle invoerwaarden zijn gemeten of leeg.');
  uit('');
  uit('PER VOLUME');
  uit('  rapportages/mnd   rekenseconden  rekenuren  wandklok(2x)  verzoeken  schrijft/mnd  staat (7 dgn)');
  for (const v of m.volumes) {
    uit(`  ${String(nf(v.rapportages_per_maand)).padStart(15)}  ${String(nf(v.rekenseconden)).padStart(13)}`
      + `  ${String(v.rekenuren).padStart(9)}`
      + `  ${String(v.wandkloktijd_uren_bij_grens).padStart(12)}  ${String(nf(v.externe_verzoeken)).padStart(9)}`
      + `  ${String(`${nf(v.opslag_maand_mb)} MB`).padStart(12)}  ${String(`${nf(v.opslag_gelijktijdig_mb)} MB`).padStart(13)}`);
  }
  uit(`  bytes per rapportage: ${nf(m.volumes[0].bytes_per_rapportage)} B (PDF + bijlage + HTML + momentopname)`);
  uit('');
  uit('VASTE POSTEN');
  const g = m.landelijke_gebiedsaggregatie;
  uit(`  landelijke gebiedsaggregatie   ${g.landelijk_uren} uur (${g.zekerheid}) · ${g.opslag_mb} MB · ${g.dekking}`);
  uit(`  capaciteitskaart               ${m.capaciteitskaart_actualisatie.voorraad_mb} MB (GEMETEN)`);
  uit(`  SEO-herbouw                    ${m.seo_herbouw.bestanden} bestanden, ${m.seo_herbouw.canonieke_urls} URL's — duur ${m.seo_herbouw.zekerheid}`);
  uit(`  Authority-producten            ${m.authority_producten.producten} producten in ${m.authority_producten.bestanden} bestanden, `
    + `${m.authority_producten.bouw_ms} ms, ${m.authority_producten.per_maand_uurlijks_minuten} min/mnd uurlijks`);
  uit(`  synchronisatie                 ${m.synchronisatie.taken} taken, ${m.synchronisatie.duur_ms_uit_bestanden} ms offline, `
    + `${m.synchronisatie.duur_ms_met_echte_bron} ms met PDOK, ${m.synchronisatie.verzoeken_per_echte_cyclus} verzoeken`);
  uit(`  back-up (intelligence)         ${m.backup.dump_mb} MB per dump, ${m.backup.per_maand_dagelijks_mb} MB/mnd dagelijks`);
  uit(`  onderhoud                      ${nf(m.onderhoud.suite_tests)} tests in ${m.onderhoud.suite_duur_s} s`);
  uit('');
  uit(`EXTERNE BRONKOSTEN  € ${m.externe_bronkosten.waarde} (GEMETEN) — ${m.externe_bronkosten.waarom}`);
  uit('');
  uit('POSTEN IN EURO\'S ZONDER BEDRAG');
  for (const b of m.bedragen) {
    uit(`  ${b.sleutel.padEnd(22)} ${b.eenheid.padEnd(12)} ${b.zekerheid}`);
    uit(`    ${b.waarom}`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
