/* ============================================================================
   TOETS — DE OPLEVERTEKSTEN BELOVEN NIET MINDER DAN DE HERSTELPROEF DOET
   ----------------------------------------------------------------------------
   VALKUIL 7, en zij is in deze repository al tien keer gezet: een toelichting
   die iets anders belooft dan de code doet. Hier stond zij twee keer, op de
   twee plekken die de DIRECTIE leest in plaats van de code:

     scripts/oplevering.mjs       `wat: '... terugzetting van zeven onderdelen'`
     scripts/eindoplevering.mjs   onderdeel 35, 'zet zeven onderdelen terug'
                                  plus 'Er is geen database, dus ook geen
                                  databaseback-up'

   `scripts/release/herstelproef.mjs` draagt NEGEN onderdelen, waarvan twee de
   databasekant zijn — op een wegwerpcluster die het script zelf start en zelf
   stopt. De twee opleverteksten beloofden dus minder dan er wordt gemeten, en
   de tweede ontkende bovendien het bestaan van de laag die wél wordt geproefd.

   DE NOEMER KOMT UIT DE PROEF EN NIET UIT DEZE TOETS. `PARAGRAAF_60` wordt op
   zijn beurt door `scripts/release/test/herstelproef-dekking.test.mjs` tegen
   de opsomming in de opdracht zelf gelegd. Een getal staat hier daarom niet:
   een derde exemplaar van de negen zou de eerste twee kunnen laten uiteenlopen
   zonder dat iets rood wordt.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import { PARAGRAAF_60, ALLE_ONDERDELEN, VRAAGT_POSTGRES } from '../release/herstelproef.mjs';
import { METINGEN } from '../oplevering.mjs';
/* DE ONDERDELEN WORDEN GEDRAAID EN NIET ALS TEKST GELEZEN. De rollbacktekst
   wordt opgebouwd uit het register van de herstelproef; een regel in de BRON
   zoeken zou dan alleen `${PARAGRAAF_60.length}` vinden en nooit kunnen zien
   wat de lezer van het pakket werkelijk voor zich krijgt. */
import { ONDERDELEN } from '../eindoplevering.mjs';

/* De telwoorden die in deze twee bestanden een AANTAL ONDERDELEN kunnen
   beweren. Zij staan hier als tabel zodat de toets niet op één formulering
   hangt; wie 'acht' schrijft, wordt net zo rood als wie 'zeven' schrijft. */
const TELWOORD = Object.freeze({
  een: 1, twee: 2, drie: 3, vier: 4, vijf: 5, zes: 6,
  zeven: 7, acht: 8, negen: 9, tien: 10, elf: 11, twaalf: 12,
});

/** Welk aantal een tekst over 'onderdelen' van de herstelproef beweert. */
function beweerdeAantallen(tekst) {
  const uit = [];
  for (const m of tekst.matchAll(/\b([a-z]+|\d+)\s+onderdelen\b/gi)) {
    const ruw = String(m[1]).toLowerCase();
    const n = /^\d+$/.test(ruw) ? Number(ruw) : TELWOORD[ruw];
    if (Number.isInteger(n)) uit.push({ n, fragment: m[0] });
  }
  return uit;
}

describe('het register van de proef is de enige noemer', () => {
  test('de proef draagt evenveel onderdelen als §60 posten heeft', () => {
    assert.ok(PARAGRAAF_60.length > 0, 'het §60-register is leeg; dan meet deze toets niets');
    assert.equal(ALLE_ONDERDELEN.length, PARAGRAAF_60.length);
  });

  test('de databasekant is er werkelijk — anders is de tweede bewering hieronder juist', () => {
    assert.ok(VRAAGT_POSTGRES.length > 0,
      'geen enkel onderdeel vraagt PostgreSQL; dan is "er is geen databaseback-up" geen onwaarheid');
  });
});

describe('scripts/oplevering.mjs · de meting noemt het juiste aantal', () => {
  const m = METINGEN.find((x) => x.naam === 'herstelproef');

  test('de meting bestaat en draait de proef zelf', () => {
    assert.ok(m, 'er is geen meting `herstelproef` meer in de opleverronde');
    assert.ok(m.opdracht.join(' ').includes('scripts/release/herstelproef.mjs'),
      `de meting draait ${m.opdracht.join(' ')} en niet de herstelproef`);
  });

  test('de omschrijving belooft geen ander aantal dan de proef draagt', () => {
    for (const b of beweerdeAantallen(m.wat)) {
      assert.equal(b.n, ALLE_ONDERDELEN.length,
        `de meting zegt '${b.fragment}' terwijl de proef ${ALLE_ONDERDELEN.length} onderdelen draagt. `
        + 'Een opleverregel die minder belooft dan er wordt gemeten, laat de directie de '
        + 'databasekant van §60 niet zien.');
    }
  });
});

describe('scripts/eindoplevering.mjs · onderdeel 35, de rollbackprocedure', () => {
  /* HET ONDERDEEL WORDT GEDRAAID, in een wegwerpmap. Alleen onderdeel 35 —
     het hele pakket bouwen duurt minuten en een toets die dat doet, wordt
     niet meer gedraaid. */
  const blok = (() => {
    const o = ONDERDELEN.find((x) => x.nr === 35);
    assert.ok(o, 'onderdeel 35 staat niet meer in het script');
    assert.equal(o.naam, 'rollbackprocedure');
    const map = mkdtempSync(join(tmpdir(), 'vibe-onderdeel35-'));
    try {
      o.vul(map);
      const bestanden = readdirSync(map);
      assert.ok(bestanden.length > 0, 'onderdeel 35 levert geen enkel bestand op');
      return bestanden.map((n) => readFileSync(join(map, n), 'utf8')).join('\n');
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  })();

  test('de rollbacktekst belooft geen ander aantal dan de proef draagt', () => {
    const beweerd = beweerdeAantallen(blok);
    assert.ok(beweerd.length > 0,
      'de rollbacktekst noemt geen aantal onderdelen meer; dan is niet te zien of hij meeloopt');
    for (const b of beweerd) {
      assert.equal(b.n, ALLE_ONDERDELEN.length,
        `de rollbacktekst zegt '${b.fragment}' terwijl de herstelproef ${ALLE_ONDERDELEN.length} `
        + 'onderdelen draagt');
    }
  });

  test('de rollbacktekst ontkent de database niet meer', () => {
    assert.ok(!/geen database, dus ook geen databaseback-up/i.test(blok),
      'onderdeel 35 schrijft nog dat er geen databaseback-up is. Gemeten: de herstelproef draait '
      + `${VRAAGT_POSTGRES.length} databaseonderdelen op een wegwerpcluster die zij zelf start.`);
  });

  test('de rollbacktekst noemt elk §60-onderdeel dat de proef dekt', () => {
    /* Zonder deze regel kan de tekst het juiste AANTAL noemen en toch de
       verkeerde onderdelen opsommen. De vergelijking gaat op de namen die de
       proef zelf aan §60 hangt, kleine letters vergelijkend omdat een
       opsomming midden in een zin begint. */
    const laag = blok.toLowerCase();
    const ontbreekt = ALLE_ONDERDELEN
      .map((o) => o.dekt)
      .filter((naam) => !laag.includes(String(naam).toLowerCase()));
    assert.deepEqual(ontbreekt, [],
      `onderdeel 35 noemt deze §60-posten niet: ${ontbreekt.join(', ')}`);
  });
});
