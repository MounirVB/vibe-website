/* ============================================================================
   TOETS — HET DEKKINGSREGISTER VAN §64 MEET EN BEWEERT NIET (ACC-04)
   ----------------------------------------------------------------------------
   WAT ER WAS. De dekking van de veertien uitbreidingen van §64 stond als PROZA
   in het eindrapport en in het bewijsveld van ACC-04. Zulke tekst veroudert
   zonder dat iemand het merkt: gemeten op 5 december 2026 noemde het
   bewijsveld bronuitval nog als NIET gemeten, terwijl de reis daarvoor al was
   gebouwd, en noemde het de gegevensupload als "bestaat nog niet als route",
   terwijl POST /r/:id/upload al was geland.

   WAT DEZE TOETS BEWAAKT:

   1 · DE LIJST KOMT UIT DE ORDER. `uitbreidingenUitDeOrder()` leest §64 van
       01-opdracht-final-completion.md. Deze toets pint dus GEEN aantal — niet
       14 en niet iets anders — maar eist dat de order en het register op elkaar
       sluiten, aan BEIDE kanten.
   2 · ELKE POST DRAAGT EEN GROND EN EEN BESTAAND MEETPUNT. Een pad dat na een
       verplaatsing niet meer bestaat, is stille valse dekking.
   3 · 'NIET VAN TOEPASSING' IS EEN METING EN GEEN KEUZE. De enige post van die
       soort — het Authority-product — staat of valt bij drie leesbare feiten:
       de licentiepoort kent geen publieke uitgiftestand, de producten gaan naar
       uitvoer/, en uitvoer/ staat niet in het gepubliceerde artefact. Deze
       toets meet die drie, en meet ook dat de regel KAN omvallen.
   4 · HET EINDOORDEEL KAN FALEN. Een poort die structureel niet rood kan
       worden, meet niets. Daarom staan hier drie negatieve proeven met een
       verzonnen order en een verzonnen bestandscontrole.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  REGISTER, SOORT, ORDERPAD, WORTEL,
  sleutelVan, uitbreidingenUitDeOrder, meetDekking,
  authorityIsGeenKlantreis, uitgiftestanden,
} from '../veertien.mjs';
import { intentiesVanDeTwaalf } from '../twaalf.mjs';

/* ==========================================================================
   1 · DE LIJST KOMT UIT DE ORDER
   ========================================================================== */
describe('de veertien worden GELEZEN en niet opgeschreven', () => {
  test('§64 van de order levert een opsomming op', () => {
    const u = uitbreidingenUitDeOrder();
    assert.ok(u.length > 0, `geen uitbreidingen gevonden in ${ORDERPAD}`);
    for (const p of u) {
      assert.equal(typeof p.tekst, 'string');
      assert.ok(p.tekst.length > 0);
      assert.equal(p.sleutel, sleutelVan(p.tekst));
    }
  });

  test('de opsomming stopt bij de volgende paragraaf', () => {
    /* §65 begint met "Test onder gecontroleerde lokale belasting:" en noemt
       daarna twaalf onderdelen. Zou de lezer doorlopen, dan zouden die hier
       als uitbreiding van §64 opduiken. */
    const u = uitbreidingenUitDeOrder().map((x) => x.sleutel);
    assert.equal(u.includes('scheduler'), false, 'de lezer leest §65 mee');
    assert.equal(u.includes('queue'), false, 'de lezer leest §65 mee');
  });

  test('een order zonder §64 geeft een lege lijst en geen uitzondering', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-veertien-'));
    const pad = join(map, 'zonder.md');
    writeFileSync(pad, '## 63. Mutatieacceptatie\n\n- Iets.\n\n## 65. Schaalbaarheid\n');
    assert.deepEqual(uitbreidingenUitDeOrder({ bestand: pad }), []);
  });

  test('sleutelVan() is dezelfde functie voor beide kanten van de join', () => {
    assert.equal(sleutelVan('Niveau 1 → niveau 2'), sleutelVan('niveau 1 → NIVEAU 2'));
    assert.equal(sleutelVan('Verlopen rapportagelink'), 'verlopen-rapportagelink');
  });
});

/* ==========================================================================
   2 · DE JOIN SLUIT AAN BEIDE KANTEN
   ========================================================================== */
describe('order en register sluiten op elkaar', () => {
  const uitslag = meetDekking();

  test('elke uitbreiding uit de order heeft een post', () => {
    assert.deepEqual(uitslag.gaten, [], uitslag.gaten.map((g) => `${g.sleutel}: ${g.waarom}`).join(' | '));
  });

  test('er is geen verdwaalde post die de order niet vraagt', () => {
    assert.deepEqual(uitslag.verdwaald, []);
  });

  test('het register dekt precies evenveel posten als de order uitbreidingen heeft', () => {
    /* GEEN GETAL: het aantal komt van de order. Wat hier wordt bewaakt is dat
       de twee tellingen gelijk zijn. */
    assert.equal(uitslag.posten.length, uitslag.uitbreidingen.length);
    assert.equal(Object.keys(REGISTER).length, uitslag.uitbreidingen.length);
  });

  test('elke post draagt een grond, een geldige soort en een bestaand meetpunt', () => {
    for (const p of uitslag.posten) {
      assert.ok(p.grond && p.grond.trim().length > 20, `${p.sleutel}: te weinig grond`);
      assert.ok(Object.values(SOORT).includes(p.soort), `${p.sleutel}: soort '${p.soort}'`);
      assert.ok(p.meetpunten.length > 0, `${p.sleutel}: geen meetpunt`);
      for (const m of p.meetpunten) assert.ok(m.bestaat, `${p.sleutel}: ${m.pad} bestaat niet`);
    }
  });

  test('elke browserreis heeft minstens één gemeten helft, en drietallige velden', () => {
    for (const p of uitslag.posten) {
      for (const helft of ['desktop', 'mobiel']) {
        const w = p.profielen?.[helft];
        assert.ok(w === true || w === false || w === null,
          `${p.sleutel}.${helft} is '${w}' en niet true/false/null`);
      }
      if (p.soort !== SOORT.BROWSERREIS) continue;
      assert.ok(p.profielen.desktop === true || p.profielen.mobiel === true,
        `${p.sleutel} is een browserreis zonder gemeten helft`);
    }
  });

  test('een genoemde zoekintentie zit werkelijk in de twaalf', () => {
    const intenties = intentiesVanDeTwaalf();
    for (const p of uitslag.posten) {
      if (!p.intentie) continue;
      assert.ok(intenties.has(p.intentie),
        `${p.sleutel} leunt op zoekintentie '${p.intentie}', die niet in de twaalf zit`);
    }
  });

  test('er is geen soort "nog niet gemeten"', () => {
    /* Zo'n soort zou een gat als een geldige stand laten lezen. Een
       uitbreiding zonder post IS een gat, en dat hoort rood te zijn. */
    assert.deepEqual(Object.keys(SOORT).sort(),
      ['BROWSERREIS', 'KETENMETING', 'NIET_VAN_TOEPASSING']);
  });
});

/* ==========================================================================
   3 · 'NIET VAN TOEPASSING' IS EEN METING
   ========================================================================== */
describe('het Authority-product is GEMETEN geen klantreis', () => {
  test('de licentiepoort kent geen publieke uitgiftestand', async () => {
    const s = await uitgiftestanden();
    assert.ok(Array.isArray(s.standen), 'de uitgiftestanden zijn niet gemeten');
    assert.deepEqual(s.publiek, [],
      `er is een publieke uitgiftestand: ${(s.publiek || []).join(', ')}`);
    assert.equal(s.ok, true);
  });

  test('de producten gaan naar uitvoer/ en uitvoer/ valt buiten het artefact', () => {
    const a = authorityIsGeenKlantreis();
    assert.equal(a.metingen.producten_in_uitvoer, true);
    assert.equal(a.metingen.uitvoer_uitgesloten_van_artefact, true);
    assert.equal(a.ok, true, a.waarom);
  });

  /* DE NEGATIEVE PROEVEN BIJ DE REGEL HIERBOVEN. Zonder deze twee is `ok:
     true` niet te onderscheiden van een controle die altijd true geeft. Zij
     bouwen een volledige wegwerpboom met alle drie de bronnen, zodat de meting
     werkelijk tot een OORDEEL komt in plaats van tot NIET GEMETEN. */
  const wegwerpboom = ({ uitvoermap, uitsluiting }) => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-veertien-art-'));
    mkdirSync(join(map, 'scripts', 'authority', 'producten'), { recursive: true });
    writeFileSync(join(map, 'scripts', 'authority', 'producten', 'licentiepoort.mjs'),
      "export const UITGIFTE = Object.freeze({ INTERN: 'INTERN' });\n");
    writeFileSync(join(map, 'scripts', 'authority', 'producten', 'render.mjs'),
      uitvoermap
        ? "export const UITVOERMAP = join(WORTEL, 'uitvoer', 'authority', 'producten');\n"
        : "export const UITVOERMAP = join(WORTEL, 'sectoren', 'authority');\n");
    writeFileSync(join(map, 'railpack.json'), JSON.stringify({
      exclude: uitsluiting ? ['uitvoer', 'uitvoer/**'] : ['api', 'api/**'],
    }));
    return map;
  };

  test('de regel KAN omvallen: een artefact dat uitvoer/ MEENEEMT is niet goed', () => {
    const a = authorityIsGeenKlantreis({
      wortel: wegwerpboom({ uitvoermap: true, uitsluiting: false }),
    });
    assert.equal(a.ok, false, a.waarom);
  });

  test('de regel KAN omvallen: producten die BUITEN uitvoer/ landen zijn niet goed', () => {
    const a = authorityIsGeenKlantreis({
      wortel: wegwerpboom({ uitvoermap: false, uitsluiting: true }),
    });
    assert.equal(a.ok, false, a.waarom);
  });

  test('en de wegwerpboom met beide regels goed, geeft wél true', () => {
    /* De tegenproef bij de twee proeven hierboven: de opstelling zelf is niet
       kapot. Zonder deze regel zou een altijd-false meting er ook door komen. */
    const a = authorityIsGeenKlantreis({
      wortel: wegwerpboom({ uitvoermap: true, uitsluiting: true }),
    });
    assert.equal(a.ok, true, a.waarom);
  });

  test('een onleesbare bron geeft NIET GEMETEN (null) en niet false', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-veertien-leeg-'));
    const a = authorityIsGeenKlantreis({ wortel: map });
    assert.equal(a.ok, null);
  });
});

/* ==========================================================================
   4 · HET EINDOORDEEL KAN FALEN
   ========================================================================== */
describe('de poort kan rood worden', () => {
  test('een vijftiende uitbreiding in de order wordt een GAT', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-veertien-15-'));
    const pad = join(map, 'order.md');
    writeFileSync(pad, [
      '## 64. Browseracceptatie', '', 'Breid uit met:', '',
      '- Gebiedsrapportage.', '- Een vijftiende weg die niemand kent.', '',
      '## 65. Schaalbaarheid', '',
    ].join('\n'));
    const u = meetDekking({ bestand: pad });
    assert.equal(u.ok, false);
    assert.ok(u.gaten.some((g) => g.sleutel === 'een-vijftiende-weg-die-niemand-kent'),
      `gaten: ${JSON.stringify(u.gaten)}`);
  });

  test('een order die een uitbreiding WEGLAAT maakt de post verdwaald', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-veertien-min-'));
    const pad = join(map, 'order.md');
    writeFileSync(pad, '## 64. Browseracceptatie\n\n- Gebiedsrapportage.\n\n## 65. Iets\n');
    const u = meetDekking({ bestand: pad });
    assert.equal(u.ok, false);
    assert.ok(u.verdwaald.length > 0);
  });

  test('een meetpunt dat niet bestaat maakt het eindoordeel rood', () => {
    /* `bestaat` wordt meegegeven, dus deze toets raakt geen bestand en hangt
       niet aan de inhoud van de werkboom. */
    const u = meetDekking({ bestaat: () => false });
    assert.equal(u.ok, false);
    assert.ok(u.gaten.every((g) => /bestaat niet/.test(g.waarom)),
      `gaten: ${JSON.stringify(u.gaten.slice(0, 2))}`);
    assert.equal(u.gaten.length, u.posten.length,
      'niet elke post viel om op zijn ontbrekende meetpunt');
  });

  test('de echte werkboom is groen', () => {
    const u = meetDekking({ wortel: WORTEL });
    assert.equal(u.ok, true, JSON.stringify({ gaten: u.gaten, verdwaald: u.verdwaald }));
  });
});
