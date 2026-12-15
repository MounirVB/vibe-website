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
  /* Dezelfde UI-blokken die poort 11 overslaat (audit.mjs), zodat de wachtrij
     dezelfde tekst meet als de poort die haar daarna beoordeelt. */
  const inhoud = mainVan(html)
    .replace(/<!-- (probleemkiezer|conversie-ui|paginanavigatie):begin -->[\s\S]*?<!-- \1:eind -->/g, ' ');
  const w = tekstVan(inhoud).toLowerCase().split(' ').filter(Boolean);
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

/** De INDEX-routes uit een routeregister, in de vorm die `besluit()` vraagt. */
function indexRoutesVan(ruw) {
  const uit = new Set();
  for (const r of JSON.parse(ruw).routes || []) if (r.staat === 'INDEX') uit.add(r.route);
  return uit;
}

/**
 * De routes die LIVE op INDEX staan, van de uitgerolde branch. null = niet te
 * lezen, en dan houdt deze stap met opzet niets vast.
 *
 * ══ WAAROM ER EEN AFDRUK NAAST DE REF STAAT, EN HET IS GEMETEN ══════════════
 *
 * `git show origin/<uitgerolde branch>` werkt alleen in een werkboom die die
 * remote-tracking ref KENT. De keten draait ook in KOPIEËN van deze repository
 * die hem per constructie niet hebben, en daar viel zij om:
 *
 *   qa-lastmod.mjs:106-130  `proefrepo()` doet `git init` — geen enkele remote
 *   uitgifte-keten.test.ts:140-176  een bare `origin` met ALLEEN main
 *   publicatie-live-verificatie.test.ts:374  dezelfde vorm
 *
 * Gemeten in CI-ronde 48949574057 (12 december 2026), drie jobs rood op één en
 * dezelfde regel: `fatal: invalid object name 'origin/release/productie-20261207'`
 * uit de proefrepo onder /tmp/vibe-lastmod-herkomst- en uit de sitekopie onder
 * /tmp/intel-build- — beide een kopie zonder die remote-tracking ref.
 *
 * DE AFDRUK VERLAAGT DE NORM NIET, ZIJ VERVOERT HAAR. `SEO_LIVE_ROUTES` wijst
 * naar een routeregister dat de OUDER van de kopie van de uitgerolde branch
 * heeft gelezen — dus nog steeds de echte live-stand, alleen in een bestand in
 * plaats van in een git-ref. Is er geen afdruk en is de ref niet te lezen, dan
 * blijft de uitkomst `null` en wordt de ronde rood met de reden erbij. Er is
 * geen pad waarop deze functie een live-stand VERZINT.
 */
function liveRoutes() {
  const afdruk = process.env.SEO_LIVE_ROUTES;
  if (afdruk) {
    try {
      return indexRoutesVan(readFileSync(afdruk, 'utf8'));
    } catch (e) {
      /* EEN GEZETTE MAAR ONLEESBARE AFDRUK IS GEEN REDEN OM NAAR DE REF TERUG
         TE VALLEN. Wie hem zet, beweert dat dit DE live-stand is; is dat
         bestand kapot, dan is de meting kapot en hoort dat zichtbaar te zijn. */
      console.error(`  SEO_LIVE_ROUTES=${afdruk} is niet te lezen: ${e.message}`);
      return null;
    }
  }
  try {
    const reg = JSON.parse(readFileSync(resolve(WORTEL, 'data', 'seo', 'productiebranch.json'), 'utf8'));
    const ref = process.env.SEO_LIVE_REF || `origin/${reg.branch}`;
    const ruw = execFileSync('git', ['show', `${ref}:data/seo/routes.json`], {
      cwd: WORTEL, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024,
    });
    return indexRoutesVan(ruw);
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
  /* WAT DE LEZER HIERNA MOET DOEN, want anders is deze regel een doodlopende
     melding. Draait deze keten in een WERKBOOM, dan hoort de branch uit
     data/seo/productiebranch.json opgehaald te worden
     (`git fetch --depth=1 origin refs/heads/<tak>:refs/remotes/origin/<tak>`,
     zoals poort.yml, brondata.yml en uitgifte.yml dat doen). Draait zij in een
     KOPIE zonder die ref, dan hoort de ouder de live-stand als afdruk mee te
     geven via SEO_LIVE_ROUTES. Beide wegen leveren DEZELFDE meting; er is geen
     weg waarop deze stap een live-stand mag aannemen. */
  console.error('  Zet SEO_LIVE_ROUTES naar een routeregister van de uitgerolde branch, of haal '
    + 'die branch in deze werkboom op. Zie de kop van liveRoutes() in dit bestand.');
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
    /* NAAR STDOUT EN NIET NAAR STDERR, EN DAT IS GEEN SMAAK MAAR ZICHTBAARHEID.
       `bouw.mjs:180-181` haalt bij een GESLAAGDE stap alleen stdout op en gooit
       de stderr van die stap weg. Zolang deze stap exit 1 gaf kwam de melding
       nog via `e.stderr` in het ketenlog (regel 184); nu zij doorloopt, zou zij
       spoorloos verdwijnen — en dan meldt de wachtrij een conflict dat niemand
       leest, terwijl poort 11 verderop valt op een paar waarvan de uitleg is
       weggegooid. Precies het soort stilte dat deze repository nergens wil. */
    console.log(`\n  NIET OP TE LOSSEN    ${onoplosbaar.length}`);
    for (const o of onoplosbaar) console.log(`    ${o.paar.join(' <> ')}\n      ${o.waarom}`);
    console.log('    Deze stap houdt hiervoor niets vast. De poort die de regel BEZIT beslist '
      + 'verderop in deze ketenrun: poort 11 bij duplicaat-inhoud, poort 8 bij een weespagina.');
    /* ══ HIER STOND `process.exitCode = 1`, EN DAT DEED HET TEGENOVERGESTELDE
       VAN WAT DE REDEN ERBOVEN BELOOFT ════════════════════════════════════════

       Elke `waarom` uit `besluit()` eindigt met het doorgeven van de zaak aan een
       andere laag: "Deze module houdt daarom niets vast en LAAT DE POORT ZIJN
       WERK DOEN" bij een route die geen terreinpagina is, en "die hoort de
       SELECTIE zelf af te wijzen" bij twee nieuwe kandidaten. Met exit 1 stopte
       de keten hier en kwam die poort nooit aan de beurt — de melding beloofde
       een beoordeling die de code onmogelijk maakte.

       GEMETEN IN CI-RONDE 49088018853, zaak 10 van de uitgifteketen. Die zaak
       zet met opzet een BIJNA identiek artikel klaar en eist dat de generator
       het weigert met `Duplicaat-inhoud` of `Kannibalisatie`. De wachtrij mat
       `0.9399 / 0.9821  nieuws/uitgifte-zaak-25 <> nieuws/uitgifte-zaak-26`,
       noemde het onoplosbaar — met een hub-uitleg die op twee nieuwsartikelen
       niet slaat — en stopte de keten vóór poort 11. De pagina werd dus wel
       tegengehouden, maar door de verkeerde poort en met de verkeerde reden.

       NU: melden, niets vasthouden, en de keten laten doorlopen naar de poort
       die de regel BEZIT — poort 11 voor duplicaat-inhoud, poort 8 voor een
       weespagina. Dat is geen versoepeling: beide poorten staan verderop in
       dezelfde ketenrun en hebben het laatste woord, precies zoals de kop van
       lib/herstelwachtrij.mjs al zegt. Wat verdwijnt is een tweede, eerdere
       blokkade met een reden die niet van haar is. */
  }
  if (houden.length > MAX_VASTGEHOUDEN) {
    console.error(`\n  GEWEIGERD: ${houden.length} routes vasthouden is meer dan de bovengrens `
      + `${MAX_VASTGEHOUDEN}. Zoveel botsingen tegelijk is geen incident maar een regressie in de `
      + 'generator, en die hoort rood te worden in plaats van bevroren.');
    process.exitCode = 1;
  } else {
    /* ══ EN DE WACHTRIJ WORDT NU OOK GESCHREVEN ALS ÉÉN PAAR ONOPLOSBAAR IS ═══
       Hier stond `else if (!onoplosbaar.length)`. Eén onoplosbaar paar liet
       daarmee ALLE oplosbare paren onbeschermd: in dezelfde ronde 49088018853
       stond "vast te houden 4" in het log zonder dat er één byte werd
       weggeschreven, dus verloren de vier LIVE terreinpagina's precies de
       bescherming waarvoor deze module bestaat. De paren zijn onafhankelijk —
       `besluit()` slaat een onoplosbaar paar over en voegt geen van beide
       helften aan `houden` toe — dus er is geen reden om het ene geval het
       andere te laten meeslepen. */
    const routes = {};
    const vorige = lees()?.routes || {};
    let zonderBytes = 0;
    for (const r of houden) {
      const kandidaatPad = resolve(WORTEL, bestandVan(r));
      const kandidaat = existsSync(kandidaatPad) ? readFileSync(kandidaatPad, 'utf8') : null;
      /* ══ TWEE BRONNEN VOOR DE GOEDGEKEURDE BYTES, IN DEZE VOLGORDE ══════════
         1 `git show HEAD:<pagina>` — de commit waarop deze ronde begon. In een
           gewone werkboom is dat het laatste woord en blijft dat zo.
         2 de BESTAANDE WACHTRIJ — en die stond hier al klaar in `vorige`, maar
           werd nooit gelezen. Dat is een gemeten gat en geen theorie: in de
           proefrepo van qa-lastmod.mjs bestaan de gegenereerde pagina's niet in
           HEAD (zij kopieert `data`, `scripts`, `docs`, … en NIET de
           gegenereerde mappen, regels 74-76 en 120-124). Git meldde daar
             fatal: path 'bedrijventerreinen/haarlemmermeer/t-kabel.html'
                    exists on disk, but not in 'HEAD'
           voor alle vier de vastgehouden routes — CI-ronde 49084636709, fase
           `herkomst` — waarna deze stap exit 1 gaf en de keten stopte.

         DIT IS GEEN TWEEDE WAARHEID. De kop van lib/herstelwachtrij.mjs zegt al
         waarom de bytes IN het wachtrijbestand staan en niet op schijf: juist
         zodat een proefrepo en elke clone precies dezelfde bytes reproduceren.
         Die bytes zijn geschreven door een ronde die HEAD wél kon lezen, dus
         bron 2 is dezelfde meting als bron 1 — alleen eerder gedaan. En de
         goedgekeurde versie van een VASTGEHOUDEN route verandert per definitie
         niet; dat is wat vasthouden betekent.

         IS GEEN VAN BEIDE ER, DAN BLIJFT HET ROOD. Er is geen tak waarop deze
         stap de KANDIDAAT als goedgekeurd doorgeeft — dat zou de bevriezing
         omdraaien in het publiceren van precies de pagina die de poort niet
         haalt. */
      const uitHead = goedgekeurdeBytes(r, { wortel: WORTEL });
      const html = uitHead ?? (typeof vorige[r]?.html === 'string' ? vorige[r].html : null);
      if (html === null) {
        zonderBytes += 1;
        console.error(`    ${r}: de goedgekeurde bytes staan niet in HEAD en niet in de bestaande `
          + 'wachtrij; niet vast te houden.');
        continue;
      }
      if (uitHead === null) {
        console.log(`    ${r}: goedgekeurde bytes uit de BESTAANDE WACHTRIJ (${html.length} bytes); `
          + 'deze boom draagt de pagina niet in HEAD.');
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
