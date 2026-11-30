/* ============================================================================
   OPMAAKREGRESSIES — gevonden in een PDF, niet in een toets
   ----------------------------------------------------------------------------
   Elke toets in dit bestand staat voor een fout die alle 1.121 andere toetsen
   groen lieten en die pas zichtbaar werd op een gedrukt blad. Zij staan hier
   bij elkaar omdat zij één ding gemeen hebben: de code deed precies wat er
   stond, en wat er stond was onleesbaar voor een mens.

   Vindplaats van alle vijf: de gebiedsrapportage Arnhem van 30 november 2026,
   bladen 6 en 7, en de bouwjaartabel op blad 5.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { _blokHtmlVoorTests as blokHtml } from '../render.mjs';
import { _pctVoorTests as pct } from '../module-gebied.mjs';

/* ========================================================================== */
describe('een kolom met één waarde is geen kolom', () => {
  const stappenblok = (stappen) => ({ soort: 'stappen', kop: 'Kop', stappen });

  test('zijn alle rollen gelijk, dan verdwijnt de wie-kolom', () => {
    /* GEMETEN: de wachtlijst van de kansenmodule zette acht keer `wie: 'u'`
       en er stond acht keer een eenzame kleine letter in de linkermarge. */
    const h = blokHtml(stappenblok([
      { wie: 'u', wat: 'Een', waarom: 'x' },
      { wie: 'u', wat: 'Twee', waarom: 'y' },
    ]));
    assert.ok(h.includes('stappen--kaal'), 'de kale variant ontbreekt');
    assert.ok(!h.includes('class="wie'), 'de wie-kolom staat er nog');
  });

  test('zonder rol staat er geen lege kolom', () => {
    const h = blokHtml(stappenblok([{ wat: 'Een', waarom: 'x' }]));
    assert.ok(!h.includes('class="wie'));
  });

  test('wisselen de rollen, dan blijft de kolom staan', () => {
    /* Bij vervolgstappen is dit juist de kern van het blad: wie is aan zet. */
    const h = blokHtml(stappenblok([
      { wie: 'u', wat: 'Een', waarom: 'x' },
      { wie: 'Vibe Energy', wat: 'Twee', waarom: 'y' },
    ]));
    assert.ok(!h.includes('stappen--kaal'));
    assert.ok(h.includes('wie--u') && h.includes('Vibe Energy'));
  });
});

/* ========================================================================== */
describe('een afronding verandert de uitkomst niet', () => {
  test('99,914 % wordt nooit 100 %', () => {
    /* 93.196 van 93.276 panden, met 80 panden zonder bouwjaar eronder. */
    const p = pct(93196, 93276);
    assert.ok(!/^100/.test(p), `las '${p}'`);
    assert.equal(p, '99,9 %');
  });

  test('alles is wél 100 %', () => {
    assert.equal(pct(869, 869), '100 %');
  });

  test('een deel groter dan het geheel levert GEEN dekking', async () => {
    /* Niet gevonden op een blad maar bij het schrijven van de toets hierboven:
       `pct(900, 869)` gaf keurig '104 %'. De drempel bestond alleen aan de
       onderkant (`n < 0`). Een telling die boven haar eigen noemer uitkomt,
       is een storing en geen percentage. */
    const { dekking } = await import('../module-gebied.mjs');
    assert.equal(dekking(900, 869), null);
    assert.ok(dekking(869, 869), 'precies alles moet wél een dekking geven');
  });

  test('een getal boven nul wordt nooit 0 %', () => {
    const p = pct(1, 100000);
    assert.ok(!/^0 /.test(p), `las '${p}'`);
  });

  test('nul is wél 0 %', () => {
    assert.equal(pct(0, 100), '0 %');
  });

  test('zonder noemer is er geen percentage', () => {
    for (const [a, b] of [[1, 0], [1, null], [null, 10], ['x', 10]]) {
      assert.equal(pct(a, b), null, `${a}/${b} leverde een percentage`);
    }
  });
});

/* ========================================================================== */
describe('een afkapping valt nooit midden in een woord', () => {
  test('een lange tekst zonder zinsgrens eindigt op een woordgrens', async () => {
    const { _kortVoorTests: kort } = await import('../module-infrastructuur.mjs');
    const lang = 'Liander noemt dat de beschikbaarheid afhangt van de restcapaciteit in het gebied '
      + 'waar de aanvraag wordt gedaan en is die ruimte er niet dan wordt geen transportvermogen '
      + 'toegekend ook niet gedeeltelijk';
    const uit = kort(lang);
    assert.ok(uit.endsWith('…'), 'er is niet afgekapt');
    const laatste = uit.slice(0, -1).trim().split(/\s+/).pop();
    assert.ok(lang.split(/\s+/).includes(laatste),
      `'${laatste}' is geen heel woord uit de bron`);
  });

  test('een tekst die past blijft heel', async () => {
    const { _kortVoorTests: kort } = await import('../module-infrastructuur.mjs');
    const kortje = 'Liander noemt geen gebied voor deze pilot.';
    assert.equal(kort(kortje), kortje);
  });
});

/* ========================================================================== */
describe('BRONSLEUTEL wordt op volgorde doorlopen, en dat is betekenis', () => {
  test('een wettekst via KOOP blijft wetten_overheid', async () => {
    /* GEMETEN REGRESSIE, door mijzelf veroorzaakt. Toen er een patroon voor de
       bekendmakingen bijkwam (\bkoop\b), stond dat VOOR de wetgevingsregel.
       De wetgevingsmodule schrijft 'Besluit activiteiten leefomgeving
       (wetgeving, geraadpleegd via KOOP)' — met het woord KOOP erin. Vijf
       wetgevingsbronnen in 23 rapportages sloegen daardoor om naar de
       licentie van de bekendmakingen in plaats van die van wetten.overheid.nl.

       De eerste treffer wint, dus een specifieker patroon hoort eerder. */
    const { BRONSLEUTEL } = await import('../licentiepoort.mjs');
    const sleutel = (t) => (BRONSLEUTEL.find(([re]) => re.test(t)) || [])[1] || null;

    assert.equal(sleutel('Besluit activiteiten leefomgeving (wetgeving, geraadpleegd via KOOP)'), 'wetten_overheid');
    assert.equal(sleutel('Richtlijn (EU) 2023/1791 … (wetgeving, geraadpleegd via KOOP)'), 'wetten_overheid');
    assert.equal(sleutel('KOOP SRU (officiële publicaties, Gemeenteblad)'), 'koop_sru');
  });

  test('CBS Gebiedsindelingen is niet dezelfde bron als CBS OData', async () => {
    /* Zelfde soort val: /\bcbs\b/ zou de kaartlaag de licentie van de
       statistiektabellen geven. */
    const { BRONSLEUTEL } = await import('../licentiepoort.mjs');
    const sleutel = (t) => (BRONSLEUTEL.find(([re]) => re.test(t)) || [])[1] || null;

    assert.equal(sleutel('CBS Gebiedsindelingen (PDOK OGC API Features, gemeente)'), 'cbs_gebiedsindelingen');
    assert.equal(sleutel('CBS OData, tabel 81575NED "Vestigingen van bedrijven"'), 'cbs');
  });

  test('elke sleutel waar BRONSLEUTEL naar wijst, bestaat in RECHTEN', async () => {
    /* Een patroon dat naar een onbekende sleutel wijst, laat L1 het hele
       document weigeren — en pas op het moment dat die bron een keer in een
       rapportage voorkomt. Dat is maanden later. */
    const { BRONSLEUTEL } = await import('../licentiepoort.mjs');
    const { RECHTEN } = await import('../bronnen.mjs');
    for (const [, sleutel] of BRONSLEUTEL) {
      if (sleutel.startsWith('_')) continue;
      assert.ok(RECHTEN[sleutel], `BRONSLEUTEL wijst naar '${sleutel}' en dat staat niet in RECHTEN`);
    }
  });
});
