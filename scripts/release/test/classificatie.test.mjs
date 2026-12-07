/* ============================================================================
   TOETS — §45 CLASSIFICEERT ELK GEVOLGD BESTAND, OP DE JUISTE NOEMER
   ----------------------------------------------------------------------------
   HET GAT DAT DEZE TOETS MEET. §45 ("Repositorybeveiliging") bestond in deze
   boom alleen als opdrachtregel. De scheiding die er wél was —
   `releasebranch.mjs` controle 2 — gebruikt de uitsluitlijst van
   `railpack.json` als noemer en zoekt uitsluitend in `set.publiek`. Daardoor
   valt `docs/**` per definitie buiten beeld: het zit in `set.intern` en wordt
   dus nooit beoordeeld. Gemeten in deze werkboom: `git ls-files
   docs/strategisch-dossier` volgt 19 bestanden en `git ls-tree origin/main`
   levert daar 0.

   DRIE DINGEN WORDEN HIER GEMETEN, EN GEEN ERVAN IS EEN GETAL UIT HET SCRIPT:

     1 · de negen categorieën komen uit §45 van de OPDRACHT;
     2 · elk gevolgd bestand krijgt er precies één — nul is een bevinding en
         twee kan niet, want de eerste regel wint;
     3 · de noemer is `git ls-files` en niet de uitsluitlijst van de host.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

import {
  categorieenUitOpdracht, classificeer, meet, TOEWIJZING, GESCHIKT, OPDRACHTPAD,
} from '../classificatie.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

const gevolgd = () => spawnSync('git', ['ls-files'], { cwd: WORTEL, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  .stdout.trim().split('\n').filter(Boolean);

/* ========================================================================== */
describe('de negen categorieën komen uit §45 en niet uit dit script', () => {
  test('de opdracht levert een opsomming — anders meet deze toets niets', () => {
    const c = categorieenUitOpdracht();
    assert.equal(c.ok, true, c.waarom);
    assert.ok(c.namen.length >= 2, `§45 leverde ${c.namen.length} categorie(ën)`);
  });

  test('een ontbrekende opdracht is NIET GEMETEN en geen lege lijst', () => {
    const c = categorieenUitOpdracht(join(WORTEL, 'een-bestand-dat-niet-bestaat.md'));
    assert.equal(c.ok, false);
    assert.deepEqual(c.namen, []);
    assert.ok(c.waarom.length > 0, 'er staat geen reden bij');
  });

  test('elke §45-categorie heeft minstens één toewijzingsregel', () => {
    const uitBron = categorieenUitOpdracht().namen;
    const gebruikt = new Set(TOEWIJZING.map((r) => r.categorie));
    const zonder = uitBron.filter((n) => !gebruikt.has(n));
    assert.deepEqual(zonder, [], `categorieën zonder regel: ${zonder.join(', ')}`);
  });

  test('geen toewijzingsregel verzint een categorie die §45 niet noemt', () => {
    const uitBron = categorieenUitOpdracht().namen;
    const vreemd = [...new Set(TOEWIJZING.map((r) => r.categorie))].filter((n) => !uitBron.includes(n));
    assert.deepEqual(vreemd, [], `verzonnen categorieën: ${vreemd.join(', ')}`);
  });

  test('§45 staat ook werkelijk in de opdracht met het woord dat de categorieën aankondigt', () => {
    /* Zonder deze controle zou een andere paragraaf 45 met een willekeurige
       opsomming er net zo goed doorkomen. */
    const tekst = readFileSync(OPDRACHTPAD, 'utf8');
    const i = tekst.search(/^##\s*45\./m);
    assert.notEqual(i, -1);
    assert.match(tekst.slice(i, i + 400), /onderscheid/,
      'de opsomming onder §45 is niet die van het ONDERSCHEID; dan leest deze toets de verkeerde lijst');
  });
});

/* ========================================================================== */
describe('elk gevolgd bestand krijgt precies één categorie', () => {
  test('nul bestanden blijven ongeclassificeerd', () => {
    const r = meet();
    assert.deepEqual(r.ongeclassificeerd.slice(0, 20), [],
      `${r.ongeclassificeerd.length} bestand(en) zonder categorie; zij kunnen niet worden beoordeeld`);
  });

  test('de noemer is git ls-files en niet de uitsluitlijst van de host', () => {
    /* DIT IS HET GAT IN ÉÉN ASSERTIE. `docs/**` wordt door railpack.json
       uitgesloten en is dus voor controle 2 onzichtbaar. Hier moet het wél
       worden beoordeeld. */
    const r = meet();
    assert.equal(r.gevolgd, gevolgd().length, 'de classificatie telt een andere verzameling dan git');
    const dossier = classificeer('docs/strategisch-dossier/01-opdracht-final-completion.md');
    assert.ok(dossier, 'de opdracht zelf valt buiten elke categorie');
    assert.equal(dossier.geschikt, GESCHIKT.NEE,
      'het strategisch dossier leest als geschikt voor een publieke repository');
  });

  test('het specifieke gaat vóór het algemene — de ORDE is de regel', () => {
    /* data/prijzen/** is vertrouwelijke prijsconfiguratie; data/** is
       databronconfiguratie. Staat de algemene regel eerst, dan wordt de prijs
       stil als bronconfiguratie geclassificeerd en is hij niet meer NEE. */
    const prijs = classificeer('data/prijzen/prijsstaffels.json');
    const bron = classificeer('data/geo/gemeenten.json');
    assert.equal(prijs.categorie, 'Vertrouwelijke prijsconfiguratie');
    assert.equal(prijs.geschikt, GESCHIKT.NEE);
    assert.equal(bron.categorie, 'Databronconfiguratie');
  });

  test('de ops-poorten vallen onder beveiligingsdocumentatie en niet onder intelligence', () => {
    /* `^intelligence\/(?!ops\/)` — zonder die vooruitblik zou de geheimenscan
       als commerciële intelligence lezen. */
    assert.equal(classificeer('intelligence/ops/geheimenscan.mjs').categorie, 'Beveiligingsdocumentatie');
    assert.equal(classificeer('intelligence/src/cli/backup.ts').categorie, 'Interne commerciële intelligence');
  });

  test('een pad dat §45 niet kent, komt als ONGECLASSIFICEERD terug en niet als goedgekeurd', () => {
    /* VALKUIL 3: een afwezige waarde die als waarde leest. `classificeer()`
       geeft null, en `meet()` maakt daar een bevinding van — géén stille
       categorie en géén `geschikt: JA`. */
    assert.equal(classificeer('een/pad/dat/nergens/op/lijkt.zzz'), null);
  });

  test('TABEL[\'constructor\'] levert geen categorie op', () => {
    /* VALKUIL 3, de prototypevariant: een lookup op een objectliteral geeft
       voor `constructor` een functie terug. De toewijzing is een ARRAY met
       regexen, dus dat kan hier niet — en deze toets pint dat vast. */
    assert.equal(classificeer('constructor'), null);
    assert.equal(classificeer('__proto__'), null);
  });
});

/* ========================================================================== */
describe('de toewijzing draagt geen dode vracht, en een vangnet mag leeg zijn', () => {
  test('elke regel ZONDER vangnet dekt minstens één gevolgd bestand', () => {
    const r = meet();
    assert.deepEqual(r.dode_regels, [],
      `deze regels dekken nul bestanden en zijn geen vangnet: ${r.dode_regels.join(' | ')}`);
  });

  test('elk vangnet draagt een REDEN — anders is het een uitzondering zonder grond', () => {
    for (const regel of TOEWIJZING) {
      if (!regel.vangnet) continue;
      assert.equal(typeof regel.vangnet, 'string');
      assert.ok(regel.vangnet.length > 20,
        `het vangnet van ${regel.patroon.source} draagt geen leesbare reden`);
    }
  });

  test('een vangnet op een pad dat er NOOIT hoort te staan, is leeg', () => {
    const r = meet();
    assert.deepEqual(r.vangnet_geraakt, [],
      `een verboden pad is gevolgd: ${r.vangnet_geraakt.join(' | ')}`);
  });

  test('elke regel draagt een waarom en een geldige geschiktheid', () => {
    const geldig = new Set(Object.values(GESCHIKT));
    for (const regel of TOEWIJZING) {
      assert.ok(String(regel.waarom || '').length > 10,
        `${regel.patroon.source} draagt geen toelichting`);
      assert.ok(geldig.has(regel.geschikt),
        `${regel.patroon.source} draagt geschiktheid '${regel.geschikt}', en dat is geen van de drie`);
    }
  });
});

/* ========================================================================== */
describe('de pushkant van §45 wordt gemeten en niet aangenomen', () => {
  test('zonder origin/main staat er NIET GEMETEN en niet "niets gepusht"', () => {
    /* VALKUIL 3 opnieuw: `null` voor "niet te meten" mag niet als 0 lezen.
       Gemeten op een WEGWERPREPO zonder remote. */
    const werk = spawnSync('git', ['rev-parse', '--git-dir'], { cwd: WORTEL, encoding: 'utf8' });
    assert.equal(werk.status, 0, 'deze werkboom is geen git-repository');
    const r = meet();
    if (r.origin_main_gemeten) {
      assert.notEqual(r.niet_geschikt_en_gepusht, null,
        'origin/main is gemeten maar de pushkant staat op null');
      assert.ok(Array.isArray(r.niet_geschikt_en_gepusht));
    } else {
      assert.equal(r.niet_geschikt_en_gepusht, null,
        'origin/main is NIET gemeten en de pushkant leest toch als een lijst');
    }
  });

  test('elke categorie draagt haar nog-niet-gepushte bestanden of NIET GEMETEN', () => {
    const r = meet();
    for (const c of r.per_categorie) {
      if (r.origin_main_gemeten) {
        assert.ok(Array.isArray(c.nog_niet_gepusht), `${c.categorie}: de pushkant is geen lijst`);
      } else {
        assert.equal(c.nog_niet_gepusht, null, `${c.categorie}: de pushkant leest als gemeten`);
      }
    }
  });

  test('de som van de categorieën is het aantal gevolgde bestanden', () => {
    /* ZONDER DEZE REGEL KAN EEN BESTAND IN TWEE CATEGORIEËN TELLEN of in
       geen. Dat is de rekenfout die een dekkingspercentage waardeloos maakt. */
    const r = meet();
    const som = r.per_categorie.reduce((t, c) => t + c.aantal, 0);
    assert.equal(som + r.ongeclassificeerd.length, r.gevolgd,
      `de som van de categorieën is ${som} plus ${r.ongeclassificeerd.length} ongeclassificeerd, `
      + `maar er zijn ${r.gevolgd} gevolgde bestanden`);
  });
});
