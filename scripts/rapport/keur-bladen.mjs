#!/usr/bin/env node
/* ============================================================================
   KEUR-BLADEN — de bladkeuring over een map vol rapportages
   ----------------------------------------------------------------------------
   Gebruik:
     node scripts/rapport/keur-bladen.mjs <map> [--json <pad>] [--stil]

   Keurt elke *.pdf in de map, kernrapport én bijlage, en vat samen per
   bevindingssoort. De uitgangsstatus is 1 zodra er één FOUT staat: dit is een
   poort en geen rapportje.

   WAAROM HIJ APART STAAT VAN `bladkeuring.mjs`. Die laag meet en oordeelt;
   deze laag loopt een map af en schrijft. Dat scheelt een afhankelijkheid op
   het bestandssysteem in de meetlaag, en daardoor is de meting te toetsen
   zonder dat er een PDF hoeft te bestaan.
   ========================================================================== */
import { readdirSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';

import { keurAlles, ERNST } from './bladkeuring.mjs';

const argv = process.argv.slice(2);
const vlag = (n, d = null) => {
  const i = argv.indexOf(`--${n}`);
  return i === -1 ? d : (argv[i + 1]?.startsWith('--') ? true : argv[i + 1] ?? true);
};
const heeft = (n) => argv.includes(`--${n}`);

const mapRuw = argv.find((a) => !a.startsWith('--')
  && argv[argv.indexOf(a) - 1] !== '--json');

if (!mapRuw) {
  console.error('Gebruik: node scripts/rapport/keur-bladen.mjs <map> [--json <pad>] [--stil]');
  process.exit(2);
}
const map = resolve(mapRuw);
if (!existsSync(map) || !statSync(map).isDirectory()) {
  console.error(`'${map}' is geen map.`);
  process.exit(2);
}

const paden = readdirSync(map)
  .filter((n) => n.endsWith('.pdf'))
  .sort()
  .map((n) => join(map, n));

if (!paden.length) {
  console.error(`Geen PDF's in ${map}.`);
  process.exit(2);
}

const uit = keurAlles(paden);
const stil = heeft('stil');

/* ----------------------------------------------------------------- uitvoer */
if (!stil) {
  console.log('');
  console.log(`BLADKEURING — ${uit.bestanden} documenten, ${uit.bladen} bladen`);
  console.log('');

  for (const r of uit.perBestand) {
    const f = r.bevindingen.filter((b) => b.ernst === ERNST.FOUT).length;
    const l = r.bevindingen.filter((b) => b.ernst === ERNST.LET_OP).length;
    const merk = f ? '✗' : l ? '·' : '✓';
    console.log(
      `  ${merk} ${basename(r.bestand).padEnd(34)} ${String(r.bladen).padStart(3)} bladen`
      + `${f ? `  ${f} FOUT` : ''}${l ? `  ${l} na te kijken` : ''}`,
    );
  }

  if (uit.fouten.length) {
    console.log('');
    console.log('FOUTEN — deze documenten zijn zo niet uitleverbaar');
    for (const b of uit.fouten) {
      console.log(`  ${b.bestand} blad ${b.blad} · ${b.sleutel}`);
      console.log(`      ${b.wat}`);
      if (b.regel) console.log(`      regel: ${b.regel}`);
    }
  }

  if (uit.letOp.length) {
    console.log('');
    console.log('NA TE KIJKEN — kan kloppen, maar een mens moet er even naar');
    /* Gegroepeerd per soort: dertig keer dezelfde soort bevinding leest
       niemand regel voor regel, en de soort is wat je wilt weten. */
    const per = new Map();
    for (const b of uit.letOp) {
      if (!per.has(b.sleutel)) per.set(b.sleutel, []);
      per.get(b.sleutel).push(b);
    }
    for (const [sleutel, lijst] of [...per.entries()].sort((a, b) => b[1].length - a[1].length)) {
      console.log(`  ${sleutel} — ${lijst.length}×`);
      for (const b of lijst.slice(0, 4)) {
        console.log(`      ${b.bestand} blad ${b.blad}: ${(b.regel || b.wat).slice(0, 96)}`);
      }
      if (lijst.length > 4) console.log(`      … en nog ${lijst.length - 4}`);
    }
  }

  console.log('');
  console.log(`EINDOORDEEL = ${uit.fouten.length ? 'FAIL' : 'PASS'}`
    + `  (${uit.fouten.length} fouten, ${uit.letOp.length} na te kijken)`);
}

const jsonPad = vlag('json');
if (typeof jsonPad === 'string') {
  writeFileSync(resolve(jsonPad), JSON.stringify(uit, null, 2));
  if (!stil) console.log(`uitslag: ${resolve(jsonPad)}`);
}

process.exit(uit.fouten.length ? 1 : 0);
