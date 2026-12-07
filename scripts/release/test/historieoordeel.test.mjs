/* ============================================================================
   HET OORDEELSREGISTER OVER DE HISTORIE — DE POORT EROP
   ----------------------------------------------------------------------------
     node --test scripts/release/test/historieoordeel.test.mjs

   WAT HIER WORDT GEMETEN. Het register bestaat om de zin "ELK VAN HEN VRAAGT
   EEN OORDEEL, en de audit kan dat niet geven" te laten verdwijnen uit de
   uitvoer van `secretaudit.mjs`. Deze bundel toetst dat het dat werkelijk
   doet, en vooral: dat het dat niet doet door weg te kijken.

   DE KOPPELING, en niet de omgeving: er wordt geen commit-sha van déze
   werkboom als EIS vastgelegd. Wat wordt gemeten is dat (a) een treffer
   ZONDER registerregel NIET_BEOORDEELD oplevert, (b) een registerregel die
   naar een verdwenen blob wijst als dode vracht wordt gemeld, en (c) een
   `ECHT_OPEN`-oordeel rotatie afdwingt. Elk van die drie met een synthetisch
   register, zodat de proef niet verandert als het echte register verandert.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  OORDEEL, REGISTER, hoortBij, oordeelBij,
} from '../historieregister.mjs';
import { toetsRegister, meet } from '../historieoordeel.mjs';
import { PATRONEN } from '../secretaudit.mjs';

/* ==========================================================================
   1 · DE KOPPELING TREFFER ↔ OORDEEL
   ========================================================================== */
describe('1 · oordeelBij()', () => {
  const treffer = {
    commit: '0b35ab0b594e1122334455667788990011223344',
    pad: 'intelligence/test/eenheid/kern.test.ts',
    soort: 'verbindings-URL met wachtwoord',
  };

  test('een korte commit in het register dekt de lange vorm uit de scan', () => {
    /* `git log` geeft veertig tekens, het register noteert twaalf. Zonder
       deze gelijkstelling zou elk oordeel stil NIET_BEOORDEELD blijven — en
       dan leest het register als volledig terwijl het niets dekt. */
    assert.equal(oordeelBij(treffer), OORDEEL.SYNTHETISCH);
  });

  test('een ANDER pad in dezelfde commit valt niet onder hetzelfde oordeel', () => {
    assert.equal(
      oordeelBij({ ...treffer, pad: 'intelligence/src/kern/geheim.ts' }),
      OORDEEL.NIET_BEOORDEELD,
    );
  });

  test('een ANDERE soort in hetzelfde bestand valt niet onder hetzelfde oordeel', () => {
    /* HET OORDEEL HANGT AAN DRIE DINGEN. Zou het op pad alleen hangen, dan
       zou een ECHTE AWS-sleutel die morgen in dat toetsbestand belandt, stil
       onder het oordeel "synthetische DSN" vallen. */
    assert.equal(
      oordeelBij({ ...treffer, soort: 'AWS access key id' }),
      OORDEEL.NIET_BEOORDEELD,
    );
  });

  test('een onbekende commit is NIET_BEOORDEELD en niet stil goedgekeurd', () => {
    assert.equal(
      oordeelBij({ ...treffer, commit: 'ffffffffffff' }),
      OORDEEL.NIET_BEOORDEELD,
    );
  });

  test('hoortBij() werkt in beide richtingen van de afkorting', () => {
    const regel = { commit: 'abcdef123456', pad: 'x.ts', soort: 's' };
    assert.equal(hoortBij(regel, { commit: 'abcdef1234567890', pad: 'x.ts', soort: 's' }), true);
    assert.equal(hoortBij({ ...regel, commit: 'abcdef1234567890' }, { commit: 'abcdef123456', pad: 'x.ts', soort: 's' }), true);
    assert.equal(hoortBij(regel, { commit: 'abcdef999999', pad: 'x.ts', soort: 's' }), false);
  });
});

/* ==========================================================================
   2 · EEN OORDEEL KAN VEROUDEREN — DAT IS DE KERN
   ========================================================================== */
describe('2 · toetsRegister() vindt dode vracht', () => {
  test('een oordeel over een blob die niet bestaat, is BLOB_WEG', () => {
    /* EEN BEWIJSVELD KAN VEROUDEREN. Deze week bleken twee requirements al
       gerepareerd terwijl hun bewijsveld het tegendeel zei; een
       oordeelsregister kan hetzelfde overkomen. */
    const uit = toetsRegister({
      register: [{
        commit: 'ffffffffffff', pad: 'bestaat/niet.ts',
        soort: 'verbindings-URL met wachtwoord', oordeel: OORDEEL.SYNTHETISCH,
      }],
    });
    assert.equal(uit[0].stand, 'BLOB_WEG');
    assert.match(uit[0].waarom, /kent .* niet/);
  });

  test('een oordeel over een blob die het patroon NIET draagt, is GEEN_TREFFER', () => {
    /* HET GEVAARLIJKSTE GEVAL: het oordeel bestaat, de blob bestaat, maar de
       twee gaan niet over hetzelfde. Dan dekt het register iets anders dan
       het beweert en leest het als volledig. */
    const uit = toetsRegister({
      register: [{
        commit: 'HEAD', pad: 'package.json',
        soort: 'verbindings-URL met wachtwoord', oordeel: OORDEEL.SYNTHETISCH,
      }],
    });
    assert.equal(uit[0].stand, 'GEEN_TREFFER');
    assert.match(uit[0].waarom, /dekt iets anders/);
  });

  test('een oordeel met een soort die geen patroon is, wordt niet geldig verklaard', () => {
    const uit = toetsRegister({
      register: [{
        commit: 'HEAD', pad: 'package.json',
        soort: 'een soort die niet bestaat', oordeel: OORDEEL.SYNTHETISCH,
      }],
    });
    assert.equal(uit[0].stand, 'GEEN_TREFFER');
    assert.match(uit[0].waarom, /geen bekend patroon/);
  });

  test('het ECHTE register is GELDIG — elke regel wijst naar een bestaande blob met het patroon', () => {
    const uit = toetsRegister();
    assert.ok(uit.length > 0, 'het register is leeg; dan heeft het niets te zeggen');
    for (const r of uit) {
      assert.equal(r.stand, 'GELDIG', `${r.commit}:${r.pad} — ${r.stand}: ${r.waarom}`);
      assert.ok(r.plekken >= 1);
    }
  });
});

/* ==========================================================================
   3 · WAT HET REGISTER MOET DRAGEN
   ========================================================================== */
describe('3 · de vorm van een oordeel', () => {
  test('elk oordeel is een van de vier bekende waarden', () => {
    for (const r of REGISTER) {
      assert.ok(Object.values(OORDEEL).includes(r.oordeel), `${r.pad}: '${r.oordeel}'`);
    }
  });

  test('geen enkel oordeel staat op NIET_BEOORDEELD — dat is de afwezigheid van een regel', () => {
    /* `NIET_BEOORDEELD` is de uitslag voor een treffer ZONDER regel. Een REGEL
       die hem draagt, is een regel die niets zegt en de poort toch groen zet. */
    for (const r of REGISTER) {
      assert.notEqual(r.oordeel, OORDEEL.NIET_BEOORDEELD, r.pad);
    }
  });

  test('elk oordeel draagt een grond, hoe het is gemeten, een datum en een auteur', () => {
    /* ZONDER `hoe_gemeten` IS EEN OORDEEL EEN MENING. Dat is de regel van dit
       dossier: wat niet in déze sessie is gemeten, heet niet gemeten. */
    for (const r of REGISTER) {
      assert.ok(r.grond && r.grond.length > 40, `${r.pad}: te korte grond`);
      assert.ok(r.hoe_gemeten && r.hoe_gemeten.length > 40, `${r.pad}: geen meting`);
      assert.match(r.datum, /^\d{4}-\d{2}-\d{2}$/, `${r.pad}: ${r.datum}`);
      assert.ok(r.door, `${r.pad}: geen auteur`);
      assert.ok(r.gevolg, `${r.pad}: geen gevolg`);
    }
  });

  test('geen enkel oordeel CITEERT de waarde die het vrijpleit', () => {
    /* EEN REGISTER DAT DE WAARDE CITEERT OM HAAR VRIJ TE PLEITEN, is zelf de
       blootstelling. Daarom wordt elk veld van elke regel langs alle
       patronen van secretaudit gelegd. */
    for (const r of REGISTER) {
      const tekst = JSON.stringify(r);
      for (const p of PATRONEN) {
        if (p.opPad) continue;
        assert.ok(!p.patroon.test(tekst),
          `het registerblok voor ${r.pad} draagt zelf een '${p.naam}'`);
      }
    }
  });
});

/* ==========================================================================
   4 · DE VOLLE METING, EN DE TEGENPROEF OP ECHT_OPEN
   ========================================================================== */
describe('4 · meet()', () => {
  test('op deze boom is elke open treffer beoordeeld', () => {
    const uit = meet();
    assert.equal(uit.ok, true, uit.waarom);
    for (const c of uit.controles) assert.equal(c.goed, true, `${c.naam} — ${c.meting}`);
    assert.ok(uit.open_treffers > 0,
      'er zijn nul open treffers; dan meet dit register niets en is deze bundel een fictie');
    for (const b of uit.beoordeeld) {
      assert.notEqual(b.oordeel, OORDEEL.NIET_BEOORDEELD, `${b.commit}:${b.pad}`);
    }
  });

  test('de controle op ECHT_OPEN kan FOUT geven — met een synthetisch register', () => {
    /* DE TEGENPROEF. Zonder haar meet de controle hierboven alleen dat er
       vandaag niets ECHT_OPEN staat, en niet dat zij het zou zien. Hier staat
       dezelfde logica tegen een register met één ECHT_OPEN-regel. */
    const nep = [{
      commit: 'abcdef123456', pad: 'x.ts', soort: 'verbindings-URL met wachtwoord',
      oordeel: OORDEEL.ECHT_OPEN,
    }];
    const treffer = { commit: 'abcdef123456789', pad: 'x.ts', soort: 'verbindings-URL met wachtwoord' };
    assert.equal(oordeelBij(treffer, nep), OORDEEL.ECHT_OPEN,
      'een ECHT_OPEN-regel wordt niet gevonden; dan kan het register alleen vrijpleiten');
  });
});
