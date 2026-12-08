/* ============================================================================
   TOETS — HET ROTATIE-RUNBOOK VAN §43 IS COMPLEET, EN BLIJFT DAT
   ----------------------------------------------------------------------------
     node --test scripts/release/test/rotatie.test.mjs

   HET GAT. §43 vraagt "Bereid de daadwerkelijke productiesleutelrotatie
   volledig voor." `docs/RELEASE-VOORWAARDEN.md` V7 markeerde de intrekking
   als blokkerende voorwaarde en noemde twee wegen met één controlecommando,
   maar geen runbook: niet welke sleutel, niet waar hij is gezet, niet welke
   diensten na rotatie moeten worden bijgewerkt, en niet hoe daarna wordt
   geverifieerd dat de oude waarde nergens meer geldig is.

   WAAROM DEZE TOETS NIET DE TEKST LEEST MAAR DE CODE. Een runbook met een
   lijst van diensten veroudert stil: er komt een lezer van de sleutel bij, de
   lijst noemt die niet, en na een rotatie draait één dienst door met een
   waarde die niemand meer kent. Niets wordt daar rood van. Deze toets leidt
   de lezers daarom uit de CODE af en legt die op het runbook — en in de
   andere richting: een pad in het runbook dat de sleutel niet leest, zet
   iemand bij een rotatie op een dwaalspoor.

   DE MUTATIEPROEF ONDERAAN IS HET BEWIJS DAT DIT WERKT. Zij voegt een
   verzonnen lezer toe aan een KOPIE van de boom en eist dat de poort dan rood
   staat. Een poort die nul keer treft, meet niets.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, cpSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

import {
  meet, lezersUitCode, runbookPaden, VEREISTE_ONDERDELEN, BUITEN_DE_LIJST, SLEUTELNAAM,
} from '../rotatie.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/* ========================================================================== */
describe('het runbook bestaat en draagt elke stap die §43 eist', () => {
  test('de poort staat op COMPLEET', () => {
    const r = meet();
    assert.equal(r.ok, true,
      `ontbrekende lezers: ${r.ontbreken.join(', ') || 'geen'}; overbodige paden: `
      + `${r.overbodig.join(', ') || 'geen'}; missende onderdelen: `
      + `${(r.missende_onderdelen || []).join(', ') || 'geen'}`);
  });

  test('elk vereist onderdeel staat in het runbook', () => {
    const r = meet();
    const missend = r.onderdelen.filter((o) => !o.aanwezig).map((o) => o.naam);
    assert.deepEqual(missend, [], `ontbreekt in het runbook: ${missend.join(', ')}`);
  });

  test('de twee controlestappen die een rotatie bewijzen, staan er beide', () => {
    /* STAP 5 en STAP 6 zijn het hart van §43: dat de nieuwe waarde werkt EN
       dat de oude nergens meer geldig is. Een runbook met alleen de eerste
       bewijst niets — dan kan er een tweede proces met de oude omgeving
       doorlopen. */
    const namen = VEREISTE_ONDERDELEN.map((o) => o.naam);
    assert.ok(namen.some((n) => /NIEUWE waarde/.test(n)), 'de nieuwe-waardecontrole is geen vereiste');
    assert.ok(namen.some((n) => /OUDE waarde/.test(n)), 'de oude-waardecontrole is geen vereiste');
  });

  test('het runbook staat in het document dat de poort leest', () => {
    const b = runbookPaden();
    assert.equal(b.ok, true, b.waarom);
    assert.ok(b.paden.length >= 4, `het runbook noemt ${b.paden.length} paden; verwacht de lezerstabel`);
  });

  test('een ontbrekend document is NIET GEMETEN en geen compleet runbook', () => {
    const r = meet({ pad: join(WORTEL, 'een-document-dat-niet-bestaat.md') });
    assert.equal(r.ok, false);
    assert.match(r.waarom, /bestaat niet/);
  });

  test('een document ZONDER runbookkop is NIET GEMETEN', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-rotatie-'));
    try {
      const pad = join(map, 'zonder.md');
      writeFileSync(pad, '# Een document zonder runbook\n\nNiets te zien hier.\n');
      const r = meet({ pad });
      assert.equal(r.ok, false);
      assert.match(r.waarom, /ROTATIE-RUNBOOK/);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });
});

/* ========================================================================== */
describe('de lezers komen uit de code en niet uit de tekst', () => {
  test('er is minstens één lezer — anders meet de poort niets', () => {
    const { lezers } = lezersUitCode();
    assert.ok(lezers.length > 0, 'geen enkele lezer gevonden; dan is de hele vergelijking leeg');
  });

  test('de API-dienst staat erbij — dat is de lezer die een rotatie raakt', () => {
    const { lezers } = lezersUitCode();
    assert.ok(lezers.some((l) => l.pad === 'api/rapport/beheer.js'),
      `api/rapport/beheer.js staat niet in de lezers: ${lezers.map((l) => l.pad).join(', ')}`);
  });

  test('elke uitzondering draagt een reden', () => {
    for (const u of BUITEN_DE_LIJST) {
      assert.ok(String(u.reden || '').length > 15,
        `de uitzondering ${u.patroon.source} draagt geen leesbare reden`);
    }
  });

  test('de poort meldt zijn EIGEN bron niet als lezer', () => {
    /* VALKUIL 1: een poort die zijn eigen bron leest. Dit bestand en
       `rotatie.mjs` noemen de sleutelnaam allebei. */
    const { lezers } = lezersUitCode();
    for (const l of lezers) {
      assert.ok(!/^scripts\/release\/rotatie\.mjs$/.test(l.pad), 'de poort meldt zichzelf');
      assert.ok(!/\.test\.mjs$/.test(l.pad), `een toetsbestand staat in de lezers: ${l.pad}`);
    }
  });

  test('de indexvorm env[\'…\'] valt niet buiten de meting', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-rotatie-vorm-'));
    try {
      execFileSync('git', ['init', '-q', '-b', 'hoofd'], { cwd: map });
      writeFileSync(join(map, 'dienst.mjs'), `const s = process.env['${SLEUTELNAAM}'];\n`);
      execFileSync('git', ['add', 'dienst.mjs'], { cwd: map });
      const { lezers } = lezersUitCode({ wortel: map });
      assert.deepEqual(lezers.map((l) => l.pad), ['dienst.mjs'],
        'de indexvorm wordt niet als lezer herkend; dan valt zij stil buiten een rotatie');
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('een bestand dat de NAAM alleen noemt, is geen lezer', () => {
    /* Anders meldt de poort elk document en elke toelichting als dienst, en
       wordt de lijst onleesbaar. */
    const map = mkdtempSync(join(tmpdir(), 'vibe-rotatie-noemt-'));
    try {
      execFileSync('git', ['init', '-q', '-b', 'hoofd'], { cwd: map });
      writeFileSync(join(map, 'uitleg.mjs'), `/* ${SLEUTELNAAM} staat in de omgeving. */\n`);
      execFileSync('git', ['add', 'uitleg.mjs'], { cwd: map });
      const { lezers } = lezersUitCode({ wortel: map });
      assert.deepEqual(lezers, []);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });
});

/* ========================================================================== */
describe('MUTATIEPROEF — de poort treft werkelijk', () => {
  /**
   * Een wegwerpkopie van de boom met alles wat de poort leest.
   *
   * ZOWEL DE LEZERS ALS ELK PAD UIT HET RUNBOOK, en dat is geen overdaad: de
   * poort meet BEIDE richtingen. Mijn eerste versie kopieerde alleen de
   * lezers, en dan meldde de poort de overige runbookpaden terecht als
   * "bestaat niet" — de basislijn was dus al rood en de mutatie bewees niets.
   */
  function wegwerpBoom() {
    const map = mkdtempSync(join(tmpdir(), 'vibe-rotatie-mutatie-'));
    execFileSync('git', ['init', '-q', '-b', 'hoofd'], { cwd: map });
    mkdirSync(join(map, 'docs'), { recursive: true });
    cpSync(join(WORTEL, 'docs', 'RELEASE-VOORWAARDEN.md'), join(map, 'docs', 'RELEASE-VOORWAARDEN.md'));

    const paden = new Set([
      ...lezersUitCode().lezers.map((l) => l.pad),
      ...runbookPaden().paden,
    ]);
    for (const pad of paden) {
      const doel = join(map, pad);
      mkdirSync(dirname(doel), { recursive: true });
      /* De ECHTE inhoud, zodat de poort hetzelfde ziet als in deze boom. */
      cpSync(join(WORTEL, pad), doel);
    }
    execFileSync('git', ['add', '-A'], { cwd: map });
    return map;
  }

  test('een NIEUWE lezer die niet in het runbook staat, maakt de poort rood', () => {
    const map = wegwerpBoom();
    try {
      const schoon = meet({ wortel: map, pad: join(map, 'docs', 'RELEASE-VOORWAARDEN.md') });
      assert.equal(schoon.ok, true, `de wegwerpboom is al niet compleet: ${JSON.stringify(schoon.ontbreken)}`);

      mkdirSync(join(map, 'scripts', 'nieuw'), { recursive: true });
      writeFileSync(join(map, 'scripts', 'nieuw', 'extra-dienst.mjs'),
        `const s = process.env.${SLEUTELNAAM};\n`);
      execFileSync('git', ['add', '-A'], { cwd: map });

      const na = meet({ wortel: map, pad: join(map, 'docs', 'RELEASE-VOORWAARDEN.md') });
      assert.equal(na.ok, false, 'een nieuwe lezer buiten het runbook komt er stil door');
      assert.ok(na.ontbreken.includes('scripts/nieuw/extra-dienst.mjs'),
        `de nieuwe lezer staat niet in de bevindingen: ${na.ontbreken.join(', ')}`);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('een runbook met een weggehaalde controlestap maakt de poort rood', () => {
    const map = wegwerpBoom();
    try {
      const pad = join(map, 'docs', 'RELEASE-VOORWAARDEN.md');
      const tekst = readFileSync(pad, 'utf8');
      /* STAP 6 eruit: de controle dat de OUDE waarde niet meer geldig is. Dat
         is precies de stap die in een rotatie het vaakst overblijft. */
      writeFileSync(pad, tekst.replace(/\*\*STAP 6 ·/, '**Een losse opmerking ·'));
      const na = meet({ wortel: map, pad });
      assert.equal(na.ok, false, 'een runbook zonder de oude-waardecontrole leest als compleet');
      assert.ok((na.missende_onderdelen || []).some((n) => /OUDE waarde/.test(n)),
        `de missende stap staat niet in de bevindingen: ${(na.missende_onderdelen || []).join(', ')}`);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('een runbook met een pad dat de sleutel niet leest, maakt de poort rood', () => {
    const map = wegwerpBoom();
    try {
      const pad = join(map, 'docs', 'RELEASE-VOORWAARDEN.md');
      const tekst = readFileSync(pad, 'utf8');
      writeFileSync(pad, tekst.replace(
        '| `api/rapport/beheer.js` | 38 |',
        '| `scripts/een/pad-dat-niet-bestaat.mjs` | 1 |\n| `api/rapport/beheer.js` | 38 |',
      ));
      const na = meet({ wortel: map, pad });
      assert.equal(na.ok, false, 'een verzonnen pad in het runbook komt er stil door');
      assert.ok(na.overbodig.includes('scripts/een/pad-dat-niet-bestaat.mjs'),
        `het verzonnen pad staat niet in de bevindingen: ${na.overbodig.join(', ')}`);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });
});
