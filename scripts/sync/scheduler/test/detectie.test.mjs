/* ============================================================================
   TOETS — WIJZIGINGSDETECTIE OP INHOUD, PER ENTITEIT
   ----------------------------------------------------------------------------
   Twee dingen worden hier bewezen en de rest volgt daaruit:

     1. EEN NIEUWE OPHAALDATUM IS GEEN WIJZIGING. Dat is de val die lineaire
        groei via de achterdeur binnenlaat: wie op bytes vergelijkt,
        hergenereert elke nacht de hele voorraad.
     2. VERDWENEN, GEWIJZIGD EN NIEUW ZIJN DRIE DINGEN. Een samenvatting die ze
        onder één getal schuift, verbergt juist het geval waarin bestaande
        pagina's leeg komen te staan.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { vergelijk, entiteitenUit, ruwehash, samenvatting, AARD } from '../detectie.mjs';
import { inhoudshash, VLUCHTIGE_VELDEN } from '../../../rapport/actualisatie.mjs';

const ENT = { pad: 'per_gemeente' };

function register(over = {}) {
  return {
    bron: 'PDOK Bestuurlijke Gebieden',
    ophaaldatum: '2026-11-29',
    aantal_gemeenten: 3,
    per_gemeente: {
      '0014': { naam: 'Groningen', provincie: 'Groningen' },
      '0202': { naam: 'Arnhem', provincie: 'Gelderland' },
      '1992': { naam: 'Voorne aan Zee', provincie: 'Zuid-Holland' },
    },
    ...over,
  };
}

describe('de vier aarden', () => {
  test('zonder vorige versie is de aard NIEUW en niet INHOUDELIJK', () => {
    const v = vergelijk(null, register(), { entiteiten: ENT });
    assert.equal(v.aard, AARD.NIEUW);
    assert.equal(v.gewijzigd, true);
    assert.equal(v.vorige_inhoudshash, null);
    assert.equal(v.nieuw.length, 3, 'bij een eerste versie zijn alle entiteiten nieuw');
    assert.equal(v.verdwenen.length, 0);
  });

  test('exact dezelfde bytes geven ONGEWIJZIGD', () => {
    const v = vergelijk(register(), register(), { entiteiten: ENT });
    assert.equal(v.aard, AARD.ONGEWIJZIGD);
    assert.equal(v.gewijzigd, false);
  });

  test('ALLEEN EEN NIEUWE OPHAALDATUM IS TECHNISCH_IRRELEVANT', () => {
    const v = vergelijk(register(), register({ ophaaldatum: '2026-12-31' }), { entiteiten: ENT });
    assert.equal(v.aard, AARD.TECHNISCH_IRRELEVANT);
    assert.equal(v.gewijzigd, false, 'hier mag niets worden hergenereerd');
    assert.notEqual(v.ruwehash, v.vorige_ruwehash, 'de bytes verschillen wél');
    assert.equal(v.inhoudshash, v.vorige_inhoudshash, 'de inhoud niet');
    assert.match(v.waarom, /vluchtig veld|sleutelorde/);
  });

  test('elk vluchtig veld uit actualisatie.mjs geeft TECHNISCH_IRRELEVANT', () => {
    for (const veld of VLUCHTIGE_VELDEN) {
      const v = vergelijk(register({ [veld]: 'a' }), register({ [veld]: 'b' }), { entiteiten: ENT });
      assert.equal(v.aard, AARD.TECHNISCH_IRRELEVANT, `${veld} hoort buiten de inhoud te vallen`);
    }
  });

  test('een andere sleutelorde is geen wijziging', () => {
    const a = register();
    const b = { per_gemeente: a.per_gemeente, aantal_gemeenten: 3, ophaaldatum: a.ophaaldatum, bron: a.bron };
    const v = vergelijk(a, b, { entiteiten: ENT });
    assert.equal(v.aard, AARD.TECHNISCH_IRRELEVANT);
  });
});

describe('de drie soorten entiteitswijziging', () => {
  test('een gewijzigde entiteit levert de VELDEN die veranderden', () => {
    const na = register();
    na.per_gemeente['0202'] = { naam: 'Arnhem', provincie: 'Overijssel' };
    const v = vergelijk(register(), na, { entiteiten: ENT });
    assert.equal(v.aard, AARD.INHOUDELIJK);
    assert.equal(v.veranderd.length, 1);
    assert.equal(v.veranderd[0].id, '0202');
    assert.deepEqual(v.veranderd[0].velden, [{ veld: 'provincie', van: 'Gelderland', naar: 'Overijssel' }]);
    assert.equal(v.nieuw.length, 0);
    assert.equal(v.verdwenen.length, 0);
  });

  test('een verdwenen entiteit wordt met id EN waarde gemeld', () => {
    const na = register();
    delete na.per_gemeente['1992'];
    na.aantal_gemeenten = 2;
    const v = vergelijk(register(), na, { entiteiten: ENT });
    assert.equal(v.verdwenen.length, 1);
    assert.equal(v.verdwenen[0].id, '1992');
    assert.equal(v.verdwenen[0].waarde.naam, 'Voorne aan Zee', 'zonder de waarde kan niemand zien WAT er weg is');
  });

  test('een nieuwe entiteit', () => {
    const na = register();
    na.per_gemeente['9999'] = { naam: 'Nieuwdorp', provincie: 'Flevoland' };
    na.aantal_gemeenten = 4;
    const v = vergelijk(register(), na, { entiteiten: ENT });
    assert.deepEqual(v.nieuw.map((x) => x.id), ['9999']);
  });

  test('alle drie in één versie, en de samenvatting noemt VERDWENEN eerst', () => {
    const na = register();
    na.per_gemeente['0014'] = { naam: 'Groningen (nieuw)', provincie: 'Groningen' };
    delete na.per_gemeente['1992'];
    na.per_gemeente['9999'] = { naam: 'Nieuwdorp', provincie: 'Flevoland' };
    const v = vergelijk(register(), na, { entiteiten: ENT });
    assert.equal(v.nieuw.length, 1);
    assert.equal(v.veranderd.length, 1);
    assert.equal(v.verdwenen.length, 1);
    assert.equal(v.entiteitsdetectie.ongewijzigd, 1);
    const s = samenvatting(v);
    assert.ok(s.indexOf('VERDWENEN') < s.indexOf('gewijzigd'), `verdwenen hoort vooraan: ${s}`);
  });

  test('een entiteit waarvan alleen een vluchtig veld schoof, is NIET gewijzigd', () => {
    const voor = register();
    voor.per_gemeente['0202'] = { naam: 'Arnhem', provincie: 'Gelderland', gemeten_op: '2026-01-01' };
    const na = register();
    na.per_gemeente['0202'] = { naam: 'Arnhem', provincie: 'Gelderland', gemeten_op: '2026-11-30' };
    const v = vergelijk(voor, na, { entiteiten: ENT });
    assert.equal(v.aard, AARD.TECHNISCH_IRRELEVANT);
    assert.equal(v.veranderd.length, 0);
    assert.equal(v.entiteitsdetectie.alleen_vluchtig_veld, 1, 'dit getal is het bewijs dat de detectie op inhoud werkt');
  });
});

describe('de envelopwijziging', () => {
  test('een gewijzigd kopveld zonder entiteitswijziging wordt apart benoemd', () => {
    const v = vergelijk(register(), register({ bron: 'PDOK, andere laag' }), { entiteiten: ENT });
    assert.equal(v.aard, AARD.INHOUDELIJK);
    assert.equal(v.nieuw.length + v.veranderd.length + v.verdwenen.length, 0);
    assert.deepEqual(v.entiteitsdetectie.envelop_velden, ['bron']);
    assert.match(samenvatting(v), /envelop: bron/);
  });

  test('bij een echte entiteitswijziging wordt de envelop niet uitgerekend', () => {
    const na = register();
    na.bron = 'anders';
    na.per_gemeente['9999'] = { naam: 'X', provincie: 'Y' };
    const v = vergelijk(register(), na, { entiteiten: ENT });
    assert.deepEqual(v.entiteitsdetectie.envelop_velden, [], 'de entiteitswijziging is het antwoord; de envelop is dan ruis');
  });
});

describe('zonder entiteitenpad wordt NIETS beweerd', () => {
  test('de uitkomst zegt NIET GEMETEN in plaats van nul', () => {
    const v = vergelijk(register(), register({ bron: 'anders' }), {});
    assert.equal(v.aard, AARD.INHOUDELIJK);
    assert.equal(v.entiteitsdetectie.gedaan, false);
    assert.match(v.entiteitsdetectie.waarom, /NIET GEMETEN/);
    assert.equal(v.nieuw, null, 'een lege lijst zou lezen als "geen wijzigingen"');
    assert.equal(v.verdwenen, null);
    assert.match(samenvatting(v), /NIET GEMETEN/);
  });
});

describe('entiteitenUit', () => {
  test('een object met id-sleutels', () => {
    const r = entiteitenUit(register(), { pad: 'per_gemeente' });
    assert.equal(r.entiteiten.size, 3);
    assert.equal(r.entiteiten.get('0202').naam, 'Arnhem');
  });

  test('een array vraagt een sleutelveld, en zonder knalt het', () => {
    const data = { gemeenten: [{ code: '0202', naam: 'Arnhem' }] };
    assert.throws(() => entiteitenUit(data, { pad: 'gemeenten' }), /sleutelveld/);
    const r = entiteitenUit(data, { pad: 'gemeenten', sleutelveld: 'code' });
    assert.equal(r.entiteiten.get('0202').naam, 'Arnhem');
  });

  test('een element zonder id wordt GEMELD en niet weggelaten', () => {
    const data = { gemeenten: [{ code: '0202' }, { naam: 'zonder code' }] };
    const r = entiteitenUit(data, { pad: 'gemeenten', sleutelveld: 'code' });
    assert.equal(r.entiteiten.size, 1);
    assert.deepEqual(r.zonder_id, [1], 'een entiteit zonder sleutel valt anders voor altijd buiten elke detectie');
  });

  test('een pad dat niet bestaat geeft een reden en geen uitzondering', () => {
    const r = entiteitenUit(register(), { pad: 'bestaat.niet' });
    assert.equal(r.entiteiten.size, 0);
    assert.match(r.waarom, /bestaat niet/);
  });

  test('zonder pad is er niets te vergelijken en dat is een fout', () => {
    assert.throws(() => entiteitenUit(register(), {}), /pad/);
  });

  test('een genest pad wordt gevolgd', () => {
    const r = entiteitenUit({ a: { b: { x: 1 } } }, { pad: 'a.b' });
    assert.deepEqual([...r.entiteiten.keys()], ['x']);
  });
});

describe('de hashes komen uit de bestaande laag', () => {
  test('de inhoudshash van detectie is die van actualisatie.mjs', () => {
    const v = vergelijk(null, register(), { entiteiten: ENT });
    assert.equal(v.inhoudshash, inhoudshash(register()), 'een tweede hashfunctie zou de invalidatielaag laten afwijken');
  });

  test('de ruwe hash is een ANDERE hash en draagt dat in zijn voorvoegsel', () => {
    assert.match(ruwehash(register()), /^rh1-/);
    assert.notEqual(ruwehash(register()), inhoudshash(register()));
  });
});
