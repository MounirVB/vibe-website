/* ============================================================================
   BLADKEURING — toetsen
   ----------------------------------------------------------------------------
   Een keuring die zelf fout staat, is erger dan geen keuring: zij geeft
   groen licht op een document dat scheef staat, of zij geeft op elk blad een
   onterechte fout en wordt daarna uitgezet. Beide zijn hier gebeurd tijdens
   het bouwen, en beide staan hieronder vastgelegd.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  ERNST, margesUitRenderer, _DREMPELS, _TEKSTCONTROLES,
} from '../bladkeuring.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const RENDER = join(HIER, '..', 'render.mjs');

/* ========================================================================== */
describe('de keuring meet hetzelfde vlak als de renderer tekent', () => {
  test('de marges in de keuring komen overeen met render.mjs', () => {
    /* GEMETEN FOUT: de keuring hield 18 mm aan omdat dat een redelijk getal
       leek. De renderer houdt 16 mm. Uitkomst: 374 woorden 'buiten het
       tekstvlak' op dertien bladen van een document dat perfect stond.

       Deze toets leest de werkelijke regel uit render.mjs. Wijzigt de opmaak,
       dan wordt dit rood — en dat is precies waar een keuring voor dient. */
    const bron = readFileSync(RENDER, 'utf8');
    const m = margesUitRenderer(bron);
    assert.ok(m, 'de paddingregel is niet meer in render.mjs te vinden');

    const MM = _DREMPELS.MM;
    assert.equal(Math.round(_DREMPELS.MARGE.boven / MM), m.boven);
    assert.equal(Math.round(_DREMPELS.MARGE.onder / MM), m.onder);
    assert.equal(Math.round(_DREMPELS.MARGE.links / MM), m.zij);
    assert.equal(Math.round(_DREMPELS.MARGE.rechts / MM), m.zij);
  });

  test('zonder paddingregel geeft de lezer null en geen gok', () => {
    assert.equal(margesUitRenderer('body{color:red}'), null);
    assert.equal(margesUitRenderer(''), null);
    assert.equal(margesUitRenderer(null), null);
  });
});

/* ========================================================================== */
describe('de tekstcontroles vangen wat zij beloven', () => {
  const vind = (sleutel) => _TEKSTCONTROLES.find((c) => c.sleutel === sleutel);
  const raakt = (sleutel, regel) => {
    const c = vind(sleutel);
    const treffers = regel.match(c.patroon) || [];
    return treffers.filter((t) => !(c.uitzondering && c.uitzondering(t, regel)));
  };

  test('een onopgeloste waarde is een FOUT en geen waarschuwing', () => {
    const c = vind('onopgeloste_waarde');
    assert.equal(c.ernst, ERNST.FOUT);
    assert.ok(raakt('onopgeloste_waarde', 'Het dak meet undefined m².').length);
    assert.ok(raakt('onopgeloste_waarde', 'Waarde: [object Object]').length);
    assert.equal(raakt('onopgeloste_waarde', 'Het dak meet 1.240 m².').length, 0);
  });

  test('een getal zonder duizendscheiding wordt gevonden', () => {
    assert.ok(raakt('getal_zonder_scheiding', 'dit gebied heeft 93276 panden').length);
    assert.equal(raakt('getal_zonder_scheiding', 'dit gebied heeft 93.276 panden').length, 0);
  });

  test('een identificatie, een hash en een tabelcode zijn GEEN getal', () => {
    /* Alle drie gemeten als vals alarm op een echte rapportage. */
    assert.equal(raakt('getal_zonder_scheiding', 'Deze rapportage draagt rapportnummer dv1-76e9db6f1cd08936.').length, 0);
    assert.equal(raakt('getal_zonder_scheiding', '81575NED "Vestigingen van bedrijven"').length, 0);
    assert.equal(raakt('getal_zonder_scheiding', 'identificatie 0202100000123456').length, 0);
  });

  test('een afkapping midden in een woord wordt gevonden, een nette niet', () => {
    assert.ok(raakt('afgekapt_woord', 'dan wordt geen trans…').length);
    assert.equal(raakt('afgekapt_woord', 'dan wordt geen transportrecht …').length, 0,
      'een afkapping op een woordgrens draagt een spatie en is geen bevinding');
  });

  test('twee aaneengeplakte zinnen worden gevonden', () => {
    assert.ok(raakt('zin_zonder_punt', 'staat achter in de rij Dat raakt optimalisatie').length);
  });

  test('een eigennaam na een gewoon woord is GEEN bevinding', () => {
    /* GEMETEN: de eerste opzet zocht naar 'kleine letter, hoofdletter' met een
       lijst eigennamen als uitzondering. Op één rapportage waren alle drie de
       meldingen vals. Een lijst met elke plaatsnaam, elk register en elke
       Europese regeling is nooit af; de controle zoekt daarom naar
       zinsopeners in plaats van naar namen. */
    for (const regel of [
      'Gebiedsrapportage · gemeente Arnhem, provincie Gelderland',
      '2023/1791 van het Europees Parlement en de Raad',
      'open omgeving Energie Dataportaal',
      'Dit is de Vibe Energy rapportage',
    ]) {
      assert.equal(raakt('zin_zonder_punt', regel).length, 0, `vals alarm op: ${regel}`);
    }
  });

  test('elke controle draagt een ernst die bestaat en een reden', () => {
    for (const c of _TEKSTCONTROLES) {
      assert.ok(Object.values(ERNST).includes(c.ernst), `${c.sleutel} heeft geen geldige ernst`);
      assert.ok(c.waarom?.length > 10, `${c.sleutel} zegt niet waarom`);
      assert.ok(c.patroon instanceof RegExp, `${c.sleutel} heeft geen patroon`);
    }
  });
});

/* ========================================================================== */
describe('de drempels zijn gemeten en niet gekozen', () => {
  test('de voetband ligt onder het tekstvlak en boven de bladrand', () => {
    const { MM, MARGE } = _DREMPELS;
    /* De voet staat op bottom:10mm; de band loopt van 8 tot 18 mm. Hij moet
       binnen de ondermarge van 22 mm vallen, anders zou hij over de tekst
       heen kunnen staan zonder dat de keuring het meldt. */
    assert.ok(18 * MM < MARGE.onder, 'de voetband loopt tot in het tekstvlak');
    assert.ok(8 * MM > 0);
  });

  test('de leegdrempel ligt ruim onder een normaal blad', () => {
    /* Gemeten op de bestaande rapportages: een tekstblad draagt 180 tot 420
       woorden, een tabelblad rond de 90. */
    assert.ok(_DREMPELS.LEEG_ONDER_WOORDEN < 90);
    assert.ok(_DREMPELS.LEEG_ONDER_WOORDEN > 0);
  });

  test('de speling is klein genoeg om echte overloop te zien', () => {
    /* Eén millimeter is 2,83 pt. Meer dan ongeveer twee millimeter speling en
       een regel die een halve centimeter uitsteekt, valt binnen de marge. */
    assert.ok(_DREMPELS.SPELING_PT <= 2 * _DREMPELS.MM);
  });
});
