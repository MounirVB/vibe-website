#!/usr/bin/env node
/* ============================================================================
   STATISCHE ANALYSE VAN DE WORTEL — ZONDER NIEUWE TOOLING
   ----------------------------------------------------------------------------
   §62: "Voer passende statische analyse uit voor onderdelen zonder bestaande
   lintconfiguratie. Introduceer geen omvangrijke nieuwe tooling uitsluitend om
   een groen vinkje te verkrijgen."

   GEMETEN UITGANGSSITUATIE. De repowortel heeft nul dependencies — package.json
   draagt geen `dependencies` en geen `devDependencies` — en geen
   eslint-configuratie en geen tsconfig.json. Dat is met opzet: de CI-job
   `wortelsuite` heeft daarom geen `npm ci` nodig en draait op kale Node.
   `intelligence/` is een apart project met zijn eigen tsc; die typecheck
   draait in CI-job release2 en is op 3 december 2026 gemeten op exitcode 0.

   EEN LINTER TOEVOEGEN ZOU DIE EIGENSCHAP WEGGOOIEN voor een controle die
   vooral over opmaak gaat. Dit script meet in plaats daarvan de VIER vormen
   die in deze repository werkelijk fout zijn gegaan, met alleen
   Node-ingebouwde middelen:

     1. SYNTAXIS — `node --check` per bestand. Een bestand dat niet parseert,
        valt in de suite pas op als een toets hem importeert.
     2. EEN IMPORT NAAR EEN NIET-BESTAAND PAD. Gemeten val in deze ronde:
        dertien backlogtaken wezen naar een pad dat niet bestond, en een
        import die dat doet knalt pas bij de eerste aanroep.
     3. EEN LAAG MET NUL AFNEMERS. Drie keer gemeten in deze ronde — de
        gebiedsprofielen (negen modules, 136 toetsen, nul importeurs), de
        dashboard-API (alleen door zijn eigen toets aangeroepen) en
        `beoordeelNiveau()` (idem). Een module die niemand aanroept, is groen
        en doet niets.
     4. EEN DUBBELE EXPORTNAAM in één bestand. De laatste wint stil, en dan
        gebruikt de helft van de code een functie die niet meer bestaat.

   WAT DIT SCRIPT NIET MEET: opmaak, regellengte, aanhalingstekens,
   puntkomma's. Daar is geen enkele bevinding in deze repository uit
   voortgekomen, en een controle die alleen smaak meet, wordt uitgezet.
   ========================================================================== */
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname, resolve, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '..', '..');

/* Mappen die niet van deze wortel zijn of gegenereerd materiaal dragen. */
const NIET = new Set(['node_modules', '.git', 'uitvoer', 'intelligence', '.sync', 'coverage']);

export function codebestanden(map = WORTEL, uit = []) {
  for (const item of readdirSync(map, { withFileTypes: true })) {
    if (item.name.startsWith('.') && item.name !== '.github') continue;
    const pad = join(map, item.name);
    if (item.isDirectory()) {
      if (!NIET.has(item.name)) codebestanden(pad, uit);
    } else if (['.mjs', '.js'].includes(extname(item.name))) {
      uit.push(pad);
    }
  }
  return uit;
}

const isToets = (pad) => /\/test\//.test(pad) || /\.test\.(mjs|js)$/.test(pad);

/**
 * COMMENTAAR eruit. Tekenreeksen blijven staan.
 *
 * ───────── DE DOCSTRING HIERBOVEN LOOG, EN IS OP 4 DECEMBER 2026 HERSTELD ────
 * Er stond: *"Commentaar en tekenreeksen eruit; een naam in een string is geen
 * code."* Het tweede deel heeft deze functie nooit gedaan — zij haalt
 * blokcommentaar en regelcommentaar weg en laat elke string ongemoeid.
 *
 * Dat is de vorm die in deze repository het vaakst een poort heeft laten
 * doorlaten: een comment dat belooft wat de code niet doet. Zesenveertig
 * bestanden gebruiken deze functie, achtentwintig importeren haar hier; wie op
 * de belofte vertrouwde, dacht een naam in een string te hebben uitgesloten.
 *
 * Gemeten gevolg, op diezelfde dag: een toets op
 * `docs/strategisch-dossier/gedeeltelijk.mjs` eiste dat die module geen
 * `writeFileSync` gebruikt. Zij gebruikt hem niet — maar de TEKST "nul
 * writeFileSync" stond in een van haar gegevensvelden, en de toets werd rood op
 * zijn eigen bewijsmateriaal.
 *
 * HET GEDRAG IS NIET VERANDERD, met opzet. Deze functie strenger maken zou
 * achtentwintig poorten in één keer anders laten meten, en sommige daarvan
 * willen juist WEL naar een tekenreeks kijken — `publiekZonderVerwijzing()`
 * hieronder zoekt naar paden, en die staan per definitie in strings. Wie
 * tekenreeksen eruit wil, gebruikt `zonderTekenreeksen()` erbij.
 */
export function zonderCommentaar(bron) {
  return bron
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .split('\n').map((r) => r.replace(/(^|[^:])\/\/.*$/, '$1')).join('\n');
}

/**
 * TEKENREEKSEN eruit, met behoud van de regelindeling.
 *
 * Voor een controle die wil weten of de CODE iets doet, en niet of een naam
 * ergens als gegeven staat. Een poort die `writeFileSync` verbiedt, hoort niet
 * rood te worden op een toelichting waarin dat woord valt.
 *
 * Drie soorten aanhalingsteken, met escapes. De inhoud wordt vervangen door
 * niets en de aanhalingstekens blijven staan, zodat de code syntactisch
 * leesbaar blijft: `draai('x.mjs')` wordt `draai('')` en niet `draai(`.
 *
 * NIEUWE REGELS BLIJVEN BEWAARD. Een template-literal mag over meer regels
 * lopen; zou die tot één teken worden samengetrokken, dan verschuift elk
 * regelnummer ná die literal en wijst een bevinding naar de verkeerde regel.
 *
 * WAT ZIJ NIET IS: een parser. Een regex die `/` in een deling van een regex
 * moet onderscheiden, bestaat niet; deze functie raakt `/`-literals niet aan en
 * dat is voor de controles hier genoeg. Wie meer nodig heeft, hoort te parsen.
 */
export function zonderTekenreeksen(bron) {
  let uit = '';
  let i = 0;
  const bewaarRegels = (tekst) => tekst.replace(/[^\n]/g, '');
  while (i < bron.length) {
    const c = bron[i];
    if (c === "'" || c === '"' || c === '`') {
      const aanhaling = c;
      let j = i + 1;
      let inhoud = '';
      while (j < bron.length) {
        if (bron[j] === '\\') { inhoud += bron.slice(j, j + 2); j += 2; continue; }
        if (bron[j] === aanhaling) break;
        /* Een niet-afgesloten enkele of dubbele quote op één regel is geen
           literal maar een apostrof in commentaar dat al weg had moeten zijn.
           Dan wordt hij overgeslagen in plaats van de rest van het bestand op
           te eten. */
        if (aanhaling !== '`' && bron[j] === '\n') { j = -1; break; }
        inhoud += bron[j];
        j += 1;
      }
      if (j === -1 || j >= bron.length) { uit += c; i += 1; continue; }
      uit += aanhaling + bewaarRegels(inhoud) + aanhaling;
      i = j + 1;
      continue;
    }
    uit += c;
    i += 1;
  }
  return uit;
}

/* ------------------------------------------------------------------- 1 */
export function syntaxis(bestanden) {
  const fouten = [];
  for (const pad of bestanden) {
    const r = spawnSync(process.execPath, ['--check', pad], { encoding: 'utf8' });
    if (r.status !== 0) {
      fouten.push({ pad: relative(WORTEL, pad), waarom: (r.stderr || '').split('\n').slice(0, 3).join(' ').trim() });
    }
  }
  return fouten;
}

/* ------------------------------------------------------------------- 2 */
export function kapotteImports(bestanden) {
  const fouten = [];
  /* TOETSBESTANDEN VALLEN HIER BUITEN, en de reden is gemeten.
                                                                     ·
     Een toets van deze analyse draagt SYNTHETISCHE broncode als tekenreeks:
     `'a.mjs': "import { x } from './bestaat-niet.mjs';"`. Dat is precies de
     vorm die deze controle zoekt, en zij vond er vier in haar eigen
     toetsbestand. Een poort die zijn eigen fixtures als bevinding meldt, is
     onbruikbaar.
                                                                     ·
     HET KOST GEEN DEKKING. Een echte kapotte import in een toetsbestand laat
     dat toetsbestand onmiddellijk falen zodra `node --test` hem laadt — de
     suite IS daar de controle, en wel een strengere dan deze. */
  for (const pad of bestanden.filter((p) => !isToets(p))) {
    const code = zonderCommentaar(readFileSync(pad, 'utf8'));
    for (const m of code.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
      const spec = m[1];
      const doel = resolve(dirname(pad), spec);
      /* Een map-import is geldig wanneer er een index staat; een extensieloos
         pad is in ESM NIET geldig, en dat is precies een fout die pas bij de
         eerste aanroep knalt. */
      const kandidaten = [doel, `${doel}.mjs`, `${doel}.js`, join(doel, 'index.mjs'), join(doel, 'index.js')];
      if (!kandidaten.some((k) => existsSync(k) && statSync(k).isFile())) {
        fouten.push({ pad: relative(WORTEL, pad), spec, waarom: 'dit pad bestaat niet' });
      }
    }
  }
  return fouten;
}

/* ------------------------------------------------------------------- 3 */
/**
 * Een module met nul afnemers, die ook geen eigen ingang is.
 *
 * Drie keer gemeten in deze ronde. De uitsluiting is belangrijk: een CLI met
 * een shebang of een `import.meta.url === …`-wacht HOORT geen importeurs te
 * hebben, en een toets is zijn eigen afnemer.
 */
export function zonderAfnemer(bestanden) {
  const geimporteerd = new Set();
  for (const pad of bestanden) {
    const code = zonderCommentaar(readFileSync(pad, 'utf8'));
    for (const m of code.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
      const doel = resolve(dirname(pad), m[1]);
      for (const k of [doel, `${doel}.mjs`, `${doel}.js`, join(doel, 'index.mjs'), join(doel, 'index.js')]) {
        if (existsSync(k)) geimporteerd.add(resolve(k));
      }
    }
  }
  const uit = [];
  for (const pad of bestanden) {
    if (isToets(pad)) continue;
    if (geimporteerd.has(resolve(pad))) continue;
    const bron = readFileSync(pad, 'utf8');
    const isIngang = /^#!/.test(bron)
      || /import\.meta\.url\s*===/.test(bron)
      || /ALS_SCRIPT/.test(bron);
    if (!isIngang) uit.push({ pad: relative(WORTEL, pad), waarom: 'geen importeur en geen eigen ingang' });
  }
  return uit;
}

/* ------------------------------------------------------------------- 4 */
export function dubbeleExports(bestanden) {
  const fouten = [];
  for (const pad of bestanden) {
    const code = zonderCommentaar(readFileSync(pad, 'utf8'));
    const namen = [];
    for (const m of code.matchAll(/^export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm)) {
      namen.push(m[1]);
    }
    const gezien = new Set();
    for (const n of namen) {
      if (gezien.has(n)) fouten.push({ pad: relative(WORTEL, pad), naam: n, waarom: 'deze exportnaam staat er twee keer; de laatste wint stil' });
      gezien.add(n);
    }
  }
  return fouten;
}

/* ------------------------------------------------------------------- 5 */
/**
 * Een PUBLIEK bestand in de webroot waar geen enkele pagina naar verwijst.
 *
 * GEMETEN BEVINDING, 3 december 2026. In de repowortel staan vijf
 * JavaScript-bestanden die door geen enkele van de 448 pagina's worden
 * aangeroepen — niet met een `<script src>`, en ook niet dynamisch
 * (`vibe/chrome.js` laadt alleen de Calendly-widget van een externe URL):
 *
 *   0f05794f-…js   13.485 B   een geminificeerde Lenis-scrollbibliotheek
 *   3dd52885-…js   43.380 B
 *   610e9b26-…js   72.214 B
 *   vibe-nav.js     3.881 B
 *   subpage.js      3.809 B
 *                 ─────────
 *                 136.769 B  ≈ 134 KB
 *
 * Alle vijf zijn GETRACKT en `js` staat in `PUBLIEKE_WORTEL_EXT` van
 * `scripts/publiek-artefact.mjs`, dus zij worden bij een uitrol werkelijk
 * geserveerd. Dat is geen beveiligingsgat maar wel dode publieke vracht, en
 * het verraadt waarmee de site is gebouwd. §58 noemt dit bij de
 * releasebranch: "Geen ongewenste debugfunctionaliteit."
 *
 * DEZE CONTROLE VERWIJDERT NIETS. Wat er in het publieke artefact hoort, is
 * een releasebesluit; deze controle maakt het zichtbaar en HOUDT het
 * zichtbaar — zodat het niet opnieuw ongemerkt kan groeien.
 */
export function publiekZonderVerwijzing() {
  const wortelbestanden = readdirSync(WORTEL, { withFileTypes: true })
    .filter((i) => i.isFile() && extname(i.name) === '.js')
    .map((i) => i.name);
  if (!wortelbestanden.length) return [];

  /* Alle HTML in de boom, één keer gelezen. */
  const html = [];
  const zoek = (map) => {
    for (const item of readdirSync(map, { withFileTypes: true })) {
      if (item.name.startsWith('.')) continue;
      const pad = join(map, item.name);
      if (item.isDirectory()) { if (!NIET.has(item.name)) zoek(pad); } else if (extname(item.name) === '.html') html.push(pad);
    }
  };
  zoek(WORTEL);
  const alleHtml = html.map((p) => readFileSync(p, 'utf8')).join('\n');

  /* En alle js/mjs, voor een dynamische verwijzing — MAAR NIET DIT BESTAND.
                                                                     ·
     GEMETEN VAL, en zij is de klassieke: een poort mag zijn eigen patroon niet
     dragen. De toelichting hierboven noemt `vibe-nav.js` en `subpage.js` bij
     naam als voorbeeld, en daardoor vond deze controle ze als "ergens
     genoemd" en sloot ze uit. Vijf bevindingen werden zo stil drie — en de
     twee die wegvielen waren juist de twee die ik met de hand had gemeten.
                                                                     ·
     Nagemeten: `vibe-nav.js` en `subpage.js` worden door GEEN enkel ander
     bestand genoemd, alleen door dit script. */
  /* DIT BESTAND EN DE TOETSEN VALLEN BUITEN HET CORPUS, en dat is twee keer
     dezelfde les.
                                                                     ·
     EERST: de toelichting van deze controle noemt `vibe-nav.js` en
     `subpage.js` bij naam als voorbeeld, en daardoor vond zij ze als "ergens
     genoemd" en sloot ze uit. Vijf bevindingen werden stil drie — en de twee
     die wegvielen waren juist de twee die met de hand waren gemeten.
                                                                     ·
     DAARNA, met de toets erbij: die noemt alle vijf de bestanden in zijn
     verwachtingslijst, en toen vielen ALLE VIJF weg. De controle meldde nul
     bevindingen op een webroot met 134 kB dode vracht erin.
                                                                     ·
     Een toets die een bestandsnaam noemt, is geen pagina die hem laadt. Een
     poort mag niet lezen wat hem beschrijft. */
  const ikZelf = resolve(fileURLToPath(import.meta.url));
  const alleCode = codebestanden()
    .filter((p) => resolve(p) !== ikZelf && !isToets(p))
    .map((p) => readFileSync(p, 'utf8')).join('\n');

  const uit = [];
  for (const naam of wortelbestanden) {
    if (alleHtml.includes(naam)) continue;
    /* Een verwijzing in de code telt ook, maar niet de eigen bestandsnaam. */
    const zonderZelf = alleCode.split(naam).length - 1;
    const inEigenBestand = readFileSync(join(WORTEL, naam), 'utf8').includes(naam) ? 1 : 0;
    if (zonderZelf > inEigenBestand) continue;
    uit.push({
      pad: naam,
      bytes: statSync(join(WORTEL, naam)).size,
      waarom: `geen van de ${html.length} pagina's verwijst hiernaar, en ook geen script doet dat dynamisch`,
    });
  }
  return uit;
}

/* ========================================================================== */
export function analyseer({ bestanden = null } = {}) {
  const lijst = bestanden || codebestanden();
  return {
    bestanden: lijst.length,
    syntaxis: syntaxis(lijst),
    imports: kapotteImports(lijst),
    zonder_afnemer: zonderAfnemer(lijst),
    dubbele_exports: dubbeleExports(lijst),
    publiek_zonder_verwijzing: publiekZonderVerwijzing(),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const u = analyseer();
  console.log('STATISCHE ANALYSE — de wortel, met alleen Node-ingebouwde middelen');
  console.log('='.repeat(92));
  console.log('');
  console.log(`  bestanden gemeten          ${u.bestanden}`);
  console.log('');

  const groepen = [
    ['1 · SYNTAXIS (node --check)', u.syntaxis, true],
    ['2 · IMPORT NAAR EEN NIET-BESTAAND PAD', u.imports, true],
    ['3 · DUBBELE EXPORTNAAM IN ÉÉN BESTAND', u.dubbele_exports, true],
    ['4 · MODULE ZONDER AFNEMER EN ZONDER EIGEN INGANG', u.zonder_afnemer, false],
    ['5 · PUBLIEK BESTAND IN DE WEBROOT ZONDER VERWIJZING', u.publiek_zonder_verwijzing, false],
  ];
  let blokkeert = 0;
  for (const [titel, lijst, hard] of groepen) {
    console.log(`${titel} — ${lijst.length}${hard ? '' : '  (meldt, blokkeert niet)'}`);
    for (const f of lijst.slice(0, 25)) {
      console.log(`    ${f.pad}${f.spec ? ` → ${f.spec}` : ''}${f.naam ? ` → ${f.naam}` : ''}`);
      if (f.waarom) console.log(`      ${f.waarom}`);
    }
    if (lijst.length > 25) console.log(`    … en nog ${lijst.length - 25}`);
    if (hard) blokkeert += lijst.length;
    console.log('');
  }

  console.log('='.repeat(92));
  if (blokkeert) {
    console.error(`EINDOORDEEL STATISCH = FAIL — ${blokkeert} harde bevinding(en)`);
    process.exit(1);
  }
  const dood = u.publiek_zonder_verwijzing.reduce((n, f) => n + f.bytes, 0);
  const staarten = [
    u.zonder_afnemer.length ? `${u.zonder_afnemer.length} laag zonder afnemer` : null,
    u.publiek_zonder_verwijzing.length
      ? `${u.publiek_zonder_verwijzing.length} publiek bestand zonder verwijzing (${(dood / 1024).toFixed(0)} kB)`
      : null,
  ].filter(Boolean);
  console.log(`EINDOORDEEL STATISCH = PASS${staarten.length ? ` — met ${staarten.join(' en ')}, zie hierboven` : ''}`);
}
