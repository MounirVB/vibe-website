/* ============================================================================
   TOETS — DE STATISCHE ANALYSE VINDT WERKELIJK WAT ZIJ BEWEERT
   ----------------------------------------------------------------------------
   §62: "Voer passende statische analyse uit voor onderdelen zonder bestaande
   lintconfiguratie. Introduceer geen omvangrijke nieuwe tooling uitsluitend om
   een groen vinkje te verkrijgen."

   Deze toets doet voor de statische analyse wat de detectieproef voor de
   secretaudit doet: hij maakt SYNTHETISCHE bestanden met precies de vier
   vormen die de analyse moet vinden, en meet dat zij ze vindt. Een analyse die
   niets vindt kan twee dingen betekenen — er is niets, of zij werkt niet — en
   zonder deze toets zijn die twee niet te onderscheiden.

   DE VIJFDE CONTROLE wordt op de ECHTE repository gemeten, want zij gaat over
   de webroot en die is niet na te maken in een wegwerpmap.

   EN ÉÉN HAAK OP DE POORT ZELF. Gemeten val tijdens de bouw: de toelichting
   van controle 5 noemde `vibe-nav.js` en `subpage.js` bij naam als voorbeeld,
   en daardoor vond de controle ze als "ergens genoemd" en sloot ze uit. Vijf
   bevindingen werden zo stil drie — en de twee die wegvielen waren juist de
   twee die met de hand waren gemeten. Een poort mag zijn eigen patroon niet
   dragen.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

import {
  analyseer, syntaxis, kapotteImports, zonderAfnemer, dubbeleExports,
  publiekZonderVerwijzing, codebestanden, WORTEL,
} from '../statisch.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));

/** Een wegwerpmap met bestanden erin. Elke toets ruimt zijn eigen map op. */
function proefmap(bestanden) {
  const map = mkdtempSync(join(tmpdir(), 'vibe-statisch-'));
  const paden = [];
  for (const [naam, inhoud] of Object.entries(bestanden)) {
    const pad = join(map, naam);
    mkdirSync(dirname(pad), { recursive: true });
    writeFileSync(pad, inhoud);
    paden.push(pad);
  }
  return { map, paden, op: () => rmSync(map, { recursive: true, force: true }) };
}

describe('1 · syntaxis', () => {
  test('een kapot bestand wordt gevonden, een goed bestand niet', () => {
    const p = proefmap({
      'kapot.mjs': 'export function x( {\n',
      'goed.mjs': 'export function y() { return 1; }\n',
    });
    try {
      const f = syntaxis(p.paden);
      assert.equal(f.length, 1, `verwacht één bevinding, kreeg ${f.length}`);
      assert.match(f[0].pad, /kapot\.mjs$/);
      assert.ok(f[0].waarom.length > 0, 'de bevinding hoort te zeggen wat er mis is');
    } finally { p.op(); }
  });
});

describe('2 · een import naar een niet-bestaand pad', () => {
  test('een verwijzing naar een bestand dat er niet is, wordt gevonden', () => {
    const p = proefmap({
      'a.mjs': "import { x } from './bestaat-niet.mjs';\nexport const y = x;\n",
      'b.mjs': "import { y } from './a.mjs';\nexport const z = y;\n",
    });
    try {
      const f = kapotteImports(p.paden);
      assert.equal(f.length, 1);
      assert.equal(f[0].spec, './bestaat-niet.mjs');
    } finally { p.op(); }
  });

  test('een pad in COMMENTAAR is geen import', () => {
    /* Deze val is in deze repository eerder gemeten: grep op een pad vindt
       ook de toelichting die het pad noemt. */
    const p = proefmap({
      'a.mjs': "/* zie ./weg.mjs voor de uitleg */\nexport const y = 1;\n",
    });
    try {
      assert.deepEqual(kapotteImports(p.paden), []);
    } finally { p.op(); }
  });

  test('een map-import met een index telt als geldig', () => {
    const p = proefmap({
      'a.mjs': "import { x } from './laag/index.mjs';\nexport const y = x;\n",
      'laag/index.mjs': 'export const x = 1;\n',
    });
    try {
      assert.deepEqual(kapotteImports(p.paden), []);
    } finally { p.op(); }
  });
});

describe('3 · een laag zonder afnemer', () => {
  test('een module die niemand importeert en geen ingang is, wordt gevonden', () => {
    /* DRIE KEER GEMETEN IN DEZE RONDE: de gebiedsprofielen, de dashboard-API
       en beoordeelNiveau(). Alle drie groen en alle drie zonder gebruiker. */
    const p = proefmap({
      'eenzaam.mjs': 'export function niemand() { return 1; }\n',
      'gebruikt.mjs': 'export function wel() { return 2; }\n',
      'gebruiker.mjs': "import { wel } from './gebruikt.mjs';\nexport const x = wel;\n",
    });
    try {
      const f = zonderAfnemer(p.paden).map((x) => x.pad.split('/').pop()).sort();
      /* TWEE BEVINDINGEN, EN DAT IS JUIST — mijn eerste meetlat verwachtte er
         één. `gebruiker.mjs` importeert `gebruikt.mjs`, maar NIEMAND importeert
         `gebruiker.mjs` zelf en hij heeft geen eigen ingang. Een module die
         iets gebruikt maar zelf onbenut is, is net zo onbenut; de keten eindigt
         dan in de lucht. Alleen `gebruikt.mjs` heeft een afnemer. */
      assert.deepEqual(f, ['eenzaam.mjs', 'gebruiker.mjs']);
      assert.ok(!f.includes('gebruikt.mjs'), 'gebruikt.mjs HEEFT een afnemer');
    } finally { p.op(); }
  });

  test('een CLI met een eigen ingang wordt NIET gemeld', () => {
    /* Een script met een shebang of een `import.meta.url ===`-wacht HOORT
       geen importeurs te hebben; die melden zou de controle onbruikbaar maken. */
    const p = proefmap({
      'shebang.mjs': '#!/usr/bin/env node\nexport const x = 1;\n',
      'wacht.mjs': "export const y = 1;\nif (import.meta.url === `file://${process.argv[1]}`) console.log(y);\n",
      'alsscript.mjs': 'const ALS_SCRIPT = true;\nexport const z = ALS_SCRIPT;\n',
    });
    try {
      assert.deepEqual(zonderAfnemer(p.paden), []);
    } finally { p.op(); }
  });

  test('een toetsbestand is zijn eigen afnemer', () => {
    const p = proefmap({ 'iets.test.mjs': 'export const x = 1;\n' });
    try {
      assert.deepEqual(zonderAfnemer(p.paden), []);
    } finally { p.op(); }
  });
});

describe('4 · een dubbele exportnaam', () => {
  test('twee keer dezelfde naam in één bestand wordt gevonden', () => {
    /* De laatste wint stil, en dan gebruikt de helft van de code een functie
       die niet meer bestaat. */
    const p = proefmap({
      'dubbel.mjs': 'export function f() { return 1; }\nexport function f() { return 2; }\n',
      'enkel.mjs': 'export function g() { return 1; }\nexport const h = 2;\n',
    });
    try {
      const f = dubbeleExports(p.paden);
      assert.equal(f.length, 1);
      assert.equal(f[0].naam, 'f');
    } finally { p.op(); }
  });
});

describe('5 · een publiek bestand zonder verwijzing', () => {
  test('de controle meet de ECHTE webroot en vindt de gemeten vijf', () => {
    /* Gemeten op 3 december 2026: vijf JavaScript-bestanden in de repowortel
       waar geen van de pagina's naar verwijst, samen ongeveer 134 kB. Zij
       worden bij een uitrol werkelijk geserveerd, want `js` staat in
       PUBLIEKE_WORTEL_EXT. */
    const f = publiekZonderVerwijzing();
    const namen = f.map((x) => x.pad).sort();
    assert.deepEqual(namen, [
      '0f05794f-238e-4478-a3b8-b86b077d08e3.js',
      '3dd52885-656b-4503-9f14-fbd06d9200fa.js',
      '610e9b26-823d-424e-bbc3-ad586beb46fb.js',
      'subpage.js',
      'vibe-nav.js',
    ], 'de lijst publieke bestanden zonder verwijzing is veranderd. Is er een bestand '
      + 'opgeruimd, dan hoort deze lijst mee te krimpen; is er een bijgekomen, dan staat er '
      + 'nieuwe dode vracht in de webroot.');

    const kb = f.reduce((n, x) => n + x.bytes, 0) / 1024;
    assert.ok(kb > 100 && kb < 200, `samen ${kb.toFixed(0)} kB; verwacht ongeveer 134`);
    for (const x of f) assert.match(x.waarom, /verwijst hiernaar/);
  });

  test('de controle sluit ZICHZELF uit, en noemt daarom niets wat zij zelf noemt', () => {
    /* DE GEMETEN VAL. De toelichting van controle 5 noemt twee bestanden bij
       naam; zonder deze uitsluiting vond de controle ze als "ergens genoemd"
       en sloot ze uit — en precies die twee waren met de hand gemeten. */
    const bron = readFileSync(join(HIER, '..', 'statisch.mjs'), 'utf8');
    assert.match(bron, /resolve\(p\) !== ikZelf/,
      'de controle sluit zichzelf niet uit; dan verdwijnt elke bevinding die zij in haar eigen '
      + 'toelichting noemt');
    /* En het bewijs: de twee namen STAAN in de bron én in de bevindingen. */
    assert.ok(bron.includes('vibe-nav.js'), 'de toelichting noemt dit bestand');
    const namen = publiekZonderVerwijzing().map((x) => x.pad);
    assert.ok(namen.includes('vibe-nav.js'),
      'het bestand staat in de eigen toelichting en verdwijnt daardoor uit de bevindingen');
  });
});

describe('de analyse over de hele wortel', () => {
  test('de drie HARDE controles zijn schoon', () => {
    const u = analyseer();
    assert.ok(u.bestanden > 250, `slechts ${u.bestanden} bestanden gemeten; dat kan niet kloppen`);
    assert.deepEqual(u.syntaxis, [], 'een bestand parseert niet');
    assert.deepEqual(u.imports, [], 'een import wijst naar een niet-bestaand pad');
    assert.deepEqual(u.dubbele_exports, [], 'een exportnaam staat twee keer in één bestand');
  });

  test('de twee ZACHTE controles melden en blokkeren niet', () => {
    /* Zij gaan over opruimbeslissingen en niet over defecten. Een harde poort
       zou dwingen tot opruimen op het verkeerde moment; een zachte poort
       houdt het zichtbaar. */
    const u = analyseer();
    assert.ok(Array.isArray(u.zonder_afnemer));
    assert.ok(Array.isArray(u.publiek_zonder_verwijzing));
  });

  test('de bestandsverzameling slaat de juiste mappen over', () => {
    const lijst = codebestanden().map((p) => p.replace(`${WORTEL}/`, ''));
    for (const niet of ['node_modules/', 'intelligence/', 'uitvoer/', '.sync/']) {
      assert.ok(!lijst.some((p) => p.startsWith(niet)),
        `${niet} hoort niet mee te worden gemeten; intelligence heeft zijn eigen tsc`);
    }
    assert.ok(lijst.some((p) => p.startsWith('scripts/')), 'scripts/ wordt niet gemeten');
    assert.ok(lijst.some((p) => p.startsWith('api/')), 'api/ wordt niet gemeten');
  });
});
