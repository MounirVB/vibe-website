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

/* ══ EEN GEPUBLICEERDE PAGINA WORDT NIET OPNIEUW BEOORDEELD ═════════════════
   GEMETEN OP 7 DECEMBER 2026, en dit is de belangrijkste eigenschap van dit
   register. De acht poorten van `besluit.mjs` beoordelen een KANDIDAAT tegen
   het bestaande corpus. Zodra die kandidaat is gepubliceerd, zit hij ZELF in
   dat corpus, en dan slaan drie poorten om naar een zelfverwijzing:

     P2_EIGEN_INHOUD   "0 van de 6 feiten komen nergens in de 870 bestaande
                        pagina's voor; de drempel is 3" — de feiten staan op de
                        pagina die hij zelf is.
     P3_KANNIBALISATIE "URL_BESTAAT met <zijn eigen route>".
     P6_UNICITEIT      overlap met zichzelf.

   Gevolg zonder deze regel, en het is echt gebeurd: één ketenrun publiceerde
   acht pagina's, de volgende run beoordeelde ze opnieuw, vijf vielen om op hun
   eigen inhoud, hun route ging naar PENDING en `genereer.mjs` ruimde de
   bestanden op. Een publicatie die zichzelf ongedaan maakt.

   Dit register is daarom een PUBLICATIEVERSLAG en geen herbeoordeling. Wat er
   één keer op INDEX is gezet, blijft dat — tenzij de kandidaat uit de
   registers verdwijnt, en dan valt hij hier ook weg. Dat is niet het uitzetten
   van een poort: de poorten hebben hun oordeel gegeven op het moment dat het
   iets betekende, namelijk vóór publicatie, en dat oordeel staat met zijn
   volledige uitspraak in dit bestand.

   HET IS OOK GEEN EEUWIGE VRIJBRIEF. Verdwijnt de entiteit uit zijn
   bronregister, dan is er geen kandidaat meer en wordt de route niet opnieuw
   geregistreerd; `genereer.mjs` ruimt het bestand dan op via het
   manifest. En de twintig sitepoorten van `audit.mjs` blijven elke ketenrun
   over de gepubliceerde pagina lopen — poort 11 meet haar overlap, poort 10
   haar bronregels, poort 8 haar inkomende links. De kwaliteitscontrole ná
   publicatie gebeurt daar, en niet door de kandidaatpoorten opnieuw te
   draaien op een vraag die zij niet meer kunnen beantwoorden. */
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
      /* Deze pagina staat al op INDEX uit een eerdere ronde. Zie het blok
         hierboven: de poorten vergelijken hem nu met zichzelf. */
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
        status_besluit: 'EERDER_VRIJGEGEVEN',
        eerder_vrijgegeven: true,
        poortuitspraak_nu: `${eerste.poort}: ${String(eerste.waarom).slice(0, 220)}`,
        waarom_toch_index: 'deze pagina is in een eerdere ronde door alle acht poorten gekomen en '
          + 'gepubliceerd; de poort die nu weigert, vergelijkt hem met het corpus waarin hij zelf '
          + 'zit. Zie het blok EEN GEPUBLICEERDE PAGINA WORDT NIET OPNIEUW BEOORDEELD in '
          + 'scripts/seo/kies-kandidaten.mjs. De twintig sitepoorten van audit.mjs blijven wel '
          + 'elke ketenrun over deze pagina lopen.',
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

  /* DE INVOERVINGERAFDRUK HANGT NIET AAN HET AANTAL GEPUBLICEERDE PAGINA'S, en
     dat is met een meting gecorrigeerd. Een eerste versie nam het aantal
     INDEX-routes mee; dat getal verandert juist DOOR deze publicatie, dus de
     vingerafdruk week na elke run af en de selectie werd elke run herzien — met
     de zelfverwijzing uit het blok hierboven als gevolg. De vingerafdruk is nu
     het aantal KANDIDATEN, en dat hangt alleen aan de bronregisters. */
  const invoer = `${r.gemeten.kandidaten}`;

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
    _bevroren: true,
    _bevroren_waarom: 'dit bestand is het publicatieverslag van de pSEO-kandidaten, niet een '
      + 'herberekening per build. De ketenstap laat het staan; alleen --forceer schrijft erover. '
      + 'Zie het blok EEN BEVROREN REGISTER in scripts/seo/kies-kandidaten.mjs.',
    _invoer: invoer,
    _invoer_waarom: 'aantal kandidaten @ aantal bestaande INDEX-routes. Verandert dit niet, dan '
      + 'blijft de bestaande selectie staan — zie het blok over de kringverwijzing in '
      + 'scripts/seo/kies-kandidaten.mjs.',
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
  if (schrijf && bestaand && bestaand._bevroren && !forceer) {
    const n = (bestaand.kandidaten || []).filter((k) => k.staat === 'INDEX').length;
    console.log(`\n  BEVROREN: het register draagt _bevroren en is het publicatieverslag. `
      + `${n} kandidaat(en) op INDEX. Overschrijven met --forceer.`);
  } else if (schrijf && bestaand && bestaand._invoer === invoer && !forceer) {
    console.log(`\n  ONGEWIJZIGD: de invoer is dezelfde (${invoer}), dus de bestaande selectie van `
      + `${(bestaand.kandidaten || []).filter((k) => k.staat === 'INDEX').length} kandidaten blijft `
      + 'staan. Overschrijven met --forceer.');
  } else if (schrijf) {
    writeFileSync(SELECTIEPAD, `${JSON.stringify(uit, null, 2)}\n`);
    console.log(`\n  GESCHREVEN: ${SELECTIEPAD}`);
  } else {
    console.log(`\n  DROOGLOOP — niets geschreven: ${SELECTIEPAD}`);
  }
}
