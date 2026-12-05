/* ============================================================================
   TOETS — DE OPSOMMINGEN UIT EEN OPDRACHTPARAGRAAF
   ----------------------------------------------------------------------------
     node --test scripts/release/test/opdrachtlijsten.test.mjs

   WAAROM DEZE LEZER ER IS, EN WAT DE OUDE NIET KON. `deploymentplan.mjs` droeg
   een eigen scanner die "alle opsommingsregels van de paragraaf" teruggaf. Voor
   §59 klopt dat, want die paragraaf heeft één lijst. §18 van de vierde opdracht
   heeft TWEE lijsten die iets verschillends betekenen — negen controles en zes
   onderscheiden standen — en de oude scanner zou daar vijftien items als één
   lijst teruggeven zonder dat iets opvalt.

   DE TOETS DIE DAT AFDWINGT staat hieronder als 'twee opsommingen zonder
   aanloop is NIET GEMETEN'. Zonder de nieuwe lezer is die toets rood: de oude
   gaf `ok: true` met een samengevoegde lijst terug.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  OPDRACHTEN, paragraafRegels, opsommingenUitParagraaf, lijstUitParagraaf,
} from '../lib/opdrachtlijsten.mjs';

function metOpdracht(tekst, fn) {
  const map = mkdtempSync(join(tmpdir(), 'vibe-opdrachtlijsten-'));
  const pad = join(map, 'opdracht.md');
  writeFileSync(pad, tekst);
  try { return fn(pad); } finally { rmSync(map, { recursive: true, force: true }); }
}

/* ========================================================================== */
describe('de vier opdrachten staan op hun plek', () => {
  test('elke genoemde opdracht is te lezen, of zij meldt dat zij er niet is', () => {
    for (const [naam, pad] of Object.entries(OPDRACHTEN)) {
      const p = paragraafRegels(pad, 1);
      assert.ok(typeof p.ok === 'boolean', `${naam} gaf geen uitkomst`);
      if (!p.ok) assert.ok(p.waarom.length > 0, `${naam} is niet gelezen zonder reden`);
    }
  });

  test('de vierde opdracht draagt §9, §18, §19 en §23', () => {
    for (const n of [9, 18, 19, 23]) {
      const p = paragraafRegels(OPDRACHTEN.FA, n);
      assert.equal(p.ok, true, `§${n}: ${p.waarom}`);
      assert.ok(p.regels.length > 3, `§${n} draagt ${p.regels.length} regels`);
    }
  });
});

/* ========================================================================== */
describe('een paragraaf houdt op bij de volgende kop, van welk niveau ook', () => {
  test('een deelkop met één hekje sluit de paragraaf', () => {
    /* DE VIERDE OPDRACHT GEBRUIKT `# DEEL C` TUSSEN DE PARAGRAFEN. Een scanner
       die alleen op `## ` let, leest door die deelkop heen de volgende
       paragraaf in — en levert dan een lijst die twee paragrafen beslaat. */
    const tekst = '## 7. Eerste\n\nAanloop:\n\n- een\n- twee\n\n# DEEL X\n\n## 8. Tweede\n\nAndere:\n\n- drie\n';
    metOpdracht(tekst, (pad) => {
      const l = lijstUitParagraaf(pad, 7);
      assert.equal(l.ok, true, l.waarom);
      assert.deepEqual(l.namen, ['een', 'twee']);
    });
  });

  test('de laatste paragraaf van een bestand levert zijn lijst', () => {
    metOpdracht('## 9. Laatste\n\nAanloop:\n\n- enig\n', (pad) => {
      const l = lijstUitParagraaf(pad, 9);
      assert.equal(l.ok, true, l.waarom);
      assert.deepEqual(l.namen, ['enig']);
    });
  });
});

/* ========================================================================== */
describe('twee opsommingen in één paragraaf worden NOOIT samengevoegd', () => {
  test('zij worden op hun aanloop gegroepeerd', () => {
    const tekst = '## 18. Inventarisatie\n\nControleer:\n\n- a\n- b\n\nMaak onderscheid tussen:\n\n- x\n- y\n- z\n';
    metOpdracht(tekst, (pad) => {
      const o = opsommingenUitParagraaf(pad, 18);
      assert.equal(o.ok, true, o.waarom);
      assert.equal(o.groepen.length, 2);
      assert.deepEqual(o.groepen.map((g) => g.items.length), [2, 3]);
      assert.deepEqual(o.groepen.map((g) => g.aanloop), ['Controleer:', 'Maak onderscheid tussen:']);
    });
  });

  test('twee opsommingen zonder aanloop is NIET GEMETEN en geen samengevoegde lijst', () => {
    /* DIT IS DE REGRESSIETOETS OP DE REFACTOR. De oude scanner van
       deploymentplan.mjs gaf hier `ok: true` met vijf items terug. */
    const tekst = '## 18. Inventarisatie\n\nControleer:\n\n- a\n- b\n\nMaak onderscheid tussen:\n\n- x\n- y\n- z\n';
    metOpdracht(tekst, (pad) => {
      const l = lijstUitParagraaf(pad, 18);
      assert.equal(l.ok, false, 'de lezer koos stil één van de twee lijsten');
      assert.deepEqual(l.namen, []);
      assert.match(l.waarom, /2 opsommingen/);
      assert.match(l.waarom, /Controleer:/, 'de reden noemt de aanlopen niet, dus is zij niet op te volgen');
    });
  });

  test('met een aanloop komt precies de gevraagde lijst terug', () => {
    const tekst = '## 18. Inventarisatie\n\nControleer:\n\n- a\n- b\n\nMaak onderscheid tussen:\n\n- x\n- y\n- z\n';
    metOpdracht(tekst, (pad) => {
      const l = lijstUitParagraaf(pad, 18, { aanloop: /onderscheid/ });
      assert.equal(l.ok, true, l.waarom);
      assert.deepEqual(l.namen, ['x', 'y', 'z']);
    });
  });

  test('een aanloop die op geen enkele groep past, is NIET GEMETEN met de aanwezige aanlopen erbij', () => {
    const tekst = '## 18. Inventarisatie\n\nControleer:\n\n- a\n';
    metOpdracht(tekst, (pad) => {
      const l = lijstUitParagraaf(pad, 18, { aanloop: /bestaat niet/ });
      assert.equal(l.ok, false);
      assert.match(l.waarom, /Controleer:/);
    });
  });

  test('een aanloop die op TWEE groepen past, wordt geweigerd in plaats van gegokt', () => {
    const tekst = '## 18. Kop\n\nControleer dit:\n\n- a\n\nControleer dat:\n\n- b\n';
    metOpdracht(tekst, (pad) => {
      const l = lijstUitParagraaf(pad, 18, { aanloop: 'Controleer' });
      assert.equal(l.ok, false);
      assert.match(l.waarom, /2 opsommingen/);
    });
  });
});

/* ========================================================================== */
describe('de lezer meldt wat zij niet kon lezen, in plaats van leeg terug te komen', () => {
  test('een bestand dat er niet is', () => {
    const l = lijstUitParagraaf(join(tmpdir(), 'bestaat-niet-xyz.md'), 23);
    assert.equal(l.ok, false);
    assert.match(l.waarom, /staat niet op/);
  });

  test('een paragraaf die er niet is', () => {
    metOpdracht('## 1. Enig\n\n- a\n', (pad) => {
      const l = lijstUitParagraaf(pad, 99);
      assert.equal(l.ok, false);
      assert.match(l.waarom, /paragraaf 99/);
    });
  });

  test('een paragraaf zonder opsomming is GEMETEN EN LEEG, met een reden', () => {
    metOpdracht('## 1. Enig\n\nGewoon een alinea zonder lijst.\n', (pad) => {
      const l = lijstUitParagraaf(pad, 1);
      assert.equal(l.ok, false);
      assert.match(l.waarom, /geen opsomming/);
    });
  });
});

/* ========================================================================== */
describe('een genummerde opsomming is ook een opsomming', () => {
  test('§19 draagt zeven genummerde stappen', () => {
    const l = lijstUitParagraaf(OPDRACHTEN.FA, 19);
    assert.equal(l.ok, true, l.waarom);
    assert.ok(l.namen.length >= 5, `§19 leverde ${l.namen.length} stappen`);
    assert.match(l.namen[0], /bestaande toegestane toegang/i);
    for (const n of l.namen) assert.ok(!/^\d+\.\s/.test(n), `het nummer staat nog in '${n}'`);
  });
});
