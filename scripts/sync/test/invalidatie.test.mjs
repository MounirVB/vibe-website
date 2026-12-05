/* ============================================================================
   POORT — DE CACHE-INVALIDATIE WORDT UITGEVOERD EN NIET ALLEEN GEMELD
   ----------------------------------------------------------------------------
   GEMETEN GAT (§35, regel 5). `herbouwketen()` leverde de invalidatie als
   TEKST: een cyclus meldde dertien stappen en geen enkele laag voerde er één
   uit. Het gevolg was een functioneel defect en geen vormkwestie — na een
   bronwijziging bleven de afgeleide bestanden op de OUDE gegevens staan tot
   een mens de keten draaide.

   WAT DEZE POORT MEET, en wat zij met opzet NIET meet:

   HET GEDRAG, NIET EEN NAAM. `invalidatie.mjs` noemt sinds deze ronde
   `spawnSync`; dat is te lezen zonder dat er iets draait. Daarom staat hier een
   eigen ketentje in een wegwerpmap — een echt node-script dat een echte
   afgeleide schrijft — en wordt gemeten dat het afgeleide bestand na de ronde
   WERKELIJK de nieuwe brongegevens draagt.

   DE NEGATIEVE PROEF STAAT IN DEZELFDE TOETS. Elke eis hieronder die over
   uitvoeren gaat, meet ook de stand ZONDER uitvoeren: dezelfde keten met
   `uitvoeren: false` laat de afgeleide op de oude waarde staan. Dat is precies
   de stand van vóór deze reparatie, dus een groene toets kan hier niet uit een
   defect komen.

   GEEN AANTAL EN GEEN VINDPLAATS. Er staat nergens "vier stappen" of
   "bouw-routes.mjs". Wat over de echte keten wordt gemeten is een EIGENSCHAP:
   dat er ten minste één stap uitvoerbaar is (anders is dit een uitvoerende laag
   die niets uitvoert), en dat een stap met een tijdens de run berekend
   schrijfdoel wordt geweigerd (anders publiceert een scheduler pagina's).
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  voerHerbouwUit, uitvoerbaarheid, schrijfplekken, leespaden, verlies,
  invalidatieplan, STAPSTAND, TOEGESTANE_WORTELS,
} from '../invalidatie.mjs';
import { bronsleutels } from '../../rapport/integratiebeheer.mjs';
import { bouwGraaf } from '../graaf.mjs';
import { draaiCyclus, grondleg } from '../scheduler/scheduler.mjs';
import { opslag, journaal, REGEL } from '../scheduler/opslag.mjs';
import { taakregister, synthetisch, OPHAALSOORT } from '../scheduler/taken.mjs';
import { zonderCommentaar } from '../../qa/statisch.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));

/* De graaf één keer: hij leest de hele codeboom en kost ruim vier seconden. */
const GRAAF = bouwGraaf();

/* ============================================================ het ketentje
   Een stap is hier een echt bestand dat met `node <pad>` draait. De
   beoordeling wordt geïnjecteerd omdat `uitvoerbaarheid()` de code uit de
   repositoriewortel leest; wat hier wordt gemeten is de UITVOERING. */

function werkmap() {
  const map = mkdtempSync(join(tmpdir(), 'invalidatie-'));
  mkdirSync(join(map, 'data'), { recursive: true });
  return map;
}

/** Een stap die `bron.json` leest en `afgeleid.json` schrijft. */
function afleidendeStap(map, { naam = 'afleiden.mjs', extra = '' } = {}) {
  writeFileSync(join(map, naam), `
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const wortel = dirname(fileURLToPath(import.meta.url));
const bron = JSON.parse(readFileSync(join(wortel, 'data', 'bron.json'), 'utf8'));
const uit = { afgeleid_van: bron.waarde, posten: bron.posten || {} };
${extra}
writeFileSync(join(wortel, 'data', 'afgeleid.json'), JSON.stringify(uit, null, 2) + '\\n');
`);
  return {
    script: naam,
    opdracht: `node ${naam}`,
    ronde: 1,
    omdat: ['data/bron.json'],
    schrijft: ['data/afgeleid.json'],
    overige_uitvoer: [],
  };
}

const altijdGoed = (script) => ({ uitvoerbaar: true, doelen: ['data/afgeleid.json'], waarom: null });

const schrijfBron = (map, waarde, posten = {}) => writeFileSync(
  join(map, 'data', 'bron.json'), `${JSON.stringify({ waarde, posten }, null, 2)}\n`
);

const leesAfgeleide = (map) => (existsSync(join(map, 'data', 'afgeleid.json'))
  ? JSON.parse(readFileSync(join(map, 'data', 'afgeleid.json'), 'utf8'))
  : null);

describe('de herbouwketen wordt werkelijk gedraaid', () => {
  test('na een bronwijziging draagt de afgeleide de NIEUWE waarde — en zonder uitvoeren de oude', () => {
    const map = werkmap();
    schrijfBron(map, 'eerste');
    const stap = afleidendeStap(map);

    /* ronde 1: de afgeleide bestaat nog niet en wordt gebouwd */
    const eerste = voerHerbouwUit([stap], { wortel: map, uitvoeren: true, beoordeel: altijdGoed });
    assert.equal(eerste.ok, true, eerste.stappen[0]?.waarom || '');
    assert.equal(eerste.stappen[0].stand, STAPSTAND.VERVERST);
    assert.equal(leesAfgeleide(map).afgeleid_van, 'eerste');

    /* de bron verandert */
    schrijfBron(map, 'tweede');

    /* DE NEGATIEVE PROEF: zonder uitvoeren blijft de afgeleide op 'eerste'.
       Dit is de stand van vóór de reparatie. */
    const droog = voerHerbouwUit([stap], { wortel: map, uitvoeren: false, beoordeel: altijdGoed });
    assert.equal(droog.stappen[0].stand, STAPSTAND.DROOG);
    assert.equal(droog.gedraaid, 0);
    assert.equal(leesAfgeleide(map).afgeleid_van, 'eerste',
      'een droogloop mag de afgeleide niet aanraken');

    /* en mét uitvoeren volgt de afgeleide de bron */
    const tweede = voerHerbouwUit([stap], { wortel: map, uitvoeren: true, beoordeel: altijdGoed });
    assert.equal(tweede.stappen[0].stand, STAPSTAND.VERVERST);
    assert.deepEqual(tweede.ververst, ['data/afgeleid.json']);
    assert.equal(leesAfgeleide(map).afgeleid_van, 'tweede');
  });

  test('een tweede ronde zonder bronwijziging komt op ONGEWIJZIGD en niet op VERVERST', () => {
    const map = werkmap();
    schrijfBron(map, 'x');
    const stap = afleidendeStap(map);
    voerHerbouwUit([stap], { wortel: map, uitvoeren: true, beoordeel: altijdGoed });
    const weer = voerHerbouwUit([stap], { wortel: map, uitvoeren: true, beoordeel: altijdGoed });
    assert.equal(weer.stappen[0].stand, STAPSTAND.ONGEWIJZIGD);
    assert.deepEqual(weer.ververst, []);
    assert.match(weer.stappen[0].waarom, /byte-identiek/);
  });

  test('een stap die faalt is MISLUKT, en wat zijn uitvoer leest draait NIET', () => {
    const map = werkmap();
    schrijfBron(map, 'x');
    writeFileSync(join(map, 'stuk.mjs'), 'process.exit(3);\n');
    const kapot = {
      script: 'stuk.mjs', opdracht: 'node stuk.mjs', ronde: 1,
      omdat: ['data/bron.json'], schrijft: ['data/afgeleid.json'], overige_uitvoer: [],
    };
    const erna = {
      script: 'daarna.mjs', opdracht: 'node daarna.mjs', ronde: 2,
      omdat: ['data/afgeleid.json'], schrijft: ['data/nog-verder.json'], overige_uitvoer: [],
    };
    const u = voerHerbouwUit([kapot, erna], { wortel: map, uitvoeren: true, beoordeel: altijdGoed });
    assert.equal(u.ok, false);
    assert.equal(u.stappen[0].stand, STAPSTAND.MISLUKT);
    assert.match(u.stappen[0].waarom, /exitcode 3/);
    assert.equal(u.stappen[1].stand, STAPSTAND.NIET_GEDRAAID);
    assert.deepEqual(u.stappen[1].geblokkeerd_door, ['stuk.mjs']);
    /* BEIDE stappen lieten een afgeleide onververst achter: de mislukte zijn
       eigen uitvoer, en de niet-gedraaide de zijne. Een lijst met alleen de
       eerste zou verzwijgen dat `data/nog-verder.json` ook oud is. */
    assert.ok(u.tegengehouden_door.includes('stuk.mjs'));
    assert.deepEqual(u.onververst, {
      'data/afgeleid.json': 'stuk.mjs', 'data/nog-verder.json': 'daarna.mjs',
    });
  });

  test('een stap die op 0 eindigt zonder zijn uitvoer te schrijven, is niet geslaagd', () => {
    const map = werkmap();
    schrijfBron(map, 'x');
    writeFileSync(join(map, 'stil.mjs'), 'console.log("klaar");\n');
    const stil = {
      script: 'stil.mjs', opdracht: 'node stil.mjs', ronde: 1,
      omdat: ['data/bron.json'], schrijft: ['data/afgeleid.json'], overige_uitvoer: [],
    };
    const u = voerHerbouwUit([stil], { wortel: map, uitvoeren: true, beoordeel: altijdGoed });
    assert.equal(u.stappen[0].stand, STAPSTAND.MISLUKT);
    assert.match(u.stappen[0].waarom, /bestaat niet/);
  });

  test('een weigering sleept alleen mee wat van haar uitvoer afhangt', () => {
    const map = werkmap();
    schrijfBron(map, 'x');
    const geweigerd = {
      script: 'nooit.mjs', opdracht: 'node nooit.mjs', ronde: 1,
      omdat: ['data/bron.json'], schrijft: ['data/pagina-manifest.json'], overige_uitvoer: [],
    };
    const hangt = {
      script: 'hangt.mjs', opdracht: 'node hangt.mjs', ronde: 2,
      omdat: ['data/pagina-manifest.json'], schrijft: ['data/x.json'], overige_uitvoer: [],
    };
    const los = afleidendeStap(map, { naam: 'los.mjs' });
    const u = voerHerbouwUit([geweigerd, los, hangt], {
      wortel: map, uitvoeren: true,
      beoordeel: (s) => (s === 'nooit.mjs'
        ? { uitvoerbaar: false, doelen: [], waarom: 'met opzet geweigerd in deze toets' }
        : altijdGoed(s)),
    });
    assert.equal(u.stappen[0].stand, STAPSTAND.GEWEIGERD);
    assert.equal(u.stappen[1].stand, STAPSTAND.VERVERST, 'een onafhankelijke stap hoort te draaien');
    assert.equal(u.stappen[2].stand, STAPSTAND.NIET_GEDRAAID);
  });
});

describe('de verliesproef — een herbouw neemt niets weg', () => {
  test('een stap die een sleutel wegneemt, wordt teruggedraaid en stopt de keten', () => {
    const map = werkmap();
    schrijfBron(map, 'x', { een: 1, twee: 2 });
    const stap = afleidendeStap(map);
    voerHerbouwUit([stap], { wortel: map, uitvoeren: true, beoordeel: altijdGoed });
    const voor = readFileSync(join(map, 'data', 'afgeleid.json'), 'utf8');
    assert.ok(voor.includes('twee'));

    /* de bron verliest een post; de afgeleide zou die sleutel kwijtraken */
    schrijfBron(map, 'x', { een: 1 });
    const u = voerHerbouwUit([stap], { wortel: map, uitvoeren: true, beoordeel: altijdGoed });
    assert.equal(u.stappen[0].stand, STAPSTAND.MISLUKT);
    assert.match(u.stappen[0].waarom, /nam gegevens weg/);
    assert.deepEqual(u.stappen[0].teruggezet, ['data/afgeleid.json']);
    assert.equal(readFileSync(join(map, 'data', 'afgeleid.json'), 'utf8'), voor,
      'de oude bytes horen te zijn teruggezet; melden na een verwijdering is te laat');
  });

  test('verlies() ziet een verdwenen sleutel en een gekrompen lijst, en meldt geen van beide bij groei', () => {
    const weg = verlies({ a: { b: 1, c: 2 } }, { a: { b: 1 } });
    assert.deepEqual(weg.sleutels_weg, ['a.c']);
    const korter = verlies({ lijst: [1, 2, 3] }, { lijst: [1] });
    assert.equal(korter.verloren, 1);
    assert.match(korter.lijsten_gekrompen[0], /3 → 1/);
    const gegroeid = verlies({ a: 1, lijst: [1] }, { a: 1, b: 2, lijst: [1, 2] });
    assert.equal(gegroeid.verloren, 0, 'erbij zetten is geen verlies');
    /* De volgorde binnen een lijst is met opzet geen verlies: anders houdt de
       proef de keten tegen die zij moet bewaken. */
    const andereOrde = verlies({ lijst: [{ x: 1 }, { x: 2 }] }, { lijst: [{ x: 2 }, { x: 1 }] });
    assert.equal(andereOrde.verloren, 0);
  });
});

describe('de stabiliteitsproef', () => {
  test('een stap die elke run andere bytes schrijft, stopt de keten', () => {
    const map = werkmap();
    schrijfBron(map, 'x');
    writeFileSync(join(map, 'klok.mjs'), `
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const wortel = dirname(fileURLToPath(import.meta.url));
writeFileSync(join(wortel, 'data', 'afgeleid.json'), JSON.stringify({ teller: process.hrtime.bigint().toString() }) + '\\n');
`);
    const klok = {
      script: 'klok.mjs', opdracht: 'node klok.mjs', ronde: 1,
      omdat: ['data/bron.json'], schrijft: ['data/afgeleid.json'], overige_uitvoer: [],
    };
    const u = voerHerbouwUit([klok], { wortel: map, uitvoeren: true, beoordeel: altijdGoed });
    assert.equal(u.stappen[0].stand, STAPSTAND.MISLUKT);
    assert.match(u.stappen[0].waarom, /niet stabiel onder herhaling/);

    /* ZONDER de proef komt dezelfde stap wél door — zo is te zien dat de proef
       het verschil maakt en niet de stap. */
    const zonder = voerHerbouwUit([klok], {
      wortel: map, uitvoeren: true, beoordeel: altijdGoed, stabiliteitsproef: false,
    });
    assert.equal(zonder.stappen[0].stand, STAPSTAND.VERVERST);
    assert.equal(zonder.stabiliteitsproef, false);
  });
});

describe('de grens op de ECHTE ketenscripts', () => {
  test('er is ten minste één stap in een echte keten die mag draaien', () => {
    /* ZONDER DEZE EIS IS DIT EEN UITVOERENDE LAAG DIE NIETS UITVOERT. Een
       eerdere versie weigerde elk script dat zijn eigen uitvoer leest, en liet
       daarmee nul stappen over — groen op elke andere eis. Er staat met opzet
       geen scriptnaam en geen aantal in deze toets. */
    const mogen = [];
    for (const bron of bronsleutels()) {
      const plan = invalidatieplan(bron, { graaf: GRAAF });
      for (const stap of plan.stappen.filter((s) => (s.ronde ?? 0) > 0)) {
        if (uitvoerbaarheid(stap.script).uitvoerbaar) mogen.push(stap.script);
      }
    }
    assert.ok(mogen.length > 0,
      'geen enkele herbouwstap mag draaien; dan is de cache-invalidatie nog steeds tekst');
  });

  test('een stap met een tijdens de run berekend schrijfdoel wordt geweigerd', () => {
    /* DE EIGENSCHAP EN NIET DE VINDPLAATS: welk script dat is, mag veranderen.
       Er moet er één zijn, want dat is wat de grens beschermt — zo'n script
       schrijft pagina's in de webwortel en dat is publiceren. */
    const onbegrensd = [];
    for (const bron of bronsleutels()) {
      for (const stap of invalidatieplan(bron, { graaf: GRAAF }).stappen) {
        if (schrijfplekken(stap.script).onbepaald > 0) onbegrensd.push(stap.script);
      }
    }
    assert.ok(onbegrensd.length > 0, 'de keten hoort een onbegrensde stap te hebben om te weigeren');
    for (const script of new Set(onbegrensd)) {
      const b = uitvoerbaarheid(script);
      assert.equal(b.uitvoerbaar, false, `${script} heeft een onbepaald schrijfdoel en hoort geweigerd`);
      assert.match(b.waarom, /pas tijdens de run/);
    }
  });

  test('een doel buiten de toegestane wortels wordt geweigerd, met het pad erbij', () => {
    const buiten = (script) => schrijfplekken(script).doelen
      .some((p) => !TOEGESTANE_WORTELS.some((w) => p.startsWith(w)));
    const kandidaten = [...new Set(bronsleutels()
      .flatMap((b) => invalidatieplan(b, { graaf: GRAAF }).stappen.map((s) => s.script)))]
      .filter((s) => buiten(s) && schrijfplekken(s).onbepaald === 0);
    for (const script of kandidaten) {
      const b = uitvoerbaarheid(script);
      assert.equal(b.uitvoerbaar, false);
      assert.match(b.waarom, /toegestane wortels/);
    }
  });

  test('een bibliotheek is geen stap en wordt met die reden geweigerd', () => {
    const b = uitvoerbaarheid('scripts/rapport/engine.mjs');
    assert.equal(b.uitvoerbaar, false);
    assert.match(b.waarom, /bibliotheek/);
  });

  test('de scheduler draait de keten en journaliseert haar; de standaard raakt de boom niet aan', async () => {
    /* DE KOPPELING, EN DRIE DINGEN TEGELIJK:
         1. de cyclus levert `afhankelijken.herbouw` en niet alleen `stappen`;
         2. een geweigerde stap komt in het JOURNAAL met zijn reden;
         3. de STANDAARD voert niets uit — geen enkele HERBOUW_UITGEVOERD —
            want een herbouwstap schrijft in de repositoriewortel en elke
            toets hier draait juist in een wegwerpwerkmap.
       Welke bron hier wordt gebruikt doet niet ter zake, zolang haar plan
       stappen heeft; staat dat niet vast, dan zou deze toets groen zijn op een
       lege keten. */
    const werkmap = mkdtempSync(join(tmpdir(), 'sync-herbouw-'));
    await grondleg({ werkmap });
    const reg = taakregister();
    const metStappen = Object.keys(reg).find(
      (k) => invalidatieplan(reg[k].bron, { graaf: GRAAF }).stappen.some((s) => (s.ronde ?? 0) > 0)
    );
    assert.ok(metStappen, 'geen enkele taak heeft een herbouwstap; dan meet deze toets niets');
    /* EN DE BRON MOET WERKELIJK VERANDEREN. `plan.stappen` is leeg bij een
       gelijke inhoudshash, en na `grondleg()` is elke bron ONGEWIJZIGD — een
       cyclus zonder mutatie meet hier dus niets. De mutatie gaat in de
       ENTITEITEN van de taak, want een veld daarbuiten komt eruit als
       technisch irrelevant. */
    const def = reg[metStappen];
    const gemuteerd = {
      [metStappen]: {
        ...def,
        ophaalwijze: OPHAALSOORT.SYNTHETISCH,
        ophalen: synthetisch(def.dataset, (basis) => {
          const houder = basis[def.entiteiten.pad];
          const sleutel = Object.keys(houder)[0];
          houder[sleutel] = {
            ...houder[sleutel],
            _proefveld: 'synthetische wijziging van invalidatie.test.mjs',
          };
          return basis;
        }),
      },
    };
    const r = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: `hb${process.pid}`,
      register: gemuteerd, afgeleideLagen: false,
    });
    const uitkomst = r.uitkomsten[0];
    assert.ok(uitkomst?.afhankelijken?.herbouw, 'de uitkomst draagt geen `herbouw`');
    assert.equal(uitkomst.afhankelijken.herbouw.uitvoeren, false);
    const j = journaal(opslag({ werkmap })).regels;
    assert.equal(j.filter((rg) => rg.soort === REGEL.HERBOUW_UITGEVOERD).length, 0,
      'de standaard hoort niets uit te voeren; anders herschrijft elke acceptatierun de '
      + 'afgeleide datasets van deze werkboom');
    const geweigerd = j.filter((rg) => rg.soort === REGEL.HERBOUW_GEWEIGERD);
    assert.ok(geweigerd.length > 0, 'een geweigerde stap hoort in het journaal te staan');
    for (const rg of geweigerd) assert.ok(rg.waarom && rg.waarom.length > 20);
  });

  test('de productie-ingang van de CLI geeft de vlag werkelijk mee', () => {
    /* Zonder deze regel staat de uitvoering in de code en draait zij nergens.
       Dezelfde meting als bij `eerbiedigFrequentie` in frequentie.test.mjs. */
    const cli = zonderCommentaar(readFileSync(join(HIER, '..', 'scheduler', 'cli.mjs'), 'utf8'));
    assert.match(cli, /herbouwUitvoeren/,
      'cli.mjs noemt herbouwUitvoeren niet; dan voert de productiecyclus de keten nooit uit');
  });

  test('leespaden en schrijfplekken lezen de CODE en niet het commentaar', () => {
    /* `uitvoerbaarheid()` rust op deze twee lezingen. Een lezing die haar eigen
       toelichting meerekent, keurt een script goed om een zin erboven. */
    const sp = schrijfplekken('scripts/seo/bouw-routes.mjs');
    assert.ok(sp.plekken.length > 0);
    assert.ok(leespaden('scripts/seo/bouw-routes.mjs').includes('data/seo/routes.json'),
      'bouw-routes.mjs leest zijn eigen uitvoer om de generatiedatum te bewaren');
    const code = zonderCommentaar(readFileSync(join(HIER, '..', 'invalidatie.mjs'), 'utf8'));
    assert.match(code, /spawnSync/, 'de uitvoerende kant hoort in de CODE te staan');
  });
});
