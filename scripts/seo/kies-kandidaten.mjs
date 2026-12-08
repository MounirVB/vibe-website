#!/usr/bin/env node
/* ============================================================================
   WELKE pSEO-KANDIDATEN WORDEN GEPUBLICEERD?
   ----------------------------------------------------------------------------
     node scripts/seo/kies-kandidaten.mjs            droogloop
     node scripts/seo/kies-kandidaten.mjs --schrijf  schrijf de selectie
     node scripts/seo/kies-kandidaten.mjs --json

   Schrijft `data/seo/kandidaatselectie.json`: per kandidaat INDEX of PENDING met
   de uitspraak van alle acht poorten erbij. `bouw-routes.mjs` leest het en
   `genereer-kandidaten.mjs` rendert de INDEX-routes.

   ══ DE CENTRALE INTEGRATIELAAG VOOR ALLE pSEO-FAMILIES ══════════════════════

   §2 van de tiende opdracht vraagt "één centrale integratielaag om conflicten
   en dubbele implementaties te voorkomen". Dit script en
   `genereer-kandidaten.mjs` zijn die laag voor ALLE twaalf pSEO-families —
   netbeheerder, transportvorm, verplichting, initiatief, woonplaats,
   vastgoedtype, subsidieregeling en de rest. Niet één renderer per familie: de
   kandidaatvorm uit `kandidaten.mjs` is uniform (`titel`, `h1`,
   `beschrijving`, `feiten`, `bronnen`, `waarschuwingen`, `blokken`), dus één
   renderer volstaat en een nieuwe familie heeft nul coderegels nodig.

   De bedrijventerreinen hebben hun EIGEN paar (`kies-terreinen.mjs` +
   `genereer-terreinen.mjs`), en dat blijft zo met een reden: die familie
   draagt 3.646 leden met 37 attributen per lid en vraagt een eigen
   overlapselectie over de volle populatie. De andere families zijn samen
   enkele tientallen leden en hun poortbesluit komt rechtstreeks uit
   `beslisAlles()`.

   ══ WAAROM EEN REGISTER EN GEEN HERBEREKENING PER BUILD ═════════════════════

   `beslisAlles()` leest via `overlap.mjs` het bestand
   `data/seo/paginaclassificatie.json`, en dat wordt door de keten UIT DE
   PAGINA'S ZELF opgebouwd. Een route die van dat besluit afhangt en tegelijk
   die classificatie voedt, is een kringverwijzing: dezelfde fout is op
   7 december 2026 bij de terreinselectie gemeten, waar twee opeenvolgende
   ketenruns de overlap van 0,5932 naar 0,7070 lieten springen zonder dat er
   iets aan de data was veranderd.

   Dit register wordt daarom alleen herschreven wanneer de INVOER verandert —
   het aantal kandidaten en het aantal bestaande INDEX-routes — of met
   `--forceer`. De keten blijft daarmee idempotent, en dat is een harde eis:
   de CI-poort eist dat `git status` leeg is na een ketenrun.
   ========================================================================== */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { beslisAlles, telling, STATUS } from './pseo/besluit.mjs';
import { alleKandidaten } from './pseo/kandidaten.mjs';
import { FAMILIEBOUWERS } from './pseo/entiteiten.mjs';
import { volledigeSteekproef } from './pseo/pilot.mjs';
import { interneLinksVoor, INTERNE_LINKS } from './pseo/publicatiegereed.mjs';

const ONDERGRENS_LINKS = INTERNE_LINKS.ondergrens;

/* DE VASTE LINKS DIE DE RENDERER GARANDEERT, per familie. Deze twee tabellen
   zijn een KOPIE van `OMHOOG` en `KRUIMELOUDER` in genereer-kandidaten.mjs, en
   dat is bewust: die module importeert `leesSelectie()` uit dit bestand, dus
   een import de andere kant op zou een cirkel geven. `test/kandidaatselectie.test.mjs`
   legt de twee naast elkaar en wordt rood zodra zij uiteenlopen — dan is dit
   voorfilter strenger of soepeler geworden dan de pagina die het nabootst. */
export const OMHOOG_PER_FAMILIE = Object.freeze({
  netbeheerder: ['netcongestie', 'kennis/netaansluiting-aanvragen', 'systeem-energieopslag'],
  transportvorm: ['kennis/netaansluiting-aanvragen', 'systeem-energieopslag', 'kennis/peak-shaving'],
  verplichting: ['verduurzaming-bedrijfspanden', 'systeem-zonnepanelen', 'kennis/ems-energiemanagementsysteem'],
  initiatief: ['energy-hubs', 'netcongestie'],
  subsidieregeling: ['subsidies', 'kennis/subsidiemechanismen'],
});

export const KRUIMELOUDER_ROUTE = Object.freeze({
  netbeheerder: 'netcongestie',
  transportvorm: 'netcongestie',
  verplichting: 'kennis',
  initiatief: 'kennis',
  woonplaats: 'regios',
  vastgoedtype: 'sectoren',
  subsidieregeling: 'subsidies',
  provincie: 'regios',
  netbeheerder_gemeente: 'netcongestie',
});

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '..', '..');
export const SELECTIEPAD = resolve(WORTEL, 'data', 'seo', 'kandidaatselectie.json');

/* DE BEDRIJVENTERREINEN GAAN HIER NIET LANGS. Zij hebben hun eigen selectie met
   een overlapmeting over 3.646 leden; hen hier ook beoordelen zou twee
   registers over dezelfde routes geven, en dan beslist de leesvolgorde welke
   wint. Dat is precies het conflict dat §2 verbiedt. */
export const EIGEN_WEG = Object.freeze(['bedrijventerrein']);

/* EN DE GEMEENTEFAMILIE OOK NIET, maar om een andere reden. De 337
   gemeentepagina's worden door `genereer.mjs` gerenderd op de BEWIJSscore uit
   `bouw-routes.mjs`; §2 van de negende opdracht zegt "Behoud bestaande URL's
   waar mogelijk". Een pSEO-route voor dezelfde gemeente zou een tweede pagina
   op een tweede URL zijn. P3_KANNIBALISATIE weigert die 337 terecht met
   URL_BESTAAT; de vijf gemeenten ZONDER pagina worden door de bewijsdrempel
   vastgehouden, en dat is een inhoudelijk oordeel dat hier niet wordt
   overruled. Zie het blok bij BATCHSTAND in pseo/pilot.mjs. */
export const BUITEN_DEZE_WEG = Object.freeze(['gemeente', 'gemeente_product']);

/* ══ EEN GEPUBLICEERDE PAGINA WORDT WÉL OPNIEUW BEOORDEELD — MAAR NIET TEGEN
   ══ ZICHZELF ═══════════════════════════════════════════════════════════════
   HET DEFECT, GEMETEN OP 7 DECEMBER 2026. De acht poorten beoordelen een
   KANDIDAAT tegen het bestaande corpus. Zodra die kandidaat is gepubliceerd,
   zit hij ZELF in dat corpus, en dan slaan drie poorten om naar een
   zelfverwijzing:

     P2_EIGEN_INHOUD   "0 van de 6 feiten komen nergens in de 870 bestaande
                        pagina's voor; de drempel is 3" — de feiten staan op de
                        pagina die hij zelf is.
     P3_KANNIBALISATIE "URL_BESTAAT met <zijn eigen route>".
     P6_UNICITEIT      overlap met zichzelf, gemeten op jaccard 0,5849.

   Gevolg: één ketenrun publiceerde acht pagina's, de volgende beoordeelde ze
   opnieuw, vijf vielen om op hun eigen inhoud, hun route ging naar PENDING en
   `genereer.mjs` ruimde de bestanden op. Een publicatie die zichzelf ongedaan
   maakt. De selectie verschoof over vier runs 8 → 3 → 7 → 3 zonder dat er één
   gegeven was veranderd.

   DE OPLOSSING VAN 7 DECEMBER WAS EEN NOODGREEP, en §6 van
   docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md corrigeert
   haar: toen werd dit register `_bevroren` verklaard — een publicatieverslag
   dat de keten niet meer aanraakt — zodat de poorten er niet meer overheen
   konden. Dat hield de pagina's vast, maar het stelde de kwaliteitscontrole
   ook permanent buiten werking. §6 zegt letterlijk: "Gebruik _bevroren niet
   als permanente vrijstelling van inhoudelijke kwaliteitscontrole."

   WAT ER SINDS 8 DECEMBER 2026 GEBEURT. `eigenPaginas()` in pseo/overlap.mjs
   sluit de eigen canonieke url uit bij P2, P3 en P6 — en alleen die, en alleen
   voor routes die in de registers staan die DEZE motor zelf schrijft. Een
   gepubliceerde pagina wordt dus elke run opnieuw volledig beoordeeld tegen
   alle ANDERE pagina's, en komt er gewoon weer door. Gemeten: 15 van de 1.134
   kandidaten, waaronder alle acht die al gepubliceerd waren.

   WAT ER GEBEURT ALS ZO'N PAGINA WÉL OMVALT. Dan is er iets echts aan de hand
   — §6 noemt zes gevallen: brondata wijzigt, informatie veroudert, bronrechten
   veranderen, nieuwe kannibalisatie ontstaat, conversiefunctionaliteit raakt
   beschadigd, of er is een feitelijke fout. De route blijft dan op INDEX,
   want §10 zegt "Bescherm bestaande rankings, URL's en productiefunctionaliteit"
   en een pagina offline halen is een onomkeerbare stap. Maar zij krijgt
   `HERBEOORDELING_VEREIST` met de poort en de reden erbij, en staat zo in het
   verslag en in de uitvoeringslijst. Stil doorlaten en stil verwijderen zijn
   beide uitgesloten.

   EN DE TWINTIG SITEPOORTEN VAN `audit.mjs` BLIJVEN LOPEN over elke
   gepubliceerde pagina — poort 11 meet haar overlap tegen de andere
   gepubliceerde pagina's, poort 10 haar bronregels, poort 8 haar inkomende
   links. Dat was 7 december het enige vangnet; nu is het de tweede laag. */
export function kies({ nu = new Date('2026-12-05T12:00:00Z'), alGepubliceerd = null } = {}) {
  const alPubliek = alGepubliceerd || (() => {
    const bestaand = leesSelectie();
    return new Set((bestaand?.kandidaten || [])
      .filter((k) => k.staat === 'INDEX')
      .map((k) => k.route));
  })();

  /* De INDEX-routes zoals het register ze nu draagt, voor de linktelling. */
  const indexRoutes = (() => {
    const pad = resolve(WORTEL, 'data', 'seo', 'routes.json');
    if (!existsSync(pad)) return new Set();
    const reg = JSON.parse(readFileSync(pad, 'utf8'));
    return new Set((reg.routes || []).filter((r) => r.staat === 'INDEX').map((r) => r.route));
  })();

  const families = Object.keys(FAMILIEBOUWERS).filter((f) => !EIGEN_WEG.includes(f));
  const ks = alleKandidaten({ steekproef: volledigeSteekproef(families) })
    .filter((k) => !EIGEN_WEG.includes(k.familie));

  const besluiten = beslisAlles(ks, { nu });
  const t = telling(besluiten);

  const gekozen = [];
  const afgewezen = [];

  for (const b of besluiten) {
    const k = b.kandidaat;
    const route = String(k.url || '').replace(/^\//, '');
    const alleOk = b.besluit.poorten.every((p) => p.ok);
    const eerste = b.besluit.poorten.find((p) => !p.ok);

    if (BUITEN_DEZE_WEG.includes(k.familie)) {
      afgewezen.push({
        route, familie: k.familie, staat: 'PENDING',
        waarom: `de familie '${k.familie}' loopt niet via deze weg: de gemeentepagina's worden door `
          + 'genereer.mjs op de bewijsscore gerenderd en §2 van de negende opdracht zegt "Behoud '
          + 'bestaande URL\'s waar mogelijk"'
          + (alleOk ? '. LET OP: deze kandidaat haalt wél alle acht poorten en staat dus als '
            + 'RESTERENDE publicatiekans in het verslag' : ''),
        haalt_alle_poorten: alleOk,
      });
      continue;
    }

    if (!alleOk && alPubliek.has(route)) {
      /* DEZE PAGINA STAAT AL OP INDEX EN VALT TÓCH OM. Sinds 8 december 2026
         kan dat niet meer door zelfvergelijking komen: `eigenPaginas()` sluit
         de eigen url uit bij P2, P3 en P6. Er is dus iets ECHTS aan de hand,
         en §6 van de elfde opdracht noemt de zes gevallen waarin dat kan.

         DE ROUTE BLIJFT OP INDEX en de pagina gaat niet stil offline: §10 zegt
         "Bescherm bestaande rankings, URL's en productiefunctionaliteit", en
         een live pagina verwijderen is een onomkeerbare stap die een mens
         neemt. Maar de weigering wordt voluit vastgelegd, zodat zij in het
         verslag en in de uitvoeringslijst staat in plaats van te verdwijnen.

         DE TEGENPROEF OP DE UITSLUITING ZELF staat eronder: noemt de reden
         nog de EIGEN route, dan werkt de uitsluiting niet en is dit geen
         inhoudelijk signaal maar een defect. Dan zegt het veld dat ook. */
      const noemtZichzelf = String(eerste.waarom).includes(`/${route}`)
        || String(eerste.waarom).includes(` ${route}`);
      gekozen.push({
        route,
        familie: k.familie,
        entiteitsleutel: k.entiteitsleutel,
        staat: 'INDEX',
        titel: k.titel,
        rapportagetype: k.rapportagetype || null,
        registerrij: k.registerrij || null,
        feiten: (k.feiten || []).length,
        bronnen: (k.bronnen || []).length,
        status_besluit: 'HERBEOORDELING_VEREIST',
        herbeoordeling_vereist: true,
        poortuitspraak_nu: `${eerste.poort}: ${String(eerste.waarom).slice(0, 400)}`,
        waarom_toch_index: noemtZichzelf
          ? 'DEFECT: de weigering noemt de eigen route, dus de uitsluiting van de eigen pagina '
            + 'werkt hier niet. Zie eigenPaginas() in scripts/seo/pseo/overlap.mjs; dit is geen '
            + 'inhoudelijk signaal maar een fout in de meting.'
          : 'deze pagina is in een eerdere ronde door alle acht poorten gekomen en gepubliceerd, '
            + 'en de zelfvergelijking is uitgesloten. De weigering hierboven is dus een ECHT '
            + 'signaal uit een van de zes gevallen van §6 (brondata, veroudering, bronrechten, '
            + 'nieuwe kannibalisatie, conversieweg, feitelijke fout). De route blijft op INDEX '
            + 'omdat offline halen een onomkeerbare stap is die een mens neemt; de pagina staat '
            + 'als HERBEOORDELING_VEREIST in het verslag.',
      });
      continue;
    }

    if (!alleOk) {
      afgewezen.push({
        route, familie: k.familie, staat: 'PENDING',
        waarom: `${eerste.poort}: ${String(eerste.waarom).slice(0, 400)}`,
        haalt_alle_poorten: false,
      });
      continue;
    }

    /* DE ONDERGRENS VOOR INTERNE LINKS, dezelfde als bij de terreinen.
       `INTERNE_LINKS.ondergrens` in pseo/publicatiegereed.mjs staat op 6 en is
       daar gemeten op de bestaande gegenereerde pagina's. Gemeten op
       7 december 2026: /transportvormen/blokstroom-liander draagt er 5 en
       zakte daarmee `gegenereerd_laagste` onder de grens. De grens is niet
       verlaagd; de pagina wordt niet gepubliceerd.

       `interneLinksVoor()` is hier de maat en niet de gerenderde pagina, met
       opzet: die functie is een pure functie van de kandidaat, dus haar
       uitkomst hangt NIET af van welke andere kandidaten zijn gekozen. De
       zustergroep in de renderer voegt er nog links aan toe, dus dit is een
       ondergrens en geen schatting. */
    /* GETELD OP DE LINKS DIE WERKELIJK RENDEREN, en dat is een correctie van
       7 december 2026. `interneLinksVoor()` gaf voor
       /transportvormen/gto-liander 6 links, maar de gerenderde pagina droeg er
       4: de renderer filtert een link naar een route die niet op INDEX staat
       eruit, en die functie doet dat niet. Een ondergrens die een ander getal
       telt dan de poort, meet niets.

       De INDEX-set komt uit het routeregister zoals het er NU staat. De
       pSEO-routes zelf tellen niet mee — die zijn juist wat hier wordt
       besloten — dus dit is een ondergrens: de zustergroep in de renderer
       voegt er nog aan toe. */
    const uitFunctie = new Set((interneLinksVoor(k) || [])
      .map((l) => String(typeof l === 'string' ? l : (l.route || l.url || '')).replace(/^\//, ''))
      .filter((r) => r && indexRoutes.has(r)));

    /* DE GEGARANDEERDE LINKS VAN DE RENDERER TELLEN MEE, en dat is een
       correctie op een te streng voorfilter. `genereer-kandidaten.mjs` zet per
       familie een groep "Breder kijken" met twee of drie vaste routes, plus de
       kruimelouder. Die links bestaan zeker — zij hangen niet aan de selectie —
       maar `interneLinksVoor()` kent ze niet.

       Gemeten gevolg van ze weglaten: /verplichtingen/informatieplicht-
       energiebesparing haalde alle acht poorten en viel af op 4 links, terwijl
       zijn gerenderde pagina er met de groep erbij 7 draagt. Een voorfilter dat
       strenger is dan de poort die het nabootst, weigert pagina's die de poort
       zou doorlaten — en dat is net zo fout als te soepel zijn.

       De ZUSTERS tellen nog steeds niet mee: hoeveel zusters er zijn, hangt
       wél aan de selectie, en dat zou de kringverwijzing terugbrengen. Dit
       blijft dus een ondergrens. */
    for (const o of (OMHOOG_PER_FAMILIE[k.familie] || [])) {
      if (indexRoutes.has(o)) uitFunctie.add(o);
    }
    const ouderroute = KRUIMELOUDER_ROUTE[k.familie];
    if (ouderroute && indexRoutes.has(ouderroute)) uitFunctie.add(ouderroute);

    const nLinks = uitFunctie.size;
    if (nLinks < ONDERGRENS_LINKS) {
      afgewezen.push({
        route, familie: k.familie, staat: 'PENDING',
        waarom: `${nLinks} interne links uit interneLinksVoor(), ondergrens ${ONDERGRENS_LINKS}. `
          + 'Alle acht poorten GOED, maar de pagina zou te los in de site staan',
        haalt_alle_poorten: true,
      });
      continue;
    }

    gekozen.push({
      route,
      familie: k.familie,
      entiteitsleutel: k.entiteitsleutel,
      staat: 'INDEX',
      titel: k.titel,
      rapportagetype: k.rapportagetype || null,
      registerrij: k.registerrij || null,
      feiten: (k.feiten || []).length,
      bronnen: (k.bronnen || []).length,
      interne_links: nLinks,
      status_besluit: b.besluit.status,
    });
  }

  return {
    gekozen,
    afgewezen,
    gemeten: {
      kandidaten: ks.length,
      gekozen: gekozen.length,
      afgewezen: afgewezen.length,
      per_familie_gekozen: gekozen.reduce((a, x) => ({ ...a, [x.familie]: (a[x.familie] || 0) + 1 }), {}),
      eerste_weigering_per_poort: t.per_poort_eerste,
      resterende_kans_buiten_deze_weg: afgewezen.filter((x) => x.haalt_alle_poorten).map((x) => x.route),
    },
  };
}

export function leesSelectie(pad = SELECTIEPAD) {
  if (!existsSync(pad)) return null;
  return JSON.parse(readFileSync(pad, 'utf8'));
}

const isCli = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isCli) {
  const argv = process.argv.slice(2);
  const schrijf = argv.includes('--schrijf');
  const forceer = argv.includes('--forceer');

  const r = kies();

  /* DE VINGERAFDRUK IS DE UITKOMST ZELF, EN NIET EEN TELLING VAN DE INVOER.
     Twee eerdere versies waren een proxy: eerst `kandidaten @ INDEX-routes` —
     dat tweede getal verandert juist DOOR deze publicatie, dus week de
     vingerafdruk na elke run af — en daarna alleen het aantal kandidaten. Die
     tweede is te grof: verandert de INHOUD van een bron zonder dat het aantal
     entiteiten verandert, dan blijft de oude selectie staan en is er geen
     herbeoordeling, terwijl §6 van de elfde opdracht er juist een vraagt bij
     gewijzigde brondata.

     DE POORTEN ZIJN OP DIT PUNT AL GEDRAAID, dus de uitkomst vergelijken is
     gratis. Er wordt geschreven zodra de SELECTIE verschilt, en anders niet —
     dan blijft het bestand byte-identiek, inclusief `_gemeten_op`, en is de
     ketenstap idempotent. Dat laatste is meetbaar: tweemaal draaien hoort geen
     enkel bestand te veranderen. */
  const uitkomstVan = (j) => JSON.stringify({
    kandidaten: (j?.kandidaten || []).map((k) => ({
      route: k.route, staat: k.staat, status_besluit: k.status_besluit || null,
      waarom: k.waarom || null, poortuitspraak_nu: k.poortuitspraak_nu || null,
    })),
    gemeten: j?.gemeten || null,
  });

  const uit = {
    _wat: 'Per pSEO-kandidaat het publicatiebesluit, met de uitspraak van alle acht poorten erachter.',
    _geschreven_door: 'scripts/seo/kies-kandidaten.mjs',
    _gelezen_door: 'scripts/seo/bouw-routes.mjs (registratie) en scripts/seo/genereer-kandidaten.mjs (rendering)',
    _opdracht: 'docs/strategisch-dossier/15-opdracht-autonome-run.md §1 en §3',
    _buiten_deze_weg: {
      bedrijventerrein: 'eigen selectie in data/seo/terreinselectie.json, met een overlapmeting over 3.646 leden',
      gemeente: 'gerenderd door genereer.mjs op de bewijsscore; §2 van de negende opdracht behoudt bestaande URL\'s',
      gemeente_product: 'zelfde grond als gemeente',
    },
    _bevroren: false,
    _bevroren_waarom: 'STOND OP TRUE TOT 8 DECEMBER 2026 en is opgeheven. De bevriezing was de '
      + 'noodgreep tegen zelfvergelijking: een gepubliceerde pagina keurde zichzelf af omdat zij '
      + 'in het corpus zat. Sinds eigenPaginas() in scripts/seo/pseo/overlap.mjs de eigen '
      + 'canonieke url uitsluit bij P2, P3 en P6, is die noodgreep niet meer nodig — en §6 van '
      + 'docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md verbiedt haar met zoveel '
      + 'woorden: "Gebruik _bevroren niet als permanente vrijstelling van inhoudelijke '
      + 'kwaliteitscontrole." Elke ketenrun beoordeelt nu elke kandidaat opnieuw, inclusief de '
      + 'gepubliceerde; valt er een om, dan staat hij als HERBEOORDELING_VEREIST in dit bestand.',
    _invoer: `${r.gemeten.kandidaten}`,
    _invoer_waarom: 'het aantal beoordeelde kandidaten, als leesbaar kenmerk. Het is GEEN '
      + 'vingerafdruk meer: of er wordt geschreven, hangt af van de UITKOMST van de poorten en '
      + 'niet van dit getal. Zie het blok bij uitkomstVan() in scripts/seo/kies-kandidaten.mjs.',
    _gemeten_op: process.env.ROUTES_DATUM || new Date().toISOString().slice(0, 10),
    gemeten: r.gemeten,
    kandidaten: [...r.gekozen, ...r.afgewezen].sort((a, b) => a.route.localeCompare(b.route)),
  };

  if (argv.includes('--json')) {
    console.log(JSON.stringify(uit, null, 2));
  } else {
    console.log('='.repeat(92));
    console.log('SELECTIE VAN pSEO-KANDIDATEN');
    console.log('='.repeat(92));
    for (const [k, v] of Object.entries(r.gemeten)) {
      console.log(`  ${k.padEnd(34)} ${typeof v === 'object' ? JSON.stringify(v) : v}`);
    }
    console.log('\n  GEKOZEN:');
    for (const g of r.gekozen) console.log(`    ${g.familie.padEnd(18)} /${g.route}`);
  }

  const bestaand = leesSelectie();

  /* ══ EEN BEVROREN REGISTER WORDT NOOIT DOOR DE KETEN HERSCHREVEN ══════════
     `_bevroren: true` zegt: dit is het publicatieverslag en de ketenstap raakt
     het niet aan. Alleen `--forceer` schrijft erover.

     DAT IS NODIG EN NIET OMZICHTIG. De keten draait `kies-kandidaten` VÓÓR
     `classificeer`, dus deze stap leest altijd de classificatie van de VORIGE
     run. Zonder bevriezing beslist elke run op een corpus dat de pagina's van
     de run ervóór bevat, en dan verschuift de selectie bij elke build — op
     7 december 2026 gemeten als 8 → 3 → 7 → 3 over vier opeenvolgende runs,
     zonder dat er één gegeven was veranderd.

     De eerste beslissing hoort daarom op een SCHOON corpus te vallen: een
     ketenrun met een leeg bevroren register levert geen enkele pSEO-pagina op,
     de classificatie draagt ze dan niet, en pas dan is
     `--forceer` een eerlijk oordeel. Die drie stappen staan in
     docs/strategisch-dossier/16-verslag-autonome-run.md. */
  if (schrijf && bestaand && bestaand._bevroren === true && !forceer) {
    /* EEN BESTAND DAT ZICHZELF NOG BEVROREN NOEMT, WORDT GERESPECTEERD MAAR
       GEMELD. `_bevroren` wordt sinds 8 december 2026 als `false` geschreven;
       staat er nog `true`, dan is dit bestand van vóór die wijziging en zegt
       deze melding wat eraan te doen is. */
    const n = (bestaand.kandidaten || []).filter((k) => k.staat === 'INDEX').length;
    console.log(`\n  BEVROREN (OUD BESTAND): het register draagt nog _bevroren: true. `
      + `${n} kandidaat(en) op INDEX. §6 van de elfde opdracht heft die bevriezing op; `
      + 'schrijf eenmalig met --forceer, daarna beoordeelt elke run opnieuw.');
  } else if (schrijf && bestaand && uitkomstVan(bestaand) === uitkomstVan(uit) && !forceer) {
    const herb = (uit.kandidaten || []).filter((k) => k.herbeoordeling_vereist).length;
    console.log(`\n  ONGEWIJZIGD: de poorten geven exact dezelfde uitkomst als het bestaande `
      + `register (${(uit.kandidaten || []).filter((k) => k.staat === 'INDEX').length} op INDEX`
      + `${herb ? `, waarvan ${herb} met HERBEOORDELING_VEREIST` : ''}), dus blijft het bestand `
      + 'byte-identiek staan.');
  } else if (schrijf) {
    writeFileSync(SELECTIEPAD, `${JSON.stringify(uit, null, 2)}\n`);
    console.log(`\n  GESCHREVEN: ${SELECTIEPAD}`);
  } else {
    console.log(`\n  DROOGLOOP — niets geschreven: ${SELECTIEPAD}`);
  }
}
