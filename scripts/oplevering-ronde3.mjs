#!/usr/bin/env node
/* ============================================================================
   OPLEVERING RONDE 3 — de bronmap voor het reviewpakket samenstellen
   ----------------------------------------------------------------------------
   Gebruik:
     node scripts/oplevering-ronde3.mjs [--uit <map>] [--droog]

   Daarna, met scripts/pakket.mjs dat er de ZIP met manifest, SHA-256 en de
   secretscontrole van maakt:
     node scripts/pakket.mjs --bron <map> --naam Vibe-Acquisition-Engine-Autonomous-Round-3-Review.zip

   WAT DIT SCRIPT WEL EN NIET DOET. Het VERZAMELT, het meet niets opnieuw en het
   verzint niets. Elke post hieronder noemt waar hij vandaan komt en wat er
   gebeurt als die bron er niet is: dan komt er een regel in ONTBREEKT.md met de
   reden, en NIET een leeg bestand dat eruitziet als een uitkomst.

   DIE REGEL IS DE HELE AFSPRAAK. Een opleverpakket dat een bestand bevat dat
   niet uit een meting komt, is onbruikbaar als beoordelingsmateriaal — en het
   is niet aan de ontvanger om te raden welke dat zijn.
   ========================================================================== */
import {
  existsSync, mkdirSync, cpSync, writeFileSync, readFileSync, readdirSync, statSync, rmSync,
} from 'node:fs';
import { join, dirname, resolve, relative, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = resolve(HIER, '..');

const argv = process.argv.slice(2);
const vlag = (n, d = null) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };
const DROOG = argv.includes('--droog');
const UIT = vlag('uit', join(WORTEL, 'uitvoer', 'oplevering-ronde3'));

const ontbreekt = [];
const opgenomen = [];

function gitUit(args, standaard = '(niet te meten)') {
  try {
    return execFileSync('git', args, { cwd: WORTEL, encoding: 'utf8' }).trim();
  } catch { return standaard; }
}

/** Eén post kopiëren, of hem in ONTBREEKT.md zetten met de reden. */
function neem({ van, naar, wat, waarom_als_weg }) {
  const bron = resolve(van);
  if (!existsSync(bron)) {
    ontbreekt.push({ wat, pad: relative(WORTEL, bron), waarom: waarom_als_weg });
    return false;
  }
  const doel = join(UIT, naar);
  if (!DROOG) {
    mkdirSync(dirname(doel), { recursive: true });
    cpSync(bron, doel, { recursive: true });
  }
  const st = statSync(bron);
  opgenomen.push({
    wat,
    van: relative(WORTEL, bron),
    naar,
    soort: st.isDirectory() ? 'map' : 'bestand',
    bytes: st.isDirectory() ? null : st.size,
  });
  return true;
}

if (!DROOG) {
  rmSync(UIT, { recursive: true, force: true });
  mkdirSync(UIT, { recursive: true });
}

/* ======================================================= 1 · de rapportages */
neem({
  van: join(WORTEL, 'uitvoer', 'voorbeelden-ronde3'),
  naar: '01-voorbeeldrapportages',
  wat: 'de veertien voorbeeldrapportages met hun technische bijlagen',
  waarom_als_weg:
    'draai eerst: node scripts/rapport/cli.mjs --voorbeelden --map uitvoer/voorbeelden-ronde3. '
    + 'Die run moet EINDOORDEEL = PASS geven; bij FAIL hoort er geen pakket te komen.',
});

/* ======================================================= 2 · de afdrukken */
neem({
  van: join(WORTEL, 'uitvoer', 'browserreizen', 'afdrukken'),
  naar: '02-schermafdrukken',
  wat: 'schermafdrukken van de twaalf paginareizen: de bestaande pagina met de '
    + 'aangesloten CTA, de aanvraagreis en de rapportage, elk desktop en mobiel',
  waarom_als_weg: 'draai eerst: node scripts/browsertest-twaalf.mjs',
});

neem({
  van: join(WORTEL, 'uitvoer', 'browserreizen', 'twaalf-reizen.json'),
  naar: '02-schermafdrukken/twaalf-reizen.json',
  wat: 'het verslag van de twaalf paginareizen, met de dekking per zoekintentie en familie',
  waarom_als_weg: 'draai eerst: node scripts/browsertest-twaalf.mjs',
});

/* ===================================================== 3 · de meetuitslagen */
neem({
  van: join(WORTEL, 'uitvoer', 'oplevering-ronde3-metingen'),
  naar: '03-metingen',
  wat: 'de ruwe meetuitslagen van deze ronde (suite, audit, hostregels, mutaties)',
  waarom_als_weg:
    'deze map wordt niet automatisch gevuld. Zet er de uitvoer in van de runs die in het '
    + 'eindrapport worden genoemd, zodat elke bewering na te lopen is.',
});

/* ============================================= 4 · de voorwaarden en besluiten */
neem({
  van: join(WORTEL, 'docs', 'RELEASE-VOORWAARDEN.md'),
  naar: '04-besluiten/RELEASE-VOORWAARDEN.md',
  wat: 'de releasevoorwaarden: alles wat NIET met code is op te lossen, met procedure en terugval',
  waarom_als_weg: 'dit bestand hoort in de repository te staan; zonder voorwaarden is er geen uitrolbesluit',
});

neem({
  van: join(WORTEL, 'data', 'seo', 'cta-nulmeting.json'),
  naar: '04-besluiten/cta-nulmeting.json',
  wat: 'de onveranderlijke historische CTA-stand, met per pagina de herkomst',
  waarom_als_weg: 'bouw hem met node scripts/seo/cta-nulmeting.mjs --boom <uitgepakte boom> --schrijf',
});

neem({
  van: join(WORTEL, 'data', 'seo', 'conversie-integratie.json'),
  naar: '04-besluiten/conversie-integratie.json',
  wat: 'de integratiematrix: per pagina aangesloten of uitgezonderd, met de reden',
  waarom_als_weg: 'draai node scripts/seo/integreer-conversie.mjs --json data/seo/conversie-integratie.json',
});

neem({
  van: join(WORTEL, 'data', 'seo', 'vlaggen.json'),
  naar: '04-besluiten/vlaggen.json',
  wat: 'het vlaggenregister met per rapportagetype de zeven poorten en de reden',
  waarom_als_weg: 'dit bestand hoort in de repository te staan',
});

/* ============================================== 5 · de requirementsmatrix */
neem({
  van: join(WORTEL, 'docs', 'REQUIREMENTS-RONDE3.md'),
  naar: '05-requirements/REQUIREMENTS-RONDE3.md',
  wat: 'de requirementsmatrix: per onderdeel van de opdracht de stand met het bewijs',
  waarom_als_weg:
    'deze matrix wordt met de hand onderhouden en hoort in docs/ te staan. Zonder matrix is '
    + 'niet na te gaan welke onderdelen zijn gedaan en welke niet.',
});

/* ====================================================== 6 · de reviews */
neem({
  van: join(WORTEL, 'uitvoer', 'reviews-ronde3'),
  naar: '06-reviews',
  wat: 'de onafhankelijke reviews van deze ronde',
  waarom_als_weg: 'de reviews zijn nog niet weggeschreven naar uitvoer/reviews-ronde3/',
});

/* ===================================== 7 · de gebiedsprofielen (de index) */
neem({
  van: join(WORTEL, 'data', 'gebiedsprofielen', 'index.json'),
  naar: '07-gebiedsprofielen/index.json',
  wat: 'de index van de vooraf berekende gebiedsprofielen, met dekking per gebied',
  waarom_als_weg: 'bouw profielen met node scripts/rapport/gebiedsprofielen/cli.mjs --alles',
});

/* ======================================================== het eindverslag */
const sha = gitUit(['rev-parse', 'HEAD']);
const branch = gitUit(['rev-parse', '--abbrev-ref', 'HEAD']);
const schoon = gitUit(['status', '--porcelain']) === '';
const commits = gitUit(['log', '--oneline', '-20'], '(geen git-log)');

/* De profielstand MEET dit script zelf, want een getal uit een eerder verslag
   kan achterlopen. */
let profielen = { totaal: 0, met_telling: 0 };
const profielmap = join(WORTEL, 'data', 'gebiedsprofielen', 'gemeente');
if (existsSync(profielmap)) {
  const bestanden = readdirSync(profielmap).filter((f) => f.endsWith('.json'));
  profielen.totaal = bestanden.length;
  for (const f of bestanden) {
    try {
      const p = JSON.parse(readFileSync(join(profielmap, f), 'utf8'));
      if ((p.velden?.panden_totaal?.waarde ?? null) != null) profielen.met_telling += 1;
    } catch { /* een onleesbaar profiel telt niet mee */ }
  }
}

const overzicht = [
  '# Oplevering Autonomous Round 3 — inhoudsopgave',
  '',
  'Dit pakket is samengesteld met `node scripts/oplevering-ronde3.mjs`. Elk',
  'onderdeel hieronder komt uit een meting of een bestand in de repository;',
  'wat er niet is, staat in `ONTBREEKT.md` met de reden.',
  '',
  '## De stand van de repository',
  '',
  `| | |`,
  `|---|---|`,
  `| commit | \`${sha}\` |`,
  `| branch | \`${branch}\` |`,
  `| werkboom | ${schoon ? 'schoon' : 'NIET schoon — er staan ongecommitte wijzigingen'} |`,
  `| gepusht | NEE |`,
  `| uitgerold | NEE |`,
  '',
  '## Gebiedsprofielen',
  '',
  `| | |`,
  `|---|---|`,
  `| profielen op schijf | ${profielen.totaal} |`,
  `| MET pandtelling | ${profielen.met_telling} |`,
  `| zonder pandtelling | ${profielen.totaal - profielen.met_telling} |`,
  '',
  'Een profiel zonder pandtelling heeft geen noemer en levert de engine niets;',
  'die valt dan terug op de telling per rapportage. Zie',
  '`scripts/rapport/gebiedsprofielen/cli.mjs` voor de verouderingsregel.',
  '',
  '## Wat er in dit pakket zit',
  '',
  '| map | wat |',
  '|---|---|',
  ...opgenomen.map((o) => `| \`${o.naar}\` | ${o.wat} |`),
  '',
  '## De laatste twintig commits',
  '',
  '```',
  commits,
  '```',
  '',
].join('\n');

const ontbreektMd = [
  '# Wat er NIET in dit pakket zit',
  '',
  ontbreekt.length
    ? 'Elke regel hieronder is een onderdeel dat het pakket hoort te bevatten en dat er niet is.\n'
      + 'De reden staat erbij, met het commando dat hem zou maken. Er is met opzet GEEN leeg\n'
      + 'bestand neergezet dat eruitziet als een uitkomst.'
    : 'Niets. Alle onderdelen zijn aanwezig.',
  '',
  ...(ontbreekt.length
    ? ['| onderdeel | verwacht pad | waarom het er niet is |', '|---|---|---|',
      ...ontbreekt.map((o) => `| ${o.wat} | \`${o.pad}\` | ${o.waarom} |`)]
    : []),
  '',
].join('\n');

if (!DROOG) {
  writeFileSync(join(UIT, 'INHOUD.md'), `${overzicht}\n`);
  writeFileSync(join(UIT, 'ONTBREEKT.md'), `${ontbreektMd}\n`);
  writeFileSync(join(UIT, 'oplevering.json'), `${JSON.stringify({
    _wat: 'Machineleesbare samenstelling van dit opleverpakket.',
    commit: sha, branch, werkboom_schoon: schoon, gepusht: false, uitgerold: false,
    gebiedsprofielen: profielen,
    opgenomen, ontbreekt,
  }, null, 1)}\n`);
}

console.log(`OPLEVERING  ${UIT}${DROOG ? '  — DROOG, er is niets geschreven' : ''}`);
console.log(`  commit      ${sha.slice(0, 12)} op ${branch}, werkboom ${schoon ? 'schoon' : 'NIET schoon'}`);
console.log(`  profielen   ${profielen.met_telling} van ${profielen.totaal} met pandtelling`);
console.log(`  opgenomen   ${opgenomen.length}`);
for (const o of opgenomen) {
  console.log(`    ${o.naar.padEnd(44)} ${o.soort}${o.bytes != null ? ` ${o.bytes} B` : ''}`);
}
console.log(`  ONTBREEKT   ${ontbreekt.length}`);
for (const o of ontbreekt) {
  console.log(`    ${String(o.wat).slice(0, 60)}`);
  console.log(`      pad: ${o.pad}`);
  console.log(`      ${String(o.waarom).slice(0, 110)}`);
}

if (ontbreekt.length) {
  console.log('');
  console.log('Er ontbreken onderdelen. Het pakket is te bouwen, maar ONTBREEKT.md hoort dan mee');
  console.log('en het eindoordeel kan geen PASS zijn.');
  process.exitCode = 1;
}
