// De §7-meting: de eenentwintig requirements die twee status-velden droegen,
// opnieuw gemeten — en NIET uit hun bewijsveld.
//
// Waarom niet uit het bewijsveld: dat veld is proza dat ik zelf heb getypt. Een
// requirement dat zijn eigen bewijs levert, meet zichzelf; §24 sluit dat uit.
// Twintig van de eenentwintig dubbele statussen stonden gunstiger op de tweede
// sleutel, en in een objectliteral wint die tweede. Dat is precies de reden om
// hier naar iets te kijken dat niet in het register staat.
//
// Wat deze meting wel doet: zij controleert of de toets die een requirement
// noemt de implementatie die datzelfde requirement noemt werkelijk AANRAAKT.
// Drie van de eenentwintig bleken naar `matrix.test.mjs` te wijzen — de toets
// die de STRUCTUUR van het register meet en hen nergens noemt. Die drie hebben
// nu een eigen meting; deze module vangt de volgende van dat soort.
//
// De koppeling wordt op vier manieren erkend, en geen van alle op proza:
//
//   1. `import`      de toets importeert de module, direct of via een keten
//   2. `tekenreeks`  de keten noemt het implementatiepad als tekenreeks —
//                    nodig voor .md- en .json-implementaties, die je niet importeert
//   3. `map`         de implementatie IS een map, en de keten raakt een bestand eronder
//   4. `basisnaam`   de toets start de implementatie als kindproces en noemt
//                    daarbij alleen de basisnaam (`draai('releasebranch.mjs')`)
//
// Manieren 2 en 4 lezen ALLEEN code: commentaar gaat er eerst uit met
// `zonderCommentaar()`. Een regel `// zie scripts/sync/kostenmodel.mjs` is geen
// koppeling, en een toets die haar eigen onderwerp in een comment noemt zou
// anders groen worden zonder één regel uit te voeren. Dat is deze sessie elf
// keer de oorzaak geweest van een poort die niets ving.
//
// Manier 4 is de zwakste en draagt daarom een eigen grens: de basisnaam moet in
// de hele repository ÉÉN bestand aanwijzen. Bij twee `index.mjs` bewijst de
// tekenreeks `'index.mjs'` niet welke van de twee bedoeld is, en dan is het geen
// meting maar een gok. Die grens is geteld, niet geschat — zie `uniekeBasisnamen`.
// De wijze staat in de uitslag, zodat een koppeling via manier 4 zichtbaar
// zwakker bewijs is dan een import.

import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, resolve, relative, basename, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zonderCommentaar, codebestanden } from '../../scripts/qa/statisch.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '../..');

/** De eenentwintig, uit het register — niet opnieuw hier opgeschreven. */
export function dubbeleStatusIds() {
  const pad = resolve(HIER, 'gaten/eenentwintig.json');
  return JSON.parse(readFileSync(pad, 'utf8'));
}

function lijst(waarde) {
  if (!waarde) return [];
  return String(waarde)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * De importketen van een toetsbestand, als verzameling absolute paden.
 *
 * Alleen relatieve imports worden gevolgd: een `node:fs` of een pakket uit
 * node_modules kan geen implementatie van dit register zijn, en meegaan zou de
 * keten laten exploderen. De diepte is begrensd omdat een cyclus anders blijft
 * rondlopen; `gezien` doet dat werk al, de grens is de tweede gordel.
 */
export function importketen(start, { maxDiepte = 24 } = {}) {
  const gezien = new Set();
  const rij = [[resolve(start), 0]];
  while (rij.length) {
    const [pad, diepte] = rij.shift();
    if (gezien.has(pad) || diepte > maxDiepte || !existsSync(pad)) continue;
    gezien.add(pad);
    let bron;
    try {
      bron = readFileSync(pad, 'utf8');
    } catch {
      continue;
    }
    const code = zonderCommentaar(bron);
    const patronen = [
      /\bfrom\s+['"](\.[^'"]+)['"]/g,
      /\bimport\s*\(\s*['"](\.[^'"]+)['"]\s*\)/g,
      /\brequire\s*\(\s*['"](\.[^'"]+)['"]\s*\)/g,
    ];
    for (const p of patronen) {
      for (const m of code.matchAll(p)) {
        rij.push([resolve(dirname(pad), m[1]), diepte + 1]);
      }
    }
  }
  return gezien;
}

/**
 * Bestanden die het register ZELF zijn, en daarom geen bewijs over het register
 * kunnen leveren.
 *
 * Dit is de reparatie op de eerste uitslag van deze module, en zij was fout op
 * de bekende manier. `requirements.mjs` bevat ÁLLE implementatiepaden als
 * gegeven. Een toets die het register importeert — en dat doen de meeste
 * registertoetsen — kreeg daardoor via manier 2 een treffer op elk willekeurig
 * pad uit het register. `matrix.test.mjs` "raakte" zo `kostenmodel.mjs`, een
 * module waar zij niets mee doet. Dat is §24 in het meetinstrument zelf: het
 * register keurde zijn eigen verwijzingen goed.
 *
 * De importroute blijft wel over deze bestanden lopen: dat het register wordt
 * geïmporteerd is een echt feit, en voor requirements waarvan het register of
 * een document ZELF de implementatie is, is dat de juiste koppeling.
 */
export const REGISTERBESTANDEN = [
  resolve(HIER, 'requirements.mjs'),
  resolve(HIER, 'gaten/register.json'),
  resolve(HIER, 'gaten/clusters.json'),
];

/**
 * Alle tekenreeksen uit de code van een keten, samengevoegd.
 *
 * Dit is wat de manieren 2 en 4 afzoeken. Het is bewust de code ZONDER
 * commentaar: een pad in een comment is een verwijzing, geen koppeling. En het
 * is bewust zonder de registerbestanden: een pad dat in het register staat
 * omdat het register erover gaat, zegt niets over wat de toets uitvoert.
 */
export function tekenreeksenVanKeten(keten, { zonderRegister = true } = {}) {
  const stukken = [];
  const uitsluiten = zonderRegister ? new Set(REGISTERBESTANDEN) : new Set();
  for (const pad of keten) {
    if (uitsluiten.has(pad)) continue;
    try {
      stukken.push(zonderCommentaar(readFileSync(pad, 'utf8')));
    } catch {
      /* onleesbaar bestand telt niet mee; het ontbreken blijkt al uit de keten */
    }
  }
  return stukken.join('\n');
}

let _basisnaamTelling = null;

/**
 * Hoe vaak elke basisnaam in de repository voorkomt.
 *
 * Dit is de grens onder manier 4. Eén keer geteld en onthouden, omdat de
 * eenentwintig requirements anders eenentwintig keer dezelfde boom aflopen.
 */
export function uniekeBasisnamen() {
  if (_basisnaamTelling) return _basisnaamTelling;
  const telling = new Map();
  for (const pad of codebestanden(WORTEL)) {
    const n = basename(pad);
    telling.set(n, (telling.get(n) || 0) + 1);
  }
  _basisnaamTelling = telling;
  return telling;
}

/** Komt `naam` als tekenreeks in de code voor, tussen aanhalingstekens? */
function alsTekenreeks(code, naam) {
  const ontsnapt = naam.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`['"\`]${ontsnapt}['"\`]`).test(code);
}

/**
 * Raakt de keten van één toets de implementatie `impl`?
 *
 * Geeft de wijze terug, of null. De volgorde is die van sterkte: een import is
 * beter bewijs dan een map-treffer, en die weer beter dan een basisnaam.
 */
export function raaktImplementatie({ keten, code, impl }) {
  const abs = resolve(WORTEL, impl);
  if (keten.has(abs)) return 'import';

  // Manier 3 — een map als implementatie. De keten bevat dan geen pad dat
  // gelijk is aan de map, maar wel bestanden eronder. De `sep` erachter houdt
  // `producten/` los van een buur die `producten-extra/` heet.
  let isMap = false;
  try {
    isMap = statSync(abs).isDirectory();
  } catch {
    isMap = impl.endsWith('/');
  }
  if (isMap) {
    const prefix = abs.endsWith(sep) ? abs : abs + sep;
    for (const p of keten) if (p.startsWith(prefix)) return 'map';
  }

  const vanafWortel = relative(WORTEL, abs).split('\\').join('/');
  const staart = vanafWortel.split('/').filter(Boolean).slice(-2).join('/');
  if (code.includes(vanafWortel) || (staart && code.includes(staart))) return 'tekenreeks';

  // Manier 4 — alleen als de basisnaam in de hele repository één bestand is.
  const naam = basename(vanafWortel);
  if (naam && uniekeBasisnamen().get(naam) === 1 && alsTekenreeks(code, naam)) {
    return 'basisnaam';
  }
  return null;
}

/**
 * Meet één requirement.
 *
 * De uitslag is drietallig per toets: gekoppeld, decoratief, of ontbrekend.
 * `null` bestaat hier niet — een toetspad is er of is er niet, en of hij de
 * implementatie raakt is met de keten in de hand geen open vraag meer.
 */
export function meetRequirement(req) {
  const toetsen = lijst(req.test);
  const implementaties = lijst(req.implementatie);
  const uitslag = {
    id: req.id,
    status_in_register: req.status ?? null,
    toetsen: [],
    implementaties,
    ontbrekende_toetsen: [],
    gekoppeld: null,
    koppelwijze: null,
    reden: null,
  };

  if (!toetsen.length) {
    uitslag.gekoppeld = false;
    uitslag.reden = 'het requirement noemt geen toets';
    return uitslag;
  }
  if (!implementaties.length) {
    uitslag.gekoppeld = null;
    uitslag.reden = 'het requirement noemt geen implementatie; dan is er niets om aan te koppelen';
    return uitslag;
  }

  for (const toets of toetsen) {
    const abs = resolve(WORTEL, toets);
    if (!existsSync(abs)) {
      uitslag.ontbrekende_toetsen.push(toets);
      uitslag.toetsen.push({ pad: toets, bestaat: false, raakt: [], wijze: null });
      continue;
    }
    const keten = importketen(abs);
    const code = tekenreeksenVanKeten(keten);
    const raakt = [];
    const wijzen = [];
    for (const impl of implementaties) {
      const wijze = raaktImplementatie({ keten, code, impl });
      if (wijze) {
        raakt.push(impl);
        wijzen.push(wijze);
      }
    }
    uitslag.toetsen.push({
      pad: toets,
      bestaat: true,
      raakt,
      wijze: [...new Set(wijzen)].sort().join('+') || null,
    });
  }

  const geraakt = new Set(uitslag.toetsen.flatMap((t) => t.raakt));
  uitslag.gekoppeld = geraakt.size > 0;
  uitslag.koppelwijze = [...new Set(uitslag.toetsen.map((t) => t.wijze).filter(Boolean))].join('+') || null;
  if (uitslag.ontbrekende_toetsen.length) {
    uitslag.reden = `toetspad bestaat niet: ${uitslag.ontbrekende_toetsen.join(', ')}`;
  } else if (!uitslag.gekoppeld) {
    uitslag.reden =
      'geen enkele genoemde toets raakt een genoemde implementatie — '
      + 'de verwijzing is decoratief';
  } else {
    uitslag.reden = `${geraakt.size} van ${implementaties.length} implementaties geraakt`;
  }
  return uitslag;
}

/** Meet de eenentwintig, of een meegegeven lijst requirements. */
export function meet(requirements, ids = null) {
  const doel = ids ?? dubbeleStatusIds();
  const gekozen = requirements.filter((r) => doel.includes(r.id));
  const uitslagen = gekozen.map(meetRequirement);
  const ontbrekend = doel.filter((id) => !gekozen.some((r) => r.id === id));
  return {
    gevraagd: doel.length,
    gemeten: uitslagen.length,
    niet_in_register: ontbrekend,
    gekoppeld: uitslagen.filter((u) => u.gekoppeld === true).length,
    decoratief: uitslagen.filter((u) => u.gekoppeld === false).length,
    onbepaald: uitslagen.filter((u) => u.gekoppeld === null).length,
    uitslagen,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { REQUIREMENTS } = await import('./requirements.mjs');
  const r = meet(REQUIREMENTS);
  console.log(`§7 · ${r.gemeten} van ${r.gevraagd} requirements gemeten`);
  console.log(`  gekoppeld  ${r.gekoppeld}`);
  console.log(`  decoratief ${r.decoratief}`);
  console.log(`  onbepaald  ${r.onbepaald}`);
  if (r.niet_in_register.length) console.log(`  NIET IN REGISTER: ${r.niet_in_register.join(', ')}`);
  console.log();
  for (const u of r.uitslagen) {
    const merk = u.gekoppeld === true ? 'OK  ' : u.gekoppeld === false ? 'FOUT' : '?   ';
    console.log(`${merk} ${u.id.padEnd(9)} ${String(u.status_in_register).padEnd(20)} ${u.reden}`);
  }

  /* Deze meting staat in `oplevering.mjs` op `blokkeert: true`. Zonder exitcode
     zou zij haar bevindingen netjes afdrukken en de oplevering gewoon doorlaten
     — een poort met een meethaak die niets doet, en dat is deze sessie een
     eigen categorie bevinding geweest.

     Een `onbepaald` (geen implementatie genoemd) blokkeert NIET: dat is een
     drietallige NIET GEMETEN, geen defect. Het aantal staat wel in de uitvoer,
     zodat het niet wegvalt. */
  const fout = r.decoratief + r.niet_in_register.length;
  if (fout > 0) {
    console.log(`\nGEEN DOORGANG: ${r.decoratief} decoratieve verwijzingen, `
      + `${r.niet_in_register.length} requirements niet in het register`);
    process.exitCode = 1;
  }
}
