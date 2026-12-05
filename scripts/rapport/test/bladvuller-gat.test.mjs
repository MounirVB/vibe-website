/* ============================================================================
   TOETS — EEN MODULE DIE NET NIET PAST, BREEKT IN HET GAT
   ----------------------------------------------------------------------------
   DE GROND VAN RPT-02 WEES DEZE PLEK AAN: "de bladvuller van render.mjs — hij
   schuift een module die drie millimeter over het bladbudget gaat in zijn
   geheel door." Twee voorwaarden in `loontBreken` deden dat:

     blokkenVanM.length >= 2        een module van één blok kon nooit breken
     kopHoogte(m) + eersteBlok <= gat   het HELE eerste blok moest passen

   Een module die opent met een tabel van tien rijen paste daarmee in geen enkel
   gat, hoe groot dat gat ook was — terwijl `splitsBlok()` zo'n tabel al op een
   rijgrens kan breken. En een module die uit één splitsbaar blok bestaat, viel
   door naar de tak die haar ongebroken op een nieuw blad zet.

   EN DE DREMPEL STOND OP DE VERKEERDE MAAT. `gat >= GAT_DREMPEL_MM` meet de
   ruimte vóór de modulekop; wat er aan INHOUD landt is het gat min die kop. De
   drempel van 70 mm is een uitspraak over inhoud ("ongeveer een kwart blad"),
   dus hoort hij op `ruimteNaKop` te staan — en dat is dezelfde maat die de
   splitslus hieronder gebruikt.

   WAT DEZE TOETS NIET DOET. Zij pint geen bladaantal en geen millimeter van de
   voorbeeldenset vast. Een volgende ronde die de drempel verlegt of de
   splitsprijs verlaagt, mag deze getallen veranderen; wat niet mag veranderen
   is dat een splitsbaar eerste blok een bruikbaar gat gebruikt in plaats van
   het wit te laten staan.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { bladenVoor, splitsbaar } from '../render.mjs';

const BUDGET = 239; // BLADHOOGTE_MM (257) minus de speling (18)

/** Een module van één onsplitsbaar blok: een voorbehoud is één alinea. */
function alinea(sleutel, hoogte) {
  return {
    module: { sleutel, naam: sleutel, blokken: [{ soort: 'voorbehoud', tekst: 'x'.repeat(400) }] },
    gemeten: { [sleutel]: hoogte, [`${sleutel}#0`]: hoogte - 13 },
  };
}

/** Een module van één TABEL met `rijen` rijen van gelijke hoogte. */
function tabel(sleutel, rijen, rijHoogte) {
  const lijst = Array.from({ length: rijen }, (_, i) => [`rij ${i}`, `waarde ${i}`]);
  const blok = { soort: 'tabel', kop: sleutel, kolommen: ['Wat', 'Waarde'], rijen: lijst };
  const gemeten = {
    [sleutel]: 13 + rijen * rijHoogte,
    [`${sleutel}#0`]: rijen * rijHoogte,
  };
  lijst.forEach((_, i) => { gemeten[`${sleutel}#0@${i}`] = rijHoogte; });
  return { module: { sleutel, naam: sleutel, blokken: [blok] }, gemeten };
}

const samen = (...delen) => ({
  modules: delen.map((d) => d.module),
  gemeten: Object.assign({}, ...delen.map((d) => d.gemeten)),
});

describe('een splitsbaar eerste blok gebruikt het gat dat er ligt', () => {
  test('een tabelmodule breekt in een gat waar zij niet in haar geheel in past', () => {
    /* Blad 1 draagt 150 mm, dus er ligt een gat van 89 mm; na de modulekop
       blijft 76 mm en dat is meer dan de snipperdrempel. De tabel is 200 mm en
       past dus niet heel — maar zij is op een rijgrens te breken. */
    const { modules, gemeten } = samen(alinea('eerste', 150), tabel('lijst', 10, 20));
    const bladen = bladenVoor(modules, 0, gemeten);

    const opBlad1 = bladen[0].map((x) => x.module.sleutel);
    assert.ok(opBlad1.includes('lijst'),
      'de tabelmodule hoort op blad 1 te BEGINNEN; schuift zij in haar geheel door, dan blijven '
      + `76 mm bruikbare ruimte wit (blad 1 draagt nu: ${opBlad1.join(', ')})`);

    const deel = bladen[0].find((x) => x.module.sleutel === 'lijst');
    assert.ok(Array.isArray(deel.blokken) && deel.blokken.length > 0,
      '`blokken: null` betekent "in haar geheel", en 150 + 13 + 200 mm past niet op 239');

    /* En wat er landt, past ook werkelijk. Een vuller die het gat vult door
       het blad te laten overlopen, lost niets op: dat kost een pagina zonder
       voetregel. */
    const bezet = bladen[0].reduce((n, x) => n + (Number(x.hoogteMm) || 0), 0);
    assert.ok(bezet <= BUDGET, `blad 1 draagt ${Math.round(bezet)} mm op een budget van ${BUDGET}`);
  });

  test('elke rij van de tabel staat ergens, en geen rij twee keer', () => {
    /* Breken mag niets kwijtmaken en niets verdubbelen — §30 verbiedt
       informatie weghalen voor een paginagetal, en een splitser die een rij
       laat vallen doet precies dat. */
    const { modules, gemeten } = samen(alinea('eerste', 150), tabel('lijst', 10, 20));
    const bladen = bladenVoor(modules, 0, gemeten);
    const rijen = bladen.flat()
      .filter((x) => x.module.sleutel === 'lijst' && Array.isArray(x.blokken))
      .flatMap((x) => x.blokken.flatMap((b) => (b.rijen || []).map((r) => r[0])));
    assert.deepEqual([...rijen].sort(), [...new Set(rijen)].sort(), 'een rij staat er twee keer');
    assert.equal(rijen.length, 10, `${rijen.length} van de 10 rijen zijn geplaatst`);
  });
});

describe('wat de ruimere voorwaarde NIET mag doen', () => {
  test('een ONsplitsbaar eerste blok schuift nog steeds in zijn geheel door', () => {
    /* Een voorbehoud is één alinea. Hem over een bladgrens trekken zou een
       halve zin op een blad zetten; dan is het wit beter. */
    const { modules, gemeten } = samen(alinea('eerste', 150), alinea('tweede', 200));
    const bladen = bladenVoor(modules, 0, gemeten);
    assert.ok(!bladen[0].some((x) => x.module.sleutel === 'tweede'),
      'een onsplitsbaar blok hoort niet in een gat te worden gewrongen');
    assert.equal(splitsbaar(modules[1].blokken[0]), false, 'de vooronderstelling van deze toets');
  });

  test('onder de snipperdrempel blijft het gat wit', () => {
    /* Blad 1 draagt 200 mm: een gat van 39 mm, en na de modulekop 26 mm. Daar
       hoort niets te breken — een kop met twee rijen eronder leest slechter
       dan het wit, en dat is de hele reden dat de drempel bestaat. */
    const { modules, gemeten } = samen(alinea('eerste', 200), tabel('lijst', 10, 20));
    const bladen = bladenVoor(modules, 0, gemeten);
    assert.ok(!bladen[0].some((x) => x.module.sleutel === 'lijst'),
      'een gat van 26 mm inhoud is een snipper en geen vulling');
  });

  test('een module die in haar geheel past, wordt niet gesplitst', () => {
    /* De tegenproef op de ruimere voorwaarde: een vuller die ALTIJD breekt is
       net zo fout, en kost per vervolgdeel een extra modulekop. */
    const { modules, gemeten } = samen(alinea('eerste', 50), tabel('lijst', 5, 20));
    const bladen = bladenVoor(modules, 0, gemeten);
    const deel = bladen[0].find((x) => x.module.sleutel === 'lijst');
    assert.ok(deel, 'de tabel hoort naast 50 mm te passen');
    assert.equal(deel.blokken, null, '50 + 113 ≤ 239, dus er valt niets te splitsen');
  });
});
