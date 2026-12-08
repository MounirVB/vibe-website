/* ============================================================================
   POORT — DE TERREINGRENS IS GEMETEN MEETKUNDE EN GEEN SCHATTING
   ----------------------------------------------------------------------------
   §3 van docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md vraagt de
   geografische terreingrenzen te ontsluiten. `haal-terreingrenzen.mjs` doet dat
   en bewaart per terrein de AFGELEIDE maten. Deze poort bewaakt vier dingen die
   elk een eigen faalscenario hebben:

     · DE MEETKUNDE KLOPT OP BEKENDE VORMEN. Een vierkant van 100 bij 100 moet
       10.000 m² en 400 m geven, en zijn compactheid moet pi/4 zijn. Zonder deze
       proef is een tekenfout in de schoenveterformule niet te zien: zij geeft
       dan nog steeds plausibele getallen.
     · GEEN COMPACTHEID BOVEN 1,0. Dat is meetkundig onmogelijk — de
       isoperimetrische ongelijkheid — en het is op 8 december 2026 werkelijk
       gebeurd: de eerste versie rekende de breuk uit de AFGERONDE oppervlakte
       en omtrek, en vier bijna-ronde terreinen kwamen uit op 1,0002 tot 1,0026.
       Niet de meetkunde was fout maar de volgorde.
     · EEN GAT GAAT ERAF. Een vierkant met een uitgesneden vierkant meet minder
       dan zijn buitenrand. Zonder deze proef telt een gat mee als terrein.
     · DE LAAG OP SCHIJF IS COMPLEET EN NAREKENBAAR. Elke rij draagt een RIN,
       een peiljaar (de licentievoorwaarde van IBIS) en positieve maten, en de
       tellingen in de kop sluiten op de inhoud.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  ringOppervlak, ringLengte, ringZwaartepunt, vlakMaten, compactheid,
  leesLaag, grensVoor, GRENZENPAD, CRS,
} from '../haal-terreingrenzen.mjs';

const VIERKANT = [[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]];
const vlak = (ringen) => ({ type: 'MultiPolygon', coordinates: [ringen] });

test('de meetkunde klopt op een vierkant van 100 bij 100', () => {
  assert.equal(Math.abs(ringOppervlak(VIERKANT)), 10000);
  assert.equal(ringLengte(VIERKANT), 400);

  const z = ringZwaartepunt(VIERKANT);
  assert.equal(Math.round(z.x), 50);
  assert.equal(Math.round(z.y), 50);
  assert.equal(z.gewicht, 10000);

  const m = vlakMaten(vlak([VIERKANT]));
  assert.equal(m.oppervlakte_m2, 10000);
  assert.equal(m.omtrek_m, 400);
  assert.equal(m.aantal_vlakken, 1);
  assert.equal(m.gaten, 0);
  assert.deepEqual(m.bbox, [0, 0, 100, 100]);

  /* 4·pi·A/P² van een vierkant is pi/4 = 0,7854. Dat is geen afspraak maar
     meetkunde, en daarom staat het getal hier. */
  assert.equal(compactheid(10000, 400), 0.7854);
});

test('de richting van de ring bepaalt het TEKEN en niet de grootte', () => {
  /* Zonder dit onderscheid is een gat niet van een vlak te onderscheiden; zie
     de uitleg boven ringOppervlak(). */
  const omgekeerd = [...VIERKANT].reverse();
  assert.equal(ringOppervlak(VIERKANT) + ringOppervlak(omgekeerd), 0);
  assert.notEqual(Math.sign(ringOppervlak(VIERKANT)), Math.sign(ringOppervlak(omgekeerd)));
});

test('een gat gaat van het oppervlak af en wordt geteld', () => {
  const gat = [[25, 25], [25, 75], [75, 75], [75, 25], [25, 25]];
  const m = vlakMaten(vlak([VIERKANT, gat]));
  assert.equal(m.oppervlakte_m2, 10000 - 2500);
  assert.equal(m.gaten, 1);
  /* De OMTREK is die van de buitenrand; de rand van een gat is geen omtrek van
     het terrein. */
  assert.equal(m.omtrek_m, 400);
});

test('twee losse vlakken worden geteld en hun oppervlak telt op', () => {
  const tweede = [[200, 0], [250, 0], [250, 50], [200, 50], [200, 0]];
  const m = vlakMaten({ type: 'MultiPolygon', coordinates: [[VIERKANT], [tweede]] });
  assert.equal(m.aantal_vlakken, 2);
  assert.equal(m.oppervlakte_m2, 10000 + 2500);
  assert.deepEqual(m.bbox, [0, 0, 250, 100]);
});

test('compactheid komt NOOIT boven 1,0 — en met afgeronde maten zou dat wel gebeuren', () => {
  /* DE PROEF OP DE FOUT ZELF. Een regelmatige 129-hoek benadert een cirkel; met
     de afgeronde oppervlakte en omtrek tilt de afronding de breuk over de 1.
     Dit is de meting van 8 december 2026, hier als toets. */
  const n = 129;
  const r = 100;
  const ring = [];
  for (let i = 0; i <= n; i++) {
    const a = (2 * Math.PI * (i % n)) / n;
    ring.push([r * Math.cos(a), r * Math.sin(a)]);
  }
  const m = vlakMaten(vlak([ring]));

  const ruw = compactheid(m.oppervlakte_m2_ruw, m.omtrek_m_ruw);
  assert.ok(ruw <= 1, `compactheid uit de ruwe maten is ${ruw} en dat kan niet`);
  assert.ok(ruw > 0.99, `een 129-hoek hoort bijna 1,0 te geven, niet ${ruw}`);

  /* En de ONAFGERONDE maten reizen werkelijk mee; zonder die twee velden kan de
     aanroeper de fout niet vermijden. */
  assert.ok(Number.isFinite(m.oppervlakte_m2_ruw));
  assert.ok(Number.isFinite(m.omtrek_m_ruw));
});

test('de laag op schijf is compleet, narekenbaar en draagt haar peiljaren', () => {
  const laag = leesLaag();
  assert.ok(laag, `${GRENZENPAD} staat niet op schijf`);
  assert.equal(laag.crs, CRS);
  assert.equal(laag.licentie, 'CC-0 1.0');
  assert.match(laag.credit, /IBIS/);
  assert.match(laag.voorwaarde, /peiljaar/);
  assert.match(laag.bron_datum, /^\d{4}-\d{2}-\d{2}$/);

  const rijen = Object.values(laag.per_gemeente || {}).flat();
  assert.equal(rijen.length, laag.opgenomen,
    'de telling in de kop sluit niet op het aantal rijen');
  assert.equal(Object.keys(laag.per_gemeente).length, laag.gemeenten_met_grens);
  assert.ok(rijen.length > 3000, `maar ${rijen.length} terreinen met een grens`);

  const rins = new Set();
  for (const r of rijen) {
    assert.ok(r.rin, 'een rij zonder RIN');
    assert.ok(!rins.has(r.rin), `RIN ${r.rin} komt twee keer voor`);
    rins.add(r.rin);
    assert.ok(Number.isInteger(r.jaar) && r.jaar > 2000, `${r.rin}: peiljaar ${r.jaar}`);
    assert.ok(r.oppervlakte_m2 > 0, `${r.rin}: oppervlakte ${r.oppervlakte_m2}`);
    assert.ok(r.omtrek_m > 0, `${r.rin}: omtrek ${r.omtrek_m}`);
    assert.ok(r.aantal_vlakken >= 1, `${r.rin}: ${r.aantal_vlakken} vlakken`);
    assert.ok(r.compactheid === null || (r.compactheid > 0 && r.compactheid <= 1),
      `${r.rin}: compactheid ${r.compactheid} valt buiten (0,1]`);
    assert.equal(r.bbox_rd.length, 4);
    assert.ok(r.bbox_rd[2] >= r.bbox_rd[0] && r.bbox_rd[3] >= r.bbox_rd[1], `${r.rin}: bbox op zijn kop`);
    /* HET ZWAARTEPUNT LIGT IN DE OMHULLENDE RECHTHOEK. Dat is geen vanzelfsprekendheid
       maar een proef op de weging: een fout gewicht legt het punt buiten het terrein. */
    assert.ok(r.zwaartepunt_rd.x >= r.bbox_rd[0] && r.zwaartepunt_rd.x <= r.bbox_rd[2],
      `${r.rin}: zwaartepunt ligt buiten de bbox`);
    assert.ok(r.zwaartepunt_rd.y >= r.bbox_rd[1] && r.zwaartepunt_rd.y <= r.bbox_rd[3],
      `${r.rin}: zwaartepunt ligt buiten de bbox`);
  }

  /* EN DE OPGESCHREVEN UITERSTEN KLOPPEN MET DE INHOUD. Zonder deze proef kan
     de kop een verdeling noemen die de rijen niet dragen. */
  const opp = rijen.map((r) => r.oppervlakte_ha).sort((a, b) => a - b);
  assert.equal(opp[0], laag.oppervlakte_ha_laagste);
  assert.equal(opp[opp.length - 1], laag.oppervlakte_ha_hoogste);
});

test('grensVoor() vindt een terrein op zijn RIN en geeft null voor een onbekende', () => {
  const laag = leesLaag();
  const eerste = Object.values(laag.per_gemeente).flat()[0];
  const g = grensVoor(eerste.rin);
  assert.ok(g, `RIN ${eerste.rin} is niet te vinden`);
  assert.equal(g.oppervlakte_m2, eerste.oppervlakte_m2);
  assert.equal(grensVoor('dit-rin-bestaat-niet'), null);
});
