#!/usr/bin/env node
/* ============================================================================
   DE BOUWPOORT VAN DE API-DIENST — §13
   ----------------------------------------------------------------------------
   Gebruik:  node scripts/release/apibouwpoort.mjs [--stil]

   WAAROM DIT BESTAAT, EN WAT ER WERKELIJK AAN DE HAND WAS.

   De API-dienst heeft een eis aan de VORM VAN DE BOOM die in geen enkel
   bestand van deze repository stond en door geen enkele poort werd getoetst.
   Gemeten op 3 december 2026, in een wegwerpboom met uitsluitend `api/**`:

       Error [ERR_MODULE_NOT_FOUND]: Cannot find module
         <boom>/scripts/witte-lijst.mjs
         imported from <boom>/api/server.js

   De regel `[brochure-api] listening on :…` kwam niet; de val zit VOOR
   `listen()`. In een boom met `api/`, `scripts/` en `data/` als BROERS boot
   dezelfde code wel, en dat is onafhankelijk van de werkdirectory gemeten.

   DE OORZAAK IS GEEN DOCUMENTATIEGAT MAAR EEN AFLEIDING IN DE CODE. De
   modules in de sluiting leiden hun wortel af uit hun EIGEN bestandslocatie:

       const HIER = dirname(fileURLToPath(import.meta.url));
       export const WORTEL = join(HIER, '..', '..');

   Daarmee is de harde eis niet "start vanuit de wortel" maar "lever api/,
   scripts/ en data/ als broers in één boom". Met `api/` als bouwroot wijst
   die wortel buiten het uitgeleverde materiaal.

   ----------------------------------------------------------------------------
   WAT DEZE POORT DOET, EN WAT HIJ MET OPZET NIET DOET

   Hij leest het contract in `docs/strategisch-dossier/api-bouwcontract.md` als
   DATA — nooit als beschrijving — en legt het daarna op de CODE:

     · de modulesluiting wordt uit `api/server.js` zelf afgeleid, transitief,
       op commentaarvrije bron;
     · de wortelrelatieve datapaden worden uit die sluiting afgeleid;
     · elk afgeleid pad moet door de insluitlijst worden gedekt, en elke regel
       in die lijst moet minstens één afgeleid pad dekken.

   Dat tweede is de helft die mensen vergeten. Een lijst die ALLES insluit is
   geen contract: hij dekt elke nieuwe import en valt dus nooit op. Een regel
   die niets dekt, is dode vracht. Beide kanten worden hier geweigerd.

   WAT HIJ NIET DOET: `railpack.json` in de wortel aanpassen of afkeuren. Die
   configuratie is van de STATISCHE dienst, haar `exclude` wordt al door
   `scripts/publiek-artefact.mjs` tegen de publieke allowlist gehouden, en een
   tweede poort op hetzelfde bestand wordt onvermijdelijk de zwakste van de
   twee. Deze poort LEEST haar en MELDT wat zij voor de API betekent.

   WAT HIJ OOK NIET DOET: beweren dat de dienst bij de hostingpartij juist
   staat ingesteld. De werkelijke `rootDirectory` van een draaiende dienst is
   van buiten deze repository en is hier niet gemeten.
   ========================================================================== */
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { zonderCommentaar } from '../qa/statisch.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '..', '..');
export const CONTRACTPAD = join(WORTEL, 'docs', 'strategisch-dossier', 'api-bouwcontract.md');
export const INGANG = 'api/server.js';

/* De markeringen rond het machineleesbare blok. Zij staan hier als twee
   losse delen omdat deze poort zijn EIGEN bron nooit mag matchen: de
   onderste functies lezen alleen bestanden uit de sluiting, en die bevat dit
   bestand niet — maar een poort die zijn eigen markering draagt is precies de
   val die deze repository negen keer heeft gekost. */
const MARK = (woord) => `<!-- BOUWCONTRACT-${woord} -->`;

/** Een insluitregel die in de praktijk "alles" betekent. Zo'n lijst dekt elke
 *  nieuwe import en kan dus nooit rood worden; dat is geen contract. */
const ALLESREGELS = new Set(['', '.', './', '/', '*', '**', '*/**', '**/*', './**']);

const standaardLees = (pad) => readFileSync(pad, 'utf8');

/* ============================================================================
   1 · HET CONTRACT LEZEN — ALS DATA, EN MET WEIGERING VAN DUBBELE SLEUTELS
   ========================================================================== */

/**
 * Dubbele sleutels in één JSON-object.
 *
 * `JSON.parse` laat de LAATSTE sleutel stil winnen. In deze repository
 * droegen 21 requirementblokken twee `status:`-sleutels en twintig keer was
 * de werkende waarde gunstiger dan de geschreven. Na het parsen is dat bewijs
 * verdwenen, dus het moet op de TEKST gebeuren.
 *
 * Eén keer door de tekst, met kennis van stringgrenzen en nestdiepte. Een
 * sleutel telt alleen wanneer er een `:` achter staat en de omsluitende vorm
 * een object is.
 */
export function dubbeleJsonSleutels(tekst) {
  const dubbel = [];
  const stapel = [];
  let laatsteString = null;
  let i = 0;
  while (i < tekst.length) {
    const c = tekst[i];
    if (c === '"') {
      let j = i + 1;
      let s = '';
      while (j < tekst.length) {
        if (tekst[j] === '\\') { s += tekst[j + 1] ?? ''; j += 2; continue; }
        if (tekst[j] === '"') break;
        s += tekst[j]; j += 1;
      }
      laatsteString = s;
      i = j + 1;
      continue;
    }
    if (c === '{') { stapel.push({ object: true, sleutels: new Set() }); i += 1; continue; }
    if (c === '[') { stapel.push({ object: false }); i += 1; continue; }
    if (c === '}' || c === ']') { stapel.pop(); i += 1; continue; }
    if (c === ':') {
      const top = stapel[stapel.length - 1];
      if (top && top.object && laatsteString !== null) {
        if (top.sleutels.has(laatsteString)) dubbel.push(laatsteString);
        top.sleutels.add(laatsteString);
      }
      i += 1;
      continue;
    }
    i += 1;
  }
  return dubbel;
}

/**
 * Het machineleesbare blok uit het contractbestand halen en valideren.
 *
 * ONTBREKEND, LEEG EN NUL ZIJN DRIE VERSCHILLENDE UITKOMSTEN en worden hier
 * ook zo gemeld. Een afwezig veld dat als lege lijst leest, is de reden dat
 * `GRIJS` in een andere poort van deze repository ongetoetst bleef.
 */
export function leesContract(pad = CONTRACTPAD, lees = standaardLees) {
  const fouten = [];
  if (!existsSync(pad)) {
    return { contract: null, fouten: [`het contractbestand ONTBREEKT: ${relative(WORTEL, pad)}`] };
  }
  const tekst = lees(pad);
  const begin = tekst.indexOf(MARK('BEGIN'));
  const einde = tekst.indexOf(MARK('EINDE'));
  if (begin < 0 || einde < 0 || einde < begin) {
    return { contract: null, fouten: ['het machineleesbare blok ONTBREEKT: de twee markeringen staan niet beide in het contract'] };
  }
  const tussen = tekst.slice(begin + MARK('BEGIN').length, einde);
  const hek = tussen.match(/```json\s*\n([\s\S]*?)\n```/);
  if (!hek) {
    return { contract: null, fouten: ['tussen de markeringen staat geen json-blok'] };
  }
  const ruw = hek[1];

  const dubbel = dubbeleJsonSleutels(ruw);
  if (dubbel.length) {
    fouten.push(`dubbele sleutel(s) in het contract: ${[...new Set(dubbel)].join(', ')} — de laatste zou stil winnen`);
  }

  let contract;
  try {
    contract = JSON.parse(ruw);
  } catch (e) {
    return { contract: null, fouten: [...fouten, `het json-blok parseert niet: ${e.message}`] };
  }

  /* De velden die er MOETEN staan, met hun soort. Een ontbrekend veld is een
     andere fout dan een leeg veld, en die twee worden apart gemeld. */
  const eisen = [
    ['root', 'string'],
    ['ingang', 'string'],
    ['installeren', 'string'],
    ['starten', 'string'],
    ['insluiten', 'lijst'],
    ['bootkritiek', 'lijst'],
    ['schrijfdoelen', 'lijst'],
  ];
  for (const [naam, soort] of eisen) {
    if (!(naam in contract)) { fouten.push(`veld '${naam}' ONTBREEKT in het contract`); continue; }
    const w = contract[naam];
    if (soort === 'string') {
      if (typeof w !== 'string') fouten.push(`veld '${naam}' is geen tekenreeks maar ${w === null ? 'null' : typeof w}`);
      else if (!w.trim()) fouten.push(`veld '${naam}' is LEEG`);
    } else {
      if (!Array.isArray(w)) fouten.push(`veld '${naam}' is geen lijst maar ${w === null ? 'null' : typeof w}`);
    }
  }

  if (Array.isArray(contract.insluiten)) {
    if (contract.insluiten.length === 0) {
      fouten.push("veld 'insluiten' is LEEG — een dienst zonder insluitlijst is niet te bouwen");
    }
    for (const regel of contract.insluiten) {
      if (typeof regel !== 'string') { fouten.push(`insluitregel is geen tekenreeks: ${JSON.stringify(regel)}`); continue; }
      if (ALLESREGELS.has(regel.trim())) {
        fouten.push(`insluitregel '${regel}' betekent ALLES; zo'n lijst dekt elke nieuwe import en kan nooit rood worden`);
      }
      if (regel.startsWith('/') || regel.split('/').includes('..')) {
        fouten.push(`insluitregel '${regel}' is geen wortelrelatief pad`);
      }
    }
  }

  return { contract, fouten };
}

/* ============================================================================
   2 · DE SLUITING UIT DE CODE AFLEIDEN
   ========================================================================== */

function losOp(wortel, vanafRel, spec) {
  const doel = resolve(dirname(join(wortel, vanafRel)), spec);
  const kandidaten = [doel, `${doel}.mjs`, `${doel}.js`, join(doel, 'index.mjs'), join(doel, 'index.js')];
  for (const k of kandidaten) {
    if (existsSync(k) && statSync(k).isFile()) return relative(wortel, k);
  }
  return null;
}

/**
 * Elke module die vanaf de ingang bereikbaar is, transitief.
 *
 * `lees` is injecteerbaar zodat een toets een AFWIJKENDE bron voor één
 * bestand kan aanbieden zonder in de werkboom te schrijven. Negen agents
 * werken parallel in deze repository; een toets die hier een bestand neerzet,
 * is een toets die de rest omver haalt.
 */
export function moduleSluiting({ wortel = WORTEL, vanaf = INGANG, lees = standaardLees } = {}) {
  const gezien = new Set();
  const onvindbaar = [];
  const rij = [vanaf];
  while (rij.length) {
    const rel = rij.shift();
    if (gezien.has(rel)) continue;
    gezien.add(rel);
    let bron;
    try { bron = lees(join(wortel, rel)); } catch (e) { onvindbaar.push({ in: rel, spec: '(zelf)', waarom: e.code || e.message }); continue; }
    const code = zonderCommentaar(bron);
    const specs = new Set();
    for (const m of code.matchAll(/from\s+['"]([^'"]+)['"]/g)) specs.add(m[1]);
    for (const m of code.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) specs.add(m[1]);
    for (const spec of specs) {
      if (!spec.startsWith('.')) continue;
      const doel = losOp(wortel, rel, spec);
      if (!doel) { onvindbaar.push({ in: rel, spec, waarom: 'dit pad bestaat niet' }); continue; }
      rij.push(doel);
    }
  }
  return { modules: [...gezien].sort(), onvindbaar };
}

/* ============================================================================
   3 · DE WORTELRELATIEVE PADEN UIT DE SLUITING AFLEIDEN
   ----------------------------------------------------------------------------
   Drie vormen komen in deze sluiting werkelijk voor, en alle drie zijn
   geteld. Een vierde vorm — `join(WORTEL, p)` met `p` uit een object — is NIET
   statisch te volgen; die objecten dragen zelf losse tekenreeksen en worden
   door vorm 1 gevonden.
   ========================================================================== */

/* vorm 1: een losse wortelrelatieve tekenreeks. */
const LOS = /['"`]((?:data|scripts)\/[A-Za-z0-9._/-]+)['"`]/g;
/* vorm 2: join(WORTEL, 'a', 'b') en resolve(WORTEL, …). */
const VIA_WORTEL = /\b(?:join|resolve)\(\s*(?:REPOWORTEL|WORTEL)\s*,\s*((?:['"][^'"]+['"]\s*,?\s*)+)\)/g;
/* vorm 3: join(HIER, '..', '..', 'a', 'b') — de wortel via de eigen locatie. */
const VIA_HIER = /\b(?:join|resolve)\(\s*(?:HIER|__dirname)\s*,\s*((?:['"][^'"]+['"]\s*,?\s*)+)\)/g;

const argumenten = (tekst) => [...tekst.matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]);

export function wortelrelatievePaden({ wortel = WORTEL, modules, lees = standaardLees } = {}) {
  const uit = new Map();
  const zet = (pad, bron) => {
    const schoon = pad.replace(/\/+$/, '');
    if (!/^(data|scripts)\//.test(schoon)) return;
    if (!uit.has(schoon)) uit.set(schoon, new Set());
    uit.get(schoon).add(bron);
  };
  for (const rel of modules) {
    let bron;
    try { bron = lees(join(wortel, rel)); } catch { continue; }
    const code = zonderCommentaar(bron);
    for (const m of code.matchAll(LOS)) zet(m[1], rel);
    for (const m of code.matchAll(VIA_WORTEL)) zet(argumenten(m[1]).join('/'), rel);
    for (const m of code.matchAll(VIA_HIER)) {
      const abs = resolve(dirname(join(wortel, rel)), ...argumenten(m[1]));
      zet(relative(wortel, abs), rel);
    }
  }
  return new Map([...uit].sort(([a], [b]) => a.localeCompare(b)));
}

/* ============================================================================
   4 · DEKKING
   ========================================================================== */

/** Dekt een insluitlijst dit pad? Een regel op `/` is een map, anders exact. */
export function dekt(insluiten, pad) {
  for (const regel of insluiten) {
    if (typeof regel !== 'string') continue;
    if (regel.endsWith('/')) {
      const basis = regel.slice(0, -1);
      if (pad === basis || pad.startsWith(`${basis}/`)) return regel;
    } else if (pad === regel) {
      return regel;
    }
  }
  return null;
}

function getrackt(wortel, paden) {
  if (!paden.length) return new Set();
  const uit = execFileSync('git', ['-C', wortel, 'ls-files', '-z', '--', ...paden], {
    encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
  });
  return new Set(uit.split('\0').filter(Boolean));
}

/* ============================================================================
   5 · DE POORT
   ========================================================================== */

export function controleer({ wortel = WORTEL, contractpad = CONTRACTPAD, lees = standaardLees, stil = false } = {}) {
  const fouten = [];
  const meldingen = [];
  const zeg = (s) => { if (!stil) console.log(s); };

  zeg('');
  zeg('API-BOUWCONTRACT');
  zeg('='.repeat(92));
  zeg('');

  /* ---- 5.1 het contract ---- */
  const { contract, fouten: contractfouten } = leesContract(contractpad, lees);
  fouten.push(...contractfouten);
  for (const f of contractfouten) zeg(`  FAIL  contract: ${f}`);
  if (!contract) {
    zeg('');
    zeg('  UITSLAG  FAIL — zonder contract is er niets om op de code te leggen.');
    zeg('');
    return { fouten, meldingen, contract: null };
  }
  if (!contractfouten.length) zeg('  PASS  het contract leest, draagt alle velden en geen dubbele sleutel');

  const insluiten = Array.isArray(contract.insluiten) ? contract.insluiten : [];
  const root = typeof contract.root === 'string' ? contract.root : '.';
  const ingang = typeof contract.ingang === 'string' && contract.ingang ? contract.ingang : INGANG;

  /* ---- 5.2 de sluiting ---- */
  const { modules, onvindbaar } = moduleSluiting({ wortel, vanaf: ingang, lees });
  zeg(`  modulesluiting vanaf ${ingang}: ${modules.length} bestanden`);
  if (onvindbaar.length) {
    fouten.push(`${onvindbaar.length} import(s) in de sluiting wijzen naar een pad dat niet bestaat`);
    for (const o of onvindbaar.slice(0, 8)) zeg(`  FAIL  onvindbaar: ${o.in} -> ${o.spec} (${o.waarom})`);
  } else {
    zeg('  PASS  elke import in de sluiting is op te lossen');
  }

  /* ---- 5.3 de root is uit de CODE te weerleggen ----
     Dit is de kern van de bevinding. Een module die BUITEN de verklaarde root
     valt, is met die root niet uit te leveren — en de imports ernaartoe
     vallen om voor `listen()`. Met root=api/ zijn dat alle scripts-modules. */
  const buitenRoot = root === '.' || root === ''
    ? []
    : modules.filter((m) => !(m === root || m.startsWith(`${root.replace(/\/+$/, '')}/`)));
  if (buitenRoot.length) {
    fouten.push(`${buitenRoot.length} module(s) in de sluiting vallen buiten de verklaarde root '${root}'`);
    zeg(`  FAIL  de verklaarde root '${root}' omsluit de sluiting niet`);
    for (const m of buitenRoot.slice(0, 5)) zeg(`        buiten de root: ${m}`);
    zeg(`        met deze root valt de boot om op ERR_MODULE_NOT_FOUND, voor listen()`);
  } else {
    zeg(`  PASS  elke module in de sluiting valt binnen de verklaarde root '${root}'`);
  }

  /* ---- 5.4 dekking van de modules ---- */
  const moduleOngedekt = modules.filter((m) => !dekt(insluiten, m));
  if (moduleOngedekt.length) {
    fouten.push(`${moduleOngedekt.length} module(s) uit de sluiting vallen buiten de insluitlijst: ${moduleOngedekt.slice(0, 5).join(' ')}`);
    for (const m of moduleOngedekt.slice(0, 10)) zeg(`  ONGEDEKT  ${m}  <- voeg toe aan 'insluiten'`);
    zeg('  FAIL  de insluitlijst dekt elke module uit de sluiting');
  } else {
    zeg('  PASS  de insluitlijst dekt elke module uit de sluiting');
  }

  /* ---- 5.5 dekking van de datapaden ---- */
  const paden = wortelrelatievePaden({ wortel, modules, lees });
  const dataPaden = [...paden.keys()].filter((p) => !modules.includes(p));
  zeg(`  wortelrelatieve paden in de sluiting: ${paden.size} (waarvan ${dataPaden.length} geen module)`);
  const dataOngedekt = dataPaden.filter((p) => !dekt(insluiten, p));
  if (dataOngedekt.length) {
    fouten.push(`${dataOngedekt.length} gelezen pad(en) vallen buiten de insluitlijst: ${dataOngedekt.slice(0, 5).join(' ')}`);
    for (const p of dataOngedekt.slice(0, 10)) {
      zeg(`  ONGEDEKT  ${p}  <- gelezen door ${[...paden.get(p)].slice(0, 2).join(', ')}`);
    }
    zeg('  FAIL  de insluitlijst dekt elk gelezen pad uit de sluiting');
  } else {
    zeg('  PASS  de insluitlijst dekt elk gelezen pad uit de sluiting');
  }

  /* ---- 5.6 elke insluitregel dekt werkelijk iets ----
     De andere helft van het contract. Een regel die nul afgeleide paden dekt,
     is dode vracht; een lijst die alles dekt, kan nooit rood worden. */
  const afgeleid = [...modules, ...dataPaden];
  const ongebruikt = [];
  const perRegel = new Map();
  for (const regel of insluiten) {
    const n = afgeleid.filter((p) => dekt([regel], p)).length;
    perRegel.set(regel, n);
    if (n === 0) ongebruikt.push(regel);
  }
  if (ongebruikt.length) {
    fouten.push(`${ongebruikt.length} insluitregel(s) dekken NUL afgeleide paden: ${ongebruikt.join(' ')}`);
    for (const r of ongebruikt) zeg(`  ONGEBRUIKT  ${r}  <- dekt niets uit de sluiting; haal hem weg of onderbouw hem`);
    zeg('  FAIL  elke insluitregel dekt minstens één afgeleid pad');
  } else {
    zeg('  PASS  elke insluitregel dekt minstens één afgeleid pad');
  }

  /* ---- 5.7 wat is ingesloten, bestaat en is getrackt ----
     Een pad dat niet getrackt is, komt niet in de bouwcontext terecht, ook al
     staat het in de lijst. Dat is een stille val: lokaal werkt het. */
  const insluitBestanden = insluiten.filter((r) => !ALLESREGELS.has(r.trim()));
  const gevolgd = getrackt(wortel, insluitBestanden.map((r) => r.replace(/\/+$/, '')));
  const leeg = [];
  const nietGevolgd = [];
  for (const regel of insluitBestanden) {
    const basis = regel.replace(/\/+$/, '');
    if (!existsSync(join(wortel, basis))) { leeg.push(`${regel} (BESTAAT NIET)`); continue; }
    const treffers = [...gevolgd].filter((g) => g === basis || g.startsWith(`${basis}/`));
    if (!treffers.length) nietGevolgd.push(`${regel} (0 getrackte bestanden)`);
  }
  if (leeg.length) { fouten.push(`insluitregel(s) zonder bestand op schijf: ${leeg.join(', ')}`); }
  if (nietGevolgd.length) { fouten.push(`insluitregel(s) zonder enig getrackt bestand: ${nietGevolgd.join(', ')}`); }
  for (const x of [...leeg, ...nietGevolgd]) zeg(`  FAIL  ${x}`);
  if (!leeg.length && !nietGevolgd.length) zeg('  PASS  elke insluitregel bestaat op schijf en draagt getrackt materiaal');

  /* ---- 5.8 de bootkritieke paden staan in de afgeleide verzameling ----
     BOOT of RUNTIME is niet statisch af te leiden — een lezing op het
     hoogste niveau van een module en een lezing in een routehandler zien er
     in de bron hetzelfde uit. Wat hier WEL te toetsen is: een pad dat het
     contract bootkritiek noemt, moet in de sluiting werkelijk voorkomen.
     Dat het ook werkelijk voor `listen()` valt, meet de toets door te booten. */
  const bootkritiek = Array.isArray(contract.bootkritiek) ? contract.bootkritiek : [];
  if (bootkritiek.length === 0) {
    meldingen.push("veld 'bootkritiek' is expliciet LEEG — geen enkel pad wordt voor listen() gelezen");
    zeg("  N.V.T.  'bootkritiek' is expliciet leeg");
  } else {
    const onbekend = bootkritiek.filter((p) => !paden.has(p));
    if (onbekend.length) {
      fouten.push(`bootkritiek noemt pad(en) die niet in de sluiting voorkomen: ${onbekend.join(', ')}`);
      zeg(`  FAIL  bootkritiek noemt ${onbekend.length} pad(en) die de code niet leest`);
    } else {
      zeg(`  PASS  elk bootkritiek pad (${bootkritiek.length}) komt in de sluiting voor`);
    }
    const bootOngedekt = bootkritiek.filter((p) => !dekt(insluiten, p));
    if (bootOngedekt.length) {
      fouten.push(`bootkritiek pad(en) buiten de insluitlijst: ${bootOngedekt.join(', ')}`);
      zeg('  FAIL  elk bootkritiek pad valt binnen de insluitlijst');
    }
  }

  /* ---- 5.9 de schrijfdoelen staan ECHT in de code ----
     Een toelichting die iets anders belooft dan de code doet, is in deze
     repository tien keer voorgekomen. Elk schrijfdoel dat het contract noemt,
     moet dus letterlijk in de commentaarvrije bron van de sluiting staan. */
  const schrijfdoelen = Array.isArray(contract.schrijfdoelen) ? contract.schrijfdoelen : [];
  if (schrijfdoelen.length === 0) {
    meldingen.push("veld 'schrijfdoelen' is expliciet LEEG");
    zeg("  N.V.T.  'schrijfdoelen' is expliciet leeg");
  } else {
    const bronnen = modules.map((m) => { try { return zonderCommentaar(lees(join(wortel, m))); } catch { return ''; } }).join('\n');
    const verzonnen = schrijfdoelen.filter((d) => !bronnen.includes(typeof d === 'string' ? d : ' '));
    if (verzonnen.length) {
      fouten.push(`schrijfdoel(en) komen niet in de bron van de sluiting voor: ${verzonnen.join(', ')}`);
      for (const d of verzonnen) zeg(`  FAIL  schrijfdoel '${d}' staat in geen enkele module van de sluiting`);
    } else {
      zeg(`  PASS  elk schrijfdoel (${schrijfdoelen.length}) komt letterlijk in de bron van de sluiting voor`);
    }
  }

  /* ---- 5.10 de twee bouwvoorwaarden die geen import zijn ---- */
  const manifestpad = join(wortel, dirname(ingang), 'package.json');
  if (!existsSync(manifestpad)) {
    fouten.push(`het manifest naast de ingang ONTBREEKT: ${relative(wortel, manifestpad)}`);
    zeg('  FAIL  het manifest naast de ingang bestaat');
  } else {
    let man = null;
    try { man = JSON.parse(lees(manifestpad)); } catch (e) { fouten.push(`${relative(wortel, manifestpad)} parseert niet: ${e.message}`); }
    if (man) {
      const start = man.scripts?.start;
      if (typeof start !== 'string' || !start.trim()) {
        fouten.push(`${relative(wortel, manifestpad)} draagt geen start-script`);
        zeg('  FAIL  het manifest draagt een start-script');
      } else {
        zeg(`  PASS  het manifest draagt een start-script: ${start}`);
      }
      const deps = man.dependencies && typeof man.dependencies === 'object' ? man.dependencies : {};
      /* De enige externe afhankelijkheid die de ingang nodig heeft, wordt uit
         de CODE afgeleid en niet uit een lijst hier. */
      const extern = new Set();
      try {
        const code = zonderCommentaar(lees(join(wortel, ingang)));
        for (const m of code.matchAll(/from\s+['"]([^'".][^'"]*)['"]/g)) {
          const spec = m[1];
          if (spec.startsWith('node:') || spec.startsWith('.')) continue;
          extern.add(spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]);
        }
      } catch { /* de sluiting heeft dit al gemeld */ }
      const mist = [...extern].filter((p) => !(p in deps));
      if (mist.length) {
        fouten.push(`${relative(wortel, manifestpad)} mist dependency: ${mist.join(', ')}`);
        zeg(`  FAIL  elke externe import van de ingang staat in dependencies (mist: ${mist.join(', ')})`);
      } else {
        zeg(`  PASS  elke externe import van de ingang staat in dependencies (${[...extern].join(', ') || 'geen'})`);
      }
      if (man.type !== 'module') {
        /* GEMETEN op Node 24.14.1: zonder `type: module` boot de dienst nog
           steeds, met een MODULE_TYPELESS_PACKAGE_JSON-waarschuwing en een
           herparse. Dat is dus GEEN bouwvoorwaarde maar wel vracht op elke
           start, en op een oudere Node is het wel fataal. Melding, geen fout. */
        meldingen.push(`${relative(wortel, manifestpad)} draagt geen "type": "module"`);
      }
    }
  }

  /* ---- 5.11 het startcommando wijst naar de ingang ---- */
  const starten = typeof contract.starten === 'string' ? contract.starten : '';
  if (starten && !starten.includes(ingang) && !starten.includes(ingang.split('/').pop())) {
    fouten.push(`het startcommando '${starten}' noemt de ingang '${ingang}' niet`);
    zeg('  FAIL  het startcommando noemt de ingang');
  } else if (starten) {
    zeg(`  PASS  het startcommando noemt de ingang: ${starten}`);
  }

  /* ---- 5.12 wat het contract ZELF niet gemeten noemt ----
     Een voorschrift dat op een meting lijkt, is in deze repository vaker
     fout gegaan dan een ontbrekende regel. Het contract draagt daarom een
     eigen lijst van wat NIET is gemeten, en die wordt bij elke draai
     afgedrukt in plaats van weggelaten. */
  const nietGemeten = Array.isArray(contract.niet_gemeten) ? contract.niet_gemeten : [];
  for (const n of nietGemeten) meldingen.push(`NIET GEMETEN volgens het contract: ${n}`);

  /* ---- 5.13 wat de wortelconfiguratie voor de API betekent — MELDING ----
     Deze poort verandert `railpack.json` niet. Die configuratie is van de
     statische dienst en haar exclude-lijst wordt al door
     scripts/publiek-artefact.mjs tegen de publieke allowlist gehouden. */
  const rpPad = join(wortel, 'railpack.json');
  if (existsSync(rpPad)) {
    let rp = null;
    try { rp = JSON.parse(lees(rpPad)); } catch { /* niet van deze poort */ }
    if (rp) {
      const uitgesloten = insluiten.filter((r) => {
        const basis = r.replace(/\/+$/, '');
        return (rp.exclude || []).some((e) => {
          const eb = String(e).replace(/\/\*\*$/, '');
          return basis === eb || basis.startsWith(`${eb}/`);
        });
      });
      meldingen.push(
        `railpack.json in de wortel heeft provider '${rp.provider}' en sluit ${uitgesloten.length} van de ${insluiten.length} insluitregels uit; `
        + 'de API-dienst is daar dus NIET uit te bouwen — zij heeft een eigen root en een eigen startcommando nodig',
      );
      zeg(`  MELDING  de wortelconfiguratie (provider '${rp.provider}') sluit ${uitgesloten.length}/${insluiten.length} insluitregels uit`);
    }
  } else {
    meldingen.push('railpack.json ONTBREEKT in de wortel — niet van deze poort, maar wel het vermelden waard');
  }

  /* ---- het overzicht ---- */
  zeg('');
  zeg('  INSLUITLIJST — per regel het aantal afgeleide paden dat zij dekt');
  for (const [regel, n] of perRegel) {
    const basis = regel.replace(/\/+$/, '');
    const totaal = [...gevolgd].filter((g) => g === basis || g.startsWith(`${basis}/`)).length;
    zeg(`    ${String(n).padStart(4)} van ${String(totaal).padStart(4)} getrackt   ${regel}`);
  }
  zeg('');
  for (const m of meldingen) zeg(`  MELDING  ${m}`);
  zeg('');
  zeg(`  UITSLAG  ${fouten.length ? `FAIL — ${fouten.length} bevinding(en)` : 'PASS'}`);
  for (const f of fouten) zeg(`           · ${f}`);
  zeg('');

  return { fouten, meldingen, contract, modules, paden, dataPaden };
}

/* Alleen als script: de poort draait en zet de exitcode. */
if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const r = controleer({ stil: process.argv.includes('--stil') });
  process.exit(r.fouten.length ? 1 : 0);
}
