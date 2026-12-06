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
const { maakBeheerRoutes, sleutelgrendel, beveiligingsstatus } = await import('../rapport/beheer.js');
const { maakNiveauRoutes } = await import('../rapport/intern-niveaus.js');
const opslag = await import('../rapport/opslag.js');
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

let server; let basis; let dossierId;

const metSleutel = { authorization: `Bearer ${SLEUTEL}`, 'content-type': 'application/json' };
async function vraag(pad, opties = {}) {
  const r = await fetch(basis + pad, opties);
  let json = null;
  try { json = await r.json(); } catch { /* geen json */ }
  return { status: r.status, json };
}
const post = (pad, lichaam) => vraag(pad, {
  method: 'POST', headers: metSleutel, body: JSON.stringify(lichaam),
});

before(async () => {
  writeFileSync(join(SYNCMAP, 'dashboardstaat.json'), `${JSON.stringify(MOMENTOPNAME, null, 2)}\n`);
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  /* DEZELFDE TWEE REGELS ALS api/server.js EN scripts/dev-server.mjs. De
     niveaurouter krijgt de grendel er los voor, want `app.use(pad, router)`
     neemt de middleware van een ANDERE router op dat pad niet over. */
  app.use('/api/intern/beheer', maakBeheerRoutes({ sleutel: SLEUTEL }));
  app.use('/api/intern/beheer', sleutelgrendel(SLEUTEL), maakNiveauRoutes({}));
  await new Promise((klaar) => {
    server = app.listen(0, '127.0.0.1', () => {
      basis = `http://127.0.0.1:${server.address().port}`;
      klaar();
    });
  });

  /* EEN ECHTE RAPPORTAGE IN DE OPSLAG, zodat de niveauroutes iets te weigeren
     hebben. Zonder rij antwoorden zij 404 en dan meet blok E de 404 in plaats
     van de vlag. */
  dossierId = opslag.nieuwId();
  opslag.maakAan(dossierId, {
    vastgoedtype: 'kantoorpand', gemeente: 'Arnhem', straat: 'Teststraat', huisnummer: '1',
  });
  opslag.werkBij(dossierId, {
    status: opslag.STATUS.GEREED,
    titel: 'Arnhem 1',
    modules: [{ sleutel: 'dak', naam: 'Dak', status: 'GEREED' }],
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

describe('E · een uitgezette vlag is op de ROUTE te merken, niet alleen in de module', () => {
  /* ==========================================================================
     DIT IS DE GEBRUIKERSREIS VAN DE BEHEERDER EN NIET EEN MODULEPROEF. Op het
     beheerscherm staan knoppen voor 'Toestand verzetten', 'Businesscase
     vaststellen' en 'Offerte-overdracht bouwen'; elk daarvan POST naar een van
     deze routes, en `muteer()` in beheer/beheer.js zet het `waarom` uit het
     antwoord letterlijk op het scherm. Een vlag die alleen in de module werkt,
     is voor die beheerder niet te onderscheiden van een storing.

     DE OMGEVINGSVARIABELE WORDT PER METING GEZET EN DAARNA TERUGGEDRAAID — de
     koppeling en niet de omgeving. De vlaglezer leest `process.env` bij elke
     aanroep en niet bij het laden, dus een draaiende server merkt het direct;
     dat is hier ook wat er wordt gemeten.
     ======================================================================== */
  test('E1 · met niveau_2 UIT weigert de overgang naar UITGENODIGD_VOOR_GEGEVENS met de vlag als reden', async () => {
    const oud = process.env.VLAG_NIVEAU_2;
    try {
      process.env.VLAG_NIVEAU_2 = 'uit';
      const a = await post(`/api/intern/beheer/niveaus/${dossierId}/verzet`, {
        naar: 'UITGENODIGD_VOOR_GEGEVENS', door: 'B. Eheerder',
      });
      assert.equal(a.status, 409, 'een uitgezet onderdeel is geen 500 en geen 200');
      assert.match(a.json.waarom, /VLAG_NIVEAU_2/,
        'de weigering hoort de variabele te noemen, zodat zij een instructie is');

      /* MET DE VLAG AAN mag dezelfde overgang wel. Zonder deze helft meet de
         meting hierboven alleen dat er íets weigert. */
      process.env.VLAG_NIVEAU_2 = 'aan';
      const b = await post(`/api/intern/beheer/niveaus/${dossierId}/verzet`, {
        naar: 'UITGENODIGD_VOOR_GEGEVENS', door: 'B. Eheerder',
      });
      assert.equal(b.status, 200, `met de vlag aan hoort deze overgang te mogen; kreeg ${b.status}`);
    } finally {
      if (oud === undefined) delete process.env.VLAG_NIVEAU_2; else process.env.VLAG_NIVEAU_2 = oud;
    }
  });

  test('E2 · met niveau_3 UIT weigeren de businesscase- en de offerteroute, beide met de vlag', async () => {
    const oud = process.env.VLAG_NIVEAU_3;
    try {
      process.env.VLAG_NIVEAU_3 = 'uit';
      /* ================================================================
         TWEE LICHAMEN PER ROUTE, EN DAT IS HOE DE ORDENINGSFOUT IS GEVONDEN.
         ----------------------------------------------------------------
         Met een VOLLEDIG lichaam kwam de vlagcontrole aan de beurt; met een
         LEEG lichaam antwoordde /offerte eerst 422 "een offerte-overdracht
         draagt de naam van wie hem opstelt" — een reden over een ontbrekend
         veld terwijl het hele onderdeel uit stond. Wie dan de naam invult,
         hoort het pas bij de tweede poging. Een weigering moet de BUITENSTE
         grens noemen, en de vlag is de buitenste: zonder haar valt er niets
         te valideren. Beide lichamen staan hier zodat die ordening niet
         stil kan terugdraaien. ====================================== */
      for (const pad of ['businesscase', 'offerte']) {
        for (const lichaam of [{ door: 'B. Eheerder' }, {}]) {
          const a = await post(`/api/intern/beheer/niveaus/${dossierId}/${pad}`, lichaam);
          assert.equal(a.status, 409,
            `/${pad} met lichaam ${JSON.stringify(lichaam)} gaf ${a.status} in plaats van 409`);
          assert.match(a.json.waarom, /VLAG_NIVEAU_3/, `/${pad} noemt de vlag niet in zijn reden`);
          assert.equal(a.json.vlag, 'niveau_3');
        }
      }

      /* DE DERDE WEG IS EEN GET, en die was de stille. `bouwBusinesscase()`
         heeft drie aanroepers — GET /businesscase, POST /businesscase en
         POST /offerte — en het bewijsveld van deze vlag claimt dat alle drie
         weigeren. Claimen is geen meten. */
      const g = await vraag(`/api/intern/beheer/niveaus/${dossierId}/businesscase`, { headers: metSleutel });
      assert.equal(g.status, 409, `GET /businesscase gaf ${g.status} in plaats van 409`);
      assert.equal(g.json.vlag, 'niveau_3');

      /* MET DE VLAG AAN weigeren zij misschien nog, maar dan om een ANDERE
         reden — er is geen businesscase, geen review, geen prijsstaffel. Dat
         die reden verandert, is het bewijs dat de vlag de buitenste poort is
         en niet de enige. */
      process.env.VLAG_NIVEAU_3 = 'aan';
      const b = await post(`/api/intern/beheer/niveaus/${dossierId}/businesscase`, { door: 'B. Eheerder' });
      assert.ok(!/VLAG_NIVEAU_3/.test(JSON.stringify(b.json)),
        'met de vlag aan hoort de weigering niet meer over de vlag te gaan');
    } finally {
      if (oud === undefined) delete process.env.VLAG_NIVEAU_3; else process.env.VLAG_NIVEAU_3 = oud;
    }
  });

  test('E3 · een eindstand mag ALTIJD, ook met beide niveauvlaggen uit', async () => {
    /* EEN VLAG DIE EEN GESPREK NIET MEER LAAT DICHTZETTEN, is geen schakelaar
       maar een val: het dossier blijft dan voorgoed open staan. De eindstanden
       horen bij geen niveau en gaan daarom niet langs een niveauvlag. */
    const oud2 = process.env.VLAG_NIVEAU_2;
    const oud3 = process.env.VLAG_NIVEAU_3;
    const eigen = opslag.nieuwId();
    opslag.maakAan(eigen, { vastgoedtype: 'kantoorpand', gemeente: 'Arnhem', straat: 'Teststraat', huisnummer: '2' });
    opslag.werkBij(eigen, { status: opslag.STATUS.GEREED, titel: 'Arnhem 2', modules: [] });
    try {
      process.env.VLAG_NIVEAU_2 = 'uit';
      process.env.VLAG_NIVEAU_3 = 'uit';
      const a = await post(`/api/intern/beheer/niveaus/${eigen}/verzet`, {
        naar: 'AFGEWEZEN', door: 'B. Eheerder', waarom: 'geen interesse',
      });
      assert.equal(a.status, 200, `een gesprek dichtzetten gaf ${a.status}; dat hoort altijd te mogen`);
    } finally {
      if (oud2 === undefined) delete process.env.VLAG_NIVEAU_2; else process.env.VLAG_NIVEAU_2 = oud2;
      if (oud3 === undefined) delete process.env.VLAG_NIVEAU_3; else process.env.VLAG_NIVEAU_3 = oud3;
    }
  });

  test('E4 · het scherm zet de reden uit het antwoord werkelijk op het scherm', () => {
    /* ZONDER DEZE HAAK is een route die netjes 409 met een reden geeft nog
       steeds een stille weigering: dan ziet de beheerder een knop die niets
       doet. `muteer()` is de enige weg waarlangs de dossieracties gaan. */
    const bron = schermcode();
    assert.match(bron, /function muteer\(/, 'het scherm heeft geen muteer()');
    assert.match(bron, /waarom/, 'muteer() leest het veld `waarom` niet uit het antwoord');
    assert.match(bron, /dossier-melding/, 'de reden komt nergens op het scherm terecht');
  });
});

/* ============================================================================
   F · DE BEVEILIGINGSSTATUS — §42, HET GAT G-980d850b
   ----------------------------------------------------------------------------
   WAT ER STOND. §42 noemt dertien zichtbare grootheden en 'Beveiligingsstatus'
   is er een van. Het woord `beveilig` kwam in api/rapport/beheer.js precies één
   keer voor, in de KOPTEKST boven `adapterstand()`. De sonde van dat gat
   (`AFWEZIG_IN_CODE` op patroon `beveilig`) snijdt commentaar weg vóórdat zij
   meet, en stond daarom terecht op waar.

   DE ZWAARSTE TOETS HIER IS F4 EN NIET F1. Een grootheid die ALTIJD 'GOED'
   zegt, is geen meting. F4 zet daarom vier opstellingen neer waarin telkens
   iets anders werkelijk niet in orde is, en eist dat de stand MEEBEWEEGT.
   Zonder die tegenproef meet F1 niets: een functie die altijd groen afdrukt,
   drukt ook op een goede opstelling groen af.

   EN F5 IS DE PRIVACYGRENS. §18: *"Toon geen secrets in logs of rapportages."*
   Deze route gaat naar een scherm; stond er een sleutelWAARDE in het antwoord,
   dan stond zij in de browsergeschiedenis van iedere beheerder.
   ========================================================================== */
describe('F · de beveiligingsstatus is een METING en geen vast groen', () => {
  test('F1 · de route hangt achter dezelfde grendel en levert posten', async () => {
    assert.equal((await vraag('/api/intern/beheer/beveiliging')).status, 401);
    const a = await vraag('/api/intern/beheer/beveiliging', { headers: metSleutel });
    assert.equal(a.status, 200);
    assert.ok(Array.isArray(a.json.posten) && a.json.posten.length > 0, 'geen enkele post');
    assert.ok(a.json.gemeten_op, 'de uitkomst draagt geen meetmoment');
  });

  test('F2 · elke post draagt een stand, een naam en een reden — en de stand is drietallig', () => {
    const u = beveiligingsstatus({
      omgeving: { RAPPORT_BEHEER_SLEUTEL: 's'.repeat(40), RAPPORT_UITGIFTE_SLEUTEL: 'u'.repeat(40) },
      mail: { modus: 'test', verzonden: [] },
      crm: null,
    });
    for (const p of u.posten) {
      assert.ok(p.sleutel && p.naam, `een post zonder sleutel of naam: ${JSON.stringify(p)}`);
      assert.ok(p.waarom && p.waarom.length > 10, `${p.sleutel} draagt geen bruikbare reden`);
      assert.ok(p.stand === true || p.stand === false || p.stand === null,
        `${p.sleutel} heeft stand ${JSON.stringify(p.stand)}; alleen true/false/null mag`);
    }
    /* `null` IS NIET `false`. Zonder CRM-adapter is er over leadregistratie
       geen uitspraak te doen, en dat mag geen bevinding worden. */
    assert.ok(u.niet_gemeten.includes('registratie_crm'),
      'een afwezige CRM-adapter hoort NIET GEMETEN te zijn en niet "nee"');
    assert.ok(!u.aandacht.includes('registratie_crm'));
  });

  test('F3 · de ontbrekende uitgiftesleutel is de post die de uitgifte BLOKKEERT', () => {
    const zonder = beveiligingsstatus({
      omgeving: { RAPPORT_BEHEER_SLEUTEL: 's'.repeat(40) },
      mail: { modus: 'live', verzonden: [] },
      crm: { modus: 'live', geregistreerd: [] },
    });
    assert.equal(zonder.uitgifte_mogelijk, false,
      'zonder ondertekeningssleutel komt er geen rapportage bij een aanvrager');
    assert.ok(zonder.blokkeert_uitgifte.includes('uitgiftesleutel'));

    /* EN MET DE SLEUTEL MOET HET WÉL MOGEN. Zonder deze tegenproef meet de
       regel hierboven niets: een functie die altijd blokkeert, blokkeert ook
       terecht. */
    const met = beveiligingsstatus({
      omgeving: { RAPPORT_BEHEER_SLEUTEL: 's'.repeat(40), RAPPORT_UITGIFTE_SLEUTEL: 'u'.repeat(40) },
      mail: { modus: 'live', verzonden: [] },
      crm: { modus: 'live', geregistreerd: [] },
    });
    assert.equal(met.uitgifte_mogelijk, true);
    assert.deepEqual(met.blokkeert_uitgifte, []);
    assert.equal(met.stand, 'GOED', `de stand bleef ${met.stand}: ${met.aandacht.join(', ')}`);
  });

  test('F4 · de stand BEWEEGT MEE met wat er werkelijk mis is', () => {
    const goed = {
      omgeving: { RAPPORT_BEHEER_SLEUTEL: 's'.repeat(40), RAPPORT_UITGIFTE_SLEUTEL: 'u'.repeat(40) },
      mail: { modus: 'live', verzonden: [] },
      crm: { modus: 'live', geregistreerd: [] },
    };
    assert.equal(beveiligingsstatus(goed).stand, 'GOED');

    /* a · de verzending staat in testmodus: gemeten en niet in orde */
    const een = beveiligingsstatus({ ...goed, mail: { modus: 'test', verzonden: [] } });
    assert.equal(een.stand, 'AANDACHT');
    assert.ok(een.aandacht.includes('verzending_mail'));

    /* b · een ONLEESBARE vlagwaarde is een inrichtingsfout en geen besluit */
    const twee = beveiligingsstatus({
      ...goed,
      omgeving: { ...goed.omgeving, VLAG_CONVERSIEFLOW: 'misschien' },
    });
    assert.equal(twee.stand, 'AANDACHT');
    assert.ok(twee.aandacht.includes('onleesbare_vlaggen'),
      `onleesbaar werd niet gemerkt: ${twee.aandacht.join(', ')}`);

    /* c · een PUBLIEK werkende vlag die aan staat, hoort zichtbaar te zijn */
    const drie = beveiligingsstatus({
      ...goed,
      omgeving: { ...goed.omgeving, VLAG_SEO_PUBLICATIEBATCHES: 'aan' },
    });
    assert.ok(drie.aandacht.includes('publieke_vlaggen'),
      'een publiek werkende vlag die aan staat, verdwijnt van het scherm');

    /* d · een bewaartermijn die niet klopt met de klanttekst */
    const vier = beveiligingsstatus({
      ...goed,
      omgeving: { ...goed.omgeving, RAPPORT_BEWAARTERMIJN_MS: String(3 * 24 * 3600 * 1000) },
    });
    assert.ok(vier.aandacht.includes('bewaartermijn'),
      'een afwijkende bewaartermijn komt niet op het scherm');
  });

  test('F5 · er staat geen sleutelWAARDE in het antwoord — alleen aanwezigheid (§18)', async () => {
    const a = await vraag('/api/intern/beheer/beveiliging', { headers: metSleutel });
    const tekst = JSON.stringify(a.json);
    assert.ok(!tekst.includes(SLEUTEL), 'het antwoord draagt de geldige beheersleutel');
    assert.ok(!tekst.includes(SLEUTEL.slice(0, 8)), 'het antwoord draagt een begin van de sleutel');

    const u = beveiligingsstatus({
      omgeving: {
        RAPPORT_BEHEER_SLEUTEL: 'geheim-beheer-sleutel-van-ruim-24-tekens',
        RAPPORT_UITGIFTE_SLEUTEL: 'geheim-uitgifte-sleutel-van-ruim-32-tekens',
        RESEND_API_KEY: 're_geheimewaarde',
      },
    });
    const dump = JSON.stringify(u);
    for (const waarde of ['geheim-beheer-sleutel', 'geheim-uitgifte-sleutel', 're_geheimewaarde']) {
      assert.ok(!dump.includes(waarde), `de waarde '${waarde}' staat in de uitkomst`);
    }
    /* DE NAAM MOET ER JUIST WEL IN STAAN, anders is de melding geen instructie. */
    assert.ok(dump.includes('RAPPORT_UITGIFTE_SLEUTEL'));
  });

  test('F6 · het SCHERM vraagt de route op, tekent haar en heeft er een vak voor', () => {
    const bron = schermcode();
    assert.match(bron, /haal\('\/beveiliging'\)/, 'het scherm vraagt /beveiliging niet op');
    assert.match(bron, /function tekenBeveiliging\b/, 'tekenBeveiliging bestaat niet');
    assert.ok(/tekenBeveiliging\(/.test(bron.replace(/function tekenBeveiliging\(/, '')),
      'tekenBeveiliging wordt nergens aangeroepen');
    const html = schermhtml();
    assert.ok(html.includes('id="beveiliging"'), 'het scherm heeft geen vak #beveiliging');
    assert.ok(html.includes('id="beveiliging-telling"'), 'het scherm heeft geen telling bij #beveiliging');
    /* DE VELDEN UIT HET ECHTE ANTWOORD, en niet uit een aanname — dezelfde
       meting als D4, die een veldnaam-typefout vond. */
    for (const veld of ['uitgifte_mogelijk', 'blokkeert_uitgifte', 'niet_gemeten', 'geheimen']) {
      assert.ok(bron.includes(veld), `het scherm leest '${veld}' niet uit /beveiliging`);
    }
  });

  test('F7 · het woord staat in de CODE en niet alleen in een opmerking', () => {
    /* DIT IS DE SONDE VAN HET GAT, hier als toets. `zonderCommentaar()` haalt
       het commentaar weg; stond 'beveilig' alleen in een koptekst, dan valt
       deze toets om — precies zoals de sonde van G-980d850b dat deed. */
    const code = zonderCommentaar(readFileSync(join(HIER, '..', 'rapport', 'beheer.js'), 'utf8'));
    assert.match(code, /beveilig/i,
      'het woord beveilig staat alleen in commentaar; dan bestaat de grootheid niet');
  });
});
