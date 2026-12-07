/* ============================================================================
   VIBE ENERGY — DE COMMERCIËLE NULMETING OVER DE BESTAANDE PAGINA'S
   ----------------------------------------------------------------------------
   §22 van de opdracht vraagt BESTAANDE pagina's met commerciële zoekintentie
   inhoudelijk te verbeteren, en verbiedt in dezelfde paragraaf een algemene
   herschrijving om er woorden bij te krijgen. Zonder meting is dat verbod niet
   te eerbiedigen: wie niet weet wat een pagina mist, kan alleen tekst
   toevoegen en hopen.

   Dit script meet. Het schrijft nooit een pagina.

   Draaien:
     node scripts/seo/commercieel.mjs                 de uitslag op de terminal
     node scripts/seo/commercieel.mjs --schrijf       plus data/seo/commerciele-intentie.json
     node scripts/seo/commercieel.mjs --mist <naam>   alle pagina's die dit element missen
     node scripts/seo/commercieel.mjs --stil          alleen de slotregels

   Exitcode 1 zodra er een ONGEDEKTE BELOFTE staat: een knop die een product
   bij naam belooft dat in geen register bestaat. Poort 19 in
   scripts/seo/audit.mjs toetst datzelfde en blokkeert de release.

   WAT DIT SCRIPT NIET DOET, en dat is met opzet:

   - Het noemt geen zoekvolume en geen positie. Er is geen Search
     Console-verbinding in deze repository (eis INT-05, extern geblokkeerd), en
     een verzonnen volume is erger dan geen volume.
   - Het bedenkt geen rangorde van zoekwoorden. De intentie van een pagina komt
     uit data/seo/nationaal-doel.json en is door de classificatie al afgeleid.
   - Het beoordeelt geen regiopagina op haar plaatsnaam. Die as is in dit
     project gemeten weerlegd; de vraag is of een pagina een KOPER bedient.
   ============================================================================ */
import { writeFileSync } from 'node:fs';

import { ELEMENTEN, UITVOERPAD, meetAlles, maakSamenvatting } from './lib/commerciele-intentie.mjs';

const argv = process.argv.slice(2);
const SCHRIJF = argv.includes('--schrijf');
const STIL = argv.includes('--stil');
const MIST = (() => { const i = argv.indexOf('--mist'); return i === -1 ? null : argv[i + 1]; })();

if (MIST && !ELEMENTEN[MIST]) {
  console.error(`onbekend element '${MIST}'. Keuze: ${Object.keys(ELEMENTEN).join(', ')}`);
  process.exit(2);
}

const { paginas } = meetAlles();
const samenvatting = maakSamenvatting(paginas);
const gemeten = paginas.filter((p) => p.gemeten);

if (!STIL) {
  console.log('');
  console.log('VIBE ENERGY — COMMERCIËLE ZOEKINTENTIE PER BESTAANDE PAGINA');
  console.log('='.repeat(96));
  console.log(
    `${samenvatting.aantal_paginas} geclassificeerde pagina's · `
    + `${samenvatting.commercieel} met commerciële zoekintentie · `
    + `${samenvatting.niet_commercieel} zonder`
  );
  console.log('');
  console.log('WAAROM EEN PAGINA BUITEN DE METING VALT');
  for (const [reden, n] of Object.entries(samenvatting.niet_commercieel_redenen).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${String(n).padStart(4)}  ${reden}`);
  }

  console.log('');
  console.log('DE ELF ELEMENTEN VAN §22, GEMETEN OVER DE COMMERCIËLE PAGINA\'S');
  console.log('-'.repeat(96));
  console.log(`${'element'.padEnd(22)} ${'draagt'.padStart(7)} ${'mist'.padStart(7)}   vorm`);
  for (const [naam, def] of Object.entries(ELEMENTEN)) {
    const r = samenvatting.per_element[naam];
    console.log(`${naam.padEnd(22)} ${String(r.draagt).padStart(7)} ${String(r.mist).padStart(7)}   ${def.vorm.slice(0, 58)}`);
  }

  console.log('');
  console.log('PER PAGINASOORT');
  for (const [s, r] of Object.entries(samenvatting.per_soort)) {
    console.log(`  ${s.padEnd(12)} ${String(r.aantal).padStart(4)} pagina's · gemiddeld ${r.gemiddeld_aantal_elementen} van 11 elementen`);
  }

  /* De rangorde waar de selectie uit komt. Niet alle pagina's: de nationale,
     want de geografische as is gemeten weerlegd en 350 regiopagina's dragen
     allemaal exact hetzelfde profiel. */
  const nat = gemeten.filter((p) => p.soort !== 'regio').sort((a, b) => a.aantal_aan - b.aantal_aan || a.url.localeCompare(b.url));
  console.log('');
  console.log(`DE NATIONALE COMMERCIËLE PAGINA'S, OPLOPEND NAAR AANTAL ELEMENTEN (${nat.length})`);
  console.log('-'.repeat(96));
  for (const p of nat) {
    console.log(`  ${String(p.aantal_aan).padStart(2)}/11  ${p.url.padEnd(44)} mist: ${p.mist.join(', ')}`);
  }

  if (MIST) {
    console.log('');
    console.log(`PAGINA'S DIE '${MIST}' MISSEN`);
    for (const p of gemeten.filter((x) => !x.elementen[MIST].aan)) {
      console.log(`  ${p.url.padEnd(48)} ${p.elementen[MIST].meting}`);
    }
  }
}

console.log('');
console.log('ONGEDEKTE BELOFTEN — een knop die een product noemt dat in geen register bestaat');
console.log('-'.repeat(96));
const ongedekt = gemeten.flatMap((p) => p.ongedekte_beloften);
if (!ongedekt.length) {
  console.log('  geen');
} else {
  for (const b of ongedekt) console.log(`  ${b.url.padEnd(40)} "${b.knop}" -> ${b.href}`);
}
console.log('');
console.log(
  `LANDINGSPAGINA DEGRADEERT DE BELOFTE: ${samenvatting.landing_degradeert} knop(pen) `
  + '— bekend en niet blokkerend, zie _openstaand.landingspagina_degradeert_de_belofte in data/seo/vlaggen.json'
);

if (SCHRIJF) {
  const uit = {
    _toelichting:
      'Per bestaande pagina: draagt zij de elf elementen die §22 van de opdracht noemt, en belooft haar '
      + 'conversieknop een product dat werkelijk bestaat. UITVOER van scripts/seo/commercieel.mjs — niet met de '
      + 'hand bijwerken. De elementenlijst komt uit §22 en de VORM van elk element uit een regel die deze '
      + 'repository al had; zie ELEMENTEN in scripts/seo/lib/commerciele-intentie.mjs voor de grond per element.',
    _gegenereerd_door: 'scripts/seo/commercieel.mjs',
    _geen_zoekvolume:
      'Dit bestand noemt geen zoekvolume, geen positie en geen klik. Er is geen Search Console-verbinding in '
      + 'deze repository (eis INT-05, extern geblokkeerd). Elke prioritering hieronder rust op wat een pagina '
      + 'DRAAGT en niet op wat zij zou ontvangen.',
    _afbakening:
      'Een pagina is commercieel wanneer de classificatie haar een rapportagetype heeft kunnen toekennen, zij '
      + 'indexeerbaar is en geen doorverwijsstub. Geen plaatsnaamtoets: de geografische as is in dit project '
      + 'gemeten weerlegd.',
    _elementen: ELEMENTEN,
    samenvatting,
    paginas,
  };
  writeFileSync(UITVOERPAD, `${JSON.stringify(uit, null, 2)}\n`);
  console.log('');
  console.log(`geschreven: ${UITVOERPAD.replace(/.*\/vibe[^/]*\//, '')}`);
}

process.exit(ongedekt.length ? 1 : 0);
