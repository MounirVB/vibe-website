#!/usr/bin/env node
/* ============================================================================
   INVENTARIS — welke softwarecomponenten er zijn, afgeleid uit de code
   ----------------------------------------------------------------------------
   Gebruik:  node scripts/inventaris.mjs [--md] [--json <pad>]

   §72 van de opdracht vraagt een lange lijst van softwarecomponenten. Zo'n
   lijst met de hand bijhouden is een belofte die binnen een week breekt: er
   komt een map bij, niemand werkt de lijst bij, en dan staat er een document
   dat zegt dat iets bestaat wat er niet is — of erger, dat zwijgt over iets
   dat wél draait.

   Deze lijst wordt daarom AFGELEID. Per bestand:
     · het pad en het aantal regels;
     · de eerste zin van het kopcommentaar als omschrijving;
     · de geëxporteerde namen, want dat is wat een ander deel kan gebruiken;
     · of er een toetsbestand bij hoort, en hoeveel toetsen dat draagt.

   WAT HIER NIET IN STAAT, en waarom dat eerlijk is: wat een component WAARD
   is. Een bestand van 700 regels met vier toetsen kan belangrijker zijn dan
   een bestand van 2.000 met honderd. Deze lijst telt; zij oordeelt niet.
   ========================================================================== */
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, relative, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..');

const NIET = new Set(['node_modules', '.git', 'uitvoer', 'intelligence', '.github']);

/* De lagen zoals de architectuur ze onderscheidt. Een bestand dat in geen
   enkele laag past, komt onder 'overig' te staan — en dat is een signaal,
   geen restpost. */
const LAGEN = [
  ['scripts/rapport/adapters', 'Bronadapters — het netwerk, per bron'],
  ['scripts/rapport/kansen', 'Opportunity Intelligence — de acht assen'],
  ['scripts/rapport/gebieden', 'Geografische entiteiten'],
  ['scripts/rapport/financieel', 'Financiële rekenkern'],
  ['scripts/rapport/design', 'Opmaak en visualisatie'],
  ['scripts/rapport/test', 'Toetsen — rapportagemotor'],
  ['scripts/rapport', 'Rapportagemotor'],
  ['scripts/seo/pseo', 'Programmatic SEO'],
  ['scripts/seo', 'SEO en conversie'],
  ['scripts/authority', 'Authority — officiële publicaties'],
  ['scripts/sync', 'Actualisatie en afhankelijkheden'],
  ['scripts/qa', 'Kwaliteit, privacy en schaalbaarheid'],
  ['scripts', 'Gereedschap'],
  ['api', 'Publieke en interne API'],
  ['aanvraag', 'Aanvraagreis (frontend)'],
  ['data', 'Registers en datasets'],
];

function laagVan(pad) {
  for (const [prefix, naam] of LAGEN) {
    if (pad === prefix || pad.startsWith(`${prefix}/`)) return naam;
  }
  return 'overig';
}

/* De eerste ZIN van het kopcommentaar. Niet de eerste regel: die is bij dit
   project vrijwel altijd een streepjeslijn of een titel in kapitalen. */
function omschrijving(code) {
  const kop = /^\/\*[\s\S]*?\*\//.exec(code);
  if (!kop) {
    const regel = /^\/\/\s*(.+)$/m.exec(code);
    return regel ? regel[1].trim() : null;
  }
  const regels = kop[0]
    .split('\n')
    .map((r) => r.replace(/^\s*(\/\*+|\*+\/?|=+|-+)\s?/, '').trim())
    .filter((r) => r && !/^[=-]+$/.test(r));

  /* De titelregel is in dit project de eerste inhoudelijke regel en staat
     vaak in hoofdletters. Die nemen wij als naam; de zin erna als uitleg. */
  const titel = regels[0] || null;
  const rest = regels.slice(1).join(' ');
  const zin = /(.+?\.)(\s|$)/.exec(rest);
  return { titel, uitleg: zin ? zin[1] : (rest.slice(0, 160) || null) };
}

function exportnamen(code) {
  const uit = new Set();
  for (const m of code.matchAll(/\bexport\s+(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g)) uit.add(`${m[1]}()`);
  for (const m of code.matchAll(/\bexport\s+(?:const|let|class)\s+([A-Za-z_$][\w$]*)/g)) uit.add(m[1]);
  for (const m of code.matchAll(/\bexport\s*\{([^}]*)\}/g)) {
    for (const deel of m[1].split(',')) {
      const naam = deel.split(/\s+as\s+/).pop().trim();
      if (naam && !naam.startsWith('_')) uit.add(naam);
    }
  }
  return [...uit].sort();
}

function toetsen(code) {
  return (code.match(/\btest\s*\(/g) || []).length;
}

function loop(map) {
  const uit = [];
  for (const item of readdirSync(map, { withFileTypes: true })) {
    if (item.name.startsWith('.')) continue;
    const pad = join(map, item.name);
    if (item.isDirectory()) {
      if (NIET.has(item.name)) continue;
      uit.push(...loop(pad));
      continue;
    }
    if (!/\.(mjs|js)$/.test(item.name)) continue;
    const rel = relative(WORTEL, pad);
    if (rel.includes('node_modules')) continue;
    const code = readFileSync(pad, 'utf8');
    const o = omschrijving(code);
    uit.push({
      pad: rel,
      laag: laagVan(dirname(rel)),
      regels: code.split('\n').length,
      titel: typeof o === 'object' ? o?.titel : o,
      uitleg: typeof o === 'object' ? o?.uitleg : null,
      exports: exportnamen(code),
      toetsen: /\.test\.mjs$/.test(item.name) ? toetsen(code) : null,
      isToets: /\.test\.mjs$/.test(item.name),
    });
  }
  return uit;
}

const alles = loop(WORTEL).sort((a, b) => a.pad.localeCompare(b.pad));
const argv = process.argv.slice(2);

/* ------------------------------------------------------------- samenvatting */
const perLaag = new Map();
for (const c of alles) {
  if (!perLaag.has(c.laag)) perLaag.set(c.laag, { bestanden: 0, regels: 0, toetsen: 0, toetsbestanden: 0 });
  const v = perLaag.get(c.laag);
  v.bestanden += 1;
  v.regels += c.regels;
  if (c.isToets) { v.toetsbestanden += 1; v.toetsen += c.toetsen || 0; }
}

if (argv.includes('--md')) {
  console.log('# Softwarecomponenten\n');
  console.log(`Afgeleid uit de code op het moment van draaien: ${alles.length} bestanden, `
    + `${alles.reduce((s, c) => s + c.regels, 0).toLocaleString('nl-NL')} regels, `
    + `${alles.filter((c) => c.isToets).reduce((s, c) => s + (c.toetsen || 0), 0).toLocaleString('nl-NL')} toetsen.\n`);

  console.log('| Laag | Bestanden | Regels | Toetsbestanden | Toetsen |');
  console.log('|---|---:|---:|---:|---:|');
  for (const [laag, v] of [...perLaag.entries()].sort((a, b) => b[1].regels - a[1].regels)) {
    console.log(`| ${laag} | ${v.bestanden} | ${v.regels.toLocaleString('nl-NL')} | ${v.toetsbestanden} | ${v.toetsen} |`);
  }

  for (const [laag] of [...perLaag.entries()].sort((a, b) => b[1].regels - a[1].regels)) {
    console.log(`\n## ${laag}\n`);
    for (const c of alles.filter((x) => x.laag === laag && !x.isToets)) {
      console.log(`**\`${c.pad}\`** — ${c.regels} regels`);
      if (c.titel) console.log(`: ${c.titel}`);
      if (c.uitleg) console.log(`  ${c.uitleg}`);
      if (c.exports.length) {
        const e = c.exports.slice(0, 10).join(', ');
        console.log(`  *exporteert:* ${e}${c.exports.length > 10 ? ` … (+${c.exports.length - 10})` : ''}`);
      }
      console.log('');
    }
  }
} else {
  console.log(`INVENTARIS — ${alles.length} bestanden, `
    + `${alles.reduce((s, c) => s + c.regels, 0).toLocaleString('nl-NL')} regels\n`);
  for (const [laag, v] of [...perLaag.entries()].sort((a, b) => b[1].regels - a[1].regels)) {
    console.log(`  ${String(v.bestanden).padStart(3)} bestanden  ${String(v.regels).padStart(6)} regels  `
      + `${String(v.toetsen).padStart(4)} toetsen   ${laag}`);
  }
}

const i = argv.indexOf('--json');
if (i !== -1 && argv[i + 1]) {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(argv[i + 1], JSON.stringify({ componenten: alles, perLaag: Object.fromEntries(perLaag) }, null, 1));
  console.log(`\nuitslag: ${argv[i + 1]}`);
}
