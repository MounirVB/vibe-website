#!/usr/bin/env node
/* ============================================================================
   HERSTELWACHTRIJ — MEET DE GEBOUWDE BOOM EN HOUDT DE BOTSENDE PAGINA'S VAST
   ----------------------------------------------------------------------------
   Gebruik:
     node scripts/seo/herstelwachtrij.mjs            droogloop
     node scripts/seo/herstelwachtrij.mjs --schrijf  schrijf de wachtrij

   Deze stap draait IN de keten, tussen de twee generatorpassen:

     genereer            pass 1 — schrijft de KANDIDAAT van elke route
     herstelwachtrij     meet poort 11 op die boom en besluit wat vast moet
     genereer            pass 2 — schrijft voor een vastgehouden route de
                         GOEDGEKEURDE bytes uit de wachtrij
     ... de rest van de keten, en daarna audit met poort 11 als laatste woord

   WAAROM TWEE PASSEN EN NIET ÉÉN. De wachtrij moet de kandidaten MEten voordat
   zij kan besluiten, en de generator mag het grootboek
   (data/seo/vingerafdrukken.json) voor een vastgehouden route NIET bijwerken —
   anders krijgt die route de hash en de datum van de kandidaat terwijl er oude
   bytes op schijf komen, en meldt de sitemap "gewijzigd" over tekst die niet is
   veranderd (vingerafdruk.mjs:178, sitemap.mjs:74-76). Door de wachtrij tussen
   twee passen te zetten, schrijft pass 2 meteen de juiste bytes en blijft het
   grootboek kloppen. Renderen kost 957 ms, dus de tweede pas is goedkoop.

   WAAR DEZE STAP MEET, EN DE AFWIJKING DIE DAT GEEFT. Poort 11 meet ná
   `integreer-conversie`, die de conversieknop in <main> herschrijft. Deze stap
   meet ervóór. Gemeten verschil tussen beide metingen op ronde 48935594686:
   de selectie rapporteerde 0,6096 en poort 11 mat 0,6090 — 0,0006. De drempel
   van poort 11 is 0,60; die marge is ruim genoeg om hier te meten. Zou het
   verschil ooit groeien, dan valt poort 11 alsnog en is dat zichtbaar, want
   poort 11 houdt het laatste woord.

   DEZE STAP VERLAAGT GEEN DREMPEL EN SLUIT GEEN PAGINA UIT. Hij meet met
   exact dezelfde definitie als poort 11 — POORT11_DREMPELS uit audit.mjs — en
   hij verandert alleen WELKE BYTES een vastgehouden route krijgt. Elke pagina,
   vastgehouden of nieuw, gaat daarna door poort 11 heen.
   ========================================================================== */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { POORT11_DREMPELS } from './audit.mjs';
import {
  WACHTRIJPAD, MAX_VASTGEHOUDEN, bestandVan, besluit, goedgekeurdeBytes, maakBestand, lees,
} from './lib/herstelwachtrij.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = resolve(HIER, '..', '..');

const mainVan = (html) => (String(html).match(/<main\b[^>]*>([\s\S]*)<\/main>/i) || ['', ''])[1];
const tekstVan = (html) => String(html)
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&[a-z]+;|&#\d+;/gi, ' ')
  .replace(/\s+/g, ' ')
  .trim();

function shinglesVan(html) {
  const w = tekstVan(mainVan(html)).toLowerCase().split(' ').filter(Boolean);
  const n = POORT11_DREMPELS.shingelengte;
  const s = new Set();
  for (let i = 0; i + n <= w.length; i += 1) s.add(w.slice(i, i + n).join(' '));
  return s;
}

/* Één snijdingspas voor beide maten; zie overlapMaten() in pseo/overlap.mjs
   voor de meting waarom dat 98,8 % van de tijd scheelt. */
function maten(a, b) {
  if (!a.size || !b.size) return { jaccard: 0, dekking: 0 };
  const klein = a.size < b.size ? a : b;
  const groot = a.size < b.size ? b : a;
  let gedeeld = 0;
  for (const s of klein) if (groot.has(s)) gedeeld += 1;
  return { jaccard: gedeeld / (a.size + b.size - gedeeld), dekking: gedeeld / klein.size };
}

/** De routes die LIVE op INDEX staan, van de uitgerolde branch. */
function liveRoutes() {
  try {
    const reg = JSON.parse(readFileSync(resolve(WORTEL, 'data', 'seo', 'productiebranch.json'), 'utf8'));
    const ref = process.env.SEO_LIVE_REF || `origin/${reg.branch}`;
    const ruw = execFileSync('git', ['show', `${ref}:data/seo/routes.json`], {
      cwd: WORTEL, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024,
    });
    const uit = new Set();
    for (const r of JSON.parse(ruw).routes || []) if (r.staat === 'INDEX') uit.add(r.route);
    return uit;
  } catch {
    return null;
  }
}

const argv = process.argv.slice(2);
const SCHRIJF = argv.includes('--schrijf');

const reg = JSON.parse(readFileSync(resolve(WORTEL, 'data', 'seo', 'routes.json'), 'utf8'));
const index = (reg.routes || []).filter((r) => r.staat === 'INDEX');

const sets = new Map();
for (const r of index) {
  const pad = resolve(WORTEL, bestandVan(r.route));
  if (!existsSync(pad)) continue;
  const s = shinglesVan(readFileSync(pad, 'utf8'));
  if (s.size >= 40) sets.set(r.route, s);
}

const lijst = [...sets.entries()];
const overtredend = [];
let paren = 0;
for (let i = 0; i < lijst.length; i += 1) {
  for (let k = i + 1; k < lijst.length; k += 1) {
    paren += 1;
    const m = maten(lijst[i][1], lijst[k][1]);
    if (m.jaccard > POORT11_DREMPELS.jaccard || m.dekking > POORT11_DREMPELS.dekking) {
      overtredend.push({
        a: lijst[i][0], b: lijst[k][0],
        jaccard: Number(m.jaccard.toFixed(4)), dekking: Number(m.dekking.toFixed(4)),
      });
    }
  }
}

const live = liveRoutes();
console.log('='.repeat(92));
console.log('HERSTELWACHTRIJ');
console.log('='.repeat(92));
console.log(`  pagina's gemeten     ${sets.size}`);
console.log(`  paren                ${paren.toLocaleString('nl-NL')}`);
console.log(`  drempel              jaccard ${POORT11_DREMPELS.jaccard} · dekking ${POORT11_DREMPELS.dekking}`);
console.log(`  overtredende paren   ${overtredend.length}`);
for (const p of overtredend.slice(0, 8)) {
  console.log(`    ${p.jaccard} / ${p.dekking}  ${p.a}  <>  ${p.b}`);
}

if (live === null) {
  console.error('\n  De uitgerolde branch is hier niet te lezen. Zonder die meting is niet vast te '
    + 'stellen welke route LIVE staat, en dan mag deze stap niets vasthouden.');
  process.exitCode = overtredend.length ? 1 : 0;
} else if (!overtredend.length) {
  const bestaand = lees();
  if (bestaand && Object.keys(bestaand.routes || {}).length) {
    /* NIETS OVERTREEDT MEER, DUS DE WACHTRIJ MAG LEEG. Dat is het herstel uit
       §3: de kandidaat is door nieuwe brongegevens onderscheidend genoeg
       geworden en mag publiceren. */
    console.log(`\n  HERSTELD: ${Object.keys(bestaand.routes).length} route(s) stonden vast en `
      + 'niets overtreedt meer; de wachtrij wordt geleegd zodat hun kandidaat publiceert.');
    if (SCHRIJF) {
      writeFileSync(WACHTRIJPAD, `${JSON.stringify(maakBestand({ routes: {}, gemeten: { paren, overtredend: 0 } }), null, 2)}\n`);
      console.log(`  GESCHREVEN: ${WACHTRIJPAD} — leeg.`);
    }
  } else {
    console.log('\n  NIETS VAST TE HOUDEN — geen enkel paar overtreedt de drempel.');
  }
} else {
  const { houden, onoplosbaar } = besluit(overtredend, live);
  console.log(`\n  vast te houden       ${houden.length}`);
  for (const r of houden) console.log(`    + ${r}`);
  if (onoplosbaar.length) {
    console.error(`\n  NIET OP TE LOSSEN    ${onoplosbaar.length}`);
    for (const o of onoplosbaar) console.error(`    ${o.paar.join(' <> ')}\n      ${o.waarom}`);
    process.exitCode = 1;
  }
  if (houden.length > MAX_VASTGEHOUDEN) {
    console.error(`\n  GEWEIGERD: ${houden.length} routes vasthouden is meer dan de bovengrens `
      + `${MAX_VASTGEHOUDEN}. Zoveel botsingen tegelijk is geen incident maar een regressie in de `
      + 'generator, en die hoort rood te worden in plaats van bevroren.');
    process.exitCode = 1;
  } else if (!onoplosbaar.length) {
    const routes = {};
    const vorige = lees()?.routes || {};
    let zonderBytes = 0;
    for (const r of houden) {
      const kandidaatPad = resolve(WORTEL, bestandVan(r));
      const kandidaat = existsSync(kandidaatPad) ? readFileSync(kandidaatPad, 'utf8') : null;
      const html = goedgekeurdeBytes(r, { wortel: WORTEL });
      if (html === null) {
        zonderBytes += 1;
        console.error(`    ${r}: de goedgekeurde bytes staan niet in HEAD; niet vast te houden.`);
        continue;
      }
      const paar = overtredend.find((p) => p.a === r || p.b === r);
      routes[r] = {
        /* GEEN DATUM EN GEEN TELLER IN DIT BESTAND, en dat is een gemeten eis.
           Poort "De bouw mag NIET aan de klok hangen" (poort.yml:110-127)
           draait de hele keten nog een keer met ROUTES_DATUM=2028-04-12 en eist
           BYTE-IDENTIEKE uitvoer. Een `laatst_beoordeeld: <vandaag>` wordt dan
           2028-04-12 en een `pogingen: n+1` loopt elke ronde op — gemeten:
           ` M data/seo/herstelwachtrij.json` met pogingen 1 -> 2, waardoor de
           reproduceerbaarheidspoort nooit groen kan worden.

           De OUDERDOM van een wachtrijregel is daarom niet hier te lezen maar
           uit de git-historie van dit bestand, en dat is bovendien een
           betrouwbaarder spoor: het is niet door een ketenrun te overschrijven.
           `toezicht.yml` leest hem daar. */
        kandidaat_vingerafdruk: createHash('sha256').update(kandidaat ?? '').digest('hex').slice(0, 16),
        tegen: paar ? (paar.a === r ? paar.b : paar.a) : null,
        gemeten_jaccard: paar?.jaccard ?? null,
        gemeten_dekking: paar?.dekking ?? null,
        waarom: `De nieuwe kandidaat van deze live URL haalt poort 11 niet: jaccard `
          + `${paar?.jaccard} / dekking ${paar?.dekking} tegen `
          + `${paar ? (paar.a === r ? paar.b : paar.a) : '(onbekend)'}, drempel `
          + `${POORT11_DREMPELS.jaccard} / ${POORT11_DREMPELS.dekking}. De URL blijft live met de `
          + 'laatst goedgekeurde versie; de kandidaat wacht op brongegevens die hem wél '
          + 'onderscheidend maken.',
        html,
      };
    }
    if (zonderBytes) process.exitCode = 1;
    console.log(`\n  unieke redenen       ${new Set(Object.values(routes).map((r) => r.waarom)).size} van ${Object.keys(routes).length}`);
    if (SCHRIJF) {
      writeFileSync(WACHTRIJPAD, `${JSON.stringify(maakBestand({ routes, gemeten: { paren, overtredend: overtredend.length } }), null, 2)}\n`);
      console.log(`  GESCHREVEN: ${WACHTRIJPAD} — ${Object.keys(routes).length} route(s) vastgehouden.`);
    } else {
      console.log(`  DROOGLOOP — niets geschreven: ${WACHTRIJPAD}`);
    }
  }
}
