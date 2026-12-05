/* ============================================================================
   POORT — MONITORING MELDT GEEN GEZONDHEID DIE ZIJ NIET HEEFT GEMETEN
   ----------------------------------------------------------------------------
   HET GAT DAT DEZE LAAG DICHT. §10 noemt veertien onderdelen die het
   actualisatiemodel moet ondersteunen. Dertien hebben een punt in §34 of §35;
   MONITORING had er geen, en daarmee was het enige onderdeel van de paragraaf
   dat op geen enkele acceptatie stond.

   WAT DEZE POORT MEET, en één van de vier eisen draagt de hele waarde:

     1. elk signaal draagt een ernst, een vindplaats en een grond;
     2. EEN LEGE WERKMAP GEEFT GEEN GROEN. Dit is de eis. Vier van de zes
        signalen staan in de werkmap van de scheduler, en die bestaat in een
        verse werkboom niet. Een monitoring die dan "0 dode letters, 0
        herkansingen, 0 onderbroken cycli" meldt, zegt GEZOND over een systeem
        dat nooit heeft gelopen. Gemeten wordt dat `gezond` dan `null` is en
        niet `true`, en dat elk ongelezen signaal `gemeten: false` draagt;
     3. de ernst keert om op een gemeten feit en niet op een drempel hier;
     4. de laag maakt de werkmap NIET aan. `opslag()` doet een `mkdirSync`;
        meten met die functie zou de uitkomst waar maken.
   ========================================================================== */
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { monitoring, ERNST } from '../monitoring.mjs';
import { BRONREGISTER } from '../../../rapport/integratiebeheer.mjs';
import { bouwGraaf } from '../../graaf.mjs';

let GRAAF;
/* DE ACTUALITEIT WORDT ÉÉN KEER GEMETEN EN INGESPOTEN. `actualiteitSamenvatting()`
   loopt 442 datasets af; haar per proef opnieuw laten draaien maakt deze bundel
   traag zonder iets extra te meten. */
let ACT;
before(() => {
  GRAAF = bouwGraaf();
  ACT = { peildatum: '2026-12-05', verouderde_bronnen: [] };
});

/** Een werkmap die zeker niet bestaat. */
function nietBestaand() {
  const map = mkdtempSync(join(tmpdir(), 'monitoring-leeg-'));
  rmSync(map, { recursive: true, force: true });
  return map;
}

const meet = (opties = {}) => monitoring({
  register: BRONREGISTER, graaf: GRAAF, actualiteit: ACT, ...opties,
});

describe('monitoring · elk signaal draagt een ernst, een vindplaats en een grond', () => {
  test('geen enkel signaal zonder ernst, vindplaats of grond', () => {
    const m = meet({ werkmap: nietBestaand() });
    assert.ok(m.signalen.length > 0, 'geen enkel signaal; dan meet deze laag niets');
    for (const s of m.signalen) {
      assert.ok(Object.values(ERNST).includes(s.ernst), `${s.signaal} draagt ernst '${s.ernst}'`);
      assert.ok(s.waar && s.waar.length > 5, `${s.signaal} draagt geen vindplaats`);
      assert.ok(s.grond && s.grond.length > 20, `${s.signaal} draagt geen bruikbare grond`);
      assert.equal(typeof s.gemeten, 'boolean', `${s.signaal} draagt geen \`gemeten\``);
    }
    const namen = m.signalen.map((s) => s.signaal);
    assert.equal(new Set(namen).size, namen.length, 'een signaal staat twee keer in de stand');
  });
});

describe('monitoring · een lege werkmap geeft geen groen', () => {
  test('zonder werkmap is `gezond` null en niet true, en de ongelezen signalen staan met naam', () => {
    /* ====================================================================
       DE EIS VAN DEZE BUNDEL. Zonder haar is deze laag schadelijker dan
       geen laag: zij zou op een verse werkboom GEZOND melden over een
       scheduler die nooit heeft gelopen, en daar gaat iemand op vertrouwen.
       ==================================================================== */
    const map = nietBestaand();
    const m = meet({ werkmap: map });
    assert.equal(m.gezond, null, 'een ongelezen signaal hoort `gezond` op null te zetten en niet op true');
    assert.ok(m.niet_gemeten > 0, 'geen enkel signaal is ongelezen; dan meet deze proef niets');
    assert.equal(m.ernst, ERNST.NIET_GEMETEN,
      'zonder kritiek signaal en met een leemte hoort de zwaarste ernst de leemte te zijn');
    for (const naam of m.blind) {
      const s = m.signalen.find((x) => x.signaal === naam);
      assert.equal(s.gemeten, false);
      assert.equal(s.ernst, ERNST.NIET_GEMETEN);
      assert.equal(s.waarde, null, `${naam} is niet gelezen en draagt toch een waarde`);
    }
    /* EN DE GROND ZEGT HET HARDOP, want een lezer die alleen `0` ziet staan,
       leest dat als "niets aan de hand". */
    const dode = m.signalen.find((s) => s.signaal === 'DODE_LETTERS');
    assert.match(dode.grond, /GEEN nul/, 'de grond hoort uit te leggen dat dit geen nul is');
  });

  test('de laag maakt de werkmap niet aan', () => {
    const map = nietBestaand();
    meet({ werkmap: map });
    assert.equal(existsSync(map), false,
      'de monitoring heeft de werkmap aangemaakt; dan maakt zij haar eigen uitkomst waar');
    assert.equal(existsSync(join(map, 'bronnen')), false);
  });

  test('`monitoring_draait` zegt iets anders dan `gezond`', () => {
    /* HET VERSCHIL DOET ERTOE VOOR §10. De paragraaf vraagt dat monitoring
       BESTAAT. Een rood gezondheidsoordeel is dan geen ontbrekende monitoring
       maar een werkende; zou `veertien()` op `gezond` leunen, dan zou een
       verouderde gecommitte kopie het onderdeel Monitoring op DRAAIT_NIET
       zetten. */
    const m = meet({ werkmap: nietBestaand() });
    assert.equal(m.monitoring_draait, true, 'er zijn signalen en er is er minstens één gelezen');
    assert.notEqual(m.gezond, true);
  });
});

describe('monitoring · de ernst keert om op een gemeten feit', () => {
  test('een verouderde bron met RAPPORT_VALT_OM is KRITIEK, zonder dat gevolg LET_OP', () => {
    const basis = { peildatum: '2026-12-05', verouderde_bronnen: [] };
    const gezond = meet({ werkmap: nietBestaand(), actualiteit: basis })
      .signalen.find((s) => s.signaal === 'BRONACTUALITEIT');
    assert.equal(gezond.ernst, ERNST.GEZOND);

    const licht = meet({
      werkmap: nietBestaand(),
      actualiteit: { ...basis, verouderde_bronnen: [{ bron: 'x', te_laat_dagen: 9, gevolg: 'MODULE_LEEG' }] },
    }).signalen.find((s) => s.signaal === 'BRONACTUALITEIT');
    assert.equal(licht.ernst, ERNST.LET_OP, 'een verouderde bron zonder omvallend rapport is een waarschuwing');

    const zwaar = meet({
      werkmap: nietBestaand(),
      actualiteit: { ...basis, verouderde_bronnen: [{ bron: 'x', te_laat_dagen: 9, gevolg: 'RAPPORT_VALT_OM' }] },
    });
    const s = zwaar.signalen.find((x) => x.signaal === 'BRONACTUALITEIT');
    assert.equal(s.ernst, ERNST.KRITIEK, 'het gevolg uit het bronregister bepaalt de ernst, niet een drempel hier');
    assert.equal(zwaar.gezond, false, 'een gemeten kritiek signaal gaat voor een leemte');
    assert.equal(zwaar.ernst, ERNST.KRITIEK);
  });

  test('een dode letter is KRITIEK en een lege lijst is GEZOND', () => {
    const map = mkdtempSync(join(tmpdir(), 'monitoring-dood-'));
    writeFileSync(join(map, 'dode-letters.json'), JSON.stringify({ letters: [] }));
    const leeg = meet({ werkmap: map }).signalen.find((s) => s.signaal === 'DODE_LETTERS');
    assert.equal(leeg.ernst, ERNST.GEZOND);
    assert.equal(leeg.gemeten, true, 'een bestand dat er WEL staat en leeg is, is wel gemeten');

    writeFileSync(join(map, 'dode-letters.json'), JSON.stringify({ letters: [{ bron: 'x', waarom: 'opgegeven' }] }));
    const vol = meet({ werkmap: map }).signalen.find((s) => s.signaal === 'DODE_LETTERS');
    assert.equal(vol.ernst, ERNST.KRITIEK);
  });

  test('een cyclus die niet op PASS eindigde is KRITIEK, en een journaal zonder einde is NIET GEMETEN', () => {
    const map = mkdtempSync(join(tmpdir(), 'monitoring-journaal-'));
    writeFileSync(join(map, 'journaal.ndjson'),
      `${JSON.stringify({ soort: 'TAAK_GEREED', bron: 'x' })}\n`);
    const zonderEinde = meet({ werkmap: map }).signalen.find((s) => s.signaal === 'LAATSTE_CYCLUS');
    assert.equal(zonderEinde.ernst, ERNST.NIET_GEMETEN,
      'een journaal zonder CYCLUS_EINDE heeft geen afgeronde cyclus; dat is geen groen en geen rood');
    assert.equal(zonderEinde.gemeten, false);

    writeFileSync(join(map, 'journaal.ndjson'),
      `${JSON.stringify({ soort: 'CYCLUS_EINDE', oordeel: 'PASS', cyclus: 'a' })}\n`);
    assert.equal(meet({ werkmap: map }).signalen.find((s) => s.signaal === 'LAATSTE_CYCLUS').ernst, ERNST.GEZOND);

    writeFileSync(join(map, 'journaal.ndjson'),
      `${JSON.stringify({ soort: 'CYCLUS_EINDE', oordeel: 'PASS', cyclus: 'a' })}\n`
      + `${JSON.stringify({ soort: 'CYCLUS_EINDE', oordeel: 'FAIL', cyclus: 'b' })}\n`);
    const na = meet({ werkmap: map }).signalen.find((s) => s.signaal === 'LAATSTE_CYCLUS');
    assert.equal(na.ernst, ERNST.KRITIEK, 'de LAATSTE cyclus telt, niet de beste');
    assert.equal(na.waarde.cyclus, 'b');
  });

  test('een weesbestand onder stage/ is een onherstelde onderbreking', () => {
    const map = mkdtempSync(join(tmpdir(), 'monitoring-stage-'));
    mkdirSync(join(map, 'bronnen', 'proefbron', 'stage'), { recursive: true });
    const leeg = meet({ werkmap: map }).signalen.find((s) => s.signaal === 'ONDERBROKEN_CYCLI');
    assert.equal(leeg.ernst, ERNST.GEZOND);
    assert.equal(leeg.gemeten, true);

    writeFileSync(join(map, 'bronnen', 'proefbron', 'stage', 'halve-versie.json'), '{}');
    const vol = meet({ werkmap: map }).signalen.find((s) => s.signaal === 'ONDERBROKEN_CYCLI');
    assert.equal(vol.ernst, ERNST.LET_OP);
    assert.equal(vol.waarde.weesbestanden, 1);
  });

  test('een bestand dat er staat maar kapot is, leest niet als leeg', () => {
    const map = mkdtempSync(join(tmpdir(), 'monitoring-kapot-'));
    writeFileSync(join(map, 'dode-letters.json'), '{ dit is geen json');
    const s = meet({ werkmap: map }).signalen.find((x) => x.signaal === 'DODE_LETTERS');
    assert.equal(s.gemeten, true, 'het bestand bestaat, dus er is gelezen');
    assert.equal(s.waarde, null);
    assert.match(s.grond, /geen geldige JSON/);
  });

  test('`werkmap: null` valt terug op de standaardmap en niet op een stapeldump', () => {
    /* GEMETEN VAL, en zij staat in de kop van `opslag()` al beschreven: een CLI
       die zijn `--werkmap`-vlag niet meekrijgt, geeft `null` door, en een
       standaardparameter vangt dat niet. `cli.mjs veertien` viel hier om op
       `join(null, …)`. */
    assert.doesNotThrow(() => monitoring({ werkmap: null, register: BRONREGISTER, graaf: GRAAF, actualiteit: ACT }));
    const m = monitoring({ werkmap: null, register: BRONREGISTER, graaf: GRAAF, actualiteit: ACT });
    assert.ok(m.werkmap && typeof m.werkmap === 'string');
    assert.ok(m.signalen.length > 0);
  });

  test('zonder bronregister is de nalevingsstand NIET GEMETEN en niet groen', () => {
    const m = monitoring({ werkmap: nietBestaand(), graaf: GRAAF, actualiteit: ACT });
    const s = m.signalen.find((x) => x.signaal === 'NALEVING_PARAGRAAF_10');
    assert.equal(s.ernst, ERNST.NIET_GEMETEN);
    assert.equal(s.gemeten, false);
    assert.equal(m.gezond, null);
  });
});
