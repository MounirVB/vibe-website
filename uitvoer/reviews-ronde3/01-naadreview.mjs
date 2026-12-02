/* Review 1 — welke modules worden door NIEMAND buiten hun eigen map geimporteerd. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';

const WORTEL = '/Users/mounirvanbinsbergen/projects/vibe-wt-fase0';
const NIET = new Set(['node_modules', '.git', 'uitvoer', 'intelligence', '.sync']);

function bestanden(map, uit = []) {
  for (const i of readdirSync(map, { withFileTypes: true })) {
    if (i.name.startsWith('.') && i.name !== '.github') continue;
    const p = join(map, i.name);
    if (i.isDirectory()) { if (!NIET.has(i.name)) bestanden(p, uit); }
    else if (/\.(mjs|js)$/.test(i.name)) uit.push(p);
  }
  return uit;
}

const alle = bestanden(join(WORTEL, 'scripts')).concat(bestanden(join(WORTEL, 'api')));
const bron = new Map(alle.map((p) => [p, readFileSync(p, 'utf8')]));

/* Elke import-regel, opgelost tot een absoluut pad. */
const geimporteerdDoor = new Map();
for (const [p, s] of bron) {
  for (const m of s.matchAll(/from\s+'([^']+)'/g)) {
    const spec = m[1];
    if (!spec.startsWith('.')) continue;
    const doel = join(dirname(p), spec);
    if (!geimporteerdDoor.has(doel)) geimporteerdDoor.set(doel, new Set());
    geimporteerdDoor.get(doel).add(p);
  }
}

const zonder = [];
for (const p of alle) {
  if (/\/test\//.test(p) || /\.test\.mjs$/.test(p)) continue;
  const rel = relative(WORTEL, p);
  const importeurs = [...(geimporteerdDoor.get(p) || [])]
    .filter((q) => !/\/test\//.test(q) && !/\.test\.mjs$/.test(q));
  /* Een CLI met een ALS_SCRIPT-wacht of een shebang is een ingang en hoort
     geen importeurs te hebben. */
  const s = bron.get(p);
  const isIngang = /^#!/.test(s) || /import\.meta\.url === `file:\/\//.test(s) || /ALS_SCRIPT/.test(s);
  if (!importeurs.length && !isIngang) zonder.push(rel);
}

console.log('MODULES ZONDER ENKELE IMPORTEUR BUITEN DE TOETSEN');
console.log('(een CLI met een eigen ingang is uitgesloten)');
console.log('');
for (const r of zonder.sort()) console.log('  ', r);
console.log('');
console.log(`${zonder.length} van de ${alle.filter((p)=>!/\/test\//.test(p)).length} modules`);
