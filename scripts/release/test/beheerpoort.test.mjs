/* ============================================================================
   REGRESSIETOETS — DE UITROLVARIANT VAN DE BEHEERSCHIL (V6)
   ----------------------------------------------------------------------------
   HET GAT DAT DEZE TOETS VASTHOUDT. V6 noemt drie wegen voor de beheerschil en
   laat de keuze bij de directie, maar die keuze stond in geen enkel bestand van
   deze repository; zij was alleen af te leiden uit de stand van twee lijsten in
   twee bestanden die onafhankelijk van elkaar bewerkt worden. Er was dus geen
   controle die meet of de inrichting bij de gekozen weg KLOPT, en elke uitrol
   was in dat opzicht een gok.

   WAT DEZE TOETS MOET KUNNEN, anders telt zij niet:

     · de VASTGELEGDE keuze groen geven op de huidige inrichting;
     · per weg een GEPLANTE tegenstrijdigheid vinden — de schil uit een lijst
       halen, de maprecursie uit de uitsluitlijst halen, een publieke
       verwijzing erheen zetten, de schil in het publieke artefact laten
       belanden, of de weg wijzigen zonder de inrichting mee te wijzigen;
     · de weg 'publiek-maken' NOOIT groen geven, ook niet wanneer de twee
       lijsten precies bij die weg passen;
     · het WOORD niet verwarren met de DATAVORM. 'beheer' is een gewoon
       Nederlands woord en staat in de publieke pagina's tientallen keren in
       lopende tekst; geen enkele daarvan is een verwijzing. Twee toetsen
       hieronder planten precies die val.

   DEZE TOETS SCHRIJFT NOOIT IN DE WERKBOOM. Tien agents werken parallel in deze
   repository. Elke afwijkende bron wordt via de injecteerbare `lees` aangeboden
   en belandt nergens op schijf; de publieke set wordt één keer bij de bron
   opgevraagd en daarna hergebruikt.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = resolve(HIER, '..', '..', '..');
const POORTPAD = join(WORTEL, 'scripts', 'release', 'beheerpoort.mjs');
const CONFIGPAD = join(WORTEL, 'docs', 'strategisch-dossier', 'beheervariant.json');
const ALLOWLIST = 'scripts/publiek-artefact.mjs';
const RAILPACK = 'railpack.json';
const APICONTRACT = 'docs/strategisch-dossier/api-bouwcontract.md';

/* ---------------------------------------------------------------------------
   DE POORT WORDT DYNAMISCH GELADEN, en dat is geen stijlkeuze. Zonder de poort
   moet elke toets hieronder een LEESBARE fout geven ("de beheerpoort
   ontbreekt") in plaats van om te vallen bij het laden van het bestand —
   anders is de rode uitslag op de oude code niet te onderscheiden van een
   kapotte toets.
   ------------------------------------------------------------------------- */
async function poort() {
  assert.ok(existsSync(POORTPAD), `de beheerpoort ontbreekt: ${relative(WORTEL, POORTPAD)}`);
  return import(pathToFileURL(POORTPAD).href);
}

/** De vastgelegde keuze als object. */
function keuze() {
  assert.ok(existsSync(CONFIGPAD), `de vastgelegde keuze ontbreekt: ${relative(WORTEL, CONFIGPAD)}`);
  return JSON.parse(readFileSync(CONFIGPAD, 'utf8'));
}

/** De keuze met gewijzigde velden, als TEKST — niet op schijf. */
function keuzeMet(wijziging) {
  return JSON.stringify({ ...keuze(), ...wijziging }, null, 2);
}

/** De keuze met een veld VERWIJDERD; ontbrekend is niet hetzelfde als leeg. */
function keuzeZonder(veld) {
  const k = keuze();
  delete k[veld];
  return JSON.stringify(k, null, 2);
}

/**
 * Een `lees` die voor een paar wortelrelatieve paden een afwijkende bron geeft
 * en voor de rest de echte.
 */
function lezerMet(overschrijf) {
  return (pad) => {
    const rel = relative(WORTEL, pad);
    if (Object.prototype.hasOwnProperty.call(overschrijf, rel)) return overschrijf[rel];
    return readFileSync(pad, 'utf8');
  };
}

/* De publieke set is duur om op te vragen (een subproces plus git ls-files).
   Eén keer meten en hergebruiken; de toetsen die haar PLANTEN leveren hun
   eigen lijst. */
let publiekCache = null;
function publiekeLijstEenmaal(mod) {
  return () => {
    if (!publiekCache) publiekCache = mod.publiekeSet({ wortel: WORTEL });
    return publiekCache;
  };
}

const alleFouten = (r) => r.fouten.join(' | ');
const SCHIL = () => keuze().schil;

/** De allowlistbron met de schil UIT een van de twee lijsten gehaald. */
function allowlistZonderSchil(schil) {
  const bron = readFileSync(join(WORTEL, ALLOWLIST), 'utf8');
  const uit = bron.replace(new RegExp(`^\\s*'${schil}',.*$`, 'm'), '');
  assert.notEqual(uit, bron, `de lijstpost '${schil}' is niet uit de allowlistbron te halen; de vorm is veranderd`);
  return uit;
}

/* ===========================================================================
   1 · DE KEUZE IS VASTGELEGD EN DE POORT IS GROEN OP DE HUIDIGE INRICHTING
   ========================================================================= */

test('de keuze is vastgelegd, leest en noemt een van de drie wegen van V6', async () => {
  const mod = await poort();
  const api = await mod.lezers();
  assert.ok(!api.fout, `de lezer van het API-bouwcontract is niet te laden: ${api.fout}`);
  const { config, fouten } = mod.leesVariant(CONFIGPAD, undefined, api.dubbeleJsonSleutels);
  assert.deepEqual(fouten, [], `de vastgelegde keuze is niet schoon: ${fouten.join(' | ')}`);
  assert.ok(config, 'de keuze parseert niet');
  assert.ok(mod.VARIANTEN.includes(config.variant), `'${config.variant}' is geen van ${mod.VARIANTEN.join(', ')}`);
  assert.equal(config.variant, 'intern-houden', 'de vastgelegde standaard hoort de stand van vandaag te zijn');
});

test('de poort is groen op de vastgelegde keuze en de huidige inrichting', async () => {
  const mod = await poort();
  const r = await mod.controleer({ stil: true, publiekeLijst: publiekeLijstEenmaal(mod) });
  assert.deepEqual(r.fouten, [], `de poort is rood: ${alleFouten(r)}`);
  assert.equal(r.variant, 'intern-houden');
});

/* ===========================================================================
   2 · GEPLANTE TEGENSTRIJDIGHEDEN BIJ 'intern-houden'
   ------------------------------------------------------------------------
   Elke meting hieronder begint met de basislijn: is die al rood, dan bewijst
   de geplante tegenstrijdigheid niets.
   ========================================================================= */

async function basislijnGroen(mod) {
  const r = await mod.controleer({ stil: true, publiekeLijst: publiekeLijstEenmaal(mod) });
  assert.deepEqual(r.fouten, [], `de basislijn is al rood; dan bewijst de volgende meting niets: ${alleFouten(r)}`);
}

test('de poort valt wanneer de schil UIT de interne lijst wordt gehaald', async () => {
  const mod = await poort();
  await basislijnGroen(mod);
  const schil = SCHIL();
  const lees = lezerMet({ [ALLOWLIST]: allowlistZonderSchil(schil) });
  const r = await mod.controleer({ stil: true, lees, publiekeLijst: publiekeLijstEenmaal(mod) });
  assert.ok(r.fouten.length > 0, 'de schil uit INTERNE_WORTELPADEN halen leverde geen bevinding op');
  assert.match(alleFouten(r), /in INTERNE_WORTELPADEN te staan en doet dat niet/, `verwachte grond niet gevonden: ${alleFouten(r)}`);
});

test('de poort leest de lijst COMMENTAARVRIJ: de naam in een toelichting is geen lijstpost', async () => {
  const mod = await poort();
  const schil = SCHIL();
  const bron = allowlistZonderSchil(schil);
  /* De naam van de schil staat in dit bestand meermaals in een TOELICHTING.
     Zonder de lijstpost moet de poort hem dus NIET meer als intern zien. Zou
     zij op het woord matchen, dan bleef deze toets groen — en dat is precies
     de val die hier wordt vastgehouden. */
  assert.ok(bron.includes(schil), 'de naam van de schil staat niet meer in de bron; dan meet deze toets niets');
  const lijsten = mod.allowlistLijsten({ wortel: WORTEL, lees: lezerMet({ [ALLOWLIST]: bron }) });
  assert.ok(Array.isArray(lijsten.intern), 'de interne lijst is niet gelezen');
  assert.ok(!lijsten.intern.includes(schil), 'een naam uit een toelichting kwam in de lijst terecht');
  const echt = mod.allowlistLijsten({ wortel: WORTEL });
  assert.ok(echt.intern.includes(schil), 'de echte lijstpost wordt niet gevonden; dan meet deze toets de verkeerde kant');
});

test('de poort valt wanneer de schil NAAR de publieke lijst verhuist', async () => {
  const mod = await poort();
  const schil = SCHIL();
  const bron = allowlistZonderSchil(schil)
    .replace(/(const\s+PUBLIEKE_MAPPEN\s*=\s*\[)/, `$1\n  '${schil}',`);
  const lees = lezerMet({ [ALLOWLIST]: bron });
  const lijsten = mod.allowlistLijsten({ wortel: WORTEL, lees });
  assert.ok(lijsten.publiek.includes(schil), 'de geplante publieke lijstpost is niet gelezen');
  const r = await mod.controleer({ stil: true, lees, publiekeLijst: publiekeLijstEenmaal(mod) });
  assert.match(alleFouten(r), /staat in PUBLIEKE_MAPPEN terwijl de keuze/, `verwachte grond niet gevonden: ${alleFouten(r)}`);
});

test('de poort valt wanneer de MAPRECURSIE uit de uitsluitlijst verdwijnt', async () => {
  const mod = await poort();
  await basislijnGroen(mod);
  const schil = SCHIL();
  const rp = JSON.parse(readFileSync(join(WORTEL, RAILPACK), 'utf8'));
  assert.ok(rp.exclude.includes(`${schil}/**`), `de uitsluitlijst draagt '${schil}/**' niet; de vorm is veranderd`);
  const zonder = { ...rp, exclude: rp.exclude.filter((e) => e !== `${schil}/**`) };
  const r = await mod.controleer({
    stil: true,
    lees: lezerMet({ [RAILPACK]: JSON.stringify(zonder, null, 2) }),
    publiekeLijst: publiekeLijstEenmaal(mod),
  });
  assert.match(alleFouten(r), /maprecursie van '.*' staat niet in de uitsluitlijst/, `verwachte grond niet gevonden: ${alleFouten(r)}`);

  const leeg = { ...rp, exclude: rp.exclude.filter((e) => e !== schil && e !== `${schil}/**`) };
  const r2 = await mod.controleer({
    stil: true,
    lees: lezerMet({ [RAILPACK]: JSON.stringify(leeg, null, 2) }),
    publiekeLijst: publiekeLijstEenmaal(mod),
  });
  assert.equal(r2.fouten.length, 2, `twee uitsluitposten weghalen hoort twee bevindingen te geven: ${alleFouten(r2)}`);
});

test('de poort valt wanneer er een PUBLIEKE VERWIJZING naar de schil staat', async () => {
  const mod = await poort();
  await basislijnGroen(mod);
  const schil = SCHIL();
  const drager = '404.html';
  const publiek = publiekeLijstEenmaal(mod)();
  assert.ok(publiek.includes(drager), `${drager} zit niet in de publieke set; kies een andere drager`);
  const bron = readFileSync(join(WORTEL, drager), 'utf8');
  const geplant = bron.replace('</body>', `<a href="/${schil}/">naar de schil</a></body>`);
  assert.notEqual(geplant, bron, `de verwijzing is niet in ${drager} te planten`);
  const r = await mod.controleer({
    stil: true,
    lees: lezerMet({ [drager]: geplant }),
    publiekeLijst: publiekeLijstEenmaal(mod),
  });
  assert.ok(r.fouten.length > 0, 'een publieke verwijzing naar de schil leverde geen bevinding op');
  assert.match(alleFouten(r), /publieke verwijzing\(en\) naar/, `verwachte grond niet gevonden: ${alleFouten(r)}`);
  assert.match(alleFouten(r), /404\.html/, `het dragende bestand wordt niet genoemd: ${alleFouten(r)}`);
});

test('het WOORD in lopende tekst is GEEN verwijzing — de val die 378 valse meldingen kostte', async () => {
  const mod = await poort();
  const schil = SCHIL();
  const drager = '404.html';
  const bron = readFileSync(join(WORTEL, drager), 'utf8');
  /* Dezelfde naam, tien keer, in de vorm waarin hij werkelijk op de site
     voorkomt: als Nederlands woord in een zin, niet als pad. */
  const zin = `<p>Van ontwerp tot ${schil}. Thermisch ${schil} en ${schil} na oplevering: `
    + `${schil}, ${schil}/onderhoud, ${schil} en storingsdienst, energie${schil}, `
    + `${schil}.</p>`;
  const geplant = bron.replace('</body>', `${zin}</body>`);
  assert.notEqual(geplant, bron, 'de zin is niet te planten');
  const r = await mod.controleer({
    stil: true,
    lees: lezerMet({ [drager]: geplant }),
    publiekeLijst: publiekeLijstEenmaal(mod),
  });
  assert.deepEqual(r.fouten, [], `het woord in lopende tekst werd als verwijzing geteld: ${alleFouten(r)}`);
  /* En de echte site draagt dat woord werkelijk: zou de poort op het woord
     matchen, dan was de basislijn hierboven al rood geweest. */
  const treffers = mod.verwijzingenNaarSchil({ wortel: WORTEL, schil, publiek: [drager], lees: lezerMet({ [drager]: geplant }) });
  assert.equal(treffers.treffers.length, 0, 'de verwijzingsafleiding vond een treffer in lopende tekst');
  assert.ok(treffers.totaal > 0, 'er zijn nul verwijzingen uit dit bestand gehaald; dan meet de afleiding niets');
});

test('de poort valt wanneer de schil in het PUBLIEKE ARTEFACT belandt', async () => {
  const mod = await poort();
  await basislijnGroen(mod);
  const schil = SCHIL();
  const echt = publiekeLijstEenmaal(mod)();
  const r = await mod.controleer({
    stil: true,
    publiekeLijst: () => [...echt, `${schil}/index.html`],
  });
  assert.ok(r.fouten.length > 0, 'een schilbestand in de publieke set leverde geen bevinding op');
  assert.match(alleFouten(r), /bestand\(en\) onder '.*' zitten in de publieke set/, `verwachte grond niet gevonden: ${alleFouten(r)}`);
});

/* ===========================================================================
   3 · 'publiek-maken' WORDT NOOIT GROEN
   ========================================================================= */

test("de weg 'publiek-maken' meldt de tegenstrijdigheid in plaats van groen te geven", async () => {
  const mod = await poort();
  const r = await mod.controleer({ stil: true, variant: 'publiek-maken', publiekeLijst: publiekeLijstEenmaal(mod) });
  assert.ok(r.fouten.length > 0, "'publiek-maken' werd groen gegeven");
  assert.match(alleFouten(r), /TEGENSTRIJDIGHEID/, `de tegenstrijdigheid wordt niet gemeld: ${alleFouten(r)}`);
  assert.match(alleFouten(r), /eigen-beschermde-dienst/, `de veilige vorm wordt niet genoemd: ${alleFouten(r)}`);
});

test("'publiek-maken' blijft rood ook wanneer BEIDE lijsten precies bij die weg passen", async () => {
  const mod = await poort();
  const schil = SCHIL();
  const rp = JSON.parse(readFileSync(join(WORTEL, RAILPACK), 'utf8'));
  const lees = lezerMet({
    [ALLOWLIST]: allowlistZonderSchil(schil).replace(/(const\s+PUBLIEKE_MAPPEN\s*=\s*\[)/, `$1\n  '${schil}',`),
    [RAILPACK]: JSON.stringify({ ...rp, exclude: rp.exclude.filter((e) => e !== schil && e !== `${schil}/**`) }, null, 2),
  });
  const r = await mod.controleer({ stil: true, variant: 'publiek-maken', lees, publiekeLijst: publiekeLijstEenmaal(mod) });
  assert.equal(r.fouten.length, 1, `verwacht precies de tegenstrijdigheid, kreeg: ${alleFouten(r)}`);
  assert.match(alleFouten(r), /Een statisch uitgeleverd bestand kan de grendel/, `verwachte grond niet gevonden: ${alleFouten(r)}`);
  /* De grond rust op GEMETEN feiten en niet op een aanname: de schil vraagt
     zijn sleutel in de browser, en de statische configuratie draagt geen veld
     dat een controle aan de rand uitdrukt. */
  const grendel = mod.grendelMeting({ wortel: WORTEL, schil });
  assert.ok(grendel.sleutelkop, 'er is geen sleutelkop in de schil gemeten; dan rust de grond op een aanname');
  assert.ok(grendel.apidoelen.length > 0, 'de schil roept geen pad onder /api/ aan; dan is de grendel elders gemeten');
  const stat = mod.statischeConfiguratie({ wortel: WORTEL });
  assert.equal(stat.grendelvelden.length, 0, 'de statische configuratie draagt wél een grendelveld; dan is de grond verouderd');
});

test("een WIJZIGING van de vastgelegde keuze wordt meteen gemeten", async () => {
  const mod = await poort();
  const lees = lezerMet({ [relative(WORTEL, CONFIGPAD)]: keuzeMet({ variant: 'publiek-maken' }) });
  const r = await mod.controleer({ stil: true, lees, publiekeLijst: publiekeLijstEenmaal(mod) });
  assert.equal(r.variant, 'publiek-maken', 'de poort leest de keuze niet uit de configuratie');
  assert.match(alleFouten(r), /TEGENSTRIJDIGHEID/, `de gewijzigde keuze werd niet gemeten: ${alleFouten(r)}`);
});

/* ===========================================================================
   4 · 'eigen-beschermde-dienst' VRAAGT EEN BOUWCONTRACT IN DE BESTAANDE VORM
   ========================================================================= */

test('zonder bouwcontract is de beschermde dienst niet te bouwen, en dat heet ONTBREEKT', async () => {
  const mod = await poort();
  const r = await mod.controleer({ stil: true, variant: 'eigen-beschermde-dienst', publiekeLijst: publiekeLijstEenmaal(mod) });
  assert.ok(r.fouten.length > 0, 'de weg met een eigen dienst werd groen gegeven zonder bouwcontract');
  assert.match(alleFouten(r), /ONTBREEKT/, `het ontbrekende contract wordt niet als ONTBREEKT gemeld: ${alleFouten(r)}`);
  assert.ok(!/is LEEG/.test(alleFouten(r)), 'een ONTBREKEND contract werd ook als LEEG gemeld; dat is de verwisseling die hier fout gaat');
});

test('een LEEG en een ONTBREKEND bouwcontractveld geven twee verschillende gronden', async () => {
  const mod = await poort();
  const leeg = await mod.controleer({
    stil: true, variant: 'eigen-beschermde-dienst',
    lees: lezerMet({ [relative(WORTEL, CONFIGPAD)]: keuzeMet({ bouwcontract: '   ' }) }),
    publiekeLijst: publiekeLijstEenmaal(mod),
  });
  assert.match(alleFouten(leeg), /'bouwcontract' is LEEG/, `leeg werd niet als LEEG gemeld: ${alleFouten(leeg)}`);

  const weg = await mod.controleer({
    stil: true, variant: 'eigen-beschermde-dienst',
    lees: lezerMet({ [relative(WORTEL, CONFIGPAD)]: keuzeZonder('bouwcontract') }),
    publiekeLijst: publiekeLijstEenmaal(mod),
  });
  assert.match(alleFouten(weg), /'bouwcontract' ONTBREEKT/, `ontbrekend werd niet als ONTBREEKT gemeld: ${alleFouten(weg)}`);
});

/**
 * Een bouwcontract in de BESTAANDE vorm, als tekst. Het contract van de
 * API-dienst is de vorm; deze toets neemt die vorm en zet er een insluitlijst
 * in die de schil wel of juist niet dekt. Het pad moet bestaan, want de lezer
 * onderscheidt ONTBREEKT van een vormfout op het bestand zelf.
 */
function dienstcontract(insluiten) {
  const tekst = readFileSync(join(WORTEL, APICONTRACT), 'utf8');
  const hek = tekst.match(/```json\s*\n([\s\S]*?)\n```/);
  assert.ok(hek, 'het API-bouwcontract draagt geen json-blok; de vorm is veranderd');
  const nieuw = { ...JSON.parse(hek[1]), insluiten };
  return tekst.replace(hek[0], `\`\`\`json\n${JSON.stringify(nieuw, null, 2)}\n\`\`\``);
}

test('met een bouwcontract dat de schil insluit, is de weg met een eigen dienst groen', async () => {
  const mod = await poort();
  const schil = SCHIL();
  const basis = JSON.parse(readFileSync(join(WORTEL, APICONTRACT), 'utf8').match(/```json\s*\n([\s\S]*?)\n```/)[1]);
  const lees = lezerMet({
    [relative(WORTEL, CONFIGPAD)]: keuzeMet({ variant: 'eigen-beschermde-dienst', bouwcontract: APICONTRACT }),
    [APICONTRACT]: dienstcontract([...basis.insluiten, `${schil}/`]),
  });
  const r = await mod.controleer({ stil: true, lees, publiekeLijst: publiekeLijstEenmaal(mod) });
  assert.deepEqual(r.fouten, [], `een contract dat de schil insluit hoort te slagen: ${alleFouten(r)}`);
  assert.equal(r.variant, 'eigen-beschermde-dienst');
});

test('een bouwcontract dat de schil NIET insluit, kan haar niet uitleveren', async () => {
  const mod = await poort();
  const schil = SCHIL();
  const basis = JSON.parse(readFileSync(join(WORTEL, APICONTRACT), 'utf8').match(/```json\s*\n([\s\S]*?)\n```/)[1]);
  const lees = lezerMet({
    [relative(WORTEL, CONFIGPAD)]: keuzeMet({ variant: 'eigen-beschermde-dienst', bouwcontract: APICONTRACT }),
    [APICONTRACT]: dienstcontract(basis.insluiten),
  });
  const r = await mod.controleer({ stil: true, lees, publiekeLijst: publiekeLijstEenmaal(mod) });
  assert.ok(r.fouten.length > 0, 'een contract zonder de schil werd geaccepteerd');
  assert.match(alleFouten(r), /bestand\(en\) van de schil vallen buiten de insluitlijst/, `verwachte grond niet gevonden: ${alleFouten(r)}`);
  assert.match(alleFouten(r), new RegExp(`${schil}/`), `de ongedekte bestanden worden niet genoemd: ${alleFouten(r)}`);
});

test('de vorm van het dienstcontract wordt met de LEZER van het API-contract getoetst, niet met een tweede vorm', async () => {
  const mod = await poort();
  const api = await import(pathToFileURL(join(WORTEL, 'scripts', 'release', 'apibouwpoort.mjs')).href);
  assert.equal(typeof api.leesContract, 'function', 'de lezer van het API-bouwcontract is niet beschikbaar');
  const schil = SCHIL();
  /* Hetzelfde contract, maar met een insluitlijst die ALLES zegt: die vorm
     wordt door de bestaande lezer geweigerd, en die weigering moet hier
     doorkomen zonder dat deze poort haar eigen regel bedenkt. */
  const lees = lezerMet({
    [relative(WORTEL, CONFIGPAD)]: keuzeMet({ variant: 'eigen-beschermde-dienst', bouwcontract: APICONTRACT }),
    [APICONTRACT]: dienstcontract(['**', `${schil}/`]),
  });
  const r = await mod.controleer({ stil: true, lees, publiekeLijst: publiekeLijstEenmaal(mod) });
  assert.match(alleFouten(r), /betekent ALLES/, `de weigering van de bestaande lezer kwam niet door: ${alleFouten(r)}`);
});

/* ===========================================================================
   5 · DE KEUZE ZELF — ONTBREKEND, LEEG, ONBEKEND EN DUBBEL
   ========================================================================= */

test('een onbekende weg wordt geweigerd, zowel vastgelegd als op de opdrachtregel', async () => {
  const mod = await poort();
  const uitConfig = await mod.controleer({
    stil: true,
    lees: lezerMet({ [relative(WORTEL, CONFIGPAD)]: keuzeMet({ variant: 'half-publiek' }) }),
    publiekeLijst: publiekeLijstEenmaal(mod),
  });
  assert.match(alleFouten(uitConfig), /is geen van de drie wegen van V6/, `een onbekende vastgelegde weg kwam erdoor: ${alleFouten(uitConfig)}`);

  const uitArgv = await mod.controleer({ stil: true, variant: 'half-publiek', publiekeLijst: publiekeLijstEenmaal(mod) });
  assert.match(alleFouten(uitArgv), /is geen van de drie wegen van V6/, `een onbekende opgegeven weg kwam erdoor: ${alleFouten(uitArgv)}`);
});

test('een ONTBREKEND, een LEEG en een niet-tekstueel variantveld geven drie verschillende gronden', async () => {
  const mod = await poort();
  const grond = (tekst) => mod.leesVariant(CONFIGPAD, lezerMet({ [relative(WORTEL, CONFIGPAD)]: tekst })).fouten.join(' | ');
  assert.match(grond(keuzeZonder('variant')), /'variant' ONTBREEKT/);
  assert.match(grond(keuzeMet({ variant: '  ' })), /'variant' is LEEG/);
  assert.match(grond(keuzeMet({ variant: null })), /'variant' is geen tekenreeks maar null/);
  assert.match(grond(keuzeMet({ variant: 3 })), /'variant' is geen tekenreeks maar number/);
  assert.ok(!/is LEEG/.test(grond(keuzeZonder('variant'))), 'een ONTBREKEND veld werd ook als LEEG gemeld');
});

test('een dubbele sleutel in de keuze wordt geweigerd, want de laatste zou stil winnen', async () => {
  const mod = await poort();
  const api = await mod.lezers();
  const tekst = `{\n  "variant": "intern-houden",\n  "variant": "publiek-maken",\n  "schil": "${SCHIL()}",\n  "vastgelegd_op": "${keuze().vastgelegd_op}",\n  "grond": "x",\n  "niet_gemeten": []\n}`;
  const r = mod.leesVariant(CONFIGPAD, lezerMet({ [relative(WORTEL, CONFIGPAD)]: tekst }), api.dubbeleJsonSleutels);
  assert.match(r.fouten.join(' | '), /dubbele sleutel/, `de dubbele sleutel werd niet gevonden: ${r.fouten.join(' | ')}`);
});

test('zonder vastgelegde keuze valt de poort, en zij noemt het pad', async () => {
  const mod = await poort();
  const r = await mod.controleer({
    stil: true,
    configpad: join(WORTEL, 'docs', 'strategisch-dossier', 'deze-keuze-bestaat-niet.json'),
    publiekeLijst: publiekeLijstEenmaal(mod),
  });
  assert.ok(r.fouten.length > 0, 'een ontbrekende keuze leverde geen bevinding op');
  assert.match(alleFouten(r), /de vastgelegde keuze ONTBREEKT/, `verwachte grond niet gevonden: ${alleFouten(r)}`);
  assert.equal(r.variant, null);
});

/* ===========================================================================
   6 · DE TWEE AFLEIDINGEN OP DE GRENS
   ========================================================================= */

test('lijstUitBron onderscheidt ONTBREKEND van LEEG', async () => {
  const { lijstUitBron } = await poort();
  assert.equal(lijstUitBron('const ANDERS = [];', 'INTERNE_WORTELPADEN'), null, 'een ontbrekende declaratie hoort null te geven');
  assert.deepEqual(lijstUitBron('export const INTERNE_WORTELPADEN = [];', 'INTERNE_WORTELPADEN'), [], 'een lege lijst hoort een lege lijst te geven');
  assert.deepEqual(lijstUitBron("const L = ['a', 'b'];", 'L'), ['a', 'b']);
  assert.deepEqual(lijstUitBron("const L = ['a', ['b', 'c'], 'd'];", 'L'), ['a', 'b', 'c', 'd'], 'een geneste lijst hoort meegeteld te worden');
  assert.deepEqual(lijstUitBron("const L = ['a[]'];", 'L'), ['a[]'], 'een haak IN een tekenreeks hoort de lijst niet af te sluiten');
  assert.deepEqual(lijstUitBron("const L = ['a'];\nconst M = ['b'];", 'M'), ['b']);
});

test('eersteSegment leest een PAD en geen woord', async () => {
  const { eersteSegment } = await poort();
  assert.equal(eersteSegment('/beheer/'), 'beheer');
  assert.equal(eersteSegment('/beheer'), 'beheer');
  assert.equal(eersteSegment('beheer/index.html'), 'beheer');
  assert.equal(eersteSegment('./beheer/'), 'beheer');
  assert.equal(eersteSegment('/beheer/?x=1#top'), 'beheer');
  assert.equal(eersteSegment('https://www.vibeenergy.nl/beheer/'), 'beheer');
  assert.equal(eersteSegment('//www.vibeenergy.nl/beheer/'), 'beheer');
  assert.equal(eersteSegment('/energiebeheer/'), 'energiebeheer', 'een langere naam is een ANDER pad');
  assert.equal(eersteSegment('/kennis/beheer/'), 'kennis', 'alleen het EERSTE segment telt');
  assert.equal(eersteSegment('#beheer'), null);
  assert.equal(eersteSegment('mailto:iemand@voorbeeld.nl'), null);
  assert.equal(eersteSegment('   '), null);
  assert.equal(eersteSegment('/'), null);
});
