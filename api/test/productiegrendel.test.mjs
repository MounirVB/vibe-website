/* ============================================================================
   DE PRODUCTIEGRENDEL — §23, "GEEN STILLE FALLBACKS NAAR TESTCONFIGURATIES"
   ----------------------------------------------------------------------------
   WAT HIER WORDT GEMETEN, EN WAAROM IN DEZE VORM.

   §23 van docs/strategisch-dossier/04-opdracht-final-activation.md vraagt vier
   dingen van deze reparatie, en elk ervan heeft hieronder zijn eigen toets:
   ontbrekende configuratie, ONGELDIGE configuratie, CONFLICTERENDE configuratie
   en een route die sluit in plaats van slaagt.

   DRIE EIGENSCHAPPEN WORDEN GETOETST, GEEN DRIE ZINNEN. Er staat hier geen
   enkele verwachte foutTEKST en geen enkel verwacht AANTAL gebreken: dat zijn
   de dingen die bij de eerste herformulering omvallen zonder dat er iets stuk
   is. Getoetst wordt of de route OPEN of DICHT staat, en of het gebrek de
   variabele BIJ NAAM noemt.

   EN DE TEGENPROEVEN STAAN ERBIJ. Een grendel die altijd sluit, sluit ook
   terecht — en meet dus niets. Daarom draait bij elke weigering ook de
   opstelling waarin het antwoord OPEN moet zijn. Dat is in deze repository de
   duurste les: een sonde die niet onwaar kan worden, meet niets.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const OPSLAG = mkdtempSync(join(tmpdir(), 'vibe-grendel-'));
process.env.RAPPORT_OPSLAG = OPSLAG;
process.env.RAPPORT_UITGIFTE_SLEUTEL = 'g'.repeat(48);
process.env.MAIL_MODUS = 'test';
process.env.CRM_MODUS = 'test';

/* GEEN ENKELE EXTERNE AANROEP. Dezelfde grendel als in de andere ketentoetsen:
   alleen de eigen loopback mag erdoor. */
const echteFetch = globalThis.fetch;
const externePogingen = [];
globalThis.fetch = (bron, opties) => {
  const url = typeof bron === 'string' ? bron : (bron?.url || String(bron));
  if (/^https?:\/\/127\.0\.0\.1(:\d+)?\//.test(url)) return echteFetch(bron, opties);
  externePogingen.push(url);
  return Promise.reject(new Error(`EXTERNE AANROEP GEBLOKKEERD in de toets: ${url}`));
};

const {
  keurAanvraagroute, grendelGeldt, REPOWORTEL, OPSLAG_STANDAARD, GEBREKSOORT,
  VERBODEN_IN_PRODUCTIE, ligtBinnen,
} = await import('../rapport/productiegrendel.js');
const { OMGEVINGEN, OMGEVINGSVARIABELE, omgevingsnaam, _vergeetMeldingen } = await import('../rapport/omgeving.js');

/** Een verklaarde productieomgeving waarin ALLES goed staat. */
const HEEL = Object.freeze({
  VIBE_OMGEVING: 'productie',
  CRM_MODUS: 'live',
  MAIL_MODUS: 'live',
  RAPPORT_OPSLAG: '/var/lib/vibe-rapportages',
});

const zonder = (naam) => { const o = { ...HEEL }; delete o[naam]; return o; };
const namenIn = (u) => u.gebreken.map((g) => g.variabele);

describe('de productiegrendel', () => {
  test('TEGENPROEF · een volledige productieconfiguratie laat de route OPEN', () => {
    const u = keurAanvraagroute({ omgeving: { ...HEEL } });
    assert.equal(u.open, true, `de route bleef dicht: ${u.interne_reden}`);
    assert.equal(u.geldt, true, 'de grendel hoort in een verklaarde productie te GELDEN');
    assert.deepEqual(u.gebreken, []);
    assert.deepEqual(u.besluiten, []);
    assert.equal(u.publieke_reden, null);
  });

  /* ── ONTBREKENDE CONFIGURATIE ─────────────────────────────────────────── */
  for (const variabele of ['CRM_MODUS', 'MAIL_MODUS', 'RAPPORT_OPSLAG']) {
    test(`ONTBREEKT · zonder ${variabele} sluit de route en wordt ${variabele} bij naam genoemd`, () => {
      const u = keurAanvraagroute({ omgeving: zonder(variabele) });
      assert.equal(u.open, false, `de route bleef OPEN zonder ${variabele}`);
      assert.ok(namenIn(u).includes(variabele),
        `het gebrek noemt ${variabele} niet: ${namenIn(u).join(', ')}`);
      const g = u.gebreken.find((x) => x.variabele === variabele);
      assert.equal(g.soort, GEBREKSOORT.ONTBREEKT);
      assert.ok(u.publieke_reden && u.publieke_reden.length > 20);
      assert.ok(u.interne_reden.includes(variabele));
    });
  }

  /* ── ONGELDIGE CONFIGURATIE ───────────────────────────────────────────── */
  for (const [variabele, waarde] of [['CRM_MODUS', 'test'], ['MAIL_MODUS', 'test'], ['CRM_MODUS', 'LIVE-ish'], ['MAIL_MODUS', 'aan']]) {
    test(`ONGELDIG · ${variabele}=${waarde} is geen 'live' en sluit de route`, () => {
      const u = keurAanvraagroute({ omgeving: { ...HEEL, [variabele]: waarde } });
      assert.equal(u.open, false, `${variabele}=${waarde} liet de route open`);
      const g = u.gebreken.find((x) => x.variabele === variabele);
      assert.ok(g, `${variabele} werd niet gemeld`);
      assert.equal(g.soort, GEBREKSOORT.ONGELDIG);
    });
  }

  test("ONGELDIG · 'live' met hoofdletters en witruimte is WEL geldig", () => {
    /* DE TEGENKANT VAN DE REGEL HIERBOVEN. Een poort die `LIVE` of ` live `
       weigert, maakt een valse bevinding van een geldige inrichting — en dat
       kost meer dan een gemiste. */
    const u = keurAanvraagroute({ omgeving: { ...HEEL, CRM_MODUS: ' LIVE ', MAIL_MODUS: 'Live' } });
    assert.equal(u.open, true, `een geldige variant werd geweigerd: ${u.interne_reden}`);
  });

  /* ── CONFLICTERENDE CONFIGURATIE ──────────────────────────────────────── */
  test('CONFLICT · een verklaarde testomgeving die tóch live praat, sluit de route', () => {
    const u = keurAanvraagroute({ omgeving: { ...HEEL, VIBE_OMGEVING: 'test' } });
    assert.equal(u.open, false, 'test + live is een conflict en hoort de route te sluiten');
    const g = u.gebreken.find((x) => x.variabele === OMGEVINGSVARIABELE);
    assert.ok(g, `${OMGEVINGSVARIABELE} werd niet als conflict gemeld: ${namenIn(u).join(', ')}`);
    assert.equal(g.soort, GEBREKSOORT.CONFLICT);
  });

  for (const v of VERBODEN_IN_PRODUCTIE) {
    test(`CONFLICT · ${v.naam} hoort in productie niet te bestaan`, () => {
      const u = keurAanvraagroute({ omgeving: { ...HEEL, [v.naam]: '1' } });
      assert.equal(u.open, false, `${v.naam} liet de route open`);
      const g = u.gebreken.find((x) => x.variabele === v.naam);
      assert.ok(g, `${v.naam} werd niet gemeld`);
      assert.equal(g.soort, GEBREKSOORT.CONFLICT);

      /* TEGENPROEF: een LEGE waarde is geen gezette waarde. */
      const leeg = keurAanvraagroute({ omgeving: { ...HEEL, [v.naam]: '' } });
      assert.equal(leeg.open, true, `een lege ${v.naam} werd als gezet gelezen`);
    });
  }

  test('CONFLICT · een opslagpad BINNEN de repository is dezelfde vluchtige opslag', () => {
    for (const pad of [OPSLAG_STANDAARD, REPOWORTEL, join(REPOWORTEL, 'api', 'x')]) {
      const u = keurAanvraagroute({ omgeving: { ...HEEL, RAPPORT_OPSLAG: pad } });
      assert.equal(u.open, false, `${pad} ligt in de repo en werd toch goedgekeurd`);
      const g = u.gebreken.find((x) => x.variabele === 'RAPPORT_OPSLAG');
      assert.equal(g.soort, GEBREKSOORT.CONFLICT);
    }
    /* TEGENPROEF: de tijdelijke map van deze toets ligt NIET in de repo. */
    const buiten = keurAanvraagroute({ omgeving: { ...HEEL, RAPPORT_OPSLAG: OPSLAG } });
    assert.equal(buiten.open, true,
      `een pad buiten de repo (${OPSLAG}) werd afgekeurd; volgt ligtBinnen() de symlinks wel?`);
  });

  test('ligtBinnen() volgt symlinks, want api/node_modules IS er een', () => {
    /* DE VAL DIE HIER ZEVENTIEN VALSE BEVINDINGEN HEEFT GEKOST was een
       resolve() die geen symlink volgt. Op macOS loopt een tijdelijke map via
       /var → /private/var, en dat is precies zo'n geval. */
    assert.equal(ligtBinnen(REPOWORTEL, REPOWORTEL), true);
    assert.equal(ligtBinnen(OPSLAG_STANDAARD, REPOWORTEL), true);
    assert.equal(ligtBinnen(OPSLAG, REPOWORTEL), false);
    assert.equal(ligtBinnen('/var/lib/vibe-x', REPOWORTEL), false);
  });

  /* ── DE OMGEVINGSVERKLARING ZELF ──────────────────────────────────────── */
  test('een ONLEESBARE omgevingsnaam wordt NIET stil als ontwikkel gelezen', () => {
    _vergeetMeldingen();
    for (const ruw of ['prod', 'production', 'PRD', 'misschien']) {
      const u = omgevingsnaam({ omgeving: { [OMGEVINGSVARIABELE]: ruw } });
      assert.equal(u.naam, null, `${ruw} werd als omgevingsnaam aangenomen`);
      assert.equal(u.bron, 'onleesbaar');
      assert.equal(u.zeker, false, 'een onleesbare waarde mag nooit een ZEKERE uitspraak geven');
      assert.equal(u.productie, false);

      const k = keurAanvraagroute({ omgeving: { ...HEEL, [OMGEVINGSVARIABELE]: ruw } });
      assert.equal(k.geldt, true, `${ruw} zette de grendel UIT`);
      assert.equal(k.open, false, `${ruw} liet de route open`);
    }
    _vergeetMeldingen();
  });

  test('de drie erkende namen worden alle drie gelezen, en productie alleen bij productie', () => {
    for (const naam of OMGEVINGEN) {
      const u = omgevingsnaam({ omgeving: { [OMGEVINGSVARIABELE]: naam } });
      assert.equal(u.naam, naam);
      assert.equal(u.zeker, true);
      assert.equal(u.productie, naam === 'productie');
    }
  });

  test('live praten ZONDER verklaring laat de grendel gelden en meldt de verklaring', () => {
    for (const variabele of ['CRM_MODUS', 'MAIL_MODUS']) {
      const u = keurAanvraagroute({ omgeving: { [variabele]: 'live' } });
      assert.equal(u.geldt, true,
        `${variabele}=live zonder ${OMGEVINGSVARIABELE} liet de grendel buiten werking`);
      assert.equal(u.open, false);
      assert.ok(namenIn(u).includes(OMGEVINGSVARIABELE),
        `de ontbrekende verklaring werd niet gemeld: ${namenIn(u).join(', ')}`);
    }
  });

  /* ── GEEN VALSE BEVINDING IN EEN ONTWIKKEL- OF TESTOPSTELLING ─────────── */
  test('GEEN VALSE BEVINDING · een gewone harnasopstelling blijft OPEN', () => {
    /* DIT IS DE BELANGRIJKSTE TOETS VAN DIT BESTAND. Negentien bestanden rijden
       de aanvraagroute en veertien ervan liggen buiten dit pakket; geen van die
       veertien zet VIBE_OMGEVING. Zou de grendel daar sluiten, dan waren dat
       veertien ONWARE gebreken — de duurste soort. */
    for (const omgeving of [
      {},
      { CRM_MODUS: 'test', MAIL_MODUS: 'test' },
      { VIBE_OMGEVING: 'ontwikkel' },
      { VIBE_OMGEVING: 'test', CRM_MODUS: 'test', MAIL_MODUS: 'test', RESEND_STUB: '1' },
      { RAPPORT_OPSLAG: OPSLAG_STANDAARD },
    ]) {
      const u = keurAanvraagroute({ omgeving });
      assert.equal(u.open, true,
        `deze opstelling hoort open te blijven maar sloot: ${JSON.stringify(omgeving)} → ${u.interne_reden}`);
      assert.equal(u.geldt, false, `de grendel ging gelden op ${JSON.stringify(omgeving)}`);
    }
  });

  /* ── EEN BESLUIT IS GEEN GEBREK ───────────────────────────────────────── */
  for (const [vlagvariabele, vlag] of [['VLAG_CRM', 'crm'], ['VLAG_EMAIL', 'email']]) {
    test(`BESLUIT · ${vlagvariabele}=uit sluit de route, maar als BESLUIT en niet als gebrek`, () => {
      const u = keurAanvraagroute({ omgeving: { ...HEEL, [vlagvariabele]: 'uit' } });
      assert.equal(u.open, false, 'met de verwerking uit hoort er geen bevestiging te komen');
      assert.deepEqual(u.gebreken, [], 'een bewust uitgezette vlag is geen inrichtingsFOUT');
      assert.ok(u.besluiten.some((b) => b.vlag === vlag),
        `${vlag} staat niet in de besluiten: ${JSON.stringify(u.besluiten)}`);
      /* De publieke reden van een besluit is een ANDERE dan die van een gebrek:
         er is niets mis, het staat tijdelijk uit. */
      assert.ok(u.publieke_reden.length > 20);
    });
  }

  test('een vlag die UIT staat wordt ook gemerkt als de modus zélf ontbreekt', () => {
    /* GEEN OVERSCHADUWING. `maakCrmAdapter()` doet `staatAan('crm') ? gevraagd
       : UIT`, dus met de vlag uit legt ook CRM_MODUS=live niets vast. Een
       grendel die alleen naar de modus kijkt, zet de route dan open terwijl er
       niets wordt vastgelegd. */
    const u = keurAanvraagroute({ omgeving: { ...zonder('CRM_MODUS'), VLAG_CRM: 'uit' } });
    assert.equal(u.open, false);
    assert.ok(u.besluiten.some((b) => b.vlag === 'crm'));
    assert.ok(!namenIn(u).includes('CRM_MODUS'),
      'met de vlag uit is CRM_MODUS niet het gebrek; de vlag is de reden');
  });

  /* ── ER REIST GEEN GEHEIM MEE ─────────────────────────────────────────── */
  test('de publieke reden noemt geen variabelenaam en de interne geen WAARDE', () => {
    const u = keurAanvraagroute({
      omgeving: { ...zonder('CRM_MODUS'), RESEND_API_KEY: 'zeer-geheime-waarde-xyz', RESEND_STUB: 'stub-waarde-abc' },
    });
    assert.equal(u.open, false);
    for (const naam of ['CRM_MODUS', 'MAIL_MODUS', 'RAPPORT_OPSLAG', 'RESEND_API_KEY', OMGEVINGSVARIABELE]) {
      assert.ok(!u.publieke_reden.includes(naam),
        `de publieke reden noemt ${naam}; dat is inrichtingsinformatie en hoort niet naar buiten`);
    }
    for (const waarde of ['zeer-geheime-waarde-xyz', 'stub-waarde-abc']) {
      assert.ok(!u.interne_reden.includes(waarde), 'er staat een WAARDE in de interne reden');
      assert.ok(!JSON.stringify(u).includes(waarde), 'er staat een WAARDE in de hele uitkomst');
    }
  });

  test('grendelGeldt() geeft altijd een leesbare grond mee', () => {
    for (const omgeving of [{}, { ...HEEL }, { VIBE_OMGEVING: 'test' }, { CRM_MODUS: 'live' }]) {
      const g = grendelGeldt({ omgeving });
      assert.equal(typeof g.geldt, 'boolean');
      assert.ok(g.grond && g.grond.length > 10, `geen grond bij ${JSON.stringify(omgeving)}`);
    }
  });
});

/* ============================================================================
   DE ROUTE ZELF — SLUITEN IS IETS ANDERS DAN MISLUKKEN
   ----------------------------------------------------------------------------
   Hier wordt de echte HTTP-weg gemeten, want de eis van §23 gaat over wat een
   AANVRAGER krijgt: geen bevestiging zonder verwerking. En een gesloten route
   mag niets achterlaten — `opslag.maakAan()` schrijft straat, huisnummer en
   plaats weg, en bij een woonadres is dat een persoonsgegeven.
   ========================================================================== */
describe('POST /rapport achter de productiegrendel', () => {
  let server;
  let basis;
  let keten;
  const oud = {};

  before(async () => {
    const B = await import('../../scripts/rapport/bronnen.mjs');
    const { maakSynthetischeBronnen, synthetischeAanvraag } = await import('../../scripts/qa/privacy/synthetische-bronnen.mjs');
    B._zetHaalVoorTests(maakSynthetischeBronnen().antwoord);
    aanvraag = synthetischeAanvraag();

    const express = (await import('express')).default;
    const { maakRapportRoutes } = await import('../rapport/index.js');
    const app = express();
    app.use(express.json({ limit: '8kb' }));
    keten = maakRapportRoutes({ log: () => {} });
    app.use('/api/public/site', keten.routes);
    await new Promise((k) => { server = app.listen(0, '127.0.0.1', k); });
    basis = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await new Promise((k) => server.close(k));
    try { keten.wachtrij.stop(); } catch { /* al gestopt */ }
    try { rmSync(OPSLAG, { recursive: true, force: true }); } catch { /* laat staan */ }
    assert.deepEqual(externePogingen, [], `er is naar buiten gebeld: ${externePogingen.join(', ')}`);
  });

  const mappen = () => {
    try {
      return readdirSync(OPSLAG).filter((n) => existsSync(join(OPSLAG, n, 'meta.json')));
    } catch { return []; }
  };

  /* DE AANVRAAG KOMT UIT DE BESTAANDE SYNTHETISCHE BRON en is niet met de hand
     verzonnen: `synthetischeAanvraag()` wordt door de privacy- en
     belastingproeven al gebruikt, en een eigen vorm hier zou bij de eerste
     veldwijziging stil een 422 gaan meten in plaats van de grendel. */
  let aanvraag;

  const post = (body) => fetch(`${basis}/api/public/site/rapport`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });

  function zetProductie() {
    for (const n of ['VIBE_OMGEVING', 'CRM_MODUS', 'MAIL_MODUS']) oud[n] = process.env[n];
    process.env.VIBE_OMGEVING = 'productie';
    delete process.env.CRM_MODUS;
    delete process.env.MAIL_MODUS;
  }
  function herstel() {
    for (const [n, w] of Object.entries(oud)) {
      if (w === undefined) delete process.env[n]; else process.env[n] = w;
    }
  }

  test('een onvolledig ingerichte productie geeft 503 en BEVESTIGT NIETS', async () => {
    const voor = mappen().length;
    zetProductie();
    try {
      const r = await post(aanvraag);
      assert.equal(r.status, 503, 'een gesloten route hoort 503 te geven en geen 202');
      const body = await r.json();
      assert.equal(body.ok, false);
      assert.ok(!body.rapport_id, 'er is een rapport_id bevestigd terwijl er niets wordt verwerkt');
      assert.ok(body.waarom && body.waarom.length > 20, 'een bezoeker krijgt geen leesbare reden');
      for (const naam of ['CRM_MODUS', 'MAIL_MODUS', 'RAPPORT_OPSLAG', 'VIBE_OMGEVING']) {
        assert.ok(!JSON.stringify(body).includes(naam),
          `het publieke antwoord noemt ${naam}; dat is inrichtingsinformatie`);
      }
      assert.ok(r.headers.get('retry-after'), 'zonder Retry-After weet een client niet dat dit tijdelijk is');
    } finally { herstel(); }

    assert.equal(mappen().length, voor,
      'de gesloten route heeft een map met adresgegevens achtergelaten');
  });

  test('een gesloten route antwoordt gesloten, wat er ook in de body staat', async () => {
    /* DE GRENDEL STAAT BOVEN `valideer()`. Een lege of vijandige body hoort
       dezelfde geslotenheid te krijgen en geen 400, want anders vertelt de
       foutcode welke velden er bestaan terwijl de dienst dicht is. */
    const voor = mappen().length;
    zetProductie();
    try {
      for (const body of [{}, { vastgoedtype: 'onzin' }, { email: 'x' }]) {
        const r = await post(body);
        assert.equal(r.status, 503, `body ${JSON.stringify(body)} gaf ${r.status}`);
      }
    } finally { herstel(); }
    assert.equal(mappen().length, voor);
  });

  test('TEGENPROEF · met de testopstelling erbij neemt dezelfde route wél aan', async () => {
    /* ZONDER DEZE TOETS MEET DE VORIGE NIETS. Een route die altijd 503 geeft,
       geeft ook terecht 503. Hier staat VIBE_OMGEVING niet op productie, en
       dan hoort de aanvraag gewoon te worden aangenomen. */
    const r = await post(aanvraag);
    assert.equal(r.status, 202, `de open route gaf ${r.status} in plaats van 202`);
    const body = await r.json();
    assert.equal(body.ok, true);
    assert.ok(body.rapport_id, 'een aangenomen aanvraag hoort een rapport_id te geven');
  });
});
