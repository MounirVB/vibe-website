/* ============================================================================
   TOETS — WAT IS HERGEBRUIKT EN WAT IS NIEUW
   ----------------------------------------------------------------------------
   §38: "ontwikkel geen tweede scheduler wanneer de bestaande infrastructuur
   geschikt is." Dat is een bewering over code, en een bewering over code hoort
   gemeten te worden. Dit bestand doet dat op drie manieren:

     1. IDENTITEIT. De klasse die het werk doet, IS de klasse uit
        `api/rapport/wachtrij.js` — niet een kopie met dezelfde naam.
     2. AFWEZIGHEID. In `scripts/sync/scheduler/` staat geen tweede wachtrij,
        geen tweede inhoudshash en geen tweede herbouwketen.
     3. GELIJKHEID VAN UITKOMST. Wat de scheduler als afhankelijke entiteiten
        meldt, is letterlijk wat `invalidatie.mjs` zegt.

   En de ontbrekende eigenschappen worden óók gemeten, want "de bestaande rij
   kan het niet" is net zo goed een bewering: de vier gaten worden uit de
   bestaande code zelf gelezen.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { Wachtrij as WachtrijUitApi, GRENZEN as API_GRENZEN } from '../../../../api/rapport/wachtrij.js';
import { inhoudshash } from '../../../rapport/actualisatie.mjs';
import { BRONREGISTER } from '../../../rapport/integratiebeheer.mjs';
import { lokaleBronnen } from '../../../rapport/engine.mjs';
import { herbouwketen, invalidatieplan } from '../../invalidatie.mjs';
import { GRENZEN, LADDER } from '../scheduler.mjs';
import {
  taakregister, haalBestuurlijkeGebieden, uitBestand, foutsoortVan,
  valideerGemeenteregister, valideerNetbeheerderregister,
  GEMEENTEREGISTER, NETBEHEERDERREGISTER, OPHAALSOORT,
} from '../taken.mjs';
import { lokaleSleutelVoorDataset } from '../profielen.mjs';
import { proefmutatie, kapotteMutatie, halveDataset, mutatieregister } from '../proefopstelling.mjs';
import { ruwehash } from '../detectie.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const SCHEDULER = join(HIER, '..');
const WORTEL = join(SCHEDULER, '..', '..', '..');

const bestanden = () => readdirSync(SCHEDULER).filter((n) => n.endsWith('.mjs'));
const code = (n) => readFileSync(join(SCHEDULER, n), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('de uitvoerder is de BESTAANDE wachtrij', () => {
  test('scheduler.mjs importeert hem uit api/rapport/wachtrij.js', () => {
    assert.match(
      readFileSync(join(SCHEDULER, 'scheduler.mjs'), 'utf8'),
      /import \{ Wachtrij \} from '\.\.\/\.\.\/\.\.\/api\/rapport\/wachtrij\.js'/,
    );
  });

  test('er staat geen tweede wachtrijklasse in deze map', () => {
    for (const n of bestanden()) {
      assert.doesNotMatch(code(n), /class\s+\w*Wachtrij/, `${n} definieert een eigen wachtrijklasse`);
      assert.doesNotMatch(code(n), /#pomp|queueMicrotask/, `${n} bouwt een eigen pomp`);
    }
  });

  test('de bestaande wachtrij draagt werkelijk de vijf eigenschappen die wij hergebruiken', async () => {
    const r = new WachtrijUitApi(async () => 'ok', { gelijktijdig: 1, rijlengte: 1, pogingen: 1 });
    assert.equal(typeof r.bied, 'function');
    assert.equal(typeof r.toestand, 'function');
    assert.ok('gelijktijdig' in API_GRENZEN && 'rijlengte' in API_GRENZEN
      && 'pogingen' in API_GRENZEN && 'tijdslimietMs' in API_GRENZEN,
    'gelijktijdigheid, rijlengte, pogingen en tijdslimiet komen allevier uit de bestaande grenzen');
    assert.equal(r.bied({ a: 1 }).ok, true);
    const vol = r.bied({ a: 2 });
    assert.equal(vol.ok, false, 'rijlengte 1 moet de tweede aanbieding afwijzen');
    assert.equal(vol.reden, 'wachtrij vol');
    assert.ok(Array.isArray(r.uitzonderingen), 'de dead-letter-lijst bestaat daar al');
  });

  test('de grenzen van de scheduler hebben DEZELFDE VORM maar EIGEN variabelen', () => {
    assert.deepEqual(Object.keys(GRENZEN).sort(), Object.keys(API_GRENZEN).sort());
    const tekst = readFileSync(join(SCHEDULER, 'scheduler.mjs'), 'utf8');
    for (const v of ['SYNC_GELIJKTIJDIG', 'SYNC_RIJLENGTE', 'SYNC_POGINGEN', 'SYNC_TIJDSLIMIET_MS']) {
      assert.match(tekst, new RegExp(v), `${v} ontbreekt`);
    }
    assert.doesNotMatch(tekst, /RAPPORT_GELIJKTIJDIG/,
      'het opschroeven van de rapportagegrens mag de synchronisatie niet meenemen');
  });
});

describe('de vier ontbrekende eigenschappen zijn GEMETEN, niet aangenomen', () => {
  const wachtrijtekst = readFileSync(join(WORTEL, 'api', 'rapport', 'wachtrij.js'), 'utf8');

  /* ==========================================================================
     DEZE TOETS IS OP 5 DECEMBER 2026 OMGEDRAAID, en dat hoort erbij te staan.
     --------------------------------------------------------------------------
     Hij luidde `assert.match(wachtrijtekst, /GEEN PERSISTENTE RIJ/)`: hij legde
     de ONTBREKENDE persistentie van de rapportagewachtrij vast als gemeten
     gedrag. Toen die reparatie landde — `api/rapport/wachtrijstaat.js`, §60 post
     8 — hield deze regel haar tegen. Dat is de vorm die in deze repository deze
     week vijf keer is voorgekomen, en de les is niet "schrijf geen toets" maar
     "draai hem om zodra de reparatie er is".

     WAT HIJ NU MEET IS HET VERSCHIL DAT ER NOG WEL IS, en dat is de hele grond
     waarop deze scheduler een eigen opslaglaag heeft: de rij bewaart een
     TOESTAND — rapport-id's, diepte, grenzen — en geen TAKEN. Wie met de taak
     en zijn gegevens een herstart wil overleven, heeft meer nodig dan deze rij,
     en dat is precies wat `opslag.mjs` hiernaast doet.
     ======================================================================== */
  test('1 · de rij bewaart een TOESTAND en geen TAKEN', async () => {
    assert.match(wachtrijtekst, /volhard/,
      'de rij kent geen volhard-haak; dan is er niets dat een toestand bewaart');
    assert.doesNotMatch(wachtrijtekst, /writeFileSync|readFileSync|appendFileSync/,
      'de rij raakt de schijf niet ZELF — het schrijven staat in wachtrijstaat.js');

    const { staatUitToestand } = await import('../../../../api/rapport/wachtrijstaat.js');
    const id = 'q'.repeat(22);
    const staat = staatUitToestand({
      wachtend: [id],
      inUitvoering: [],
      grenzen: { gelijktijdig: 2, rijlengte: 50 },
    });
    assert.deepEqual(staat.wachtend, [id], 'het rapport-id hoort in de toestand te staan');
    /* OP DE SLEUTELS EN NIET OP DE PLATTE TEKST. De eerste versie van deze
       regel deed `JSON.stringify(staat).includes('contact')` en werd rood op
       het `_wat`-veld, dat zelf zegt "geen contactgegevens". Een toets die zijn
       eigen beschrijving leest, meet niets — dezelfde val als hierboven. */
    assert.deepEqual(Object.keys(staat).sort(), [
      '_wat', 'diepte', 'geschreven', 'grenzen', 'in_behandeling', 'in_uitvoering', 'wachtend',
    ], 'de bewaarde toestand draagt andere velden dan rapport-id\'s, diepte en grenzen');
    for (const veld of ['aanvraag', 'contact', 'correlatie', 'poging']) {
      assert.equal(staat[veld], undefined,
        `'${veld}' staat in de bewaarde toestand; dan bewaart de rij een TAAK en niet een toestand`);
    }
  });

  test('2 · geen tempogrens — alleen een gelijktijdigheidsgrens', () => {
    assert.match(wachtrijtekst, /gelijktijdig/);
    assert.doesNotMatch(wachtrijtekst, /per_minuut|per minuut|rate|tempo/i);
  });

  test('3 · geen idempotency — bied() kent geen taak-id', () => {
    assert.doesNotMatch(wachtrijtekst, /taak_id|idempot/i);
  });

  test('4 · de backoff is vast en zonder spreiding', () => {
    assert.match(wachtrijtekst, /500 \* 2 \*\* \(taak\.poging - 1\)/,
      'de wachttijd staat daar hard in de code');
    assert.doesNotMatch(wachtrijtekst, /spreiding|jitter/i);
    /* En de ladder die wij ertegenaan zetten, is de CONFIGUREERBARE uit
       actualisatie.mjs — met spreiding en een plafond in uren. */
    assert.equal(LADDER.spreiding, 0.2);
    assert.equal(LADDER.max_ms, 6 * 60 * 60 * 1000);
  });
});

describe('geen tweede hash, geen tweede keten, geen tweede index', () => {
  test('alleen `detectie.mjs` bevat een eigen hash, en die heet anders', () => {
    for (const n of bestanden()) {
      if (n === 'detectie.mjs') continue;
      assert.doesNotMatch(code(n), /createHash\(['"]sha256['"]\)\.update\(JSON\.stringify/,
        `${n} bouwt een eigen inhoudshash`);
    }
    assert.notEqual(ruwehash({ a: 1 }), inhoudshash({ a: 1 }));
    assert.match(ruwehash({ a: 1 }), /^rh1-/, 'de tweede hash draagt een eigen voorvoegsel zodat niemand hem verwart');
  });

  test('de herbouwketen komt letterlijk uit invalidatie.mjs', () => {
    const keten = herbouwketen([GEMEENTEREGISTER]);
    const plan = invalidatieplan('bestuurlijke_gebieden');
    /* De scheduler meldt `plan.stappen`; die lijst is in `invalidatieplan()`
       samengesteld uit de producenten en `herbouwketen()`. Hier wordt bewezen
       dat de scheduler geen eigen volgorde verzint. */
    assert.ok(Array.isArray(keten.stappen));
    assert.deepEqual(plan.datasets, [GEMEENTEREGISTER]);
    assert.deepEqual(
      plan.stappen.map((s) => s.opdracht),
      ['node scripts/rapport/haal-bestuurlijke-gebieden.mjs'],
    );
    for (const n of bestanden()) {
      assert.doesNotMatch(code(n), /gelezen_door|geschreven_door/,
        `${n} loopt zelf door de graaf in plaats van invalidatie.mjs te gebruiken`);
    }
  });

  test('de omgekeerde index komt uit actualisatie.mjs', () => {
    const t = readFileSync(join(SCHEDULER, 'profielen.mjs'), 'utf8');
    assert.match(t, /nieuweIndex, voegRapportageToe, geraakteRapportages, actualiseer/);
    assert.doesNotMatch(code('profielen.mjs'), /perBron\s*=\s*new Map/,
      'profielen.mjs bouwt geen eigen omgekeerde index');
  });

  test('de versmalling per module is die van het REGISTER en niet van ons', () => {
    assert.deepEqual(Object.keys(BRONREGISTER.bestuurlijke_gebieden.modules), ['locatieprofiel']);
    /* Dat is precies waarom `proef-dak-c` wordt overgeslagen: hij declareert de
       bron maar niet de module die eraan hangt. Die regel staat in
       `geraakteRapportages()` en niet in deze map. */
    for (const n of bestanden()) {
      assert.doesNotMatch(code(n), /BRONREGISTER\[[^\]]+\]\.modules/,
        `${n} leest de moduletabel zelf uit in plaats van via geraakteRapportages()`);
    }
  });
});

describe('de naad naar de engine is gelezen, niet opgeschreven', () => {
  test('de lokale sleutel komt uit de padtabel van lokaleBronnen()', () => {
    assert.equal(lokaleSleutelVoorDataset(GEMEENTEREGISTER), 'bestuurlijk');
    assert.equal(lokaleSleutelVoorDataset(NETBEHEERDERREGISTER), 'netbeheerders');
    assert.equal(lokaleSleutelVoorDataset('data/bestaat/niet.json'), null);
    const bronnen = lokaleBronnen();
    assert.ok(Object.hasOwn(bronnen, 'bestuurlijk'), 'injecteren op een sleutel die de engine niet kent, zou stil niets doen');
    assert.ok(Object.hasOwn(bronnen, 'netbeheerders'));
  });
});

describe('het taakregister verzint geen endpoint', () => {
  test('de echte ophaler gebruikt de basis die BRONREGISTER vastlegt', () => {
    const t = readFileSync(join(SCHEDULER, 'taken.mjs'), 'utf8');
    const m = t.match(/basis = '([^']+)'/);
    assert.ok(m, 'de basis-URL hoort als constante in taken.mjs te staan');
    assert.ok(
      BRONREGISTER.bestuurlijke_gebieden.endpoint.startsWith(m[1]),
      `${m[1]} is geen voorvoegsel van het endpoint in BRONREGISTER (${BRONREGISTER.bestuurlijke_gebieden.endpoint})`,
    );
    /* En hij is gelijk aan de basis in het bestaande ophaalscript. */
    const bestaand = readFileSync(join(WORTEL, 'scripts', 'rapport', 'haal-bestuurlijke-gebieden.mjs'), 'utf8');
    assert.ok(bestaand.includes(m[1]), 'de scheduler gebruikt een andere basis dan het bestaande script');
  });

  test('de echte ophaler is alleen met --echt aangesloten', () => {
    assert.equal(taakregister().bestuurlijke_gebieden.ophaalwijze, OPHAALSOORT.BESTAND);
    assert.equal(taakregister({ echtOphalen: true }).bestuurlijke_gebieden.ophaalwijze, OPHAALSOORT.EXTERN);
    assert.equal(taakregister({ echtOphalen: true }).netbeheerder_register.ophaalwijze, OPHAALSOORT.BESTAND,
      'het netbeheerderregister is een eigen afgeleide en heeft geen externe ophaalweg');
  });

  test('de ophaler doet precies TWEE verzoeken, met een eigen User-Agent', async () => {
    const gezien = [];
    const nep = async (url, opties) => {
      gezien.push({ url, ua: opties.headers['User-Agent'] });
      if (/collections\?f=json/.test(url)) {
        return { ok: true, json: async () => ({ links: [{ rel: 'license', title: 'CC BY 4.0', href: 'https://x' }] }) };
      }
      return {
        ok: true,
        json: async () => ({
          features: Array.from({ length: 342 }, (_, i) => ({
            properties: { code: String(i + 1).padStart(4, '0'), naam: `G${i}`, ligt_in_provincie_naam: 'Gelderland' },
          })),
        }),
      };
    };
    const r = await haalBestuurlijkeGebieden()({ haal: nep });
    assert.equal(r.verzoeken, 2, 'een derde verzoek is een verzoek dat niemand heeft verantwoord');
    assert.equal(gezien.length, 2);
    assert.match(gezien[0].ua, /vibe-sync-scheduler/);
    assert.equal(r.soort, OPHAALSOORT.EXTERN);
    assert.equal(valideerGemeenteregister(r.waarde).ok, true);
  });

  test('zonder licentieverwijzing WEIGERT de ophaler, en permanent', async () => {
    const nep = async () => ({ ok: true, json: async () => ({ links: [] }) });
    await assert.rejects(
      () => haalBestuurlijkeGebieden()({ haal: nep }),
      /PERMANENT: geen licentieverwijzing/,
    );
    assert.equal(foutsoortVan(new Error('PERMANENT: geen licentieverwijzing')), 'PERMANENT');
  });

  test('de tempogrens wordt door de ophaler werkelijk aangeroepen', async () => {
    let genomen = 0;
    const tempo = { neem: async () => { genomen += 1; return 0; } };
    const nep = async (url) => (/collections\?f=json/.test(url)
      ? { ok: true, json: async () => ({ links: [{ rel: 'license', href: 'https://x' }] }) }
      : { ok: true, json: async () => ({ features: [] }) });
    await haalBestuurlijkeGebieden()({ haal: nep, tempo });
    assert.equal(genomen, 2, 'elk verzoek neemt een token; anders is de grens decoratie');
  });

  test('een HTTP-fout wordt een leesbare fout met de status erin', async () => {
    const nep = async () => ({ ok: false, status: 503 });
    await assert.rejects(() => haalBestuurlijkeGebieden()({ haal: nep }), /HTTP 503/);
    assert.equal(foutsoortVan(new Error('… gaf HTTP 503')), 'TIJDELIJK');
    assert.equal(foutsoortVan(new Error('… gaf HTTP 403')), 'PERMANENT');
  });
});

describe('de validatie op de ECHTE gecommitte bestanden', () => {
  test('het gemeenteregister op schijf doorstaat zijn eigen validatie', () => {
    const v = valideerGemeenteregister(JSON.parse(readFileSync(join(WORTEL, GEMEENTEREGISTER), 'utf8')));
    assert.deepEqual(v.fouten, []);
    assert.equal(v.gemeten.gemeenten, 342);
    assert.equal(v.gemeten.provincies, 12);
    assert.equal(v.gemeten.licentie, 'https://creativecommons.org/licenses/by/4.0/deed.nl');
  });

  test('het netbeheerderregister op schijf doorstaat zijn eigen validatie', () => {
    const v = valideerNetbeheerderregister(JSON.parse(readFileSync(join(WORTEL, NETBEHEERDERREGISTER), 'utf8')));
    assert.deepEqual(v.fouten, []);
    assert.equal(v.gemeten.gemeenten, 342);
    assert.equal(v.gemeten.netbeheerders, 6);
  });

  test('de synthetische mutatie blijft geldig; de kapotte en de halve niet', async () => {
    const basis = () => JSON.parse(readFileSync(join(WORTEL, GEMEENTEREGISTER), 'utf8'));
    assert.deepEqual(valideerGemeenteregister(proefmutatie(basis())).fouten, [],
      'de proefmutatie moet door de validatie komen, anders meet de cyclus de validatie en niet de detectie');
    assert.match(valideerGemeenteregister(kapotteMutatie(basis())).fouten.join(' '), /zonder naam of provincie/);
    const halve = valideerGemeenteregister(halveDataset(basis())).fouten.join(' ');
    assert.match(halve, /aantal_gemeenten/);
  });

  test('een register zonder per_gemeente wordt afgekeurd zonder te knallen', () => {
    assert.equal(valideerGemeenteregister({}).ok, false);
    assert.equal(valideerGemeenteregister(null).ok, false);
    assert.equal(valideerNetbeheerderregister({}).ok, false);
  });

  test('uitBestand doet nul verzoeken en noemt zijn herkomst', async () => {
    const r = await uitBestand(GEMEENTEREGISTER)();
    assert.equal(r.verzoeken, 0);
    assert.equal(r.soort, OPHAALSOORT.BESTAND);
    assert.equal(r.herkomst, GEMEENTEREGISTER);
  });

  test('mutatieregister laat de andere bron ongemoeid', () => {
    const reg = mutatieregister(proefmutatie);
    assert.equal(reg.bestuurlijke_gebieden.ophaalwijze, OPHAALSOORT.SYNTHETISCH);
    assert.equal(reg.netbeheerder_register.ophaalwijze, OPHAALSOORT.BESTAND);
    assert.deepEqual(reg.bestuurlijke_gebieden.entiteiten, { pad: 'per_gemeente' });
  });
});

describe('de toetsen van deze laag lopen mee in de centrale suite', () => {
  test('scripts/toets.mjs ontdekt alle vier de toetsbestanden', () => {
    const r = spawnSync(process.execPath, [join(WORTEL, 'scripts', 'toets.mjs'), '--lijst'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    for (const n of ['cyclus', 'detectie', 'hergebruik', 'opslag', 'tempo']) {
      assert.ok(
        r.stdout.includes(`scripts/sync/scheduler/test/${n}.test.mjs`),
        `${n}.test.mjs loopt niet mee in de centrale suite — dan is hij geen poort`,
      );
    }
  });
});
