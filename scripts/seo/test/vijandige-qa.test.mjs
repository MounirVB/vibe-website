/* ============================================================================
   DE VIJANDIGE QA LIEP BUITEN DE ACCEPTATIE OM, EN DAT IS HOE ZIJ TWEE
   RELEASES LANG NIETS KON MELDEN
   ----------------------------------------------------------------------------
   `scripts/seo/qa-vijandig.mjs` hing aan GEEN ENKEL releasecriterium. Nagemeten
   op ce1512b0 met grep: hij komt niet voor in `scripts/release/**`, niet in
   `scripts/oplevering.mjs` en niet in `scripts/toets.mjs`. Hij werd dus alleen
   met de hand gedraaid, en toen dat op 6 december 2026 voor het eerst sinds
   lang gebeurde, meldde hij 3 van 21.

   DIT BESTAND HANGT HEM IN DE REGULIERE SUITE. `scripts/toets.mjs` zoekt elk
   `*.test.mjs` zelf op (zie de kop van dat bestand), dus een toetsbestand hier
   is genoeg; er hoeft geen lijst te worden bijgewerkt.

   ============================= DE DUURAFWEGING =============================
   De volle vijandige QA bouwt 22 kopieën van de werkboom en draait in elk
   daarvan de SEO-keten plus de audit. TWEE KEER GEMETEN op 7 december 2026 op
   deze machine, en het verschil hoort erbij:

     2 min 18 s   rustige machine
     4 min 48 s   terwijl een andere sessie in een andere werkboom de volle
                  `node --test` draaide

   IN DE SUITE KOST HIJ VEEL MINDER DAN DAT, want `node --test` draait de
   bestanden gelijktijdig. Beide kanten zelf gemeten op 7 december 2026 door dit
   bestand weg te halen en de suite opnieuw te draaien:

     zonder dit bestand   8024 toetsen · 8019 geslaagd · 0 rood · 5 skipped · 3 min 45 s
     met dit bestand      8030 toetsen · 8025 geslaagd · 0 rood · 5 skipped · 6 min 06 s
                          waarvan de volle vijandige QA zelf 4 min 19 s besloeg

   Zes toetsen erbij, twee minuten en twintig seconden wandklok erbij. De machine
   was niet in beide runs gelijk belast — er draaide een andere sessie — dus die
   2:21 is een bovengrens en geen vast getal. Veertig minuten zou betekenen dat
   niemand de suite nog draait en dan is de winst negatief; dit is te verdedigen.

   `uitvoer/` wordt met opzet niet meegekopieerd — 58 MB per kopie die geen
   enkele poort leest. Zonder die uitzondering was dit wél een slechte ruil.

   DE KEUZE: de volle run gaat erin, als ÉÉN subprocestoets. Niet een
   handgekozen deelverzameling, want dan moet iemand beslissen welke scenario's
   "de belangrijkste" zijn en precies die keuze verouderde hier al eens. Niet
   een nagebouwde variant, want dan toetst de suite een tweede implementatie.
   De scenario's draaien in één proces, dus de kosten zijn additief en niet
   vermenigvuldigd met het aantal toetsbestanden.

   DE DRIE SNELLE TOETSEN ERNAAST zijn er omdat zij de HARNASDEFECTEN vastzetten
   die de uitslag 3/21 veroorzaakten. Zij kosten samen geen meetbare tijd en zij
   falen aantoonbaar zonder de reparatie — dat is per defect in de kop van de
   betreffende toets vastgelegd.
   ========================================================================== */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

import {
  SCENARIOS,
  POORTINVENTARIS,
  genesteWebmappen,
  heeftPoorttabel,
  poortFaalt,
  poortinventaris,
} from '../qa-vijandig.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = resolve(HIER, '..', '..', '..');
const QA = join(WORTEL, 'scripts', 'seo', 'qa-vijandig.mjs');
const AUDIT = join(WORTEL, 'scripts', 'seo', 'audit.mjs');

/* ========================================================================== */
describe('de vijandige QA hangt in de acceptatie', () => {
  /* Zonder deze toets kon de machinerie bij import al gaan draaien; met de
     hoofdmodulegrendel moet een import stil zijn. Dat de import hierboven
     slaagde en niets heeft afgedrukt, is al het halve bewijs; dit zet het
     aantal scenario's vast tegen stille krimp. */
  test('alle 21 scenario\'s zijn importeerbaar zonder iets te draaien', () => {
    assert.equal(SCENARIOS.length, 21, 'het aantal vijandige scenario\'s is gewijzigd');
    for (const sc of SCENARIOS) {
      assert.ok(sc.naam, 'een scenario zonder naam');
      assert.equal(typeof sc.breek, 'function', `${sc.naam}: geen breek()`);
      assert.ok(
        typeof sc.poort === 'number' || sc.eigenToets === true,
        `${sc.naam}: noemt geen poort en heeft geen eigen toets — dit scenario kan niets afkeuren`
      );
      if (sc.eigenToets) assert.equal(typeof sc.toets, 'function', `${sc.naam}: eigenToets zonder toets()`);
    }
  });

  test('de poortinventaris van audit.mjs klopt met de tweede telling', () => {
    const inv = poortinventaris();
    assert.deepEqual(inv.nietVerplicht, [], 'er staat een poort op niet-verplicht');
    assert.equal(inv.aantal, POORTINVENTARIS, inv.klachten.join(' · '));
  });
});

/* ========================================================================== */
describe('de harnasdefecten die de uitslag 3 van 21 veroorzaakten', () => {
  /* ==========================================================================
     DEFECT 1 — audit.mjs deed NIETS zodra zijn pad een symlink droeg
     --------------------------------------------------------------------------
     De grendel onderaan audit.mjs vergeleek `resolve(process.argv[1])` met
     `fileURLToPath(import.meta.url)`. `resolve()` volgt geen symlinks, de
     modulelader wel. In een `mkdtempSync(tmpdir())`-map op macOS (`/var` →
     `/private/var`) liepen die twee uiteen: geen poort draaide, er kwam geen
     tabel en het script gaf exit 0.

     DEZE TOETS FAALT AANTOONBAAR ZONDER DE REPARATIE. Nagemeten door de
     reparatie tijdelijk terug te draaien: zonder haar is de uitvoer leeg en
     `heeftPoorttabel()` onwaar; met haar staan er 20 poortrijen in.
     ======================================================================== */
  test('audit.mjs levert zijn tabel ook via een pad met een symlink erin', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-symlinkpad-'));
    try {
      symlinkSync(WORTEL, join(map, 'boom'), 'dir');
      const r = spawnSync(process.execPath, [join(map, 'boom', 'scripts', 'seo', 'audit.mjs')], {
        cwd: WORTEL, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
      });
      const uit = `${r.stdout || ''}${r.stderr || ''}`;
      assert.ok(
        heeftPoorttabel(uit),
        'audit.mjs leverde geen poorttabel via een symlinkpad — de hoofdmodulegrendel vergelijkt weer twee '
        + `verschillende paden. Exit ${r.status}, uitvoer: ${uit.slice(0, 300) || '(leeg)'}`
      );
      const rijen = [...uit.matchAll(/^\s*(\d+)\s+\S.*\s(PASS|FAIL)\s/gm)];
      assert.equal(rijen.length, POORTINVENTARIS, 'niet alle poorten draaiden via het symlinkpad');
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  });

  /* ==========================================================================
     DEFECT 2 — de kopie miste de mappen die poort 7 en 13 nodig hebben
     --------------------------------------------------------------------------
     `versKopie()` kopieerde een GEPINDE lijst geneste mappen. `aanvraag/` en
     `beheer/` stonden er niet in, dus stonden poort 7 (405 dode links naar
     /aanvraag) en poort 13 (aanvraag.html ontbreekt) in élke kopie al rood.

     DEZE TOETS LEEST GEEN LIJST UIT HET BESTAND. Hij vraagt git welke mappen
     webbestanden dragen en eist dat de kopieerder ze alle noemt; een nieuwe map
     die morgen wordt toegevoegd valt hier dus ook onder. `uitvoer/` is de enige
     uitzondering en die staat met reden in NIET_NODIG — vandaar dat zij hier
     bij naam wordt overgeslagen en niet stilzwijgend.
     ======================================================================== */
  test('de kopie draagt elke gevolgde map met webbestanden', () => {
    const gevolgd = execFileSync('git', ['-C', WORTEL, 'ls-files', '-z'], {
      encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
    }).split('\0').filter(Boolean);

    const NODIG = ['data', 'scripts', 'docs', 'vibe', 'img', 'assets', 'api', 'intelligence'];
    const verwacht = new Set();
    for (const f of gevolgd) {
      const i = f.indexOf('/');
      if (i < 0) continue;
      const top = f.slice(0, i);
      if (NODIG.includes(top) || top === 'uitvoer') continue;
      if (!/\.(html|txt|xml|json|css|js)$/.test(f)) continue;
      verwacht.add(top);
    }
    const gekregen = new Set(genesteWebmappen(gevolgd));
    const gemist = [...verwacht].filter((d) => !gekregen.has(d)).sort();
    assert.deepEqual(gemist, [], `de kopie zou deze mappen niet meenemen: ${gemist.join(', ')}`);
    /* En de twee die het defect aantoonden, bij naam: een lege verwachting zou
       deze toets anders gratis groen maken. */
    for (const d of ['aanvraag', 'beheer']) {
      assert.ok(gekregen.has(d), `${d}/ staat in git maar zou niet in de kopie komen`);
    }
  });

  /* ==========================================================================
     DEFECT 3 — "poort N bleef GROEN" werd ook gezegd als er niets was gemeten
     --------------------------------------------------------------------------
     `poortFaalt()` kende twee uitkomsten en de tweede was een OORDEEL OVER
     POORT N. Zonder tabel gaf zij dat oordeel alsnog: zeventien onware
     gebreken over zeventien poorten die niet waren aangeroepen. De derde
     uitkomst is NIET GEMETEN, en zij noemt poort n niet groen.
     ======================================================================== */
  test('zonder poorttabel is de uitkomst NIET GEMETEN en geen oordeel over de poort', () => {
    const leeg = poortFaalt({ code: 0, uit: '' }, 5);
    assert.equal(leeg.ok, false);
    assert.equal(leeg.gemeten, false);
    assert.match(leeg.waarom, /NIET GEMETEN/);
    assert.ok(!/bleef GROEN/.test(leeg.waarom), 'een lege uitvoer mag geen oordeel over de poort opleveren');

    /* En hij moet nog steeds GROEN kunnen aanwijzen als er WEL een tabel is.
       Zonder deze helft kan de toets hierboven niet onwaar worden. */
    const groen = [
      'VIBE ENERGY — SEO/GEO-POORT',
      ' 5  Canonical-conflicten                              PASS     niets aan de hand',
      'EINDOORDEEL POORT = PASS',
    ].join('\n');
    const g = poortFaalt({ code: 0, uit: groen }, 5);
    assert.equal(g.ok, false);
    assert.match(g.waarom, /bleef GROEN/);

    const rood = [
      'VIBE ENERGY — SEO/GEO-POORT',
      ' 5  Canonical-conflicten                              FAIL     twee dezelfde canonicals',
      'EINDOORDEEL POORT = FAIL (1 verplichte poorten)',
    ].join('\n');
    const r = poortFaalt({ code: 1, uit: rood }, 5);
    assert.equal(r.ok, true, r.waarom);
  });
});

/* ========================================================================== */
describe('de volle vijandige QA', () => {
  /* De hele run als subproces, met zijn eigen exitcode als oordeel. Gemeten
     duur: 2 min 18 s rustig, 4 min 48 s onder een parallelle suite. De grens
     hieronder is geen prestatie-eis maar een vangnet tegen een harnas dat
     vastloopt; hij staat ruim boven beide metingen zodat een tragere of
     bezettere machine hem niet rood maakt. */
  test('alle 21 scenario\'s vangen hun defect', { timeout: 20 * 60 * 1000 }, () => {
    const r = spawnSync(process.execPath, [QA], {
      cwd: WORTEL, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024,
    });
    const uit = `${r.stdout || ''}${r.stderr || ''}`;

    /* Eerst de nulmeting: stond de schone kopie al niet goed, dan zegt de
       uitslag van de scenario's niets en moet de melding dát noemen. */
    assert.ok(
      /^nulmeting: schone kopie, \d+ poortrijen, alle PASS, exit 0$/m.test(uit),
      `de nulmeting van de vijandige QA is niet schoon:\n${uit.slice(0, 2000)}`
    );

    const regel = (uit.match(/^VIJANDIGE QA = .*$/m) || [])[0] || '(geen eindregel)';
    const m = regel.match(/\((\d+)\/(\d+) scenario/);
    assert.ok(m, `de vijandige QA gaf geen telling af: ${regel}\n${uit.slice(-2000)}`);
    assert.equal(
      Number(m[1]), Number(m[2]),
      `${regel}\n${uit.split('Deze scenario\'s hebben hun defect NIET gevangen:')[1] || uit.slice(-2000)}`
    );
    assert.equal(Number(m[2]), SCENARIOS.length, 'er draaiden minder scenario\'s dan er zijn');
    assert.equal(r.status, 0, `de vijandige QA gaf exit ${r.status} terwijl alles groen meldde`);
  });
});
