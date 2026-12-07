/* ============================================================================
   REGRESSIETOETS — HET BOUWCONTRACT VAN DE API-DIENST (§13)
   ----------------------------------------------------------------------------
   HET FAALSCENARIO DAT DEZE TOETS VASTHOUDT. Op 3 december 2026 was de
   API-dienst niet reproduceerbaar te bouwen: er stond geen enkel bestand in
   deze repository dat vastlegde welke bouwroot en welk materiaal zij nodig
   heeft. Gemeten in een wegwerpboom met uitsluitend `api/**`:

       Error [ERR_MODULE_NOT_FOUND]: Cannot find module
         <boom>/scripts/witte-lijst.mjs imported from <boom>/api/server.js

   en de regel `[brochure-api] listening on :…` bleef weg — de val zit dus
   VOOR `listen()`. In een boom met `api/`, `scripts/` en `data/` als BROERS
   boot dezelfde code wel.

   WAT DEZE TOETS MOET KUNNEN, anders telt zij niet: het OORSPRONKELIJKE
   defect detecteren. Dat doet zij op twee manieren, en die zijn met opzet
   niet van elkaar afhankelijk:

     · STATISCH, zonder node_modules en dus overal: in een wegwerpboom met
       alleen `api/**` levert de sluiting van de poort onvindbare imports op,
       en de poort keurt een contract met `root: "api"` af omdat de sluiting
       daarbuiten valt.
     · DYNAMISCH, wanneer `api/node_modules` er is: diezelfde boom valt
       werkelijk om, met ERR_MODULE_NOT_FOUND en zonder de listen-regel,
       terwijl de drie-broers-boom boot.

   DE TOETS SCHRIJFT NOOIT IN DE WERKBOOM. Negen agents werken parallel in
   deze repository; elke wegwerpboom staat in een eigen map onder de
   systeemtempmap en wordt daarna opgeruimd. De afwijkende bronnen die de
   poort te zien krijgt, worden via de injecteerbare `lees` aangeboden en
   belanden nergens op schijf.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, rmSync, cpSync, symlinkSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = resolve(HIER, '..', '..', '..');
const POORTPAD = join(WORTEL, 'scripts', 'release', 'apibouwpoort.mjs');
const CONTRACTPAD = join(WORTEL, 'docs', 'strategisch-dossier', 'api-bouwcontract.md');
const INGANG = 'api/server.js';

/* ---------------------------------------------------------------------------
   DE POORT WORDT DYNAMISCH GELADEN, en dat is geen stijlkeuze. Zonder de
   poort moet deze toets een LEESBARE fout geven ("de bouwpoort ontbreekt")
   en niet omvallen bij het laden van het bestand — anders is de rode uitslag
   op de oude code niet te onderscheiden van een kapotte toets.
   ------------------------------------------------------------------------- */
async function poort() {
  assert.ok(existsSync(POORTPAD), `de bouwpoort ontbreekt: ${relative(WORTEL, POORTPAD)}`);
  return import(pathToFileURL(POORTPAD).href);
}

/** De ruwe tekst van het machineleesbare blok uit het contract. */
function blok() {
  assert.ok(existsSync(CONTRACTPAD), `het bouwcontract ontbreekt: ${relative(WORTEL, CONTRACTPAD)}`);
  const tekst = readFileSync(CONTRACTPAD, 'utf8');
  const hek = tekst.match(/```json\s*\n([\s\S]*?)\n```/);
  assert.ok(hek, 'het contract draagt geen json-blok');
  return { tekst, hek: hek[0], ruw: hek[1] };
}

/** Het contract met een gewijzigd veld, als TEKST — niet op schijf. */
function contractMet(wijziging) {
  const { tekst, hek, ruw } = blok();
  const nieuw = { ...JSON.parse(ruw), ...wijziging };
  return tekst.replace(hek, `\`\`\`json\n${JSON.stringify(nieuw, null, 2)}\n\`\`\``);
}

/** Het contract met een veld VERWIJDERD — ontbrekend is niet hetzelfde als leeg. */
function contractZonder(veld) {
  const { tekst, hek, ruw } = blok();
  const nieuw = JSON.parse(ruw);
  delete nieuw[veld];
  return tekst.replace(hek, `\`\`\`json\n${JSON.stringify(nieuw, null, 2)}\n\`\`\``);
}

/**
 * Een `lees` die voor een paar wortelrelatieve paden een afwijkende bron
 * geeft en voor de rest de echte. Zo kan de poort een NIEUWE import of een
 * NIEUW datapad te zien krijgen zonder dat er iets in de werkboom verandert.
 */
function lezerMet(overschrijf) {
  return (pad) => {
    const rel = relative(WORTEL, pad);
    if (Object.prototype.hasOwnProperty.call(overschrijf, rel)) return overschrijf[rel];
    return readFileSync(pad, 'utf8');
  };
}

const alleFouten = (r) => r.fouten.join(' | ');

/* ===========================================================================
   1 · HET CONTRACT BESTAAT EN IS MACHINELEESBAAR
   ========================================================================= */

test('het bouwcontract bestaat, parseert en draagt geen dubbele sleutel', async () => {
  const { leesContract } = await poort();
  const { contract, fouten } = leesContract();
  assert.deepEqual(fouten, [], `het contract is niet schoon: ${fouten.join(' | ')}`);
  assert.ok(contract, 'het contract parseert niet');
  assert.equal(typeof contract.root, 'string');
  assert.ok(Array.isArray(contract.insluiten) && contract.insluiten.length > 0, 'de insluitlijst is leeg');
});

test('de poort is groen op de huidige code', async () => {
  const { controleer } = await poort();
  const r = controleer({ stil: true });
  assert.deepEqual(r.fouten, [], `de poort is rood: ${alleFouten(r)}`);
});

/* ===========================================================================
   2 · DE POORT DETECTEERT HET OORSPRONKELIJKE DEFECT — root=api
   ------------------------------------------------------------------------
   Dit is de kern. Met `api/` als bouwroot valt de hele scripts-sluiting
   buiten het uitgeleverde materiaal, en dat is precies waarom de dienst op
   ERR_MODULE_NOT_FOUND omvalt voor `listen()`.
   ========================================================================= */

test('de poort keurt root=api af, want de sluiting valt daarbuiten', async () => {
  const { controleer } = await poort();
  const lees = lezerMet({ [relative(WORTEL, CONTRACTPAD)]: contractMet({ root: 'api' }) });
  const r = controleer({ stil: true, lees });
  assert.ok(r.fouten.length > 0, 'de poort accepteerde root=api, en dat is het defect zelf');
  assert.match(alleFouten(r), /buiten de verklaarde root/, `verwachte grond niet gevonden: ${alleFouten(r)}`);
});

test('de poort valt op een NIEUWE import buiten de insluitlijst', async () => {
  const { controleer } = await poort();
  /* Een bestaand bestand dat met opzet niet in de insluitlijst staat; de
     poort moet het via de sluiting vinden en als ongedekt melden. */
  const buiten = 'docs/strategisch-dossier/valideer.mjs';
  assert.ok(existsSync(join(WORTEL, buiten)), `het fixturepad bestaat niet: ${buiten}`);
  const bron = readFileSync(join(WORTEL, INGANG), 'utf8');
  const lees = lezerMet({ [INGANG]: `import * as nieuw from "../${buiten}";\n${bron}\nvoid nieuw;\n` });
  const schoon = controleer({ stil: true });
  assert.deepEqual(schoon.fouten, [], 'de basislijn is al rood; dan bewijst de volgende meting niets');
  const r = controleer({ stil: true, lees });
  assert.ok(r.fouten.length > 0, 'een import buiten de insluitlijst leverde geen enkele bevinding op');
  assert.match(alleFouten(r), /buiten de insluitlijst/, `verwachte grond niet gevonden: ${alleFouten(r)}`);
  assert.match(alleFouten(r), /valideer\.mjs/, `het ongedekte pad wordt niet genoemd: ${alleFouten(r)}`);
});

test('de poort valt op een NIEUW gelezen datapad buiten de insluitlijst', async () => {
  const { controleer } = await poort();
  const bron = readFileSync(join(WORTEL, INGANG), 'utf8');
  const lees = lezerMet({ [INGANG]: `${bron}\nconst nieuwpad = "data/nog-niet-vastgelegd/register.json";\nvoid nieuwpad;\n` });
  const r = controleer({ stil: true, lees });
  assert.ok(r.fouten.length > 0, 'een nieuw datapad leverde geen enkele bevinding op');
  assert.match(alleFouten(r), /nog-niet-vastgelegd/, `het nieuwe pad wordt niet genoemd: ${alleFouten(r)}`);
});

/* ===========================================================================
   3 · DE POORT WEIGERT EEN CONTRACT DAT NIETS VASTLEGT
   ========================================================================= */

test('de poort weigert een insluitlijst die ALLES zegt', async () => {
  const { controleer } = await poort();
  for (const regel of ['.', '**', '**/*', './']) {
    const lees = lezerMet({ [relative(WORTEL, CONTRACTPAD)]: contractMet({ insluiten: [regel] }) });
    const r = controleer({ stil: true, lees });
    assert.ok(r.fouten.length > 0, `insluiten: ['${regel}'] werd geaccepteerd`);
    assert.match(alleFouten(r), /betekent ALLES/, `'${regel}' werd niet als alles-regel herkend: ${alleFouten(r)}`);
  }
});

test('de poort weigert een insluitlijst die leeg is, en meldt LEEG en niet ONTBREEKT', async () => {
  const { controleer } = await poort();
  const leegLees = lezerMet({ [relative(WORTEL, CONTRACTPAD)]: contractMet({ insluiten: [] }) });
  const leeg = controleer({ stil: true, lees: leegLees });
  assert.match(alleFouten(leeg), /is LEEG/, `leeg werd niet als LEEG gemeld: ${alleFouten(leeg)}`);

  const wegLees = lezerMet({ [relative(WORTEL, CONTRACTPAD)]: contractZonder('insluiten') });
  const weg = controleer({ stil: true, lees: wegLees });
  assert.match(alleFouten(weg), /ONTBREEKT/, `ontbrekend werd niet als ONTBREEKT gemeld: ${alleFouten(weg)}`);
  assert.ok(!/is LEEG/.test(alleFouten(weg)), 'een ONTBREKEND veld werd ook als LEEG gemeld; dat is precies de verwisseling die hier fout gaat');
});

test('een ontbrekende root is iets anders dan root "." en iets anders dan root 0', async () => {
  const { controleer, leesContract } = await poort();
  const zonder = lezerMet({ [relative(WORTEL, CONTRACTPAD)]: contractZonder('root') });
  assert.match(leesContract(CONTRACTPAD, zonder).fouten.join(' | '), /'root' ONTBREEKT/);

  const nul = lezerMet({ [relative(WORTEL, CONTRACTPAD)]: contractMet({ root: 0 }) });
  assert.match(leesContract(CONTRACTPAD, nul).fouten.join(' | '), /'root' is geen tekenreeks maar number/);

  const nietsig = lezerMet({ [relative(WORTEL, CONTRACTPAD)]: contractMet({ root: null }) });
  assert.match(leesContract(CONTRACTPAD, nietsig).fouten.join(' | '), /'root' is geen tekenreeks maar null/);

  const punt = controleer({ stil: true, lees: lezerMet({ [relative(WORTEL, CONTRACTPAD)]: contractMet({ root: '.' }) }) });
  assert.deepEqual(punt.fouten, [], `root '.' hoort te slagen: ${alleFouten(punt)}`);
});

test('de poort weigert een dubbele sleutel in het contract, want de laatste zou stil winnen', async () => {
  const { dubbeleJsonSleutels, leesContract } = await poort();
  assert.deepEqual(dubbeleJsonSleutels('{"a":1,"a":2}'), ['a']);
  assert.deepEqual(dubbeleJsonSleutels('{"x":{"a":1},"a":2}'), [], 'een gelijke naam in een ANDER object is geen dubbele sleutel');
  assert.deepEqual(dubbeleJsonSleutels('{"a":"a"}'), [], 'een waarde die gelijk is aan de sleutel is geen dubbele sleutel');
  assert.deepEqual(dubbeleJsonSleutels('{"a":1,"b":{"c":1,"c":2}}'), ['c']);

  const { tekst, hek, ruw } = blok();
  const gemuteerd = ruw.replace(/^\{/, '{\n  "root": "api",');
  const lees = lezerMet({ [relative(WORTEL, CONTRACTPAD)]: tekst.replace(hek, `\`\`\`json\n${gemuteerd}\n\`\`\``) });
  const r = leesContract(CONTRACTPAD, lees);
  assert.match(r.fouten.join(' | '), /dubbele sleutel/, `de dubbele sleutel werd niet gevonden: ${r.fouten.join(' | ')}`);
});

test('de poort weigert een schrijfdoel dat in geen enkele module van de sluiting staat', async () => {
  const { controleer } = await poort();
  const lees = lezerMet({ [relative(WORTEL, CONTRACTPAD)]: contractMet({ schrijfdoelen: ['.verzonnen-opslagmap'] }) });
  const r = controleer({ stil: true, lees });
  assert.match(alleFouten(r), /komen niet in de bron van de sluiting voor/, `een verzonnen schrijfdoel kwam erdoor: ${alleFouten(r)}`);
});

test('de poort weigert een insluitregel die nul afgeleide paden dekt', async () => {
  const { controleer, leesContract } = await poort();
  const huidig = leesContract().contract;
  const lees = lezerMet({
    [relative(WORTEL, CONTRACTPAD)]: contractMet({ insluiten: [...huidig.insluiten, 'docs/'] }),
  });
  const r = controleer({ stil: true, lees });
  assert.match(alleFouten(r), /dekken NUL afgeleide paden/, `dode vracht in de lijst kwam erdoor: ${alleFouten(r)}`);
});

/* ===========================================================================
   4 · DEKKING OP DE GRENS — een prefix is geen pad
   ========================================================================= */

test('dekt() onderscheidt een mapgrens van een naamprefix', async () => {
  const { dekt } = await poort();
  assert.equal(dekt(['api/'], 'api'), 'api/');
  assert.equal(dekt(['api/'], 'api/server.js'), 'api/');
  assert.equal(dekt(['api/'], 'apix/server.js'), null, "'apix/…' hoort niet door 'api/' gedekt te worden");
  assert.equal(dekt(['data/geo/bron.json'], 'data/geo/bron.json'), 'data/geo/bron.json');
  assert.equal(dekt(['data/geo/bron.json'], 'data/geo/bron.json.bak'), null);
  assert.equal(dekt([], 'api/server.js'), null, 'een lege lijst dekt niets');
});

test('de afleiding werkt op COMMENTAARVRIJE bron, en dat scheelt werkelijk iets', async () => {
  const { moduleSluiting, wortelrelatievePaden } = await poort();
  const { modules } = moduleSluiting({});

  /* Een lezer die de commentaarmarkeringen onschadelijk maakt, zodat
     `zonderCommentaar()` niets meer weg te halen heeft. Het verschil tussen
     de twee uitkomsten IS wat de stripping doet. Deze toets bestaat omdat een
     poort die zijn eigen toelichting meeleest, in deze repository negen keer
     is voorgekomen — en omdat een aanroep die niets uithaalt, bij de eerste
     opruiming verdwijnt. */
  const ruw = (pad) => readFileSync(pad, 'utf8').replace(/\/\*/g, '/ *').replace(/\/\//g, '/ /');
  const met = wortelrelatievePaden({ modules });
  const zonder = wortelrelatievePaden({ modules, lees: ruw });
  const vals = [...zonder.keys()].filter((k) => !met.has(k));

  assert.ok(vals.length > 0, 'de stripping neemt geen enkele treffer weg; dan meet deze toets niets');
  assert.ok(
    zonder.size > met.size,
    `zonder stripping komen er niet meer paden binnen (${zonder.size} tegen ${met.size}); de aanroep doet dan niets`,
  );
  /* Een pad dat ALLEEN in commentaar staat, hoort nooit in de insluitlijst
     terecht te komen — anders beschrijft het contract de toelichting. */
  assert.ok(!met.has('scripts/rapport/maak-printfonts.py'), 'een pad uit een toelichting kwam in de afleiding terecht');
});

/* ===========================================================================
   5 · HET OORSPRONKELIJKE FAALSCENARIO, IN EEN WEGWERPBOOM
   ========================================================================= */

/** Een wegwerpboom met de opgegeven wortelmappen. Eigen map per aanroep. */
function wegwerpboom(mappen) {
  const map = mkdtempSync(join(tmpdir(), 'apibouwcontract-'));
  for (const m of mappen) {
    cpSync(join(WORTEL, m), join(map, m), { recursive: true, dereference: false, filter: (bron) => !bron.endsWith('/node_modules') });
  }
  return map;
}

test('STATISCH — in een boom met alleen api/** zijn de scripts-imports onvindbaar', async () => {
  const { moduleSluiting } = await poort();
  const boom = wegwerpboom(['api']);
  try {
    const { onvindbaar } = moduleSluiting({ wortel: boom, vanaf: INGANG });
    assert.ok(onvindbaar.length > 0, 'de boom met alleen api/** leverde geen enkele onvindbare import op');
    const naarScripts = onvindbaar.filter((o) => o.spec.includes('scripts/'));
    assert.ok(naarScripts.length > 0, `geen onvindbare scripts-import: ${JSON.stringify(onvindbaar)}`);
    assert.ok(
      naarScripts.some((o) => o.in === INGANG && o.spec.endsWith('witte-lijst.mjs')),
      `de eerste onvindbare module van de ingang wordt niet gemeld: ${JSON.stringify(naarScripts.slice(0, 4))}`,
    );
  } finally {
    rmSync(boom, { recursive: true, force: true });
  }
});

test('STATISCH — in een boom met api/, scripts/ en data/ als broers is alles op te lossen', async () => {
  const { moduleSluiting } = await poort();
  const boom = wegwerpboom(['api', 'scripts', 'data']);
  try {
    const { modules, onvindbaar } = moduleSluiting({ wortel: boom, vanaf: INGANG });
    assert.deepEqual(onvindbaar, [], `de drie-broers-boom draagt onvindbare imports: ${JSON.stringify(onvindbaar)}`);
    assert.ok(modules.length > 50, `de sluiting is onverwacht klein: ${modules.length}`);
  } finally {
    rmSync(boom, { recursive: true, force: true });
  }
});

/* ---------------------------------------------------------------------------
   DYNAMISCH — de boom valt werkelijk om, en VOOR listen().

   Deze twee toetsen hebben `api/node_modules` nodig, want `express` wordt in
   `api/server.js` vóór de scripts-imports opgelost; zonder die map meet je
   een ontbrekende express in plaats van de ontbrekende broer. De map is een
   LOKALE voorwaarde (`ln -s …/api/node_modules api/node_modules`) en geen
   onderdeel van de repository. Ontbreekt zij, dan wordt de toets
   OVERGESLAGEN met die reden erbij — en nooit groen gemeld. De statische
   toetsen hierboven dekken hetzelfde causale feit zonder die voorwaarde.
   ------------------------------------------------------------------------- */
const EXPRESS = join(WORTEL, 'api', 'node_modules', 'express', 'package.json');

function boot(map) {
  return new Promise((res) => {
    const kind = spawn(process.execPath, ['server.js'], {
      cwd: join(map, 'api'),
      env: { ...process.env, PORT: '0', RESEND_STUB: '1', RESEND_API_KEY: '' },
    });
    let uit = '';
    kind.stdout.on('data', (d) => { uit += d; });
    kind.stderr.on('data', (d) => { uit += d; });
    const af = (stand) => { clearInterval(tik); clearTimeout(klok); if (kind.exitCode === null) kind.kill('SIGKILL'); res({ stand, uit }); };
    const tik = setInterval(() => { if (/listening on/.test(uit)) af('GEBOOT'); }, 40);
    kind.on('exit', (code) => af(`OMGEVALLEN(${code})`));
    const klok = setTimeout(() => af('TIJDLIMIET'), 60000);
  });
}

test('DYNAMISCH — een boom met alleen api/** valt om op ERR_MODULE_NOT_FOUND, voor listen()', async (t) => {
  if (!existsSync(EXPRESS)) {
    t.skip(`api/node_modules/express ontbreekt; zonder die map meet deze toets een andere fout dan het defect. Zet de symlink en draai opnieuw: ${relative(WORTEL, EXPRESS)}`);
    return;
  }
  const boom = wegwerpboom(['api']);
  try {
    symlinkSync(join(WORTEL, 'api', 'node_modules'), join(boom, 'api', 'node_modules'));
    const r = await boot(boom);
    assert.match(r.stand, /^OMGEVALLEN/, `de boom met alleen api/** boortte wel: ${r.stand}\n${r.uit.slice(0, 600)}`);
    assert.match(r.uit, /ERR_MODULE_NOT_FOUND/, `andere faalwijze dan verwacht:\n${r.uit.slice(0, 600)}`);
    assert.match(r.uit, /scripts\//, `de ontbrekende broer wordt niet genoemd:\n${r.uit.slice(0, 600)}`);
    assert.ok(!/listening on/.test(r.uit), 'de dienst bereikte listen() toch; dan is de val niet waar de bevinding hem legt');
  } finally {
    rmSync(boom, { recursive: true, force: true });
  }
});

test('DYNAMISCH — de drie-broers-boom boot, ongeacht de werkdirectory', async (t) => {
  if (!existsSync(EXPRESS)) {
    t.skip(`api/node_modules/express ontbreekt; zie de toets hierboven. Verwacht pad: ${relative(WORTEL, EXPRESS)}`);
    return;
  }
  const boom = wegwerpboom(['api', 'scripts', 'data']);
  try {
    symlinkSync(join(WORTEL, 'api', 'node_modules'), join(boom, 'api', 'node_modules'));
    const r = await boot(boom);
    assert.equal(r.stand, 'GEBOOT', `de drie-broers-boom boortte niet: ${r.stand}\n${r.uit.slice(0, 900)}`);
  } finally {
    rmSync(boom, { recursive: true, force: true });
  }
});

test('DYNAMISCH — zonder het bootkritieke pad valt de boot om voor listen()', async (t) => {
  if (!existsSync(EXPRESS)) {
    t.skip(`api/node_modules/express ontbreekt; zie de toets hierboven. Verwacht pad: ${relative(WORTEL, EXPRESS)}`);
    return;
  }
  const { leesContract } = await poort();
  const bootkritiek = leesContract().contract?.bootkritiek ?? [];
  assert.ok(bootkritiek.length > 0, 'het contract noemt geen bootkritiek pad; dan is er niets te meten');
  const boom = wegwerpboom(['api', 'scripts', 'data']);
  try {
    symlinkSync(join(WORTEL, 'api', 'node_modules'), join(boom, 'api', 'node_modules'));
    for (const pad of bootkritiek) {
      rmSync(join(boom, pad), { recursive: true, force: true });
    }
    const r = await boot(boom);
    assert.match(r.stand, /^OMGEVALLEN/, `zonder ${bootkritiek.join(', ')} boortte de dienst alsnog: ${r.stand}`);
    assert.ok(!/listening on/.test(r.uit), 'de dienst bereikte listen() toch; dan is het pad niet bootkritiek');
    assert.match(r.uit, /ENOENT/, `andere faalwijze dan verwacht:\n${r.uit.slice(0, 600)}`);
  } finally {
    rmSync(boom, { recursive: true, force: true });
  }
});
