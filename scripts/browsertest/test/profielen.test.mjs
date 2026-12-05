/* ============================================================================
   TOETS — DE MOBIELE HELFT IS WERKELIJK MOBIEL (§64, ACC-04)
   ----------------------------------------------------------------------------
   WAT ER WAS. §64 vraagt elke reis op desktop EN mobiel. De mobiele helft van
   het harnas bestond uit twee ternaries en één CDP-opdracht:

       const BREED = MOBIEL ? 390 : 1440;
       const HOOG  = MOBIEL ? 844 : 1000;
       Emulation.setDeviceMetricsOverride({ …, deviceScaleFactor: 2, mobile })

   Er ging dus een BREEDTE mee en een vlag, en verder niets: geen pixelratio van
   een telefoon, geen aanraakscherm, geen mobiele User-Agent. Een pagina die op
   `navigator.maxTouchPoints` of op de UA kijkt, kreeg in de 'mobiele' helft het
   bureaubladantwoord.

   WAT DEZE TOETS BEWAAKT, en elk punt is een eigen vorm van misgaan:

   1 · DE MOBIELE WAARDEN KOMEN UIT ÉÉN BRON — het MOBIEL-profiel van
       scripts/seo/lib/echte-browser.mjs. Zou `profielen.mjs` die getallen
       HERHALEN, dan lopen twee plekken uiteen zodra er één wordt bijgewerkt, en
       dan heet de reis mobiel zonder het te zijn. Deze toets vergelijkt de twee
       objecten en pint geen enkel getal.
   2 · HET VERSCHIL TUSSEN DE HELFTEN IS MEER DAN DE BREEDTE. Dat is de
       eigenlijke bevinding: een mobiele helft die alleen smaller is, meet de
       mobiele weg niet.
   3 · DE OPDRACHTEN STAAN APART VAN HET VERSTUREN, zodat deze toets geen Chrome
       hoeft te starten. Een toets die daarvoor een browser opstart, meet de
       machine mee en valt om onder last — vandaag drie keer gebeurd.
   4 · HET BUREAUBLADPROFIEL ZET GEEN UA, en dat is geen vergetelheid: de echte
       Chrome draagt al de juiste bureaublad-UA. Een override zou een gegeven
       door een aanname vervangen.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { profielVoor, cdpOpdrachten, DESKTOP } from '../profielen.mjs';
import { MOBIEL } from '../../seo/lib/echte-browser.mjs';

const methoden = (profiel) => cdpOpdrachten(profiel).map(([m]) => m);
const params = (profiel, methode) => cdpOpdrachten(profiel).find(([m]) => m === methode)?.[1];

describe('het mobiele profiel komt uit ÉÉN bron', () => {
  test('de maten, de pixelratio en de UA zijn die van het MOBIEL-profiel', () => {
    const m = profielVoor({ mobiel: true });
    /* GEEN GETAL IN DEZE TOETS. Wat hier wordt bewaakt is de KOPPELING: of
       profielen.mjs het profiel uit echte-browser.mjs doorgeeft. Een toets die
       390 vastpint, houdt tegen dat iemand het apparaat bijwerkt — en dat is
       precies de wijziging die zij moest bewaken. */
    assert.equal(m.breedte, MOBIEL.breedte);
    assert.equal(m.hoogte, MOBIEL.hoogte);
    assert.equal(m.pixelratio, MOBIEL.pixelratio);
    assert.equal(m.ua, MOBIEL.ua);
    assert.equal(m.mobiel, true);
  });

  test('de mobiele helft draagt een echte mobiele User-Agent', () => {
    const m = profielVoor({ mobiel: true });
    assert.equal(typeof m.ua, 'string');
    assert.ok(m.ua.length > 0, 'de mobiele helft heeft geen User-Agent');
  });

  test('het bureaubladprofiel zet GEEN User-Agent', () => {
    assert.equal(DESKTOP.ua, null);
    assert.equal(profielVoor().ua, null);
    assert.equal(profielVoor({ mobiel: false }).ua, null);
  });

  test('de twee helften dragen verschillende namen, zodat een verslag ze scheidt', () => {
    assert.notEqual(profielVoor({ mobiel: true }).naam, DESKTOP.naam);
  });
});

describe('het verschil tussen de helften is meer dan de breedte', () => {
  test('ook de pixelratio verschilt', () => {
    assert.notEqual(profielVoor({ mobiel: true }).pixelratio, DESKTOP.pixelratio);
  });

  test('de mobiele helft zet een aanraakscherm aan en de bureaubladhelft niet', () => {
    assert.ok(methoden(profielVoor({ mobiel: true })).includes('Emulation.setTouchEmulationEnabled'));
    assert.equal(methoden(DESKTOP).includes('Emulation.setTouchEmulationEnabled'), false);
  });

  test('de mobiele helft zet een UA-override en de bureaubladhelft niet', () => {
    assert.ok(methoden(profielVoor({ mobiel: true })).includes('Emulation.setUserAgentOverride'));
    assert.equal(methoden(DESKTOP).includes('Emulation.setUserAgentOverride'), false);
  });

  test('de mobiele helft stuurt STRIKT meer opdrachten dan de bureaubladhelft', () => {
    /* Een ongelijkheid en geen aantal: er mag een opdracht bijkomen zonder dat
       deze toets omvalt. Wat niet mag, is dat de mobiele helft hetzelfde doet
       als de bureaubladhelft — dat was de stand. */
    assert.ok(cdpOpdrachten(profielVoor({ mobiel: true })).length
      > cdpOpdrachten(DESKTOP).length);
  });
});

describe('de opdrachten zijn te toetsen zonder browser', () => {
  test('beide helften zetten de viewport met hun eigen maten en hun eigen vlag', () => {
    for (const mobiel of [false, true]) {
      const p = profielVoor({ mobiel });
      const o = params(p, 'Emulation.setDeviceMetricsOverride');
      assert.ok(o, 'er wordt geen viewport gezet');
      assert.equal(o.width, p.breedte);
      assert.equal(o.height, p.hoogte);
      assert.equal(o.deviceScaleFactor, p.pixelratio);
      assert.equal(o.mobile, mobiel);
    }
  });

  test('de viewport wordt als EERSTE gezet', () => {
    /* De volgorde doet ertoe: een UA-override vóór de maten laat de eerste
       navigatie nog op de oude viewport landen. */
    for (const mobiel of [false, true]) {
      assert.equal(methoden(profielVoor({ mobiel }))[0], 'Emulation.setDeviceMetricsOverride');
    }
  });

  test('een profiel is bevroren, zodat een aanroeper het niet stil kan verzetten', () => {
    assert.ok(Object.isFrozen(DESKTOP));
    assert.ok(Object.isFrozen(profielVoor({ mobiel: true })));
  });
});
