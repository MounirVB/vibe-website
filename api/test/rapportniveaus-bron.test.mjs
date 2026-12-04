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

/* ============================================================================
   DE ONZICHTBARE TEKENS BOVEN DE C0-REEKS
   ----------------------------------------------------------------------------
   DIT IS GEEN THEORIE. Tijdens het schrijven van deze werkstroom is er een
   ZACHT AFBREEKSTREEPJE (U+00AD) in een functienaam beland:
   `scenario<U+00AD>invoer`. Het bestand laadde, de functie werkte, en in elke
   editor en in elke `grep` op `scenarioinvoer` was zij ONVINDBAAR — want de
   naam die er staat, is een andere naam dan de naam die je ziet.

   Een stuurbyte onder 32 maakt een bestand binair en dus zichtbaar kapot. Deze
   tekens doen het omgekeerde: zij laten alles werken behalve het zoeken. Voor
   een repository waarin §22 en §44 bronbestanden met zoekopdrachten nalezen, is
   dat het gevaarlijkste van de twee.

   DE CODEPUNTEN STAAN HIER ALS GETAL en niet als teken — anders zou dit bestand
   zijn eigen controle breken, en dat is precies de val van een poort die zijn
   eigen patroontabel leest.
   ========================================================================== */
const ONZICHTBAAR = new Map([
  [0x00ad, 'zacht afbreekstreepje'],
  [0x200b, 'breedteloze ruimte'],
  [0x200c, 'breedteloze niet-verbinder'],
  [0x200d, 'breedteloze verbinder'],
  [0x200e, 'links-naar-rechtsmarkering'],
  [0x200f, 'rechts-naar-linksmarkering'],
  [0x2028, 'regelscheider'],
  [0x2029, 'alineascheider'],
  [0x202a, 'begin links-naar-rechtsinbedding'],
  [0x202d, 'links-naar-rechtsoverschrijving'],
  [0x202e, 'rechts-naar-linksoverschrijving'],
  [0xfeff, 'byte-ordemarkering'],
]);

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

describe('geen bronbestand van de niveaulaag draagt een onzichtbaar teken', () => {
  for (const relatief of BESTANDEN) {
    test(`${relatief} draagt geen onzichtbare tekens`, () => {
      const tekst = readFileSync(new URL(relatief, import.meta.url), 'utf8');
      const gevonden = [];
      const regels = tekst.split('\n');
      for (const [i, regel] of regels.entries()) {
        for (const teken of regel) {
          const code = teken.codePointAt(0);
          if (ONZICHTBAAR.has(code)) {
            gevonden.push(`${ONZICHTBAAR.get(code)} (U+${code.toString(16).toUpperCase().padStart(4, '0')}) op regel ${i + 1}`);
          }
        }
        if (gevonden.length > 4) break;
      }
      assert.deepEqual(gevonden, [],
        `${relatief} draagt ${gevonden.length} onzichtbaar teken (${gevonden.join(', ')}). `
        + 'Zo\'n teken maakt een naam onvindbaar met grep terwijl de code blijft werken: wat er '
        + 'staat is een andere naam dan wat je ziet.');
    });
  }

  test('de controle treft werkelijk, en keurt niet alles stilletjes goed', () => {
    /* EEN HAAK DIE NUL KEER TREFT, MEET NIETS. Daarom hier één keer het
       omgekeerde: dezelfde controle op een tekst die het teken WEL draagt moet
       hem vinden. Het teken wordt uit zijn codepunt opgebouwd en staat dus
       nergens letterlijk in dit bestand. */
    const vies = `const scenario${String.fromCodePoint(0x00ad)}invoer = 1;`;
    const treffers = [...vies].filter((t) => ONZICHTBAAR.has(t.codePointAt(0)));
    assert.equal(treffers.length, 1, 'de controle vindt het zachte afbreekstreepje niet');
    assert.notEqual(vies, 'const scenarioinvoer = 1;',
      'de twee namen zijn gelijk; dan meet deze haak het verschil niet');
  });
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
