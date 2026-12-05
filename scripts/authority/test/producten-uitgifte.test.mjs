/* ============================================================================
   TOETS — DE UITGIFTE VAN DE AUTHORITY-PRODUCTEN
   ----------------------------------------------------------------------------
   DRIE DINGEN DIE DEZE SUITE MOET BEWIJZEN:

     1. De hele keten staat groen op de echte registers, en levert het aantal
        bestanden op dat op 3 december 2026 is gemeten. Dat getal is een
        BASISLIJN: verandert het, dan is er een pagina bij of af en hoort
        iemand te weten welke.
     2. Elke poort vindt zijn eigen soort fout. Een poort die alleen groen kan
        worden, bewijst niets — dus staat er per poort een geval dat hem ROOD
        maakt.
     3. Een rode poort levert GEEN bestand op. Niet een bestand met de goede
        pagina's erin, niet een bestand met een waarschuwing erboven: geen
        bestand.

   ER WORDT NIETS GEPUBLICEERD EN NIETS VERZONDEN. De schrijftoetsen gebruiken
   een eigen tijdelijke map per run, en `schoneMap()` hieronder weigert elk pad
   buiten die map — dezelfde grendel als in bulletin.test.mjs, waar een toets
   die per ongeluk in de repository schrijft een bestand achterlaat dat iemand
   later meecommit.
   ========================================================================== */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bouwUitgifte, draai, BOUWERS } from '../maak-producten.mjs';
import { schrijfProducten, slug, bestandenVoor, UITVOERMAP } from '../producten/render.mjs';
import { toetsProduct, toetsVerwijzingen, alleCijfers } from '../producten/poort.mjs';
import { laadPrijzen } from '../../rapport/financieel.mjs';

const PEIL = '2026-12-03';
const uitgifte = bouwUitgifte({ peildatum: PEIL });

const TMP = mkdtempSync(join(tmpdir(), 'authority-producten-test-'));
after(() => { try { rmSync(TMP, { recursive: true, force: true }); } catch { /* laat staan */ } });

const bestand = (pad) => uitgifte.bestanden.find((b) => b.pad === pad);
const product = (sleutel) => uitgifte.producten.find((p) => p.sleutel === sleutel);

describe('de hele keten op de echte registers', () => {
  test('zes producten, alle poorten groen', () => {
    /* WAS 4, DAARNA 5. De wetgevingsmonitor staat er sinds 4 december 2026 twee
       keer in: gecombineerd met de RVO-subsidiebedragen (en daarmee intern) en
       als variant met ALLEEN wetgeving, die volgens de eigen rechtenmeting
       openbaar mag. Zie de kop bij `VARIANT` in producten/wetgevingsmonitor.mjs
       voor waarom die splitsing nodig was.

       EN SINDS 5 DECEMBER 2026 ZES: de monitor collectieve energieprojecten op
       `data/initiatieven/initiatieven.json`. Dat was het enige register uit de
       lijst van §26 dat nog geen product had. */
    assert.equal(BOUWERS.length, 6);
    assert.equal(uitgifte.producten.length, 6);
    assert.deepEqual(uitgifte.bevindingen, []);
    assert.equal(uitgifte.ok, true);
    assert.equal(uitgifte.waarom, null);
  });

  test('de zes standen: vijf intern gevuld, één gesloten', () => {
    assert.deepEqual(uitgifte.producten.map((p) => [p.sleutel, p.uitgifte.stand]), [
      ['transportvormen', 'INTERN'],
      ['gemeentelijke-energieprofielen', 'INTERN'],
      ['subsidie-en-wetgevingsmonitor', 'INTERN'],
      ['wetgevingsmonitor', 'INTERN'],
      ['collectieve-energieprojecten', 'INTERN'],
      ['netcongestiemonitor', 'GESLOTEN'],
    ]);
  });

  test('drie van de zes producten mogen volgens de rechtenmeting openbaar', () => {
    /* GEMETEN EN NIET GEKOZEN: `publicatie_mogelijk` komt uit poortVoor() en
       staat op true zodra ELKE bron van het product in RECHTEN publiek is.
       Vóór de splitsing was dit er één, daarna twee. De derde is de monitor
       collectieve energieprojecten: `koop_sru` en `cbs_gebiedsindelingen` staan
       beide op publiek: true. INTERN blijven en openbaar MOGEN zijn twee
       verschillende dingen: het publicatiebesluit staat niet in code. */
    assert.deepEqual(
      uitgifte.producten.filter((p) => p.uitgifte.publicatie_mogelijk).map((p) => p.sleutel),
      ['gemeentelijke-energieprofielen', 'wetgevingsmonitor', 'collectieve-energieprojecten'],
    );
  });

  test('502 bestanden — de basislijn van 5 december 2026', () => {
    /* WAS 460 met vier producten, 483 met vijf. De wetgevingsvariant levert
       dezelfde 23 bestanden als de gecombineerde monitor: 1 productpagina,
       1 markdown, 13 itempagina's en 8 filterpagina's. 460 + 23 = 483.
       De monitor collectieve energieprojecten levert er 19: 1 productpagina,
       1 markdown, 10 publicatiepagina's en 7 filterpagina's. 483 + 19 = 502. */
    assert.equal(uitgifte.bestanden.length, 502);
    assert.deepEqual(
      uitgifte.producten.map((p) => [slug(p.sleutel), bestandenVoor(p).length]),
      [
        ['transportvormen', 65],
        ['gemeentelijke-energieprofielen', 361],
        ['subsidie-en-wetgevingsmonitor', 23],
        ['wetgevingsmonitor', 23],
        ['collectieve-energieprojecten', 19],
        ['netcongestiemonitor', 9],
      ],
    );
    /* 65 + 361 + 23 + 23 + 19 + 9 = 500, plus de twee hubbestanden. */
    assert.ok(bestand('index.html'));
    assert.ok(bestand('index.md'));
  });

  test('het product met alleen wetgeving draagt geen enkel subsidiebedrag', () => {
    /* DE HELE REDEN VAN DE SPLITSING, getoetst op de GERENDEERDE tekst en niet
       op het model: één RVO-bedrag in dit product zou de rechtspositie
       omdraaien zonder dat de poort iets zegt. */
    const w = product('wetgevingsmonitor');
    assert.equal((w.subsidies || []).length, 0);
    assert.equal(w.kerncijfers.some((c) => c.sleutel === 'subsidiebedragen'), false);
    assert.deepEqual(w.uitgifte.posten.map((p) => p.sleutel), ['wetten_overheid']);
    /* OP DE BRONSTRING EN OP DE GROTE BEDRAGEN, en niet op elk getal: '85'
       staat legitiem in dit product als TJ-drempel uit de herziene EED. Een
       toets die daarop vuurt, vuurt op de wettekst zelf. De bronregel en de
       creditregel van RVO zijn wél eenduidig, en een bedrag van vier cijfers
       of meer komt in geen enkele drempel van dit register voor. */
    const prijzen = laadPrijzen();
    const groep = prijzen.groepen.sprila;
    assert.ok(groep, 'het prijsregister draagt geen groep sprila; dan meet deze toets niets');
    const groot = prijzen.posten
      .filter((p) => p.groep === 'sprila' && typeof p.waarde === 'number' && p.waarde >= 1000)
      .map((p) => String(p.waarde));
    assert.ok(groot.length >= 1, 'er is geen SPRILA-bedrag van vier cijfers; dan meet deze toets niets');
    for (const b of bestandenVoor(w)) {
      assert.ok(!b.inhoud.includes(groep.bron), `${b.pad} noemt de RVO-bronregel`);
      assert.ok(!/SPRILA/i.test(b.inhoud), `${b.pad} noemt SPRILA`);
      for (const bedrag of groot) {
        assert.ok(
          !new RegExp(`\\b${bedrag}\\b`).test(b.inhoud),
          `${b.pad} draagt het SPRILA-bedrag ${bedrag}`,
        );
      }
    }
    /* En in de GECOMBINEERDE monitor staan ze juist wél: anders zou deze toets
       ook groen zijn als iemand de subsidiehelft overal had weggehaald. */
    const combi = bestandenVoor(product('subsidie-en-wetgevingsmonitor'));
    assert.ok(combi.some((b) => b.inhoud.includes(groep.bron)), 'de gecombineerde monitor noemt de RVO-bron niet');
  });

  test('elk product levert een HTML-pagina en één citeerbare Markdown', () => {
    for (const p of uitgifte.producten) {
      const map = slug(p.sleutel);
      assert.ok(bestand(join(map, 'index.html')), `${map} heeft geen productpagina`);
      assert.ok(bestand(join(map, `${map}.md`)), `${map} heeft geen markdown`);
    }
  });

  test('geen enkele module van deze laag raakt het netwerk', () => {
    /* GEMETEN OP DE BRONTEKST en niet op het gedrag: een toets die een
       netwerkverzoek pas ontdekt wanneer het wordt gedaan, is op een machine
       zonder netwerk groen. De producten lezen uitsluitend bestanden. */
    const map = new URL('../producten/', import.meta.url);
    const namen = readdirSync(map).filter((n) => n.endsWith('.mjs'));
    assert.equal(namen.length, 9);
    for (const n of [...namen, '../maak-producten.mjs']) {
      const bron = readFileSync(new URL(n, map), 'utf8');
      assert.ok(!/\bfetch\s*\(/.test(bron), `${n} roept fetch aan`);
      assert.ok(!/from 'node:(http|https|net|dgram)'/.test(bron), `${n} importeert een netwerkmodule`);
    }
  });
});

describe('de SEO-metadata en de bronvermelding op elke pagina', () => {
  test('elke HTML-pagina draagt titel, omschrijving, robots, taal en JSON-LD', () => {
    const html = uitgifte.bestanden.filter((b) => b.pad.endsWith('.html'));
    /* WAS 455 met vier producten; de wetgevingsvariant levert 22 HTML-pagina's
       erbij (23 bestanden minus de ene Markdown) en de monitor collectieve
       energieprojecten 18 (19 minus de ene Markdown). 477 + 18 = 495. */
    assert.equal(html.length, 495);
    for (const b of html) {
      assert.match(b.inhoud, /<html lang="nl">/, `${b.pad} zonder taal`);
      assert.match(b.inhoud, /<title>[^<]{10,}<\/title>/, `${b.pad} zonder titel`);
      assert.match(b.inhoud, /<meta name="description" content="[^"]{20,}">/, `${b.pad} zonder omschrijving`);
      assert.match(b.inhoud, /<meta name="robots" content="noindex, nofollow, noarchive">/, `${b.pad} zonder noindex`);
      assert.match(b.inhoud, /application\/ld\+json/, `${b.pad} zonder JSON-LD`);
      assert.match(b.inhoud, /niet gepubliceerd en niet verzonden/, `${b.pad} zonder uitgiftestand`);
    }
  });

  test('geen enkele pagina verwijst naar een externe host voor opmaak of script', () => {
    for (const b of uitgifte.bestanden.filter((x) => x.pad.endsWith('.html'))) {
      assert.ok(!/<link[^>]+href="http/.test(b.inhoud), `${b.pad} laadt een externe stijl`);
      assert.ok(!/<script[^>]+src=/.test(b.inhoud), `${b.pad} laadt een extern script`);
      assert.ok(!/<img/.test(b.inhoud), `${b.pad} laadt een afbeelding`);
    }
  });

  test('de JSON-LD draagt geen licentieveld: de rechten verschillen per bron', () => {
    for (const b of uitgifte.bestanden.filter((x) => x.pad.endsWith('.html'))) {
      const m = b.inhoud.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
      const ld = JSON.parse(m[1]);
      assert.equal(ld['@type'], 'Dataset');
      assert.equal(ld.license, undefined);
      assert.equal(ld.creator.name, 'Vibe Energy');
      assert.equal(ld.dateModified, PEIL);
    }
  });

  test('elk bestand van een product met een creditplicht draagt die regel letterlijk', () => {
    for (const p of uitgifte.producten) {
      if (!p.uitgifte.credits.length) continue;
      for (const b of bestandenVoor(p)) {
        for (const c of p.uitgifte.credits) {
          assert.ok(b.inhoud.includes(c), `${b.pad} mist "${c}"`);
        }
      }
    }
  });

  test('de hub noemt alle zes de producten en alle creditregels', () => {
    const hub = bestand('index.html').inhoud;
    for (const p of uitgifte.producten) assert.ok(hub.includes(p.titel), `de hub mist ${p.sleutel}`);
    for (const c of new Set(uitgifte.producten.flatMap((p) => p.uitgifte.credits))) {
      assert.ok(hub.includes(c), `de hub mist "${c}"`);
    }
  });
});

describe('elke poort kan ook rood worden', () => {
  const p = product('transportvormen');
  const eigen = bestandenVoor(p);

  test('Q1 — een getal zonder bron in het model', () => {
    const kapot = {
      ...p,
      kerncijfers: [{ sleutel: 'los', titel: 'Los getal', waarde: 7, herkomst: 'VASTGESTELD_FEIT' }],
    };
    const uit = toetsProduct(kapot, eigen);
    assert.equal(uit.ok, false);
    assert.ok(uit.bevindingen.some((b) => b.code === 'Q1' && /G1/.test(b.waarom)));
  });

  test('Q2 — een bronregel die in de gerenderde tekst niet voorkomt', () => {
    const kapot = {
      ...p,
      kerncijfers: [{
        sleutel: 'verzonnen', titel: 'Verzonnen', waarde: 7, eenheid: 'stuks',
        bron: 'Een bron die nergens in de pagina staat', gemeten: '2026-12-03',
        herkomst: 'VASTGESTELD_FEIT',
      }],
    };
    const uit = toetsProduct(kapot, eigen);
    assert.ok(uit.bevindingen.some((b) => b.code === 'Q2' && /de bron van 'verzonnen'/.test(b.waarom)));
  });

  test('Q3 — een voorgeschreven creditregel die in één bestand ontbreekt', () => {
    const kapot = {
      ...p,
      uitgifte: { ...p.uitgifte, credits: ['Een creditregel die nergens staat'] },
    };
    const uit = toetsProduct(kapot, eigen);
    assert.equal(uit.bevindingen.filter((b) => b.code === 'Q3').length, eigen.length);
  });

  test('Q4 — een verboden nalevingsbewering in de tekst', () => {
    const uit = toetsProduct(p, [
      { pad: 'proef.html', inhoud: '<p>Met deze maatregel voldoet u aan de wet.</p>' },
    ]);
    assert.ok(uit.bevindingen.some((b) => b.code === 'Q4'));
  });

  test('Q5 — een e-mailadres of een telefoonnummer in de tekst', () => {
    const uit = toetsProduct(p, [
      { pad: 'proef.html', inhoud: '<p>Stuur uw zienswijze naar ACM-post@acm.nl of telefoon 070-7222000.</p>' },
    ]);
    const codes = uit.bevindingen.filter((b) => b.code === 'Q5');
    assert.equal(codes.length, 2);
  });

  test('Q6 — een letterlijke waarde van de Capaciteitskaart in de tekst', () => {
    const uit = toetsProduct(p, [
      { pad: 'proef.html', inhoud: '<p>Tekort aan transportcapaciteit met wachtrij</p>' },
    ]);
    assert.ok(uit.bevindingen.some((b) => b.code === 'Q6' && /C1/.test(b.waarom)));
  });

  test('Q7 — een interne prijspost in de tekst', () => {
    const uit = toetsProduct(p, [
      { pad: 'proef.html', inhoud: '<p>montage_uurtarief_intern staat op 65 euro</p>' },
    ]);
    assert.ok(uit.bevindingen.some((b) => b.code === 'Q7'));
  });

  test('Q8 — een interne verwijzing naar een bestand dat niet bestaat', () => {
    const uit = toetsVerwijzingen([
      { pad: 'map/index.html', inhoud: '<a href="bestaat-niet.html">weg</a>' },
    ]);
    assert.equal(uit.ok, false);
    assert.equal(uit.bevindingen.length, 1);
    assert.equal(uit.bevindingen[0].code, 'Q8');
    assert.match(uit.bevindingen[0].waarom, /map\/bestaat-niet\.html/);
  });

  test('Q8 — externe verwijzingen worden niet opgehaald en dus niet geteld', () => {
    const uit = toetsVerwijzingen([
      { pad: 'index.html', inhoud: '<a href="https://www.liander.nl/x">bron</a>' },
    ]);
    assert.deepEqual(uit.bevindingen, []);
  });

  test('alleCijfers vindt de kerncijfers én de itemcijfers', () => {
    const c = alleCijfers(product('subsidie-en-wetgevingsmonitor'));
    assert.ok(c.length > 50);
    assert.ok(c.some((x) => x.waar.endsWith('.kerncijfers')));
    assert.ok(c.some((x) => /subsidies\./.test(x.waar)));
  });
});

describe('schrijven', () => {
  function schoneMap(naam) {
    const m = join(TMP, naam);
    if (!m.startsWith(TMP)) throw new Error(`een toets schrijft buiten de tijdelijke map: ${m}`);
    return m;
  }

  test('een rode poort levert geen enkel bestand op', () => {
    const map = schoneMap('rood');
    const w = schrijfProducten(
      { ok: false, bestanden: [{ pad: 'index.html', inhoud: 'x' }], waarom: 'poort rood', bevindingen: [] },
      { map },
    );
    assert.equal(w.geschreven, false);
    assert.equal(w.waarom, 'poort rood');
    assert.equal(existsSync(map), false);
  });

  test('een groene poort schrijft alle bestanden naar de opgegeven map', () => {
    const map = schoneMap('groen');
    const w = schrijfProducten(uitgifte, { map });
    assert.equal(w.geschreven, true);
    assert.equal(w.aantal, 502);
    assert.equal(existsSync(join(map, 'index.html')), true);
    assert.equal(existsSync(join(map, 'transportvormen', 'index.html')), true);
    assert.equal(existsSync(join(map, 'gemeentelijke-energieprofielen', 'gm0014.html')), true);
    assert.equal(readdirSync(join(map, 'netcongestiemonitor')).length, 9);
  });

  test('de map wordt eerst geleegd, zodat een oude pagina niet blijft liggen', () => {
    const map = schoneMap('leeg');
    schrijfProducten({ ok: true, bestanden: [{ pad: 'oud.html', inhoud: 'oud' }] }, { map });
    assert.equal(existsSync(join(map, 'oud.html')), true);
    schrijfProducten({ ok: true, bestanden: [{ pad: 'nieuw.html', inhoud: 'nieuw' }] }, { map });
    assert.equal(existsSync(join(map, 'oud.html')), false);
    assert.equal(existsSync(join(map, 'nieuw.html')), true);
  });

  test('draai() zonder --schrijf raakt de schijf niet aan', () => {
    const u = draai({ peildatum: PEIL });
    assert.equal(u.geschreven, false);
    assert.equal(u.ok, true);
  });

  test('de standaarduitvoermap ligt onder uitvoer/authority/ en wordt niet geserveerd', () => {
    assert.match(UITVOERMAP, /uitvoer\/authority\/producten$/);
    const railpack = JSON.parse(readFileSync(new URL('../../../railpack.json', import.meta.url), 'utf8'));
    assert.ok(railpack.exclude.includes('uitvoer'));
    assert.ok(railpack.exclude.includes('uitvoer/**'));
  });
});
