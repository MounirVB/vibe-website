/* ============================================================================
   POORT — EEN ONLEESBARE OMGEVINGSVARIABELE ZET GEEN GRENS UIT
   ----------------------------------------------------------------------------
   Vier grenzen werden gelezen als `Number(process.env.X || standaard)`. Dat
   vangt alleen een LEGE of ONTBREKENDE waarde: een onleesbare waarde is
   waarheidswaar, dus `'abc' || 2` is `'abc'` en `Number('abc')` is `NaN`.

   Gemeten door de onafhankelijke schaalbaarheidsreview op 3 december 2026,
   vier keer stil en zonder alarm:

     RAPPORT_RIJLENGTE=abc        → 300 aangenomen, dashboard `rijlengte: null`
     RAPPORT_GELIJKTIJDIG=abc     → actief 0, 250× HTTP 503, `Retry-After: NaN`
     RAPPORT_TIJDSLIMIET_MS=abc   → timeout 1 ms, ELKE taak MISLUKT
     RAPPORT_BEWAARTERMIJN_MS=abc → RangeError, elke POST 500

   En apart gemeten: `RAPPORT_MAX_PER_IP=1e99` zette de tempobegrenzer
   effectief UIT, en `=0.5` werd 0 waardoor élk verzoek 429 kreeg.

   WAAROM DIT EEN EIGEN POORT VERDIENT. De juiste lezer bestond al, één bestand
   verderop, mét de toelichting waarom hij zo moet. Dit is de derde keer in
   deze ronde dat een tweede implementatie naast een bestaande de zwakste werd:
   een tweede sleutelgrendel zonder minimumlengte, een tweede statustabel, en
   nu een derde omgevingslezer. Een tweede implementatie erft geen verbetering.

   De poort toetst daarom twee dingen: dat de lezer zich goed gedraagt, EN dat
   er geen vierde lezer bijkomt.
   ========================================================================== */
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { grensUitOmgeving, _vergeetMeldingen } from '../rapport/omgeving.js';
import { zonderCommentaar } from '../../scripts/qa/statisch.mjs';

const API = join(dirname(fileURLToPath(import.meta.url)), '..');
const NAAM = 'VIBE_PROEF_GRENS';

afterEach(() => {
  delete process.env[NAAM];
  _vergeetMeldingen();
});

describe('grensUitOmgeving() valt nooit stil naar nul of NaN', () => {
  test('afwezig of leeg geeft de standaard', () => {
    assert.equal(grensUitOmgeving(NAAM, 7), 7);
    process.env[NAAM] = '';
    assert.equal(grensUitOmgeving(NAAM, 7), 7);
  });

  for (const ruw of ['abc', 'veel', 'NaN', 'Infinity', '0', '-3', 'true', '2,5']) {
    test(`'${ruw}' valt terug op de standaard`, () => {
      process.env[NAAM] = ruw;
      assert.equal(grensUitOmgeving(NAAM, 7), 7,
        `'${ruw}' levert geen bruikbare grens op en moet daarom de standaard geven — nooit NaN en\n`
        + 'nooit 0. Een grens van 0 is geen grens maar een blokkade; een NaN maakt elke vergelijking\n'
        + 'onwaar en elke berekening onbruikbaar.');
    });
  }

  test('een halve waarde wordt geen nul', () => {
    /* Gemeten: `RAPPORT_MAX_PER_IP=0.5` werd 0, en dan kreeg élk verzoek 429. */
    process.env[NAAM] = '0.5';
    assert.equal(grensUitOmgeving(NAAM, 7), 7);
  });

  test('een geldige waarde komt door, naar beneden afgerond', () => {
    process.env[NAAM] = '4';
    assert.equal(grensUitOmgeving(NAAM, 7), 4);
    process.env[NAAM] = '4.9';
    assert.equal(grensUitOmgeving(NAAM, 7), 4);
  });

  test('een waarde boven het plafond wordt AFGETOPT en niet afgewezen', () => {
    /* Aftoppen en niet afwijzen: wie een hoge grens zet, heeft dat bedoeld.
       Maar een grens die effectief geen grens is, is geen grens. */
    process.env[NAAM] = '1e99';
    assert.equal(grensUitOmgeving(NAAM, 7, { max: 64 }), 64,
      '1e99 is eindig en groter dan nul, dus een lezer zonder plafond laat hem door — en dan is de\n'
      + 'grens uit. Gemeten op RAPPORT_MAX_PER_IP.');
  });

  test('elke afwijzing wordt één keer gemeld, niet elke keer', () => {
    const regels = [];
    const oud = console.warn;
    console.warn = (m) => regels.push(m);
    try {
      process.env[NAAM] = 'abc';
      for (let i = 0; i < 5; i += 1) grensUitOmgeving(NAAM, 7);
    } finally {
      console.warn = oud;
    }
    assert.equal(regels.length, 1,
      'een afwijzing hoort precies één keer te worden gemeld: stil is hoe deze vier fouten konden\n'
      + 'blijven bestaan, en vijf keer per lus vult een logboek zonder iets toe te voegen');
    assert.match(regels[0], new RegExp(NAAM), 'de melding noemt de variabele niet');
  });
});

describe('er is ÉÉN lezer voor een grens uit de omgeving', () => {
  /** Elk `.js`/`.mjs`-bestand onder api/, zonder node_modules en zonder toetsen. */
  function bestanden(map, uit = []) {
    for (const naam of readdirSync(map)) {
      if (naam === 'node_modules' || naam === 'test') continue;
      const vol = join(map, naam);
      if (statSync(vol).isDirectory()) bestanden(vol, uit);
      else if (/\.(js|mjs)$/.test(naam)) uit.push(vol);
    }
    return uit;
  }

  test('geen bestand leest een grens met `Number(process.env…)`', () => {
    /* ZONDER COMMENTAAR: drie bestanden leggen in hun toelichting uit dat zij
       dit NIET meer doen, en een scan op platte tekst zou daarop omvallen. Dat
       is in deze ronde negen keer de valkuil geweest. */
    const fouten = [];
    for (const pad of bestanden(API)) {
      if (pad.endsWith('omgeving.js')) continue;  // de lezer zelf
      const bron = zonderCommentaar(readFileSync(pad, 'utf8'));
      for (const m of bron.matchAll(/Number\(\s*process\.env\./g)) {
        const regel = bron.slice(0, m.index).split('\n').length;
        fouten.push(`${relative(API, pad)}:${regel}`);
      }
    }
    assert.deepEqual(
      fouten, [],
      'er wordt weer een grens gelezen met `Number(process.env.X || standaard)`. Die vorm vangt\n'
      + 'alleen een LEGE waarde: een onleesbare waarde is waarheidswaar, dus `Number(\'abc\')` is NaN.\n'
      + 'Gebruik `grensUitOmgeving()` uit api/rapport/omgeving.js — die valt terug op de standaard,\n'
      + 'topt af op een plafond, en MELDT de afwijzing.',
    );
  });

  test('de drie bekende lezers gebruiken de gedeelde functie', () => {
    for (const pad of ['rapport/wachtrij.js', 'rapport/opslag.js', 'rapport/aanvraag.js']) {
      const bron = readFileSync(join(API, pad), 'utf8');
      assert.match(bron, /grensUitOmgeving/,
        `${pad} gebruikt de gedeelde lezer niet meer; dan heeft hij zijn eigen, en die wordt de zwakste`);
    }
  });
});
