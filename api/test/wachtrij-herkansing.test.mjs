/* ============================================================================
   TOETS — EEN WACHTENDE HERKANSING HOUDT HET PROCES IN LEVEN
   ----------------------------------------------------------------------------
   DEZE TOETS BESTAAT OM ÉÉN GEMETEN DEFECT, en het is een van de stilste soort.

   `Wachtrij.#voerUit()` deed `klok.unref?.()` op de HERKANSINGSklok. In een
   server valt dat niet op: de luisterende socket houdt de gebeurtenislus open,
   dus de herkansing gaat na de wachttijd gewoon af.

   In een EENMALIG PROCES is het fataal en het geeft geen fout. Een ge-unref'te
   timer houdt de lus niet open, dus zodra er niets anders te doen is, eindigt
   het proces TERWIJL er een herkansing in de wacht staat. Gemeten op
   `scripts/sync/scheduler/cli.mjs acceptatie`: exitcode 13 met
   "Detected unsettled top-level await", zonder enige uitvoer. Het werk
   verdween en er stond geen fout.

   WAAROM GEEN VAN DE 105 TOETSEN DIT VOND, en dat is de reden dat deze toets
   een KINDPROCES start: de node:test-runner houdt de gebeurtenislus zelf open.
   In een toets gedraagt een ge-unref'te timer zich dus precies als een gewone,
   en elke toets binnen de runner blijft groen. Alleen een echt eenmalig proces
   laat het verschil zien.

   DE MUTATIEPROEF ZIT IN DE TOETS ZELF. Hij draait hetzelfde scenario twee
   keer: één keer met de wachtrij zoals zij is, en één keer met een nabootsing
   die de klok WEL unreft. Die tweede hoort te sterven. Zonder dat zou deze
   toets ook groen zijn als het defect terugkomt.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { Wachtrij } from '../rapport/wachtrij.js';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/* Het scenario als los programma. Eén taak die de eerste keer faalt en de
   tweede keer slaagt; het programma drukt alleen bij SUCCES iets af. Sterft het
   proces voor de herkansing, dan is de uitvoer leeg — en dat is precies het
   defect. */
function programma({ unref }) {
  return `
import { Wachtrij } from ${JSON.stringify(join(WORTEL, 'api', 'rapport', 'wachtrij.js'))};

let pogingen = 0;
const rij = new Wachtrij(async () => {
  pogingen += 1;
  if (pogingen === 1) throw new Error('de eerste poging faalt met opzet');
  return { ok: true, pogingen };
}, { gelijktijdig: 1, pogingen: 2, tijdslimietMs: 5000 });

rij.on('klaar', ({ uitkomst }) => {
  console.log('GESLAAGD na ' + uitkomst.pogingen + ' poging(en)');
});
${unref ? `
/* DE NABOOTSING VAN HET DEFECT. De wachtrij zelf is hersteld, dus het defect
   wordt hier opnieuw gezet door elke wachtende herkansingsklok te unreffen —
   precies wat de oude regel deed. */
const oorspronkelijk = rij.herkansingsklokken.add.bind(rij.herkansingsklokken);
rij.herkansingsklokken.add = (klok) => { klok.unref?.(); return oorspronkelijk(klok); };
` : ''}
rij.bied({ id: 'proef' });
`;
}

function draaiProgramma(bron) {
  const r = spawnSync('node', ['--input-type=module', '-e', bron], {
    cwd: WORTEL, encoding: 'utf8', timeout: 30000,
  });
  return { code: r.status, uit: (r.stdout || '').trim(), fout: (r.stderr || '').trim() };
}

/* ========================================================================== */
describe('de herkansingsklok in een EENMALIG proces', () => {
  test('het proces blijft leven tot de herkansing is afgegaan', () => {
    const r = draaiProgramma(programma({ unref: false }));
    assert.match(r.uit, /GESLAAGD na 2 poging\(en\)/,
      'het kindproces drukte de geslaagde herkansing NIET af.\n'
      + `  exitcode: ${r.code}\n  stdout: ${JSON.stringify(r.uit)}\n  stderr: ${r.fout.slice(0, 300)}\n`
      + '  Staat er `klok.unref?.()` op de herkansingsklok in api/rapport/wachtrij.js? '
      + 'Dan eindigt een eenmalig proces terwijl er werk in de wacht staat, en het doet dat STIL.');
    assert.equal(r.code, 0, `exitcode ${r.code}; stderr: ${r.fout.slice(0, 300)}`);
  });

  test('MET unref sterft hetzelfde proces — de mutatieproef', () => {
    /* Zonder deze haak zou de toets hierboven ook groen zijn als het defect
       terugkomt, want hij meet alleen dat het GOED gaat. */
    const r = draaiProgramma(programma({ unref: true }));
    assert.doesNotMatch(r.uit, /GESLAAGD/,
      'met een ge-unref\'te herkansingsklok kwam de herkansing TOCH af. Dan meet deze toets niet '
      + 'wat zij denkt te meten: controleer of de nabootsing nog de juiste klok raakt.');
  });

  test('de bron draagt GEEN unref op de herkansingsklok', () => {
    /* Een haak op de BRON naast de haak op het gedrag. De gedragstoets vangt
       het defect; deze vangt een herintroductie die er net anders uitziet —
       bijvoorbeeld `setTimeout(...).unref()` op één regel. */
    const bron = readFileSync(join(WORTEL, 'api', 'rapport', 'wachtrij.js'), 'utf8');
    const code = bron.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const herkansingsblok = /nogEenKeer\)\s*\{([\s\S]*?)\n\s{6}\}/.exec(code);
    assert.ok(herkansingsblok, 'het herkansingsblok is niet meer te vinden; werk deze toets bij');
    assert.doesNotMatch(herkansingsblok[1], /\.unref\s*\(/,
      'er staat weer een unref() in het herkansingsblok. Een wachtende herkansing is WERK, en een '
      + 'proces met werk mag niet eindigen.');

    /* En de tijdslimietklok mag hem WEL houden — die races tegen een belofte
       die zelf de lus openhoudt, en hij bestaat om een hang te breken. Deze
       haak staat er zodat niemand hem "voor de consistentie" ook weghaalt. */
    assert.match(code, /tijdslimiet[\s\S]{0,400}?\.unref\?\.\(\)/,
      'de tijdslimietklok heeft zijn unref() verloren; dan houdt elke tijdslimiet het proces open');
  });
});

/* ========================================================================== */
describe('stop() ruimt wachtende herkansingen op', () => {
  test('een wachtende herkansing is te tellen en te stoppen', async () => {
    let pogingen = 0;
    const rij = new Wachtrij(async () => {
      pogingen += 1;
      throw new Error('faalt altijd');
    }, { gelijktijdig: 1, pogingen: 3, tijdslimietMs: 5000 });

    const gewacht = new Promise((klaar) => { rij.once('herkansing', klaar); });
    rij.bied({ id: 'a' });
    await gewacht;

    assert.equal(rij.toestand().herkansingen_in_de_wacht, 1,
      'een wachtende herkansing wordt niet geteld; dan leest een beheerscherm een lege rij terwijl '
      + 'er werk terugkomt');

    const uit = rij.stop();
    assert.equal(uit.gestopt, 1);
    assert.equal(rij.toestand().herkansingen_in_de_wacht, 0);

    /* EN DE TAAK VERDWIJNT NIET STIL. Dat is de hele les van het defect
       hierboven: werk dat wegvalt zonder spoor is erger dan werk dat faalt. */
    assert.ok(rij.toestand().uitzonderingen >= 1,
      'de afgebroken herkansing staat niet in de uitzonderingenlijst; dan is zij stil verdwenen');
    assert.equal(pogingen, 1);
  });
});
