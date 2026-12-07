/* ============================================================================
   TOETS — DE TEMPOGRENS
   ----------------------------------------------------------------------------
   Met een MEEGEGEVEN klok. Een tempogrens die alleen met echte tijd te toetsen
   is, wordt getoetst met `setTimeout` — en dan duurt de toets net zo lang als
   de grens en wordt hij dus niet getoetst.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { tokenemmer, tempoper } from '../tempo.mjs';

/** Een nepklok plus een `wacht` die de klok vooruitzet in plaats van te slapen. */
function klok(begin = 0) {
  const s = { t: begin, gewacht: [] };
  return {
    nu: () => s.t,
    wacht: async (ms) => { s.gewacht.push(ms); s.t += ms; },
    zet: (ms) => { s.t += ms; },
    gewacht: s.gewacht,
  };
}

describe('de tokenemmer', () => {
  test('een lege capaciteit of een nultempo wordt geweigerd', () => {
    assert.throws(() => tokenemmer({ per_minuut: 0 }), /groter dan nul/);
    assert.throws(() => tokenemmer({ per_minuut: 60, capaciteit: 0 }), /minstens 1/);
  });

  test('de eerste verzoeken binnen de capaciteit wachten niet', async () => {
    const k = klok();
    const e = tokenemmer({ per_minuut: 60, capaciteit: 3, nu: k.nu, wacht: k.wacht });
    assert.equal(await e.neem(), 0);
    assert.equal(await e.neem(), 0);
    assert.equal(await e.neem(), 0);
    assert.equal(e.toestand().keer_gewacht, 0);
  });

  test('het verzoek boven de capaciteit wacht precies één tokeninterval', async () => {
    const k = klok();
    const e = tokenemmer({ per_minuut: 60, capaciteit: 2, nu: k.nu, wacht: k.wacht });
    await e.neem();
    await e.neem();
    /* 60 per minuut = één token per 1000 ms. */
    assert.equal(await e.neem(), 1000);
    assert.deepEqual(k.gewacht, [1000]);
    assert.equal(e.toestand().gewacht_ms, 1000);
  });

  test('na stilte vult de emmer bij, maar nooit boven de capaciteit', async () => {
    const k = klok();
    const e = tokenemmer({ per_minuut: 60, capaciteit: 2, nu: k.nu, wacht: k.wacht });
    await e.neem();
    await e.neem();
    k.zet(60 * 60 * 1000);                 // een uur stilte
    assert.equal(e.wachttijd(), 0);
    await e.neem();
    await e.neem();
    assert.equal(await e.neem(), 1000, 'de emmer mag geen uur aan tokens hebben opgespaard');
  });

  test('de emmer loopt niet in de schuld', async () => {
    const k = klok();
    const e = tokenemmer({ per_minuut: 60, capaciteit: 1, nu: k.nu, wacht: k.wacht });
    for (let i = 0; i < 5; i += 1) await e.neem();
    assert.ok(e.toestand().tokens >= 0, 'een negatieve emmer houdt daarna minuten lang alles tegen');
    assert.equal(e.toestand().genomen, 5);
  });

  test('het gemiddelde tempo klopt over tien verzoeken', async () => {
    const k = klok();
    const e = tokenemmer({ per_minuut: 30, capaciteit: 1, nu: k.nu, wacht: k.wacht });
    for (let i = 0; i < 10; i += 1) await e.neem();
    /* 30 per minuut = 2000 ms per token; negen wachtbeurten na de eerste. */
    assert.equal(e.toestand().gewacht_ms, 9 * 2000);
  });

  test('de standaardcapaciteit is nooit nul en nooit groter dan het tempo', () => {
    assert.equal(tokenemmer({ per_minuut: 1 }).capaciteit, 1);
    assert.equal(tokenemmer({ per_minuut: 6 }).capaciteit, 5);
    assert.equal(tokenemmer({ per_minuut: 600 }).capaciteit, 5);
  });
});

describe('een emmer per bron', () => {
  test('twee bronnen knijpen elkaar niet af', async () => {
    const k = klok();
    const tp = tempoper({
      standaard: { per_minuut: 60, capaciteit: 1 },
      perBron: { traag: { per_minuut: 6, capaciteit: 1 } },
      nu: k.nu,
      wacht: k.wacht,
    });
    await tp.voor('traag').neem();
    assert.equal(await tp.voor('snel').neem(), 0, 'de verzoeken van de ene bron mogen de andere niet laten wachten');
    assert.equal(await tp.voor('traag').neem(), 10000, '6 per minuut = 10 s per token');
  });

  test('dezelfde bron krijgt dezelfde emmer', () => {
    const tp = tempoper({});
    assert.equal(tp.voor('a'), tp.voor('a'));
    assert.notEqual(tp.voor('a'), tp.voor('b'));
  });

  test('de toestand noemt alleen bronnen die werkelijk een emmer hebben gevraagd', async () => {
    const tp = tempoper({});
    assert.deepEqual(tp.toestand(), {}, 'een lege toestand is eerlijker dan nullen voor bronnen die niets deden');
    await tp.voor('a').neem();
    assert.deepEqual(Object.keys(tp.toestand()), ['a']);
  });
});
