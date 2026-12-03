/* ============================================================================
   TOETS — EEN GETAL MET ZIJN BRON, OF GEEN GETAL
   ----------------------------------------------------------------------------
   WAT DEZE SUITE MOET BEWIJZEN: dat de drie regels van `getal.mjs` niet
   omzeilbaar zijn. G1 (bron en meetdatum), G2 (een reden in plaats van een
   nul) en G3 (een echte herkomstklasse) zijn de enige reden dat de producten
   geen getal zonder herkomst kunnen uitgeven.

   ELKE VERWACHTING STAAT ALS LITERAL IN DE TOETS. Er wordt nergens een
   waarde uit het meetobject gehaald om daarmee datzelfde object te toetsen.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  cijfer, ontbreekt, heeftWaarde, toetsCijfer, toetsCijfers, cijfertekst, bronregel, GEEN_WAARDE,
} from '../producten/getal.mjs';

describe('cijfer()', () => {
  test('een volledig getal komt door alle drie de poorten', () => {
    const c = cijfer({
      sleutel: 'panden_totaal',
      titel: 'Panden in dit gebied',
      waarde: 119223,
      eenheid: 'panden',
      bron: 'PDOK BAG WFS (bag:pand)',
      gemeten: '2026-12-01',
    });
    assert.deepEqual(toetsCijfer(c), []);
    assert.equal(c.herkomst, 'VASTGESTELD_FEIT');
    assert.equal(cijfertekst(c), '119.223 panden');
  });

  test('G1 — een waarde zonder bron en zonder meetdatum levert twee bevindingen', () => {
    const b = toetsCijfer(cijfer({ sleutel: 'x', titel: 'X', waarde: 12 }));
    assert.equal(b.length, 2);
    assert.deepEqual(b.map((x) => x.code), ['G1', 'G1']);
    assert.match(b[0].waarom, /zonder bron/);
    assert.match(b[1].waarom, /JJJJ-MM-DD/);
  });

  test('G1 — een meetdatum die geen ISO-datum is, geldt niet als meetdatum', () => {
    const b = toetsCijfer(cijfer({
      sleutel: 'x', titel: 'X', waarde: 1, bron: 'bron', gemeten: '3 december 2026',
    }));
    assert.equal(b.length, 1);
    assert.equal(b[0].code, 'G1');
  });

  test('G2 — een getal zonder waarde en zonder reden is een bevinding', () => {
    const b = toetsCijfer({ sleutel: 'x', titel: 'X', waarde: null, herkomst: 'AFGELEID' });
    assert.equal(b.length, 1);
    assert.equal(b[0].code, 'G2');
    assert.match(b[0].waarom, /leest als een meting/);
  });

  test('G3 — een verzonnen herkomstklasse is een bevinding', () => {
    const b = toetsCijfer(cijfer({
      sleutel: 'x', titel: 'X', waarde: 1, bron: 'bron', gemeten: '2026-12-03', herkomst: 'GEVOEL',
    }));
    assert.equal(b.length, 1);
    assert.equal(b[0].code, 'G3');
  });

  test('nul is een waarde en geen leegte', () => {
    const c = cijfer({
      sleutel: 'uitgeefbaar', titel: 'Nog uitgeefbaar', waarde: 0, eenheid: 'ha',
      bron: 'IBIS', gemeten: '2026-10-10',
    });
    assert.equal(heeftWaarde(c), true);
    assert.deepEqual(toetsCijfer(c), []);
    assert.equal(cijfertekst(c), '0 ha');
  });

  test('toetsCijfers loopt een lijst langs en draagt de vindplaats mee', () => {
    const b = toetsCijfers([
      cijfer({ sleutel: 'a', titel: 'A', waarde: 1 }),
      cijfer({ sleutel: 'b', titel: 'B', waarde: null, waarom: 'niet gemeten, want geen bron' }),
    ], 'product');
    assert.equal(b.length, 2);
    assert.deepEqual(b.map((x) => x.sleutel), ['product.a', 'product.a']);
  });
});

describe('ontbreekt()', () => {
  test('weigert zonder reden te bestaan', () => {
    assert.throws(
      () => ontbreekt({ sleutel: 'x', titel: 'X', waarom: '  ' }),
      /zonder reden/,
    );
  });

  test('een ontbrekend getal komt door de poorten en leest als zijn reden', () => {
    const c = ontbreekt({
      sleutel: 'dakoppervlak_som_m2',
      titel: 'Dakoppervlak',
      waarom: 'de BAG draagt geen dakoppervlak',
    });
    assert.deepEqual(toetsCijfer(c), []);
    assert.equal(c.waarde, null);
    assert.equal(heeftWaarde(c), false);
    assert.equal(cijfertekst(c), 'niet gemeten — de BAG draagt geen dakoppervlak');
    assert.equal(GEEN_WAARDE, 'niet gemeten');
  });
});

describe('bronregel()', () => {
  test('bron, meetdatum en dekking staan in één regel', () => {
    assert.equal(
      bronregel(cijfer({
        sleutel: 'x', titel: 'X', waarde: 5, bron: 'CBS (tabel 85005NED)', gemeten: '2026-12-01',
        dekking: 'over 45.610 van de 45.610 installaties (100 %)',
      })),
      'Bron: CBS (tabel 85005NED) · gemeten 2026-12-01 · over 45.610 van de 45.610 installaties (100 %)',
    );
  });

  test('een afwijkende herkomst staat erbij, VASTGESTELD_FEIT niet', () => {
    assert.equal(
      bronregel(cijfer({
        sleutel: 'x', titel: 'X', waarde: 5, bron: 'eigen berekening', gemeten: '2026-12-03',
        herkomst: 'BEREKEND',
      })),
      'Bron: eigen berekening · gemeten 2026-12-03 · herkomst BEREKEND',
    );
  });
});
