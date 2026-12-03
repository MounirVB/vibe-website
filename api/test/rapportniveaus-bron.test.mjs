/* ============================================================================
   TOETS — DE BRONBESTANDEN VAN DE NIVEAULAAG ZIJN TEKST EN GEEN BINAIR BESTAND
   ----------------------------------------------------------------------------
   GEMETEN AANLEIDING, 3 december 2026. `scripts/rapport/niveaus.mjs` — het
   enige implementatiebestand van NIV-02 — droeg op regel 470 twee LETTERLIJKE
   stuurbytes in een regex-tekenklasse: de laagste en de op-een-na-hoogste van
   de C0-reeks. Gevolg, nagemeten met de hulpmiddelen die elke audit gebruikt:

     file(1)                       → 'data'
     grep -c "" <bestand>          → exit 1, GEEN uitvoer
     grep -n "LIJST" <bestand>     → exit 1, GEEN uitvoer

   Functioneel was er niets mis: de module laadde, leverde haar exports en haar
   toetsen waren groen. Maar §22 en §44 laten bronbestanden met zoekopdrachten
   nalezen, en een bestand dat als binair leest, leest als LEEG. Een poort die
   zo'n bestand doorzoekt, meldt nul treffers en dat is niet te onderscheiden
   van 'de regel staat er niet in'.

   DEZE TOETS LEGT DAAROM EEN BYTE-EIS OP, en niet een tekst-eis: de
   verboden tekens staan hieronder als ESCAPE en nergens als letterlijk teken,
   zodat dit bestand niet zijn eigen controle breekt. Dat is dezelfde val als
   een poort die zijn eigen patroontabel leest.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/* De bestanden van deze werkstroom. Een LITERALE lijst en geen mapscan: een
   scan die niets vindt, keurt alles goed. */
const BESTANDEN = [
  '../../scripts/rapport/niveaus.mjs',
  '../../scripts/rapport/businesscase.mjs',
  '../../scripts/rapport/offerte/contract.mjs',
  '../../scripts/rapport/offerte/adapter.mjs',
  '../rapport/niveaus.js',
  '../rapport/intern-niveaus.js',
];

/* Welke bytes in een bronbestand thuishoren: tab (9), regelovergang (10) en
   regelterugloop (13). Al het andere onder 32 is een stuurteken, en daarop
   stopt `grep` met lezen. */
const TOEGESTAAN = new Set([9, 10, 13]);

describe('geen bronbestand van de niveaulaag draagt een stuurbyte', () => {
  for (const relatief of BESTANDEN) {
    test(`${relatief} is leesbare tekst`, () => {
      const pad = new URL(relatief, import.meta.url);
      const bytes = readFileSync(pad);
      const gevonden = [];
      for (let i = 0; i < bytes.length; i += 1) {
        const b = bytes[i];
        if (b < 32 && !TOEGESTAAN.has(b)) {
          const regel = bytes.slice(0, i).toString('utf8').split('\n').length;
          gevonden.push(`byte 0x${b.toString(16).padStart(2, '0')} op regel ${regel}`);
          if (gevonden.length > 4) break;
        }
      }
      assert.deepEqual(gevonden, [],
        `${relatief} draagt ${gevonden.length} stuurbyte(s): ${gevonden.join(', ')}. `
        + 'Zo noemt file(1) het bestand \'data\' en leest grep het als leeg, waardoor elke audit die '
        + 'de bron doorzoekt nul treffers meldt. Schrijf het teken als escape.');
    });
  }
});

describe('de bestandsnaamcontrole van niveaus.mjs weigert nog steeds een stuurteken', () => {
  /* DE OMGEKEERDE KANT van de correctie hierboven, en zij is de belangrijkste:
     de escape moet DEZELFDE tekenklasse opleveren als de letterlijke byte.
     Zonder deze toets zou een correctie die de regex per ongeluk verruimt,
     groen blijven — en dan is een bestandsnaam met een stuurteken ineens
     toegestaan. */
  test('een naam met een stuurteken wordt geweigerd, een gewone naam niet', async () => {
    const { valideer } = await import('../../scripts/rapport/niveaus.mjs');
    const gezond = valideer('kwartierdata', { naam: 'kwartier.csv', bytes: 1800000, regels: 35040 });
    assert.equal(gezond.ok, true, `een gewone naam werd geweigerd: ${gezond.waarom}`);

    for (const code of [0, 1, 31]) {
      const vies = valideer('kwartierdata', {
        naam: `kwartier${String.fromCharCode(code)}.csv`, bytes: 1800000, regels: 35040,
      });
      assert.equal(vies.ok, false,
        `een bestandsnaam met stuurteken ${code} werd aangenomen; de tekenklasse van de controle `
        + 'dekt die byte niet meer');
    }
  });
});
