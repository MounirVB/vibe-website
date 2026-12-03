/* ============================================================================
   TOETS — WAT DASHBOARDSTAAT.JSON OVER DE PLANNING ZEGT (§42)
   ----------------------------------------------------------------------------
   TWEE GATEN, en beide stonden in de code opgeschreven.

   1. 'Volgende geplande synchronisatie' bestond nergens als grootheid. Er was
      een FREQUENTIE in dagen en een aftelling voor de bronnen in de
      herkansingsladder; geen moment.

   2. `scheduler.mjs` stuurde `overgeslagen_opgegeven` en
      `overgeslagen_wachtend` al mee met de aantekening dat
      `dashboardstaat.json` er geen veld voor had en dat het toevoegen bij de
      eigenaar van `lagen.mjs` hoorde. Die velden zijn er nu.

   DE DERDE BEWERING IS DE BELANGRIJKSTE EN GAAT OVER DE HASH. De dashboardlaag
   gaat door `voerAfgeleideUit()`, die de momentopname hasht om een ongewijzigde
   laag niet opnieuw te bevestigen. Zou de planning een aftelling dragen, dan is
   elke cyclus gewijzigd en wordt er elke ronde een nieuwe versie bevestigd. De
   toets 'twee cycli zonder verandering leveren dezelfde hash' pint dat vast.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { opslag } from '../opslag.mjs';
import { werkDashboardstatussenBij, draaiLagen } from '../lagen.mjs';
import { beginstaat, bronsleutels } from '../../../rapport/integratiebeheer.mjs';
import { PLANGROND } from '../../../rapport/actualisatie.mjs';

const verseMap = () => mkdtempSync(join(tmpdir(), 'sync-dashplanning-'));
const NU = Date.parse('2026-12-04T12:00:00Z');
const DAG = 24 * 60 * 60 * 1000;

const BRON_30 = 'pvgis';
const BRON_365 = 'cbs';

function staatMet(velden = {}) {
  const s = beginstaat();
  for (const [k, v] of Object.entries(velden)) s[k] = { ...s[k], ...v };
  return s;
}

describe('de planning staat in de dashboardmomentopname', () => {
  test('volgende_synchronisatie draagt per bron een grond en de eerstvolgende', () => {
    const o = opslag({ werkmap: verseMap() });
    const m = werkDashboardstatussenBij(o, {
      staat: staatMet({ [BRON_30]: { laatste_ok: NU - 10 * DAG } }),
      nu: NU, omgeving: {},
    });
    const v = m.synchronisatie.volgende_synchronisatie;
    assert.ok(v, 'dit veld bestond niet; §42 vraagt het');
    assert.deepEqual(Object.keys(v.per_bron).sort(), [...bronsleutels()].sort());
    assert.equal(v.per_bron[BRON_30].grond, PLANGROND.FREQUENTIE);
    assert.equal(v.eerstvolgende.bron, BRON_30);
    assert.equal(v.ladder_gelezen, false, 'zonder ladder hoort dat te blijken en niet stil te zijn');
  });

  test('met een ladder gaat de herkansing voor, en ladder_gelezen staat op true', () => {
    const o = opslag({ werkmap: verseMap() });
    const m = werkDashboardstatussenBij(o, {
      staat: staatMet({ [BRON_365]: { laatste_ok: NU - DAG } }),
      ladder: { rij: [{ bron: BRON_365, poging: 2, waarom: 'HTTP 503', volgende: NU + 600000 }], opgegeven: [] },
      nu: NU, omgeving: {},
    });
    const v = m.synchronisatie.volgende_synchronisatie;
    assert.equal(v.ladder_gelezen, true);
    assert.equal(v.per_bron[BRON_365].grond, PLANGROND.HERKANSING);
    assert.equal(v.eerstvolgende.moment, new Date(NU + 600000).toISOString());
  });

  test('de twee laddertellingen van de cyclus staan in laatste_cyclus', () => {
    const o = opslag({ werkmap: verseMap() });
    const m = werkDashboardstatussenBij(o, {
      staat: staatMet(),
      nu: NU,
      omgeving: {},
      cyclus: {
        cyclus: 'c1', oordeel: 'PASS', duur_ms: 12,
        overgeslagen_opgegeven: 2, overgeslagen_wachtend: 1,
      },
    });
    assert.equal(m.synchronisatie.laatste_cyclus.overgeslagen_opgegeven, 2);
    assert.equal(m.synchronisatie.laatste_cyclus.overgeslagen_wachtend, 1);
  });

  test('NUL overgeslagen is een getal en niet null — het verschil met "niet gemeten"', () => {
    const o = opslag({ werkmap: verseMap() });
    const metNul = werkDashboardstatussenBij(o, {
      staat: staatMet(), nu: NU, omgeving: {},
      cyclus: { cyclus: 'c1', oordeel: 'PASS', overgeslagen_opgegeven: 0, overgeslagen_wachtend: 0 },
    });
    assert.equal(metNul.synchronisatie.laatste_cyclus.overgeslagen_opgegeven, 0);

    const zonder = werkDashboardstatussenBij(o, {
      staat: staatMet(), nu: NU, omgeving: {},
      cyclus: { cyclus: 'c1', oordeel: 'PASS' },
    });
    assert.equal(zonder.synchronisatie.laatste_cyclus.overgeslagen_opgegeven, null,
      'een cyclus die het niet heeft meegestuurd, moet null geven en niet nul');
  });
});

describe('de hash van de dashboardlaag', () => {
  test('twee aanroepen met een ander nu geven een IDENTIEKE momentopname', () => {
    const o = opslag({ werkmap: verseMap() });
    const staat = staatMet({ [BRON_30]: { laatste_ok: NU - 10 * DAG } });
    const a = werkDashboardstatussenBij(o, { staat, nu: NU, omgeving: {} });
    const b = werkDashboardstatussenBij(o, { staat, nu: NU + 90 * 1000, omgeving: {} });
    assert.deepEqual(a, b,
      'een planning met een aftelling erin maakt elke cyclus een nieuwe inhoudshash, '
      + 'en dan wordt er elke ronde een versie bevestigd die niemand heeft gewijzigd');
  });

  test('via draaiLagen: twee ronden zonder verandering leveren dezelfde hash en ongewijzigd', async () => {
    const werkmap = verseMap();
    const o = opslag({ werkmap });
    const staat = staatMet({ [BRON_30]: { laatste_ok: NU - 10 * DAG } });
    const lagen = { geografie: false, seo: false, authority: false, dashboard: true };

    const eerste = await draaiLagen(o, { cyclusId: 'c-een', staat, lagen, nu: NU });
    assert.equal(eerste.dashboard.ok, true, eerste.dashboard.waarom);
    assert.ok(existsSync(join(werkmap, 'dashboardstaat.json')));

    const tweede = await draaiLagen(o, { cyclusId: 'c-twee', staat, lagen, nu: NU + 120 * 1000 });
    assert.equal(tweede.dashboard.hash, eerste.dashboard.hash);
    assert.equal(tweede.dashboard.ongewijzigd, true,
      'de tweede ronde veranderde niets; een nieuwe hash zou betekenen dat de klok in de momentopname staat');
  });

  test('dashboardstaat.json op schijf draagt de planning en de bevestigingstijd staat ERBUITEN', async () => {
    const werkmap = verseMap();
    const o = opslag({ werkmap });
    await draaiLagen(o, {
      cyclusId: 'c-een',
      staat: staatMet({ [BRON_30]: { laatste_ok: NU - 10 * DAG } }),
      ladder: { rij: [], opgegeven: [] },
      lagen: { geografie: false, seo: false, authority: false, dashboard: true },
      nu: NU,
    });
    const d = JSON.parse(readFileSync(join(werkmap, 'dashboardstaat.json'), 'utf8'));
    assert.equal(d.bevestigd, new Date(NU).toISOString(), 'de tijdstempel hoort in de AANWIJZING, niet in de momentopname');
    assert.equal(d.synchronisatie.volgende_synchronisatie.ladder_gelezen, true);
    assert.equal(d.synchronisatie.volgende_synchronisatie.per_bron[BRON_30].grond, PLANGROND.FREQUENTIE);
  });
});
