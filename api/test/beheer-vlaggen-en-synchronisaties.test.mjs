/* ============================================================================
   TOETS — DE TWEE ONDERDELEN DIE OP HET DASHBOARD ONTBRAKEN
   ----------------------------------------------------------------------------
   TWEE GEMETEN GATEN, en beide zijn hier dichtgemaakt én gemeten.

   G-4f531efe · DE SYNCHRONISATIELAAG WERD DOOR NIEMAND GELEZEN.
   `scripts/sync/scheduler/lagen.mjs` berekent per cyclus de volledige
   operationele staat en schrijft hem naar `dashboardstaat.json`. De kop van
   dat bestand zei het zelf op regel 440: "DIT BESTAND IS GEEN API-ROUTE, en
   dat is het overgebleven gat." Het gatenregister hield het vast als
   "geen route en geen scherm leest dat bestand".

   PROD-02 · NEGEN VAN DE TWAALF ONDERDELEN VAN §57 HADDEN GEEN VLAG, en de
   drie die er waren stonden alleen in de omgeving van een proces. Een
   schakelaar die nergens te lezen is, is bij een storing niet te lezen.

   DE KOPPELING WORDT GEMETEN EN NIET DE OMGEVING. Dit is de regel die deze
   week het vaakst is overtreden. `.sync/` staat in .gitignore, dus een verse
   werkboom heeft geen werkmap en een toets die er een verwacht, meet alleen
   zijn eigen machine. Daarom meet dit bestand BEIDE kanten:

     ZONDER momentopname  →  `gemeten: false` met het pad en een reden
     MET   momentopname   →  de cijfers van die cyclus, en geen enkele
                             herberekening

   De momentopname wordt in een wegwerpmap gezet met de vorm die de scheduler
   zelf wegschrijft, en `SYNC_WERKMAP` wijst de route daarheen. Er wordt geen
   cyclus gedraaid: dat zou netwerk vragen en een stopwatch opleveren, en wat
   hier wordt gemeten is het MECHANISME.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

const HIER = dirname(fileURLToPath(import.meta.url));
const SLEUTEL = randomBytes(36).toString('base64url');
const OPSLAGMAP = mkdtempSync(join(tmpdir(), 'vibe-vlagroute-opslag-'));
const SYNCMAP = mkdtempSync(join(tmpdir(), 'vibe-vlagroute-sync-'));
const LEGEMAP = mkdtempSync(join(tmpdir(), 'vibe-vlagroute-leeg-'));
process.env.RAPPORT_OPSLAG = OPSLAGMAP;

const express = (await import('express')).default;
const { maakBeheerRoutes } = await import('../rapport/beheer.js');
const { VLAGGEN } = await import('../../scripts/vlaggen.mjs');
const { zonderCommentaar } = await import('../../scripts/qa/statisch.mjs');

const SCHERMPAD = join(HIER, '..', '..', 'beheer', 'beheer.js');
const HTMLPAD = join(HIER, '..', '..', 'beheer', 'index.html');
const schermcode = () => zonderCommentaar(readFileSync(SCHERMPAD, 'utf8'));
const schermhtml = () => readFileSync(HTMLPAD, 'utf8');

/* ============================================================================
   DE MOMENTOPNAME — IN DE VORM DIE `werkDashboardstatussenBij()` WEGSCHRIJFT
   ----------------------------------------------------------------------------
   DEZE VORM IS OVERGENOMEN EN NIET VERZONNEN. Elk veld hieronder staat in
   scripts/sync/scheduler/lagen.mjs:465-540, en de waarden zijn die van een
   echte droge cyclus in deze werkboom op 5 december 2026 — oordeel PASS,
   twee taken, nul verzoeken naar buiten, nul dode letters, en 342 van 342
   gemeenten met een gebiedsprofiel.
   ========================================================================== */
const MOMENTOPNAME = {
  hash: 'dash1-proefhash',
  bevestigd: '2026-12-05T08:30:36.413Z',
  laag: 'dashboard',
  bronnen: { totaal: 25, per_status: { NOOIT: 20, OK: 5 }, aandacht: [{ bron: 'ibis', status: 'NOOIT', gevolg: 'MODULE_LEEG', waarom: null }] },
  synchronisatie: {
    laatste_cyclus: {
      cyclus: 'c-proef-1', oordeel: 'PASS', duur_ms: 2234,
      aangeboden: 2, mislukt: 0, verzoeken_naar_buiten: 0,
      profielen_herberekend: 342, overgeslagen_opgegeven: 0, overgeslagen_wachtend: 0,
    },
    volgende_synchronisatie: {
      per_bron: { cbs: { grond: 'FREQUENTIE', moment: '2027-01-01T00:00:00.000Z', waarom: 'BELEID' } },
      eerstvolgende: { bron: 'cbs', moment: '2027-01-01T00:00:00.000Z', grond: 'FREQUENTIE' },
      eerstvolgende_waarom: null,
      met_moment: 5,
      zonder_moment: { NOOIT_GESYNCHRONISEERD: 6, GEEN_KLOK: 1, OPGEGEVEN: 0, NIET_VAN_TOEPASSING: 13 },
      ladder_gelezen: true,
    },
    taken_per_status: { GEREED: 2 },
    onderbroken: 0,
    dode_letters: [],
  },
  geografie: { gemeenten_in_register: 342, profielen: 342, dekkingsgraad: 1, zonder_profiel: 0, weesprofielen: 0, naamafwijkingen: 8 },
  seo_kandidaten: { kandidaten: 84, per_advies: {}, indexeerbaar: 0, gepubliceerd: false },
  authority_producten: { producten: 5, bestanden: 483, poort: 'GROEN', peildatum: '2026-12-05' },
  rapportageprofielen: { aangemeld: 0, berekend: 0, uitgegeven: 0 },
};

let server; let basis;

const metSleutel = { authorization: `Bearer ${SLEUTEL}`, 'content-type': 'application/json' };
async function vraag(pad, opties = {}) {
  const r = await fetch(basis + pad, opties);
  let json = null;
  try { json = await r.json(); } catch { /* geen json */ }
  return { status: r.status, json };
}

before(async () => {
  writeFileSync(join(SYNCMAP, 'dashboardstaat.json'), `${JSON.stringify(MOMENTOPNAME, null, 2)}\n`);
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use('/api/intern/beheer', maakBeheerRoutes({ sleutel: SLEUTEL }));
  await new Promise((klaar) => {
    server = app.listen(0, '127.0.0.1', () => {
      basis = `http://127.0.0.1:${server.address().port}`;
      klaar();
    });
  });
});

after(async () => {
  await new Promise((klaar) => server.close(klaar));
  for (const m of [OPSLAGMAP, SYNCMAP, LEGEMAP]) rmSync(m, { recursive: true, force: true });
});

describe('A · de vlaggenroute hangt achter dezelfde grendel als de rest', () => {
  test('A1 · zonder sleutel geen stand, en met een verkeerde sleutel ook niet', async () => {
    const zonder = await vraag('/api/intern/beheer/vlaggen');
    assert.equal(zonder.status, 401);
    const verkeerd = await vraag('/api/intern/beheer/vlaggen', {
      headers: { authorization: 'Bearer dit-is-een-onjuiste-sleutel-van-ruim-24' },
    });
    assert.equal(verkeerd.status, 401);
    /* HET ANTWOORD VERRAADT DE GELDIGE SLEUTEL NIET. */
    assert.ok(!JSON.stringify(verkeerd.json).includes(SLEUTEL));
  });

  test('A2 · de synchronisatieroute hangt achter dezelfde grendel', async () => {
    assert.equal((await vraag('/api/intern/beheer/synchronisaties')).status, 401);
  });
});

describe('B · de vlaggenroute levert de twaalf onderdelen van §57', () => {
  let a;
  before(async () => {
    a = (await vraag('/api/intern/beheer/vlaggen', { headers: metSleutel }));
    assert.equal(a.status, 200);
  });

  test('B1 · twaalf vlaggen, en de telling sluit', () => {
    assert.equal(a.json.aantal, 12);
    assert.equal(a.json.vlaggen.length, 12);
    assert.equal(a.json.aan + a.json.uit, 12);
  });

  test('B2 · elke vlag draagt zijn onderdeel, variabele, herkomst en uit-gevolg', () => {
    for (const v of a.json.vlaggen) {
      assert.ok(v.onderdeel, `'${v.sleutel}' noemt geen onderdeel uit §57`);
      assert.match(v.omgeving, /^VLAG_[A-Z0-9_]+$/);
      assert.ok(['omgeving', 'standaard', 'standaard_na_afwijzing'].includes(v.bron),
        `'${v.sleutel}' draagt herkomst ${JSON.stringify(v.bron)}`);
      assert.equal(typeof v.aan, 'boolean');
      assert.equal(typeof v.publiek, 'boolean');
      assert.ok(String(v.wat_uit_doet || '').length > 20,
        `'${v.sleutel}' zegt niet wat UIT meetbaar verandert`);
    }
  });

  test('B3 · de onderdelen zijn dezelfde twaalf als in het register', () => {
    assert.deepEqual(a.json.vlaggen.map((v) => v.sleutel), VLAGGEN.map((v) => v.sleutel));
  });

  test('B4 · de drie afgeleide lijsten bestaan en zijn geen kopie van elkaar', () => {
    for (const k of ['afwijkend', 'publiek_en_aan', 'onleesbaar']) {
      assert.ok(Array.isArray(a.json[k]), `${k} hoort een lijst te zijn`);
    }
    /* IN EEN VERSE OPSTELLING STAAT GEEN PUBLIEKE VLAG AAN. Dat is de
       acceptatie van PROD-02, en zij hoort ook via de route te gelden en niet
       alleen in de module. */
    assert.deepEqual(a.json.publiek_en_aan, []);
  });

  test('B5 · het antwoord draagt geen enkele sleutelwaarde', () => {
    const tekst = JSON.stringify(a.json);
    assert.ok(!tekst.includes(SLEUTEL), 'de vlaggenroute draagt de beheersleutel mee');
    /* GEEN WAARDE VAN EEN ANDERE VARIABELE. De route noemt NAMEN van
       variabelen; dat is iets anders dan hun inhoud. */
    assert.ok(!tekst.includes(OPSLAGMAP), 'de vlaggenroute draagt het opslagpad mee');
  });
});

describe('C · de synchronisatieroute meet de KOPPELING en niet de omgeving', () => {
  test('C1 · ZONDER momentopname: gemeten false, met het pad en een reden', async () => {
    const oud = process.env.SYNC_WERKMAP;
    process.env.SYNC_WERKMAP = LEGEMAP;
    try {
      const a = await vraag('/api/intern/beheer/synchronisaties', { headers: metSleutel });
      assert.equal(a.status, 200, 'een ontbrekende werkmap is geen serverfout');
      assert.equal(a.json.gemeten, false);
      assert.equal(a.json.staat, null);
      assert.ok(a.json.waarom.includes('dashboardstaat.json'),
        'de reden hoort het pad te noemen dat is gezocht');
      assert.match(a.json.waarom, /grondleg/,
        'de reden hoort te zeggen wat een beheerder moet doen');
      /* NUL IS GEEN ANTWOORD. `aantal: 0` en 'er is geen werkmap' zijn twee
         verschillende mededelingen; alleen de tweede vraagt een handeling. */
      assert.equal(a.json.staat, null);
    } finally {
      if (oud === undefined) delete process.env.SYNC_WERKMAP; else process.env.SYNC_WERKMAP = oud;
    }
  });

  test('C2 · MET momentopname: de cijfers van die cyclus, ongewijzigd doorgegeven', async () => {
    const oud = process.env.SYNC_WERKMAP;
    process.env.SYNC_WERKMAP = SYNCMAP;
    try {
      const a = await vraag('/api/intern/beheer/synchronisaties', { headers: metSleutel });
      assert.equal(a.status, 200);
      assert.equal(a.json.gemeten, true);
      assert.equal(a.json.waarom, null);

      const s = a.json.staat;
      /* ER WORDT NIETS HERBEREKEND. Elk getal hieronder is letterlijk dat uit
         de momentopname; een eigen telling zou van de stand NA de cyclus
         uitgaan en dus een ANDER moment meten. */
      assert.equal(s.bevestigd, MOMENTOPNAME.bevestigd);
      assert.equal(s.hash, MOMENTOPNAME.hash);
      assert.equal(s.laatste_cyclus.oordeel, 'PASS');
      assert.equal(s.laatste_cyclus.duur_ms, 2234);
      assert.equal(s.laatste_cyclus.aangeboden, 2);
      assert.equal(s.laatste_cyclus.verzoeken_naar_buiten, 0);
      assert.equal(s.onderbroken, 0);
      assert.deepEqual(s.dode_letters, []);

      /* §42 'VOLGENDE GEPLANDE SYNCHRONISATIE' — de grootheid die nergens
         bestond. Zij staat in `eerstvolgende` en niet in `moment`; dat laatste
         veld bestaat alleen PER BRON, en het scherm las het eerst verkeerd. */
      assert.equal(s.volgende_synchronisatie.eerstvolgende.bron, 'cbs');
      assert.equal(s.volgende_synchronisatie.eerstvolgende.moment, '2027-01-01T00:00:00.000Z');
      assert.equal(s.volgende_synchronisatie.ladder_gelezen, true);

      /* DE DRIE AFGELEIDE LAGEN REIZEN MEE — §42 'Gegevensdekking' en
         'SEO-publicatiepoorten' komen hiervandaan. */
      assert.equal(s.geografie.gemeenten_in_register, 342);
      assert.equal(s.seo_kandidaten.kandidaten, 84);
      assert.equal(s.authority_producten.poort, 'GROEN');
    } finally {
      if (oud === undefined) delete process.env.SYNC_WERKMAP; else process.env.SYNC_WERKMAP = oud;
    }
  });

  test('C3 · een onleesbare momentopname is `gemeten: false` en geen 500', async () => {
    const stuk = mkdtempSync(join(tmpdir(), 'vibe-vlagroute-stuk-'));
    writeFileSync(join(stuk, 'dashboardstaat.json'), '{dit is geen json');
    const oud = process.env.SYNC_WERKMAP;
    process.env.SYNC_WERKMAP = stuk;
    try {
      const a = await vraag('/api/intern/beheer/synchronisaties', { headers: metSleutel });
      assert.equal(a.status, 200);
      assert.equal(a.json.gemeten, false);
      assert.match(a.json.waarom, /niet te lezen/);
    } finally {
      if (oud === undefined) delete process.env.SYNC_WERKMAP; else process.env.SYNC_WERKMAP = oud;
      rmSync(stuk, { recursive: true, force: true });
    }
  });

  test('C4 · de vlagstand staat in BEIDE antwoorden, want zij verklaart de eerste', async () => {
    /* GEMETEN IN EEN ECHTE BROWSER: zonder dit veld begon de sectie met
       'niet gemeten' en stond nergens dat de automatische synchronisatie
       standaard uit staat — terwijl dat tweede het eerste verklaart. */
    const oud = process.env.SYNC_WERKMAP;
    for (const [map, verwacht] of [[LEGEMAP, false], [SYNCMAP, true]]) {
      process.env.SYNC_WERKMAP = map;
      const a = await vraag('/api/intern/beheer/synchronisaties', { headers: metSleutel });
      assert.equal(a.json.gemeten, verwacht);
      assert.equal(a.json.vlag.sleutel, 'automatische_synchronisatie');
      assert.equal(typeof a.json.vlag.aan, 'boolean');
      assert.equal(a.json.vlag.omgeving, 'VLAG_AUTOMATISCHE_SYNCHRONISATIE');
    }
    if (oud === undefined) delete process.env.SYNC_WERKMAP; else process.env.SYNC_WERKMAP = oud;
  });
});

describe('D · het SCHERM haalt beide ladingen op en tekent ze', () => {
  /* ==========================================================================
     DIT IS HET VERSCHIL TUSSEN BEREIKBAAR EN BRUIKBAAR, en de reden dat deze
     blok bestaat. Een route die 200 geeft terwijl geen scherm hem ooit
     opvraagt, is een laag met nul afnemers — scripts/qa/statisch.mjs meet dat
     patroon apart omdat het in deze repository drie keer is voorgekomen.

     COMMENTAARVRIJ GEMETEN. Een routenaam in een opmerking is geen koppeling.
     ======================================================================== */
  test('D1 · beheer.js vraagt /vlaggen en /synchronisaties werkelijk op', () => {
    const bron = schermcode();
    assert.match(bron, /haal\('\/vlaggen'\)/, 'het scherm vraagt /vlaggen niet op');
    assert.match(bron, /haal\('\/synchronisaties'\)/, 'het scherm vraagt /synchronisaties niet op');
  });

  test('D2 · er is een renderfunctie per lading, en zij wordt aangeroepen', () => {
    const bron = schermcode();
    for (const naam of ['tekenVlaggen', 'tekenSynchronisaties']) {
      assert.ok(new RegExp(`function ${naam}\\b`).test(bron), `${naam} bestaat niet`);
      assert.ok(new RegExp(`${naam}\\(`).test(bron.replace(new RegExp(`function ${naam}\\(`), '')),
        `${naam} wordt nergens aangeroepen`);
    }
  });

  test('D3 · de HTML draagt een vak voor elk van de twee', () => {
    const html = schermhtml();
    for (const id of ['vlaggen', 'synchronisaties']) {
      assert.ok(html.includes(`id="${id}"`), `het scherm heeft geen vak #${id}`);
      assert.ok(html.includes(`id="${id}-telling"`), `het scherm heeft geen telling bij #${id}`);
    }
  });

  test('D4 · het scherm leest de velden die de route WERKELIJK teruggeeft', () => {
    const bron = schermcode();
    /* VELDNAMEN UIT HET ECHTE ANTWOORD en niet uit een aanname. Dit is de
       meting die een veldnaam-typefout vindt: `vol.moment` bestond niet en gaf
       stil `undefined`, wat op het scherm als '—' las. */
    for (const veld of ['publiek_en_aan', 'onleesbaar', 'afwijkend', 'wat_uit_doet']) {
      assert.ok(bron.includes(veld), `het scherm leest '${veld}' niet uit /vlaggen`);
    }
    for (const veld of ['laatste_cyclus', 'dode_letters', 'onderbroken', 'eerstvolgende', 'ladder_gelezen']) {
      assert.ok(bron.includes(veld), `het scherm leest '${veld}' niet uit /synchronisaties`);
    }
  });

  test('D5 · het scherm plaatst niets via innerHTML', () => {
    /* DEZELFDE REGEL ALS DE REST VAN DIT SCHERM. Een beheerscherm dat
       servergegevens via innerHTML plaatst, is een scherm waar een reden uit
       een bron een scripttag kan worden. */
    const bron = schermcode();
    assert.ok(!/innerHTML/.test(bron), 'het scherm gebruikt innerHTML');
  });
});
