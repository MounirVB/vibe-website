/* ============================================================================
   TOETS — §60 'SCHEDULERHERSTEL' GAAT OVER DE OPSLAGVORM DIE HET PRODUCT
   WERKELIJK WEGSCHRIJFT, EN OVER DE AANWIJZERLAAG
   ----------------------------------------------------------------------------
   HET GEMETEN GAT (G-d0f3cdd4). Het onderdeel `schedulerstaat` in
   `scripts/release/herstelproef.mjs` zette een VERZONNEN vorm klaar:
   `journaal.jsonl`, `taakstaat.json` en `onderbroken/netbeheerders.json` in de
   wortel van de werkmap. De ECHTE vorm staat in
   `scripts/sync/scheduler/opslag.mjs::opslag()` en luidt `journaal.ndjson`
   (andere extensie), `taakstaat.json`, `dode-letters.json`, `retrystaat.json`,
   plus `bronnen/<bron>/` met `stage/`, `versies/<inhoudshash>.json` en de
   AANWIJZER `actueel.json`.

   WAAROM DE AANWIJZER HET HELE PUNT IS. De kop van `opslag.mjs` noemt één
   invariant: *"`actueel.json` verwijst nooit naar een onvolledige versie."* Een
   herstel waarbij `actueel.json` terugkomt maar de versie waarnaar hij wijst
   NIET, is precies de schade die een herstelproef hoort te vinden — en met een
   verzonnen vorm zonder aanwijzerlaag kon de proef dat scenario niet draaien.
   De echte `herstel()` werd daarbij nooit aangeroepen.

   WAT DEZE BUNDEL METEN MOET. Niet of de herstelproef groen staat (dat doet
   `releasepoorten.test.mjs`, en die run kost een Postgres-cluster), maar de
   EIGENSCHAPPEN die een PASS betekenis geven:

     1 · de klaargezette staat draagt de bestandsnamen van `opslag()` zelf,
         gelezen uit de echte module en niet uit een lijst hier;
     2 · de aanwijzer wijst naar een versie die de ECHTE lezer
         (`actueleWaarde()`) kan oplossen;
     3 · er is een `leest`-haak, en die roept de echte `herstel()` aan;
     4 · die haak zegt JA op de klaargezette staat en NEE op de beschadigde —
         de KOPPELING, in één en dezelfde wegwerpmap (valkuil 10);
     5 · de hele proef komt door alle stappen, mét twee leesstappen (valkuil 9:
         een haak die nooit wordt aangeroepen meet niets).

   DE NOEMER KOMT UIT HET PRODUCT. De verwachte bestandsnamen worden uit
   `opslag({ werkmap })` gehaald en niet opgeschreven; een tweede lijst hier zou
   met de eerste uiteen kunnen lopen zonder dat iets rood wordt.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync, mkdirSync, rmSync, existsSync, readFileSync, readdirSync, statSync,
} from 'node:fs';
import { join, basename } from 'node:path';
import { tmpdir } from 'node:os';

import { ALLE_ONDERDELEN, proef } from '../herstelproef.mjs';
import { opslag, actueleWaarde, bronnenInOpslag } from '../../sync/scheduler/opslag.mjs';

/** Het onderdeel dat §60 'Schedulerherstel' dekt. */
const ONDERDEEL = ALLE_ONDERDELEN.find((o) => o.dekt === 'Schedulerherstel');

/** Een wegwerpmap die na de toets weer weg is. */
function wegwerp(fn) {
  const map = mkdtempSync(join(tmpdir(), 'vibe-schedulerstaat-'));
  try { return fn(map); } finally { rmSync(map, { recursive: true, force: true }); }
}

/** Een verse bronmap voor het onderdeel, al klaargezet. */
function klaargezet(map) {
  const bron = join(map, 'bron');
  mkdirSync(bron, { recursive: true });
  const klaar = ONDERDEEL.zetKlaar(bron);
  return { bron, klaar };
}

/** Alle bestandsnamen onder een map, relatief, met schuine streep. */
function padenIn(map) {
  const uit = [];
  const loop = (m, prefix) => {
    for (const naam of readdirSync(m).sort()) {
      const vol = join(m, naam);
      const rel = prefix ? `${prefix}/${naam}` : naam;
      if (statSync(vol).isDirectory()) loop(vol, rel); else uit.push(rel);
    }
  };
  if (existsSync(map)) loop(map, '');
  return uit;
}

/* ==========================================================================
   0 · HET ONDERDEEL BESTAAT
   ========================================================================== */
describe('§60 Schedulerherstel — het onderdeel', () => {
  test('er is een onderdeel dat Schedulerherstel dekt', () => {
    assert.ok(ONDERDEEL, "geen onderdeel van de herstelproef dekt §60 'Schedulerherstel'");
  });
});

/* ==========================================================================
   1 · DE VORM KOMT UIT `opslag.mjs` EN NIET UIT EEN VERZINSEL
   ========================================================================== */
describe('de klaargezette schedulerstaat heeft de vorm van het product', () => {
  test('de vier staatsbestanden van opslag() staan er, met hun echte namen', () => {
    wegwerp((map) => {
      const { bron } = klaargezet(map);
      /* DE NOEMER UIT HET PRODUCT. `opslag()` levert de vier padvelden; een
         eigen lijst hier zou kunnen uiteenlopen met de module. Hij wordt op een
         APARTE wegwerpmap aangeroepen, zodat het aanmaken van `bronnen/` en
         `profielen/` de klaargezette staat niet verandert. */
      const meetmap = join(map, 'meet');
      mkdirSync(meetmap, { recursive: true });
      const o = opslag({ werkmap: meetmap });
      const verwacht = [o.journaalpad, o.taakstaatpad, o.dodeletterpad, o.retrypad].map((p) => basename(p));
      assert.ok(verwacht.includes('journaal.ndjson'),
        `opslag() noemt het journaal ${verwacht.join(', ')}; deze toets gaat over de verkeerde module`);

      const aanwezig = padenIn(bron);
      const ontbreekt = verwacht.filter((n) => !aanwezig.includes(n));
      assert.deepEqual(ontbreekt, [],
        `de klaargezette schedulerstaat mist ${ontbreekt.join(', ')}. opslag() schrijft die bestanden `
        + `wél; wat er nu staat is: ${aanwezig.join(', ')}. Een herstel van een vorm die nergens `
        + 'wordt weggeschreven, bewijst niets over §60 Schedulerherstel.');
    });
  });

  test('de verzonnen vorm staat er NIET meer', () => {
    /* VALKUIL 3: een toets die een fictie meet. `journaal.jsonl` is nooit door
       het product weggeschreven; stond hij er nog, dan proefde §60 twee vormen
       waarvan één niet bestaat. */
    wegwerp((map) => {
      const { bron } = klaargezet(map);
      const aanwezig = padenIn(bron);
      assert.ok(!aanwezig.includes('journaal.jsonl'),
        'er staat nog een journaal.jsonl klaar; opslag.mjs schrijft journaal.ndjson en die extensie '
        + 'is het verschil tussen de vorm van het product en een nabootsing');
    });
  });

  test('er staat een bron met versies EN een aanwijzer actueel.json', () => {
    wegwerp((map) => {
      const { bron } = klaargezet(map);
      const o = opslag({ werkmap: bron });
      const bronnen = bronnenInOpslag(o);
      assert.ok(bronnen.length > 0,
        'de klaargezette staat draagt geen enkele bron onder bronnen/; dan is er geen versielaag en '
        + 'geen aanwijzer om te herstellen');
      const aanwezig = padenIn(bron);
      for (const b of bronnen) {
        assert.ok(aanwezig.some((p) => p === `bronnen/${b}/actueel.json`),
          `bron ${b} draagt geen actueel.json; de aanwijzerlaag is juist de breekbare laag`);
        assert.ok(aanwezig.some((p) => p.startsWith(`bronnen/${b}/versies/`)),
          `bron ${b} draagt geen enkele bewaarde versie onder versies/`);
      }
      /* MEER DAN ÉÉN VERSIE, want de terugval van `herstel()` kan alleen naar
         een oudere versie teruggrijpen als die er is. */
      const versies = aanwezig.filter((p) => /^bronnen\/[^/]+\/versies\//.test(p));
      assert.ok(versies.length >= 2,
        `er staat ${versies.length} bewaarde versie(s) klaar; met minder dan twee kan de terugval van `
        + 'herstel() niet worden geproefd');
    });
  });

  test('de ECHTE lezer lost de aanwijzer op naar een waarde', () => {
    wegwerp((map) => {
      const { bron } = klaargezet(map);
      const o = opslag({ werkmap: bron });
      const bronnen = bronnenInOpslag(o);
      /* VALKUIL 9: een lus over een lege lijst meet niets. */
      assert.ok(bronnen.length > 0,
        'er staat geen enkele bron in de opslag; dan loopt de controle hieronder nul keer');
      for (const b of bronnen) {
        const w = actueleWaarde(o, b);
        assert.ok(w && typeof w === 'object',
          `actueleWaarde() geeft voor bron ${b} niets terug op de KLAARGEZETTE staat; dan wijst `
          + 'actueel.json al naar niets en meet de schadestap straks niets');
      }
    });
  });
});

/* ==========================================================================
   2 · DE SCHADE RAAKT DE AANWIJZERLAAG
   ========================================================================== */
describe('de schade is de schade die opslag.mjs vreest', () => {
  test('na de schade wijst actueel.json naar een versie die er niet meer is', () => {
    wegwerp((map) => {
      const { bron } = klaargezet(map);
      ONDERDEEL.maakStuk(bron);
      const o = opslag({ werkmap: bron });
      const bronnen = bronnenInOpslag(o);
      assert.ok(bronnen.length > 0, 'er is geen bron meer om te meten');
      const losgeraakt = bronnen.filter((b) => {
        const a = existsSync(join(bron, 'bronnen', b, 'actueel.json'));
        return a && actueleWaarde(o, b) === null;
      });
      assert.ok(losgeraakt.length > 0,
        'na de schade is er geen enkele bron waarvan actueel.json naar een verdwenen versie wijst. '
        + 'Juist dat scenario — een teruggezette aanwijzer naar een niet-teruggezette versie — hoort '
        + 'een herstelproef te vinden.');
    });
  });
});

/* ==========================================================================
   3 · DE LEESHAAK ROEPT DE ECHTE `herstel()` AAN, EN MEET DE KOPPELING
   ========================================================================== */
describe('de leeshaak van het schedulerstaat-onderdeel', () => {
  test('het onderdeel draagt een leeshaak', () => {
    assert.equal(typeof ONDERDEEL.leest, 'function',
      'het onderdeel draagt geen `leest`-haak. Zonder die haak meet §60 alleen bytes en niet of de '
      + 'scheduler de teruggezette staat nog kan gebruiken.');
  });

  test('de haak noemt de echte herstel()-uitkomst in zijn toelichting', () => {
    /* Zonder deze regel zou een haak die alleen `existsSync` doet, ook groen
       staan — en dan blijft `herstel()` ongemeten, precies het gat. */
    wegwerp((map) => {
      const { bron } = klaargezet(map);
      const heel = ONDERDEEL.leest(bron);
      assert.match(String(heel.toelichting), /herstel\(\)|terugval|weesstage/i,
        `de toelichting van de leeshaak noemt de herstelfunctie niet: ${heel.toelichting}`);
    });
  });

  test('JA op de klaargezette staat, NEE op de beschadigde', () => {
    /* VALKUIL 10: meet de KOPPELING en niet de omgeving. Zonder hele
       aanwijzerlaag dit, met hele aanwijzerlaag dat — in één wegwerpmap. */
    wegwerp((map) => {
      const { bron } = klaargezet(map);
      const heel = ONDERDEEL.leest(bron);
      assert.equal(heel.ok, true,
        `de scheduler kan de klaargezette staat niet gebruiken: ${heel.toelichting}`);

      ONDERDEEL.maakStuk(bron);
      const stuk = ONDERDEEL.leest(bron);
      assert.equal(stuk.ok, false,
        'de leeshaak vindt de BESCHADIGDE schedulerstaat nog bruikbaar. Dan meet hij niets: '
        + `${stuk.toelichting}`);
    });
  });

  test('de herstelde staat draagt een journaal dat de scheduler zelf kan lezen', () => {
    wegwerp((map) => {
      const { bron } = klaargezet(map);
      const o = opslag({ werkmap: bron });
      const regels = readFileSync(o.journaalpad, 'utf8').split('\n').filter((r) => r.trim());
      assert.ok(regels.length >= 2,
        `het journaal draagt ${regels.length} regel(s); met minder dan twee is er geen journaal om af `
        + 'te kappen');
      for (const r of regels) {
        const j = JSON.parse(r);
        assert.ok(j.soort && j.t,
          `een journaalregel mist soort of tijdstempel: ${r.slice(0, 120)}. journaliseer() schrijft `
          + 'beide velden; een regel zonder die velden komt niet uit het product.');
      }
    });
  });
});

/* ==========================================================================
   4 · DE HELE PROEF
   ========================================================================== */
describe('de volledige proef van het schedulerstaat-onderdeel', () => {
  test('alle stappen slagen, en er zijn twee leesstappen', () => {
    const r = proef(ONDERDEEL);
    assert.equal(r.ok, true,
      `de schedulerstaat-proef mislukte: ${r.stappen.map((s) => `${s.hoe}: ${s.toelichting}`).join(' | ')}`);
    const leesstappen = r.stappen.filter((s) => /lee[sz]/i.test(s.hoe));
    assert.ok(leesstappen.length >= 2,
      `${leesstappen.length} leesstap(pen); verwacht er twee — na de schade en na het herstel. `
      + `Stappen: ${r.stappen.map((s) => s.hoe).join(', ')}`);
  });
});
