#!/usr/bin/env node
/* ============================================================================
   §19 — DE RELEASEËENHEID VAN V1, MET DE CTA-GRENDEL
   ----------------------------------------------------------------------------
   V1 in `docs/RELEASE-VOORWAARDEN.md` is BLOKKEREND, en de reden is één getal:
   **395 van de 448 pagina's dragen een knop naar `/aanvraag?…`**, en die route
   bestaat in productie niet. Gemeten read-only op 1 december 2026: HTTP 404 op
   `/aanvraag`, `/aanvraag/` en `/aanvraag?van=…`.

   Zou alleen de WEBSITEWIJZIGING worden uitgerold zonder de map `aanvraag/`,
   dan krijgt elke bezoeker die op een conversieknop klikt een 404. Dat is
   slechter dan de stand van vóór deze ronde, waarin die knoppen naar `/contact`
   wezen — toen kwam je op een formulier, nu op een foutpagina.

   ────────────────────── WAT DEZE GRENDEL DOET ────────────────────────────────
   Hij meet of de pagina's en hun bestemming ÉÉN ONDEELBARE EENHEID vormen:

     1. welke bestemmingen de knoppen op de gepubliceerde pagina's aanwijzen
     2. of elk van die bestemmingen in deze eenheid WORDT MEEGELEVERD
     3. of elke meegeleverde bestemming ook werkelijk een bestand heeft
     4. of de uitsluitlijst van de host die bestanden niet alsnog wegfiltert

   Punt 4 is er niet voor de sier. `railpack.json` sluit zeven mappen uit van de
   webroot. Zou `aanvraag/` daar ooit tussen komen, dan zijn de bestanden wél
   gecommit en toch niet bereikbaar — en dan is de eenheid compleet terwijl de
   uitkomst dezelfde 404 is.

   ───────────────── WAT HIJ NIET DOET, en dat is de kern ──────────────────────
   Hij DEPLOYT niet, hij pusht niet en hij maakt geen branch. Er staat geen
   enkele `git`-schrijfactie in dit bestand en geen enkel netwerkverzoek. §5 van
   de opdracht staat productiedeployment en push naar publieke repositories niet
   toe zonder aantoonbaar bestaande bevoegdheid; deze grendel BEREIDT voor en
   weigert, en dat is het hele punt.

   Hij meet ook niet of productie de route NU heeft — dat is een
   netwerkmeting en die staat in V1 zelf, met datum. Deze grendel meet de
   EENHEID die zou worden uitgerold.

   Draaien: node scripts/release/releaseeenheid.mjs [--json]
   Exitcode 1 zodra een bestemming die de pagina's aanwijzen niet in de eenheid
   zit, of wel in de eenheid zit maar door de host wordt weggefilterd.
   ========================================================================== */

import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '../..');

/* De bestemmingen die een conversieknop mag aanwijzen, met per bestemming wat
   er voor nodig is om haar te kunnen leveren.

   `pad` is wat de host moet serveren. Een bestemming met `extern: true` wordt
   niet door ons geleverd en hoort dus ook niet in de eenheid te zitten; zij
   staat er alleen in om te kunnen zeggen dát zij extern is in plaats van
   ontbrekend. */
export const BESTEMMINGEN = [
  { route: 'aanvraag', pad: 'aanvraag', wat: 'de aanvraagreis — de bestemming van 395 conversieknoppen' },
  { route: 'energieadvies', pad: 'energieadvies.html', wat: 'de advieslandingspagina' },
  { route: 'contact', pad: 'contact.html', wat: 'het generieke contactformulier' },
  { route: 'projecten', pad: 'projecten.html', wat: 'de projectenpagina' },
  { route: 'calendly.com', extern: true, wat: 'een afspraakboeking bij een externe dienst' },
];

function lees(pad) {
  return JSON.parse(readFileSync(resolve(WORTEL, pad), 'utf8'));
}

/* ------------------------------------------------------------------ 1 en 2 */

/**
 * De bestemmingen die de knoppen op de gepubliceerde pagina's aanwijzen.
 *
 * GELEZEN UIT `paginaclassificatie.json`, en niet uit de HTML. Dat register
 * houdt `cta_actueel` per pagina bij — precies de knoppen die poort 19 van de
 * audit ook weegt — en het is de stand ná de conversie-integratie. De HTML
 * opnieuw afzoeken zou een tweede definitie van "knop" opleveren, en twee
 * definities is erger dan één bekende afbakening.
 */
export function aangewezenBestemmingen() {
  const klass = lees('data/seo/paginaclassificatie.json');
  const per = new Map();
  for (const p of klass.paginas) {
    if (p.indexeerbaar !== true || p.doorverwijzing_naar) continue;
    for (const knop of (p.cta_actueel || [])) {
      const href = String(knop.href || '');
      if (!href) continue;
      /* De ROUTE is het eerste padsegment zonder parameters of anker. Een
         ankerlink (`#aanvraag`) en een relatieve link (`contact`) worden tegen
         de pagina opgelost, net als een browser doet. */
      let route;
      if (/^https?:\/\//.test(href)) {
        try { route = new URL(href).host.replace(/^www\./, ''); } catch { continue; }
      } else if (href.startsWith('#')) {
        continue; /* een anker op de pagina zelf is geen bestemming */
      } else {
        const zonder = href.split('?')[0].split('#')[0].replace(/^\//, '');
        if (!zonder) continue;
        route = zonder.split('/')[0];
      }
      if (!per.has(route)) per.set(route, { route, paginas: [], knoppen: 0 });
      const r = per.get(route);
      r.knoppen += 1;
      if (r.paginas.length < 5) r.paginas.push(p.url);
    }
  }
  return [...per.values()].sort((a, b) => b.knoppen - a.knoppen);
}

/* --------------------------------------------------------------------- 3 */

/** Welke paden de huidige eenheid werkelijk draagt, volgens git. */
export function inDeEenheid(pad) {
  /* `git ls-files` en niet `existsSync`: een bestand dat bestaat maar niet
     gevolgd wordt, gaat niet mee in een push. Dat onderscheid is precies wat V1
     beschrijft — de map `aanvraag/` bestaat lokaal en staat niet op
     `origin/main`.

     Er wordt GELEZEN en nooit geschreven; `ls-files` verandert niets. */
  try {
    const uit = execFileSync('git', ['ls-files', '-z', '--', pad], {
      cwd: WORTEL, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
    });
    return uit.split('\0').filter(Boolean);
  } catch {
    return [];
  }
}

/* --------------------------------------------------------------------- 4 */

/**
 * De mappen die de host van de webroot uitsluit.
 *
 * Zonder deze controle is de eenheid compleet te noemen terwijl de uitkomst
 * dezelfde 404 is: de bestanden zijn dan gecommit en toch niet bereikbaar.
 */
export function uitgeslotenDoorDeHost() {
  const pad = resolve(WORTEL, 'railpack.json');
  if (!existsSync(pad)) return { gevonden: false, patronen: [] };
  const d = JSON.parse(readFileSync(pad, 'utf8'));
  const patronen = [];
  /* De uitsluitlijst staat per hostversie onder een andere sleutel; alle
     stringwaarden onder een sleutel die met `exclude` of `ignore` begint
     tellen mee. Zo blijft deze controle werken als de hostconfiguratie van
     vorm verandert, in plaats van stil nul patronen te vinden. */
  const loop = (o) => {
    if (Array.isArray(o)) { o.forEach(loop); return; }
    if (!o || typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o)) {
      if (/^(exclude|ignore)/i.test(k)) {
        for (const p of (Array.isArray(v) ? v : [v])) {
          if (typeof p === 'string') patronen.push(p);
        }
      } else loop(v);
    }
  };
  loop(d);
  return { gevonden: true, patronen: [...new Set(patronen)] };
}

/** Sluit een van de patronen dit pad uit? */
export function wordtUitgesloten(pad, patronen) {
  const genormaliseerd = pad.replace(/^\.\//, '').replace(/\/$/, '');
  const eerste = genormaliseerd.split('/')[0];
  for (const p of patronen) {
    const kaal = p.replace(/^\.?\//, '').replace(/\/?\*+$/, '').replace(/\/$/, '');
    if (!kaal) continue;
    if (kaal === genormaliseerd || kaal === eerste) return p;
  }
  return null;
}

/* ------------------------------------------------------------------ meting */

export function meet() {
  const aangewezen = aangewezenBestemmingen();
  const host = uitgeslotenDoorDeHost();
  const bekend = new Map(BESTEMMINGEN.map((b) => [b.route, b]));

  const regels = [];
  for (const a of aangewezen) {
    const spec = bekend.get(a.route) ?? null;
    if (!spec) {
      /* Een bestemming die hier niet staat, is niet automatisch fout: zij kan
         een gewone interne pagina zijn. Maar zij is ook niet gecontroleerd, en
         dat hoort zichtbaar te zijn. */
      const bestanden = inDeEenheid(`${a.route}.html`).concat(inDeEenheid(a.route));
      regels.push({
        ...a,
        soort: 'ONBEKENDE_BESTEMMING',
        in_eenheid: bestanden.length,
        uitgesloten_door: null,
        stand: bestanden.length ? 'AANWEZIG' : 'NIET_GEMETEN',
        waarom: bestanden.length
          ? `niet in BESTEMMINGEN beschreven, maar er zijn ${bestanden.length} gevolgde bestand(en)`
          : 'niet in BESTEMMINGEN beschreven en geen gevolgd bestand gevonden',
      });
      continue;
    }
    if (spec.extern) {
      regels.push({
        ...a, soort: 'EXTERN', in_eenheid: 0, uitgesloten_door: null,
        stand: 'EXTERN', waarom: spec.wat,
      });
      continue;
    }
    const bestanden = inDeEenheid(spec.pad);
    const uitgesloten = wordtUitgesloten(spec.pad, host.patronen);
    let stand;
    let waarom;
    if (!bestanden.length) {
      stand = 'ONTBREEKT_IN_DE_EENHEID';
      waarom = `${a.knoppen} knop(pen) wijzen naar /${a.route} en git volgt geen enkel bestand onder `
        + `'${spec.pad}'. Wordt deze eenheid uitgerold, dan geeft die route 404.`;
    } else if (uitgesloten) {
      stand = 'WEGGEFILTERD_DOOR_DE_HOST';
      waarom = `${bestanden.length} gevolgd(e) bestand(en), maar de host sluit '${spec.pad}' uit `
        + `met patroon '${uitgesloten}'. Dan is de eenheid compleet en de route toch onbereikbaar.`;
    } else {
      stand = 'IN_DE_EENHEID';
      waarom = `${bestanden.length} gevolgd(e) bestand(en), niet uitgesloten door de host`;
    }
    regels.push({ ...a, soort: 'GECONTROLEERD', in_eenheid: bestanden.length, uitgesloten_door: uitgesloten, stand, waarom });
  }

  const blokkerend = regels.filter((r) => r.stand === 'ONTBREEKT_IN_DE_EENHEID' || r.stand === 'WEGGEFILTERD_DOOR_DE_HOST');
  return {
    host_uitsluitlijst_gevonden: host.gevonden,
    host_patronen: host.patronen,
    bestemmingen: regels.length,
    blokkerend: blokkerend.length,
    regels,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = meet();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(r, null, 2));
  } else {
    console.log('§19 · DE RELEASEËENHEID VAN V1 — de CTA-grendel\n');
    if (!r.host_uitsluitlijst_gevonden) {
      console.log('  LET OP: railpack.json is niet gevonden. De controle op wegfilteren door de host');
      console.log('  is daarmee NIET GEDRAAID, en dat is iets anders dan groen.\n');
    } else {
      console.log(`  de host sluit ${r.host_patronen.length} pad(en) uit van de webroot\n`);
    }
    console.log(`  ${'BESTEMMING'.padEnd(18)} ${'KNOPPEN'.padStart(8)}  STAND`);
    for (const g of r.regels) {
      console.log(`  ${g.route.padEnd(18)} ${String(g.knoppen).padStart(8)}  ${g.stand}`);
      if (g.stand !== 'IN_DE_EENHEID') console.log(`  ${''.padEnd(18)} ${''.padStart(8)}  ${g.waarom}`);
      if (g.stand === 'ONTBREEKT_IN_DE_EENHEID') {
        console.log(`  ${''.padEnd(18)} ${''.padStart(8)}  o.a. ${g.paginas.join(', ')}`);
      }
    }
    console.log();
    if (r.blokkerend) {
      console.log(`GEEN DOORGANG — ${r.blokkerend} bestemming(en) die de pagina's aanwijzen, zouden na uitrol 404 geven.`);
      console.log('Dit is V1 uit docs/RELEASE-VOORWAARDEN.md. De uitrol is één push van de hele');
      console.log('repowortel; deze grendel zegt of die eenheid compleet is, en voert hem niet uit.');
    } else {
      console.log('DOORGANG — elke bestemming die de pagina\'s aanwijzen, zit in deze eenheid en wordt');
      console.log('niet door de host weggefilterd. Dat zegt NIETS over wat er nu in productie staat:');
      console.log('die meting staat in V1 zelf, read-only en met datum.');
    }
  }
  if (r.blokkerend > 0) process.exitCode = 1;
}
