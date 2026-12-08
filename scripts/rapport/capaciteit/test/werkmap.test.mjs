/* ============================================================================
   TOETS — DE CAPACITEITSVOORRAAD STAAT IN DE WERKMAP VAN DE SCHEDULER
   ----------------------------------------------------------------------------
   HET GAT, GEMETEN OP 2026-12-07 in deze werkboom. `voorraadpad()` had
   `join(WORTEL, '.sync')` als vaste terugval, terwijl de scheduler zijn
   werkmap bepaalt met `process.env.SYNC_WERKMAP || join(WORTEL, '.sync')`
   (scripts/sync/scheduler/opslag.mjs · STANDAARD_WERKMAP). Met SYNC_WERKMAP
   naar een map buiten de repository:

     STANDAARD_WERKMAP  /…/T/volumesim-ZqonYR
     voorraadpad()      <repo>/.sync/capaciteit/voorraad.json
     voorraad ONDER de werkmap van de scheduler?  NEE

   WAT DAT KOST. §11 wil de verversing als uurlijkse dienst, en het
   deploymentplan zet die neer met SYNC_WERKMAP op een VOLUME omdat een
   container bij elke uitrol verdwijnt. Met de oude terugval landde de werkkopie
   dan alsnog in de container: na de eerstvolgende uitrol staat de voorraad
   weer op ONTBREEKT en is de gemeten toestand terug — zeven dagen oud bij een
   houdbaarheid van één dag.

   WAT HIER WORDT GETOETST IS DE EIGENSCHAP EN NIET HET PAD. Nergens in dit
   bestand staat een verwachte map of een regelnummer; er staat dat het pad van
   de voorraad ONDER de werkmap van de scheduler valt, en die werkmap wordt bij
   de scheduler OPGEVRAAGD. Komt daar een andere regel, dan beweegt deze toets
   mee in plaats van te verouderen.

   DE DERDE STAND DOET MEE. Met SYNC_WERKMAP UITgezet moet het pad nog altijd
   onder `<repo>/.sync` liggen: `scripts/release/herstelproef.mjs` en elke
   lokale draai nemen dat aan, en een reparatie die dat verschuift zou meer
   breken dan zij repareert.

   ZONDER DE REPARATIE FAALT DIT BESTAND AANTOONBAAR, en dat is per reparatie
   apart gemeten op 2026-12-07:

     alle drie de reparaties aan                       13/13 PASS
     `standaardWerkmap()` terug op de vaste terugval   4 PASS /  4 FAIL (van 8)
     `capaciteitstaak({ echtOphalen })` zonder werkmap 7 PASS /  1 FAIL (van 8)
     `werkkopieMagHier()` altijd `true`               10 PASS /  3 FAIL (van 13)

   Elke meting is gedaan door die ene regel tijdelijk terug te zetten en daarna
   te herstellen. Drie reparaties, drie onafhankelijke uitslagen: geen van de
   toetsenblokken leunt op een ander.

   DE DERDE METING HEEFT DE INBREUK ZELF LATEN ZIEN. Met de grendel uit schreef
   `vernieuwVoorraad({ werkmap: data/geo })` werkelijk een werkkopie van
   123.847.813 B naar `data/geo/capaciteit/voorraad.json` — een GEVOLGD pad, van
   een bron waarvan OPSLAG op ONBEVESTIGD staat. Dat bestand is daarna
   verwijderd en is nooit aan de index toegevoegd. Diezelfde toets duurde zonder
   grendel 10,6 s omdat hij de bron werkelijk op ging halen; mét grendel 20 ms,
   want de weigering staat vóór `laadBestanden()`.

   EN ZIJ SCHRIJFT NIET IN DE WERKBOOM: elke werkmap gaat naar een eigen map
   onder `os.tmpdir()`, die na de toets wordt opgeruimd.
   ========================================================================== */
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import * as VOORRAAD from '../voorraad.mjs';
import { taakregister } from '../../../sync/scheduler/taken.mjs';

const HIER = fileURLToPath(new URL('.', import.meta.url));
const VOORRAADMODULE = resolve(join(HIER, '..', 'voorraad.mjs'));
const SCHEDULEROPSLAG = resolve(join(HIER, '..', '..', '..', 'sync', 'scheduler', 'opslag.mjs'));
/* De wortel van deze werkboom, afgeleid van de plek van dit bestand en niet
   van `process.cwd()`: een toets die vanuit een andere map wordt gestart, moet
   dezelfde boom meten. */
const WERKBOOM = resolve(join(HIER, '..', '..', '..', '..'));

const mappen = [];
const oudeOmgeving = process.env.SYNC_WERKMAP;
afterEach(() => {
  VOORRAAD._vergeetVoorraad();
  if (oudeOmgeving === undefined) delete process.env.SYNC_WERKMAP;
  else process.env.SYNC_WERKMAP = oudeOmgeving;
  while (mappen.length) {
    const m = mappen.pop();
    try { rmSync(m, { recursive: true, force: true }); } catch { /* al weg */ }
  }
});

/** Een verse map buiten de werkboom, als simulatie van een volumemountpad. */
function verseMap() {
  const m = mkdtempSync(join(tmpdir(), 'vibe-werkmap-'));
  mappen.push(m);
  return m;
}

/** Een voorraad met een meetdatum van vandaag, in de gegeven werkmap. */
function legVoorraad(werkmap, { bronversie = 'proef-1', dagenOud = 0 } = {}) {
  const pad = VOORRAAD.voorraadpad(werkmap);
  mkdirSync(join(werkmap, 'capaciteit'), { recursive: true });
  const dag = new Date(Date.now() - dagenOud * 86400000).toISOString().slice(0, 10);
  writeFileSync(pad, JSON.stringify({
    bronversie, gemeten_op: dag, fouten: [], niet_opgehaald: [],
    bestanden: { proefbestand: { status: 200 } },
  }));
  VOORRAAD._vergeetVoorraad();
  return pad;
}

/**
 * De twee paden, gemeten in een VERS proces met de gegeven omgeving.
 *
 * WAAROM EEN KINDPROCES. `STANDAARD_WERKMAP` in de scheduler is een constante
 * die bij het IMPORTEREN wordt bepaald. Wie hem in dit proces zou importeren en
 * daarna `SYNC_WERKMAP` zet, meet de oude waarde en zou dus een vergelijking
 * maken die altijd klopt — een sonde die niet onwaar kan worden.
 */
function metenIn(omgeving) {
  const code = `
    const o = await import(${JSON.stringify(SCHEDULEROPSLAG)});
    const v = await import(${JSON.stringify(VOORRAADMODULE)});
    process.stdout.write(JSON.stringify({
      werkmap: o.STANDAARD_WERKMAP, voorraad: v.voorraadpad(),
    }));
  `;
  const uit = execFileSync(process.execPath, ['--input-type=module', '-e', code], {
    env: { ...process.env, ...omgeving }, encoding: 'utf8',
  });
  return JSON.parse(uit);
}

/** Valt `kind` onder `ouder`? Geen tekstvergelijking: genormaliseerde paden. */
function valtOnder(kind, ouder) {
  const k = resolve(kind);
  const o = resolve(ouder);
  return k.startsWith(o.endsWith(sep) ? o : o + sep);
}

describe('de voorraad staat onder de werkmap die de scheduler gebruikt', () => {
  test('met SYNC_WERKMAP gezet valt het voorraadpad onder DIE werkmap', () => {
    const volume = verseMap();
    const m = metenIn({ SYNC_WERKMAP: volume });
    assert.equal(resolve(m.werkmap), resolve(volume),
      'de scheduler leest SYNC_WERKMAP niet; dan meet deze toets de verkeerde twee paden');
    assert.ok(valtOnder(m.voorraad, m.werkmap),
      `de voorraad staat op ${m.voorraad} en de werkmap van de scheduler is ${m.werkmap}. `
      + 'Een uurlijkse dienst met SYNC_WERKMAP op een volume schrijft zijn werkkopie dan in de '
      + 'container, en die is na de volgende uitrol weg.');
  });

  test('zonder SYNC_WERKMAP valt het voorraadpad onder dezelfde terugval als de scheduler', () => {
    const m = metenIn({ SYNC_WERKMAP: undefined });
    assert.ok(valtOnder(m.voorraad, m.werkmap),
      'de lokale terugval van de voorraad wijkt af van die van de scheduler; dan leest de '
      + 'herstelproef een andere map dan de cyclus schrijft');
  });

  test('een MEEGEGEVEN werkmap wint van de omgeving', () => {
    const volume = verseMap();
    const eigen = verseMap();
    process.env.SYNC_WERKMAP = volume;
    assert.ok(valtOnder(VOORRAAD.voorraadpad(eigen), eigen),
      'een expliciete werkmap wordt genegeerd; dan schrijft een proefopstelling in de echte map');
    assert.ok(!valtOnder(VOORRAAD.voorraadpad(eigen), volume));
  });

  test('de LEZER vindt wat op de plek van de omgeving ligt', () => {
    const volume = verseMap();
    process.env.SYNC_WERKMAP = volume;
    legVoorraad(volume, { bronversie: 'uit-de-omgeving' });
    const v = VOORRAAD.leesVoorraad();
    assert.ok(v, 'leesVoorraad() geeft null terwijl er een voorraad in de werkmap van de '
      + 'scheduler ligt: schrijver en lezer kijken niet naar dezelfde map');
    assert.equal(v.bronversie, 'uit-de-omgeving');
  });

  test('de STAND wordt over dezelfde map gemeld als waar de voorraad ligt', () => {
    const volume = verseMap();
    process.env.SYNC_WERKMAP = volume;
    legVoorraad(volume, { dagenOud: 0 });
    const s = VOORRAAD.voorraadstand();
    assert.equal(s.stand, VOORRAAD.VOORRAADSTAND.VERS,
      `voorraadstand() meldt ${s.stand} terwijl er een verse voorraad in de werkmap ligt`);
  });

  test('een VEROUDERDE voorraad in de werkmap blijft geweigerd — die grens blijft staan', () => {
    const volume = verseMap();
    process.env.SYNC_WERKMAP = volume;
    legVoorraad(volume, { dagenOud: 7 });
    const s = VOORRAAD.voorraadstand();
    assert.equal(s.stand, VOORRAAD.VOORRAADSTAND.VEROUDERD,
      'een voorraad van zeven dagen bij een houdbaarheid van één dag moet VEROUDERD heten; '
      + 'dat is de weigering die de rapportage zonder capaciteitsgegevens laat en zij hoort te blijven');
    assert.equal(s.ouderdom_dagen, 7);
    assert.ok(s.opdracht, 'een verouderde voorraad zonder opdracht laat de beheerder zonder weg vooruit');
  });
});

/* ============================================================================
   DE DATABRONRECHTEN — EEN WERKKOPIE MAG NIET IN GIT KUNNEN BELANDEN
   ----------------------------------------------------------------------------
   `PER_GEBRUIKSVORM.OPSLAG` van de capaciteitskaart staat op ONBEVESTIGD. Zolang
   het voorraadpad een VASTE puntmap was, was "niet in de repository" een
   eigenschap van de code. Nu de werkmap uit `SYNC_WERKMAP` komt, is het een
   eigenschap van de CONFIGURATIE — en dus iets om te meten.
   ========================================================================== */
describe('de werkkopie mag niet in een gevolgd pad belanden', () => {
  test('een pad BUITEN de repository mag', () => {
    const p = join(verseMap(), 'capaciteit', 'voorraad.json');
    assert.equal(VOORRAAD.werkkopieMagHier(p).ok, true);
  });

  test('het genegeerde .sync in de repository mag — anders breekt elke lokale draai', () => {
    const p = VOORRAAD.voorraadpad(null);
    delete process.env.SYNC_WERKMAP;
    const r = VOORRAAD.werkkopieMagHier(VOORRAAD.voorraadpad(null));
    assert.equal(r.ok, true, `de standaardwerkmap wordt geweigerd: ${r.waarom}`);
    assert.ok(p, 'voorraadpad() gaf niets terug');
  });

  test('een GEVOLGD pad in de repository wordt geweigerd, met de reden erbij', () => {
    const r = VOORRAAD.werkkopieMagHier(
      join(WERKBOOM, 'data', 'geo', 'capaciteit', 'voorraad.json'));
    assert.equal(r.ok, false,
      'een werkkopie van een bron met OPSLAG=ONBEVESTIGD mag niet in een gevolgd pad; '
      + `werkkopieMagHier() zei ${r.ok} met reden "${r.waarom}"`);
    assert.match(r.waarom, /ONBEVESTIGD/,
      'de weigering noemt het recht niet, en dan is zij geen instructie');
    assert.match(r.waarom, /SYNC_WERKMAP|gitignore/,
      'de weigering noemt geen weg vooruit');
  });

  test('de weigering kost NUL verzoeken: zij staat vóór het ophalen', async () => {
    const gevolgd = join(WERKBOOM, 'data', 'geo');
    await assert.rejects(
      () => VOORRAAD.vernieuwVoorraad({ werkmap: gevolgd }),
      /mag hier niet staan/,
      'vernieuwVoorraad() schrijft naar een gevolgd pad in plaats van te weigeren');
  });

  test('de drie standen zijn onderscheiden: true, false en null bestaan alle drie', () => {
    /* GEEN TELLING EN GEEN VINDPLAATS: de EIGENSCHAP dat de functie drietallig
       is. Een sonde die alleen true en false kan geven, laat NIET GEMETEN als
       een antwoord lezen — en dat is in deze boom al een keer een sonde
       omgeslagen. De null-stand wordt gemeten met een onbereikbaar `git`. */
    assert.equal(VOORRAAD.werkkopieMagHier(join(verseMap(), 'v.json')).ok, true);
    assert.equal(
      VOORRAAD.werkkopieMagHier(join(WERKBOOM, 'data', 'geo', 'v.json')).ok, false);
    const geenRepo = mkdtempSync(join(tmpdir(), 'vibe-geenrepo-'));
    mappen.push(geenRepo);
    const r = VOORRAAD.werkkopieMagHier(join(geenRepo, 'v.json'), { wortel: geenRepo });
    assert.equal(r.ok, null,
      `buiten een repository hoort het antwoord NIET GEMETEN te zijn, niet ${r.ok}: ${r.waarom}`);
  });
});

describe('het taakregister geeft de werkmap door aan de capaciteitstaak', () => {
  test('de droge taak meldt de stand van de MEEGEGEVEN werkmap', async () => {
    const eigen = verseMap();
    legVoorraad(eigen, { bronversie: 'uit-de-taak', dagenOud: 0 });
    const reg = taakregister({ echtOphalen: false, werkmap: eigen });
    const op = await reg.capaciteit_voorraad.ophalen({});
    assert.equal(op.waarde.stand, VOORRAAD.VOORRAADSTAND.VERS,
      `de taak meldt ${op.waarde.stand}; zij kijkt dus niet in de werkmap die zij meekreeg`);
    assert.equal(op.waarde.bronversie, 'uit-de-taak');
    assert.equal(op.verzoeken, 0, 'een droge ronde mag nul verzoeken kosten');
  });

  test('zonder werkmap kijkt de taak NIET in die map — anders is doorgeven zinloos', async () => {
    const eigen = verseMap();
    legVoorraad(eigen, { bronversie: 'niet-doorgegeven', dagenOud: 0 });
    const reg = taakregister({ echtOphalen: false });
    const op = await reg.capaciteit_voorraad.ophalen({});
    assert.notEqual(op.waarde.bronversie, 'niet-doorgegeven',
      'de taak vindt een voorraad in een map die zij niet heeft meegekregen; dan meet de vorige '
      + 'toets niets');
  });
});
