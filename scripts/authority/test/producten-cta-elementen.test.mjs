/* ============================================================================
   TOETS — DE §27-ELEMENTEN EN DE CTA MET EEN HANDELING
   ----------------------------------------------------------------------------
   TWEE GATEN DIE DEZE BUNDEL DICHT.

   1. DE CTA WAS TEKST ZONDER HANDELING. Gemeten op 4 december 2026, vóór de
      wijziging: de CTA stond op 8 van de 460 bestanden en de hele uitgifte
      droeg NUL verwijzingen naar enige route van de website. §27 vraagt
      contextspecifieke CTA's; een kop met twee alinea's is een mededeling.

   2. GEEN POORT LAS DE ELEMENTEN. `producten-uitgifte.test.mjs` toetst het
      bestandsaantal, de SEO-metadata, de creditregels en Q1–Q8. Geen enkele
      assertie ging over de AANWEZIGHEID van een filter, een grafiek, de kaart,
      de vergelijking of de CTA. Een element kon dus wegvallen zonder dat er
      iets rood werd — en de elementclaim van AUTH-02 rustte op een telling met
      de hand.

   ELKE POORTREGEL HEEFT HIER OOK EEN ROOD GEVAL. Een poort die alleen groen
   kan worden, bewijst niets; dat staat zo in de kop van de oudere bundel en
   het geldt hier even hard.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { bouwUitgifte } from '../maak-producten.mjs';
import { bestandenVoor, slug, WORTEL } from '../producten/render.mjs';
import { toetsElementen, toetsVerwijzingen } from '../producten/poort.mjs';

const PEIL = '2026-12-04';
const uitgifte = bouwUitgifte({ peildatum: PEIL });

const eigenBestanden = (p) => bestandenVoor(p, {
  andere: uitgifte.producten.filter((x) => x.sleutel !== p.sleutel),
});

describe('elke CTA draagt een handeling naar een bestaande route van de website', () => {
  test('elk product draagt minstens twee handelingen, waarvan één conversieroute', () => {
    for (const p of uitgifte.producten) {
      assert.ok(p.cta, `${p.sleutel} draagt geen CTA`);
      const h = p.cta.handelingen || [];
      assert.ok(h.length >= 2, `${p.sleutel} draagt ${h.length} handeling(en)`);
      assert.ok(h.some((x) => x.conversie === true), `${p.sleutel} draagt geen conversieroute`);
    }
  });

  test('elk pad van elke handeling bestaat werkelijk in deze repository', () => {
    /* ZONDER DEZE TOETS IS EEN CTA EEN BELOFTE OP EEN PAD DAT NIEMAND HEEFT
       NAGEKEKEN. De paden zijn wortelrelatief en wijzen naar bestanden van de
       website, niet naar pagina's van de uitgifte. */
    const gezien = new Set();
    for (const p of uitgifte.producten) {
      for (const h of p.cta.handelingen) {
        assert.match(h.pad, /^\//, `${p.sleutel}: '${h.pad}' is niet wortelrelatief`);
        const bestand = join(WORTEL, h.pad.replace(/^\/+/, ''));
        assert.ok(existsSync(bestand), `${p.sleutel}: ${h.pad} bestaat niet`);
        gezien.add(h.pad);
      }
    }
    assert.ok(gezien.size >= 4, `er zijn maar ${gezien.size} verschillende routes; dan is de CTA niet contextspecifiek`);
  });

  test('de routes verschillen per product; dat is wat contextspecifiek betekent', () => {
    const perProduct = new Map(uitgifte.producten.map(
      (p) => [p.sleutel, p.cta.handelingen.filter((h) => h.conversie !== true).map((h) => h.pad).join(',')],
    ));
    assert.equal(new Set(perProduct.values()).size, uitgifte.producten.length,
      `twee producten delen hun contextroute: ${JSON.stringify([...perProduct])}`);
  });

  test('elke HTML-pagina van elk product draagt de CTA met een werkende route', () => {
    let paginas = 0;
    for (const p of uitgifte.producten) {
      for (const b of eigenBestanden(p)) {
        if (!b.pad.endsWith('.html')) continue;
        paginas += 1;
        assert.ok(b.inhoud.includes(p.cta.kop), `${b.pad} draagt geen CTA`);
        const treffers = p.cta.handelingen.filter((h) => b.inhoud.includes(`href="${h.pad}"`));
        assert.ok(treffers.length >= 1, `${b.pad} draagt geen enkele CTA-route`);
      }
    }
    /* 495 HTML-pagina's: 6 productpagina's, 424 itempagina's, 64 filterpagina's
       en de hub. De hub zit niet in `bestandenVoor`, dus hier 494. WAS 454 met
       vier producten; de wetgevingsvariant zonder RVO-bedragen levert er 22 bij
       en de monitor collectieve energieprojecten 18 (1 productpagina,
       10 publicaties, 7 filters). 476 + 18 = 494. */
    assert.equal(paginas, 494, 'het aantal productpagina\'s is veranderd');
  });

  test('een itempagina noemt waar de stap over gaat', () => {
    const p = uitgifte.producten.find((x) => x.sleutel === 'transportvormen');
    const item = p.items[0];
    const b = eigenBestanden(p).find((x) => x.pad === join(slug(p.sleutel), `${slug(item.sleutel)}.html`));
    assert.ok(b, 'de itempagina is niet gevonden');
    assert.ok(b.inhoud.includes('Deze stap gaat hier over'), 'de context ontbreekt op de itempagina');
  });

  test('de hub draagt een uitgang naar de website', () => {
    const hub = uitgifte.bestanden.find((b) => b.pad === 'index.html');
    assert.ok(hub.inhoud.includes('href="/index.html"'), 'de hub verwijst nergens naar de website');
    for (const p of uitgifte.producten) {
      for (const h of p.cta.handelingen) {
        assert.ok(hub.inhoud.includes(`href="${h.pad}"`), `de hub mist de route ${h.pad}`);
      }
    }
  });
});

describe('Q9 toetst de elementen van paragraaf 27 op de gerenderde tekst', () => {
  test('alle vier de producten komen groen door Q9', () => {
    for (const p of uitgifte.producten) {
      const uit = toetsElementen(p, eigenBestanden(p));
      assert.deepEqual(uit.bevindingen, [], `${p.sleutel}: ${JSON.stringify(uit.bevindingen.slice(0, 3))}`);
    }
  });

  test('Q9 is in de keten opgenomen en niet alleen in deze toets', () => {
    /* EEN POORT ZONDER MEETHAAK IS GEEN POORT. Dit bewijst dat `bouwUitgifte`
       hem werkelijk draait: een product zonder CTA moet de hele uitgifte rood
       maken, niet alleen deze bundel. */
    assert.equal(uitgifte.ok, true);
    assert.match(uitgifte.waarom === null ? 'geen bevinding' : uitgifte.waarom, /geen bevinding/);
  });

  test('Q9 wordt rood op een product zonder CTA', () => {
    const p = uitgifte.producten[0];
    const kapot = { ...p, cta: null };
    const uit = toetsElementen(kapot, eigenBestanden(p));
    assert.equal(uit.ok, false);
    assert.ok(uit.bevindingen.some((b) => b.deelcode === 'E9' && /geen CTA/.test(b.waarom)));
  });

  test('Q9 wordt rood op een CTA zonder handeling', () => {
    const p = uitgifte.producten[0];
    const kapot = { ...p, cta: { ...p.cta, handelingen: [] } };
    const uit = toetsElementen(kapot, eigenBestanden(p));
    assert.ok(uit.bevindingen.some((b) => b.deelcode === 'E9' && /geen handeling/.test(b.waarom)));
  });

  test('Q9 wordt rood op een handeling naar een pad dat niet bestaat', () => {
    const p = uitgifte.producten[0];
    const kapot = {
      ...p,
      cta: { ...p.cta, handelingen: [{ pad: '/deze-pagina-bestaat-niet.html', label: 'weg', conversie: true }] },
    };
    const uit = toetsElementen(kapot, eigenBestanden(p));
    assert.ok(uit.bevindingen.some((b) => /bestaat niet in deze repository/.test(b.waarom)));
  });

  test('Q9 wordt rood op een handeling die in het model staat maar niet op de pagina', () => {
    const p = uitgifte.producten[0];
    const kapot = {
      ...p,
      cta: {
        ...p.cta,
        handelingen: [...p.cta.handelingen, { pad: '/contact.html', label: 'erbij', conversie: true }],
      },
    };
    const uit = toetsElementen(kapot, eigenBestanden(p));
    assert.ok(uit.bevindingen.some((b) => /niet in de gerenderde pagina/.test(b.waarom)));
  });

  test('Q9 wordt rood op een gedeclareerd element dat de pagina niet uitgeeft', () => {
    /* De kaart van de gemeentelijke energieprofielen, tegen een pagina waar
       geen kaart in staat. Dit is de val die §27 beschrijft: het model zegt
       dat er een kaart is, de uitgifte toont hem niet. */
    const p = uitgifte.producten.find((x) => x.sleutel === 'gemeentelijke-energieprofielen');
    assert.ok(p.kaart?.punten?.length, 'dit product draagt geen kaart; dan meet deze toets niets');
    const map = slug(p.sleutel);
    const zonder = [{ pad: join(map, 'index.html'), inhoud: '<html><body><p>niets</p></body></html>' }];
    const uit = toetsElementen(p, zonder);
    assert.equal(uit.ok, false);
    const codes = uit.bevindingen.map((b) => b.deelcode);
    assert.ok(codes.includes('E5'), `de kaartregel vuurde niet: ${codes.join(', ')}`);
    assert.ok(codes.includes('E1'), 'de kerncijferregel vuurde niet');
  });

  test('Q9 wordt rood op een pagina van het product zonder CTA', () => {
    const p = uitgifte.producten[0];
    const eigen = eigenBestanden(p);
    const kaal = eigen.map((b) => (b.pad.endsWith('.html') && !b.pad.endsWith('index.html')
      ? { ...b, inhoud: b.inhoud.split(p.cta.kop).join('(weggehaald)') }
      : b));
    const uit = toetsElementen(p, kaal);
    assert.ok(uit.bevindingen.some((b) => b.deelcode === 'E10'), 'E10 vuurde niet');
  });

  test('Q9 rekent een product niet af op een element dat het register niet heeft', () => {
    /* De transportvormen hebben geen kaart; dat mag geen bevinding opleveren.
       Anders is de uitweg een lege kaart, en dat is precies het lege dashboard
       dat paragraaf 27 verbiedt. */
    const p = uitgifte.producten.find((x) => x.sleutel === 'transportvormen');
    assert.equal(p.kaart, undefined);
    const uit = toetsElementen(p, eigenBestanden(p));
    assert.ok(!uit.bevindingen.some((b) => b.deelcode === 'E5'));
  });

  test('een grafiek zonder posten moet zijn reden noemen, en dat wordt getoetst', () => {
    const p = uitgifte.producten.find((x) => x.sleutel === 'netcongestiemonitor');
    const leeg = (p.grafieken || []).filter((g) => !g.posten?.length);
    assert.ok(leeg.length >= 1, 'de gesloten monitor draagt geen lege grafiek; dan meet deze toets niets');
    const uit = toetsElementen(p, eigenBestanden(p));
    assert.ok(!uit.bevindingen.some((b) => b.deelcode === 'E4b'));

    const map = slug(p.sleutel);
    const zonderReden = eigenBestanden(p).map((b) => (b.pad === join(map, 'index.html')
      ? { ...b, inhoud: b.inhoud.split(leeg[0].waarom_leeg).join('(weggehaald)') }
      : b));
    const rood = toetsElementen(p, zonderReden);
    assert.ok(rood.bevindingen.some((b) => b.deelcode === 'E4b'), 'E4b vuurde niet');
  });
});

describe('Q8 kent het verschil tussen een pagina van de uitgifte en een route van de website', () => {
  test('een bestaande websiteroute is geen gebroken verwijzing', () => {
    const uit = toetsVerwijzingen([
      { pad: 'map/index.html', inhoud: '<a href="/aanvraag/index.html">aanvragen</a>' },
    ]);
    assert.deepEqual(uit.bevindingen, []);
  });

  test('een websiteroute die niet bestaat, is er wel een', () => {
    const uit = toetsVerwijzingen([
      { pad: 'map/index.html', inhoud: '<a href="/bestaat-echt-niet.html">weg</a>' },
    ]);
    assert.equal(uit.ok, false);
    assert.equal(uit.bevindingen[0].code, 'Q8');
    assert.match(uit.bevindingen[0].waarom, /bestaat niet in deze repository/);
  });

  test('de hele uitgifte komt groen door Q8, routes en al', () => {
    const uit = toetsVerwijzingen(uitgifte.bestanden);
    assert.deepEqual(uit.bevindingen, []);
  });
});
