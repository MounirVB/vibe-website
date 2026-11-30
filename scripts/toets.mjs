#!/usr/bin/env node
/* ============================================================================
   TOETS — draait ALLE toetsen, en vindt ze zelf
   ----------------------------------------------------------------------------
   Gebruik:  node scripts/toets.mjs [--serieel] [--lijst]

   WAAROM DIT BESTAAT. Er was geen enkel commando dat de hele suite draaide.
   `package.json` kende alleen `test:seo`, en de rest werd met de hand
   bijeengeglobd in de opdracht van het moment. Gemeten gevolg: een nieuwe laag
   leverde 114 groene toetsen op die in GEEN ENKELE poort meeliepen, en
   niemand merkte dat — want het getal in het eindrapport klopte, alleen niet
   met wat er werkelijk werd gedraaid.

   WAAROM GEEN KALE `node --test`. Die ontdekt ook de TypeScript-toetsen onder `intelligence/test`,
   een subsysteem met TypeScript-toetsen die onder plain node niet draaien;
   gemeten: zes bestanden die meteen rood worden. Dus wel ontdekken, maar
   binnen een afgebakende set.

   WAAROM GEEN VASTE LIJST IN package.json. Precies de fout hierboven: een
   lijst veroudert zodra iemand een map toevoegt, en dan verdwijnen toetsen
   stil uit de poort. Dit script zoekt elk `.test.mjs` dat niet is
   uitgesloten, en meldt hoeveel bestanden het vond — zodat een onverwachte
   daling opvalt.
   ========================================================================== */
import { readdirSync, statSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..');

/* Mappen die geen Node-toetsen dragen of die er niet bij horen.
   `intelligence` draagt TypeScript-toetsen met een eigen runner; `uitvoer`
   is gegenereerd materiaal. */
const NIET = new Set([
  'node_modules', '.git', 'uitvoer', 'intelligence', 'vibe', 'aanvraag', 'beheer',
]);

function toetsbestanden(map) {
  const uit = [];
  for (const item of readdirSync(map, { withFileTypes: true })) {
    if (item.name.startsWith('.')) continue;
    const pad = join(map, item.name);
    if (item.isDirectory()) {
      if (NIET.has(item.name)) continue;
      uit.push(...toetsbestanden(pad));
    } else if (item.name.endsWith('.test.mjs')) {
      uit.push(pad);
    }
  }
  return uit;
}

const argv = process.argv.slice(2);
const bestanden = toetsbestanden(WORTEL).sort();

if (!bestanden.length) {
  console.error('Geen toetsbestanden gevonden. Dat kan niet kloppen.');
  process.exit(2);
}

if (argv.includes('--lijst')) {
  for (const b of bestanden) console.log(relative(WORTEL, b));
  console.log(`\n${bestanden.length} toetsbestanden`);
  process.exit(0);
}

/* Per map tellen, zodat een weggevallen laag meteen zichtbaar is en niet
   wegvalt in één totaal. */
const perMap = new Map();
for (const b of bestanden) {
  const m = relative(WORTEL, dirname(b));
  perMap.set(m, (perMap.get(m) || 0) + 1);
}
console.log(`TOETSEN — ${bestanden.length} bestanden in ${perMap.size} mappen`);
for (const [m, n] of [...perMap.entries()].sort()) {
  console.log(`  ${String(n).padStart(3)}  ${m}`);
}
console.log('');

const vlaggen = ['--test'];
/* `--test-concurrency=1` als ontsnapping: toetsen die een poort binden of een
   gedeelde map gebruiken, kunnen elkaar parallel in de weg zitten. Dat is op
   zichzelf een defect in zo'n toets — zie api/test/api.test.mjs, dat daarom
   een vrije poort opvraagt — maar het moet wel te omzeilen zijn om het te
   kunnen vaststellen. */
if (argv.includes('--serieel')) vlaggen.push('--test-concurrency=1');

const r = spawnSync(process.execPath, [...vlaggen, ...bestanden], {
  cwd: WORTEL, stdio: 'inherit',
});
process.exit(r.status === null ? 1 : r.status);
