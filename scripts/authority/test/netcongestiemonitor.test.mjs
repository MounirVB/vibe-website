/* ============================================================================
   TOETS — NETCONGESTIEMONITOR: TECHNISCH VOORBEREID EN DICHT
   ----------------------------------------------------------------------------
   DEZE SUITE IS DE BEWAKER VAN DE HARDE GRENS. §26 staat toe dat dit product
   technisch wordt voorbereid; het verbiedt dat het wordt gevuld. De toetsen
   hieronder bewijzen drie dingen:

     1. De stand is GESLOTEN en dat antwoord komt uit de rechtenmeting in
        capaciteit/bron.mjs, niet uit een vlag in dit product.
     2. Geen enkel veld draagt een waarde, en elk veld draagt een reden. Nooit
        een nul.
     3. In de GERENDEERDE pagina's staat geen letterlijke waarde van de
        Capaciteitskaart en geen rijtelling of bytegrootte van een kanaal.
        Deze toets draait C2 met `getallen: true` over alle negen bestanden —
        dat is de enige plek waar dat moet.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { maakProduct, SLEUTEL, VELDEN } from '../producten/netcongestiemonitor.mjs';
import { bestandenVoor } from '../producten/render.mjs';
import { scanBronwaarden, verbodenBrongetallen } from '../producten/licentiepoort.mjs';
import { toetsProduct } from '../producten/poort.mjs';
import { heeftWaarde } from '../producten/getal.mjs';

const PEIL = '2026-12-03';
const product = maakProduct({ peildatum: PEIL });
const bestanden = bestandenVoor(product);

describe('de poort', () => {
  test('de stand is GESLOTEN en openbaar is uitgesloten', () => {
    assert.equal(product.uitgifte.stand, 'GESLOTEN');
    assert.equal(product.uitgifte.publicatie_mogelijk, false);
    assert.equal(product.uitgifte.ok, false);
    assert.equal(SLEUTEL, 'netcongestiemonitor');
  });

  test('de twee weigeringen komen uit de gebruiksvormen van de bronmeting', () => {
    assert.deepEqual(product.uitgifte.weigeringen.map((w) => w.bron), [
      'capaciteitskaart:SEO_PAGINA',
      'capaciteitskaart:COMMERCIELE_HERPUBLICATIE',
    ]);
    assert.match(product.uitgifte.waarom, /GEWEIGERD/);
  });

  test('er is geen creditregel, want er worden geen gegevens gebruikt', () => {
    assert.deepEqual(product.uitgifte.credits, []);
  });

  test('de voorwaardetekst van de bron wordt niet geciteerd maar aangewezen', () => {
    for (const v of product.uitgifte.voorwaarden) {
      assert.ok(!/Transportcapaciteit beschikbaar/.test(v));
    }
    assert.ok(
      product.uitgifte.voorwaarden.some((v) => /capaciteit\/bron\.mjs/.test(v)),
      'de verwijzing naar de plek van de voorwaarde ontbreekt',
    );
  });
});

describe('de velden', () => {
  test('zes velden, geen enkele met een waarde, elk met een reden', () => {
    assert.equal(VELDEN.length, 6);
    assert.equal(product.kerncijfers.length, 6);
    for (const c of product.kerncijfers) {
      assert.equal(heeftWaarde(c), false);
      assert.equal(c.waarde, null);
      assert.match(c.waarom, /GEWEIGERD/);
      assert.match(c.waarom, /geen nul en geen streepje/);
    }
  });

  test('elk veld noemt het kanaal waaruit het zou komen', () => {
    assert.deepEqual(VELDEN.map((v) => v.kanaal), [
      'congestie_pc6', 'congestie_pc6', 'tennetcongestie', 'voedingsgebieden',
      'voedingsgebieden_year_granularity', 'projecten',
    ]);
  });

  test('de items zijn de zeven kanalen en niet de gebieden', () => {
    assert.equal(product.items.length, 7);
    for (const i of product.items) {
      assert.equal(i.cijfers.length, 1);
      assert.equal(i.cijfers[0].waarde, null);
    }
  });

  test('de grafiek is leeg, met de reden in plaats van een lege as', () => {
    assert.equal(product.grafieken.length, 1);
    assert.deepEqual(product.grafieken[0].posten, []);
    assert.match(product.grafieken[0].waarom_leeg, /ook geen lege as/);
  });

  test('de disclaimer en de afrading van de bron staan in het voorbehoud', () => {
    const v = product.voorbehoud.join(' ');
    assert.match(v, /U kunt hier geen rechten aan ontlenen/);
    assert.match(v, /Het wordt afgeraden/);
  });
});

describe('de gerenderde pagina\'s dragen geen brongegeven', () => {
  test('negen bestanden: een productpagina, een markdown en zeven kanaalpagina\'s', () => {
    assert.equal(bestanden.length, 9);
    assert.deepEqual(
      bestanden.map((b) => b.pad).slice(0, 2),
      ['netcongestiemonitor/index.html', 'netcongestiemonitor/netcongestiemonitor.md'],
    );
  });

  test('C1 en C2 vinden niets in de hele uitgifte', () => {
    for (const b of bestanden) {
      assert.deepEqual(
        scanBronwaarden(b.inhoud, b.pad, { getallen: true }),
        [],
        `${b.pad} draagt een brongegeven van de Capaciteitskaart`,
      );
    }
  });

  test('de poort over dit product staat groen, met C2 aan', () => {
    assert.equal(product.scan_kanaalgetallen, true);
    const uit = toetsProduct(product, bestanden);
    assert.deepEqual(uit.bevindingen, []);
    assert.equal(uit.ok, true);
  });

  test('de kanaalnamen staan er wél in: dat een kanaal bestaat is geen brongegeven', () => {
    const index = bestanden.find((b) => b.pad.endsWith('index.html')).inhoud;
    assert.match(index, /congestie_pc6/);
    /* Het PAD van het kanaal staat op de kanaalpagina, niet op de
       productpagina: die laatste draagt de velden en hun reden. */
    const kanaal = bestanden.find((b) => b.pad.endsWith('congestie-pc6.html')).inhoud;
    assert.match(kanaal, /\/api\/download\/congestie_pc6\.csv/);
    /* en de omvang en de rijtelling van dat bestand juist niet */
    for (const n of verbodenBrongetallen()) {
      assert.ok(!index.includes(n), `de productpagina draagt ${n}`);
      assert.ok(!kanaal.includes(n), `de kanaalpagina draagt ${n}`);
    }
  });

  test('de CTA noemt de dienst en geen uitkomst', () => {
    assert.match(product.cta.tekst, /netcongestieanalyse per locatie/);
    assert.match(product.cta.waarmaakbaar_omdat, /geen cijfer, geen status, geen kleur/);
  });
});
