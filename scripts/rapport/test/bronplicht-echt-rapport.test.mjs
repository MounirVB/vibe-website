/* ============================================================================
   DE BRONPLICHT OP HET DOCUMENT DAT ER WERKELIJK UITKOMT
   ----------------------------------------------------------------------------
   HET GAT. Het gatenregister vroeg drie toetsen, en de eerste was: "geen toets
   eist een niet-lege `m.bronnen` per module". Nagemeten op 4 december 2026 ligt
   dat net anders, en het verschil is de hele reden dat deze toets er zó
   uitziet:

     test/bronplicht.test.mjs      BESTAAT, en legt L4 volledig vast: een blok
                                   met een feitelijke WAARDE moet een bron
                                   kunnen bereiken, per regel, per rekenstap,
                                   per tabelrij en per kerncijfer.
     alle 30+ gevallen daar        draaien op een rapportobject dat de toets
                                   ZELF bouwt. Geen enkele draait op een
                                   document dat deze motor heeft gemaakt.

   EN EEN KALE EIS "elke module draagt een bron" IS ROOD OP EEN GOED DOCUMENT.
   Gemeten op het herbouwde rapport uit de momentopname: `vervolgstappen` is
   GEREED met `bronnen: []` en twee blokken, en `initiatieven` is LEEG met nul
   blokken. Geen van beide draagt een feitelijke waarde, en de licentiepoort
   meldt op dat document nul bevindingen. Die eis groen maken zou betekenen dat
   er een bron wordt verzonnen voor ons eigen advies — precies de §5-overtreding
   die dit register wil voorkomen.

   WAT HIER DUS WORDT VASTGEPIND, in drie delen:

     1  de bronplicht over het ECHTE document, en niet over een fixture;
     2  de KOPPELING: elke module die een tabel of een kerncijfer publiceert,
        draagt een bron in `m.bronnen` — want die twee bloksoorten hebben geen
        eigen bronveld en zijn ALLEEN via de module te dekken;
     3  dat de poort werkelijk vuurt: hetzelfde document met de bronnen van
        één module weggehaald, wordt afgekeurd.

   Deel 3 is wat de eerste twee betekenis geeft. Zonder dat deel zou een poort
   die per ongeluk niets meet, hier ook groen staan.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { uitMomentopname, WORTEL } from '../engine.mjs';
import { renderHtml } from '../render.mjs';
import { toetsLicenties, gebruikteBronnen } from '../licentiepoort.mjs';
import { MODULESTATUS } from '../modules.mjs';

const PAD = join(WORTEL, 'uitvoer/rapporten/momentopnamen/dv1-58be9e8ad2d892c6.json');
const BESTAAT = existsSync(PAD);
/* GEEN TOETS DIE STIL GROEN STAAT. Is de momentopname er niet, dan slaan deze
   toetsen over MET reden; een `assert.ok(true)` zou hier een PASS melden over
   een document dat niemand heeft gezien. */
const OVERSLAAN = BESTAAT ? false : `${PAD} bestaat niet in deze werkboom`;
const ECHT = BESTAAT ? uitMomentopname(PAD).rapport : null;

/** Draagt deze waarde iets? Dezelfde maat als de licentiepoort gebruikt. */
const heeftWaarde = (x) => x !== null && x !== undefined
  && String(x).trim() !== '' && String(x).trim() !== '—';

/** De modules die een tabel of een kerncijfer met een waarde publiceren. */
function modulesMetTabelOfKpi(rapport) {
  return (rapport.modules || []).filter((m) => (m.blokken || []).some((b) => (
    (b.rijen || []).some((r) => (r || []).some(heeftWaarde))
    || (b.kpis || []).some((k) => heeftWaarde(k?.waarde))
  )));
}

describe('de bronplicht op het herbouwde ECHTE rapport', { skip: OVERSLAAN }, () => {
  test('het document komt ongeschonden door de licentiepoort', () => {
    const html = renderHtml(ECHT, { font: false });
    const u = toetsLicenties(ECHT, html);
    assert.equal(u.ok, true,
      `bevindingen: ${(u.bevindingen || []).map((b) => `${b.code} ${b.waar}: ${b.waarom}`).join(' | ')}`);
    assert.deepEqual((u.bevindingen || []).map((b) => b.code), []);
    /* EN DE POORT HEEFT ECHT IETS GEZIEN. Nul bronnen was het gemakkelijkste
       pad door deze poort; een document waarop zij niets te toetsen vindt,
       bewijst niets. */
    assert.ok(gebruikteBronnen(ECHT).length >= 10,
      `de poort zag ${gebruikteBronnen(ECHT).length} bronvermeldingen in dit document`);
  });

  test('elke module die een tabel of kerncijfer publiceert, draagt een bron', () => {
    const dragers = modulesMetTabelOfKpi(ECHT);
    /* DE POORT MOET RAKEN. Zonder deze regel staat zij groen op een document
       zonder tabellen, en dan meet zij niets. */
    assert.ok(dragers.length >= 3,
      `slechts ${dragers.length} module(s) publiceren een tabel of kerncijfer; `
      + 'deze poort meet dan te weinig om iets te betekenen');
    for (const m of dragers) {
      const bronnen = (m.bronnen || []).filter((b) => typeof b === 'string' && b.trim());
      assert.ok(bronnen.length > 0,
        `module '${m.sleutel}' publiceert een tabel of kerncijfer zonder bron in m.bronnen; `
        + 'een tabelrij en een kerncijfer hebben geen eigen bronveld en zijn alleen zo te dekken');
    }
  });

  test('een module ZONDER bron publiceert ook geen enkele waarde', () => {
    /* DE ANDERE KANT. Gemeten, 4 december 2026: `vervolgstappen` (GEREED) en
       `initiatieven` (LEEG) dragen geen bron. Dat is juist — zij publiceren
       geen feit. De namen staan hier NIET in een lijst: zodra een van die twee
       een getal gaat tonen, hoort deze regel om te vallen, en een vastgepinde
       namenlijst zou dat juist toestaan. */
    const zonder = (ECHT.modules || [])
      .filter((m) => !(m.bronnen || []).some((b) => typeof b === 'string' && b.trim()));
    assert.ok(zonder.length >= 1,
      'elke module draagt een bron; dan meet deze regel niets — zie de kop van dit bestand');
    for (const m of zonder) {
      const metWaarde = (m.blokken || []).filter((b) => (
        (b.rijen || []).some((r) => (r || []).some(heeftWaarde))
        || (b.kpis || []).some((k) => heeftWaarde(k?.waarde))
        || (b.regels || []).some((r) => heeftWaarde(r?.waarde))
        || (b.stappen || []).some((s) => s?.getal != null)
      ));
      assert.deepEqual(metWaarde.map((b) => b.kop ?? b.soort), [],
        `module '${m.sleutel}' draagt geen bron en publiceert tóch een waarde`);
    }
  });
});

/* ==========================================================================
   DE POORT VUURT — HETZELFDE DOCUMENT, ÉÉN MODULE ZONDER BRONNEN
   --------------------------------------------------------------------------
   Dit is het deel dat de twee hierboven betekenis geeft. Een onafhankelijke
   beoordelaar kwam er eerder door met een module op `bronnen: []` en vijf
   verzonnen getallen; dat was het GEMAKKELIJKSTE pad door de poort. Hier wordt
   datzelfde pad op het ECHTE document geprobeerd.
   ========================================================================== */
describe('de poort keurt het echte document AF zodra een bron wegvalt', { skip: OVERSLAAN }, () => {
  /** Hetzelfde rapport, met de bronnen van één module leeggehaald. */
  const zonderBronnenOp = (sleutel) => ({
    ...ECHT,
    modules: (ECHT.modules || []).map((m) => (m.sleutel === sleutel ? { ...m, bronnen: [] } : m)),
  });

  test('een module met een tabel verliest haar bron → L4', () => {
    const drager = modulesMetTabelOfKpi(ECHT)[0];
    assert.ok(drager, 'dit document publiceert geen enkele tabel; dan meet deze toets niets');
    const kaal = zonderBronnenOp(drager.sleutel);
    const u = toetsLicenties(kaal, renderHtml(kaal, { font: false }));
    assert.equal(u.ok, false,
      `met '${drager.sleutel}' zonder bron komt het document nog door de poort`);
    assert.ok((u.bevindingen || []).some((b) => b.code === 'L4'),
      `codes: ${(u.bevindingen || []).map((b) => b.code).join(', ') || '(geen)'}`);
    /* En de bevinding WIJST de module aan, zodat zij op te lossen is. */
    assert.ok((u.bevindingen || []).some((b) => b.code === 'L4' && String(b.waar).includes(drager.sleutel)),
      `de L4-bevinding noemt '${drager.sleutel}' niet: `
      + `${(u.bevindingen || []).filter((b) => b.code === 'L4').map((b) => b.waar).join(', ')}`);
  });

  test('een GEREED module met een VERZONNEN kerncijfer en geen bron → L4', () => {
    /* De vorm waarin de beoordelaar er eerder doorkwam, nu op dit document. */
    const kaal = {
      ...ECHT,
      modules: [
        ...(ECHT.modules || []),
        {
          naam: 'Proefmodule', sleutel: 'proef', status: MODULESTATUS.GEREED, bronnen: [],
          blokken: [{ soort: 'kpi', kop: 'Kerncijfers', kpis: [{ label: 'Opwek', waarde: '420 MWh' }] }],
        },
      ],
    };
    const u = toetsLicenties(kaal, renderHtml(kaal, { font: false }));
    assert.equal(u.ok, false);
    assert.ok((u.bevindingen || []).some((b) => b.code === 'L4' && String(b.waar).includes('proef')),
      `codes: ${(u.bevindingen || []).map((b) => `${b.code}@${b.waar}`).join(', ') || '(geen)'}`);
  });
});
