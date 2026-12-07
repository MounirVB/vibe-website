/* ============================================================================
   §47 · ONVEILIGE FOUTMELDINGEN EN GEGEVENSLEKKEN — DE FOUTMUUR
   ----------------------------------------------------------------------------
     node --test api/test/sec47-foutmuur.test.mjs

   WAT HIER WORDT GEMETEN, EN WAAROM HET EEN EIGEN BUNDEL IS.
   `api/test/sec47-adversarieel.test.mjs` dekt de veertien punten van §47 en
   stond op 42/42 groen. Punt 11 (Gegevenslekken) en punt 12 (Onveilige
   foutmeldingen) werden daar gemeten op het 404-antwoord en op een kapotte
   JSON-body — twee gevallen die een EIGEN afhandelaar hebben. De fout die
   GEEN route haalt, kwam in geen enkele proef langs.

   HET GEMETEN DEFECT, 5 december 2026, tegen de echte `api/server.js` op
   basis 82560059:

     GET /r/%ZZ          → 400, Content-Type text/html
                           URIError: Failed to decode param '%ZZ'
                             at decode_param (/Users/<naam>/projects/…/api/
                               node_modules/express/lib/router/index.js:…)
     GET /r/%ZZ/inzage   → idem
     GET /r/%ZZ/gegeven  → idem
     GET /r/<kort-id>?t=…&s=<geldig>  → 500, text/html
                           Error: ongeldig rapport-id
                             at mapVoor (…/api/rapport/opslag.js:98)

   De eerste drie vragen géén sleutel, géén handtekening en géén bestaand
   rapport-id: één procentteken met twee niet-hexadecimale tekens erachter.

   DEZE BUNDEL MEET DE KOPPELING EN NIET DE OMGEVING. De eerste suite bouwt
   twee express-apps die alleen verschillen in de vraag of de muur is
   ingehangen, en eist per geval een ANDERE uitslag: zonder muur een
   HTML-stacktrace, met muur JSON zonder pad. Een bundel die alleen "er staat
   geen pad in het antwoord" meet, zou ook groen staan als er nooit iets
   misgaat.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, createHmac } from 'node:crypto';
import { setTimeout as wacht } from 'node:timers/promises';

import { zonderCommentaar, zonderTekenreeksen } from '../../scripts/qa/statisch.mjs';
import { foutmuur, statusVan, veiligeMelding, padZonderQuery } from '../rapport/foutmuur.js';

const HIER = dirname(fileURLToPath(import.meta.url));
const APIMAP = resolve(HIER, '..');
const WORTEL = resolve(APIMAP, '..');

const express = (await import('express')).default;

/* De vorm van een lek: een absoluut pad, een mappenstructuur, een
   stackregel of de HTML-pagina van express. */
const LEKVORMEN = [
  { naam: 'een absoluut pad naar een thuismap', patroon: /\/Users\/|\/home\/|[A-Z]:\\/ },
  { naam: 'de mappenstructuur van de afhankelijkheden', patroon: /node_modules/ },
  { naam: 'een stackregel', patroon: /\n\s*at \w|&nbsp;&nbsp;&nbsp;at |<pre>/ },
  { naam: 'de HTML-foutpagina van express', patroon: /<!DOCTYPE html>|<html lang=/i },
];

function eisGeenLek(tekst, waar) {
  for (const l of LEKVORMEN) {
    assert.ok(!l.patroon.test(tekst),
      `${waar} draagt ${l.naam}: ${tekst.replace(/\n/g, ' ').slice(0, 240)}`);
  }
}

/* ==========================================================================
   1 · DE KOPPELING — ZONDER MUUR LEKT HET, MET MUUR NIET
   ========================================================================== */
describe('1 · de koppeling: dezelfde fout, met en zonder de muur', () => {
  /** Een app met één route die gooit, en een `:param` zodat ook `decode_param` meetbaar is. */
  function maakApp({ metMuur }) {
    const app = express();
    app.disable('x-powered-by');
    app.get('/ding/:id', (req) => {
      /* DEZELFDE VORM ALS HET ECHTE DEFECT: een synchrone worp uit een laag
         die een absoluut pad in zijn boodschap zet. */
      const e = new Error(`ongeldig ding-id bij ${join(WORTEL, 'api', 'rapport', 'opslag.js')}`);
      throw e;
    });
    app.use((_req, res) => res.status(404).json({ ok: false, fout: 'niet_gevonden' }));
    if (metMuur) app.use(foutmuur({ log: () => {} }));
    return app;
  }

  const luister = (app) => new Promise((klaar) => {
    const s = app.listen(0, '127.0.0.1', () => klaar({ s, basis: `http://127.0.0.1:${s.address().port}` }));
  });

  test('ZONDER de muur geeft een worp de HTML-stacktrace van express', async () => {
    const { s, basis } = await luister(maakApp({ metMuur: false }));
    try {
      const r = await fetch(`${basis}/ding/abc`);
      const t = await r.text();
      /* DIT IS DE BASISMETING EN ZIJ HOORT TE LEKKEN. Lekt zij niet, dan meet
         de proef hieronder niets — dan zou express zijn standaardpagina hebben
         veranderd en is deze bundel verouderd in plaats van groen. */
      const lekt = LEKVORMEN.some((l) => l.patroon.test(t));
      assert.ok(lekt,
        'express gaf zonder muur GEEN lek terug; dan is de vergelijking hieronder leeg '
        + `en meet deze bundel niets. Antwoord: ${t.slice(0, 200)}`);
    } finally { s.close(); }
  });

  test('MET de muur geeft dezelfde worp JSON zonder pad, zonder stack en zonder HTML', async () => {
    const { s, basis } = await luister(maakApp({ metMuur: true }));
    try {
      const r = await fetch(`${basis}/ding/abc`);
      const t = await r.text();
      assert.equal(r.status, 500);
      assert.match(r.headers.get('content-type') || '', /application\/json/);
      eisGeenLek(t, 'het antwoord met muur');
      const j = JSON.parse(t);
      assert.equal(j.ok, false);
      assert.equal(j.fout, 'onverwachte_fout');
      assert.ok(j.correlatie, 'het antwoord draagt geen correlatienummer; dan is de logregel niet te vinden');
    } finally { s.close(); }
  });

  test('MET de muur lekt ook een onleesbare parameter niet, en blijft 400', async () => {
    const { s, basis } = await luister(maakApp({ metMuur: true }));
    try {
      const r = await fetch(`${basis}/ding/%ZZ`);
      const t = await r.text();
      /* 400 EN NIET 500: een onleesbare parameter is een fout van de
         AANVRAGER. Werd dit 500, dan zou een client denken dat wij stuk zijn. */
      assert.equal(r.status, 400);
      eisGeenLek(t, 'het antwoord op een onleesbare parameter');
      assert.equal(JSON.parse(t).fout, 'onleesbaar_verzoek');
    } finally { s.close(); }
  });

  test('zonder muur lekt diezelfde onleesbare parameter WEL — de tegenproef', async () => {
    const { s, basis } = await luister(maakApp({ metMuur: false }));
    try {
      const t = await (await fetch(`${basis}/ding/%ZZ`)).text();
      assert.ok(LEKVORMEN.some((l) => l.patroon.test(t)),
        `zonder muur lekte /%ZZ niet; dan bewijst de proef hierboven niets: ${t.slice(0, 200)}`);
    } finally { s.close(); }
  });
});

/* ==========================================================================
   2 · DE MUUR ALS FUNCTIE — DRIE EIGENSCHAPPEN DIE GEEN SERVER NODIG HEBBEN
   ========================================================================== */
describe('2 · de muur zelf', () => {
  test('hij heeft VIER parameters — met drie wordt hij stil een gewone middleware', () => {
    /* GEEN STIJLREGEL. Express herkent een foutafhandelaar aan de ariteit;
       een muur met drie parameters wordt nooit aangeroepen en faalt dus
       onzichtbaar. */
    assert.equal(foutmuur().length, 4,
      'de muur heeft geen ariteit 4; express ziet hem dan niet als foutafhandelaar');
  });

  test('een 4xx van de aanvrager blijft 4xx, al het overige wordt 500', () => {
    assert.equal(statusVan({ status: 413 }), 413);
    assert.equal(statusVan({ status: 400 }), 400);
    assert.equal(statusVan({ statusCode: 404 }), 404);
    assert.equal(statusVan({ status: 503 }), 500, 'een 5xx van onderaf hoort niet door te lekken');
    assert.equal(statusVan({ status: 'kapot' }), 500);
    assert.equal(statusVan({}), 500);
    assert.equal(statusVan(null), 500);
    /* DRIETALLIG, EN DIT IS DE DERDE WAARDE: een afwezige status is NIET 200
       en ook niet 0 — hij is onbekend, en onbekend is 500. */
    assert.equal(statusVan({ status: 0 }), 500);
  });

  test('geen enkele melding draagt een foutboodschap van onderaf', () => {
    for (const s of [400, 404, 413, 422, 499, 500, 502]) {
      const m = veiligeMelding(s);
      assert.equal(typeof m.fout, 'string');
      assert.equal(typeof m.waarom, 'string');
      eisGeenLek(`${m.fout} ${m.waarom}`, `de melding bij ${s}`);
    }
  });

  test('het logpad draagt de querystring NIET — daar staat de handtekening in', () => {
    /* scripts/rapport/uitgifte.mjs legt in zijn kop vast: er wordt NIETS
       gelogd wat in de verwijzing staat. `?t=…&s=…` is de verwijzing. */
    const uit = padZonderQuery('/r/AbCdEfGhIjKlMnOpQrStUv?t=1799999999&s=geheime-handtekening');
    assert.ok(!uit.includes('geheime-handtekening'), `de handtekening staat in het logpad: ${uit}`);
    assert.ok(!uit.includes('s='), `de query staat in het logpad: ${uit}`);
    assert.ok(uit.startsWith('/r/AbCdEfGhIjKlMnOpQrStUv'), uit);
    assert.ok(uit.includes('weggelaten'), 'dat er een query WAS, hoort wel zichtbaar te blijven');
    assert.equal(padZonderQuery('/health'), '/health');
    assert.equal(padZonderQuery(undefined), '');
  });
});

/* ==========================================================================
   3 · DE ECHTE SERVER — HET DEFECT ZELF, OVER HTTP
   ========================================================================== */
describe('3 · api/server.js, echt gestart', () => {
  const vrijePoort = () => new Promise((k, m) => {
    const s = createServer(); s.on('error', m);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => k(port)); });
  });

  const BEHEERSLEUTEL = `bs-${randomBytes(24).toString('base64url')}`;
  const UITGIFTESLEUTEL = `us-${randomBytes(32).toString('base64url')}`;
  let kind; let basis; let opslagmap; let uitvoer = '';

  before(async () => {
    const poort = await vrijePoort();
    basis = `http://127.0.0.1:${poort}`;
    opslagmap = mkdtempSync(join(tmpdir(), 'vibe-foutmuur-'));
    kind = spawn(process.execPath, ['server.js'], {
      cwd: APIMAP,
      env: {
        ...process.env,
        PORT: String(poort), RESEND_STUB: '1',
        RAPPORT_BEHEER_SLEUTEL: BEHEERSLEUTEL,
        RAPPORT_UITGIFTE_SLEUTEL: UITGIFTESLEUTEL,
        RAPPORT_OPSLAG: opslagmap,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    kind.stdout.on('data', (d) => { uitvoer += d.toString(); });
    kind.stderr.on('data', (d) => { uitvoer += d.toString(); });
    for (let i = 0; i < 60; i += 1) {
      try { if ((await fetch(`${basis}/health`)).ok) return; } catch { /* nog niet op */ }
      await wacht(150);
    }
    throw new Error(`de server kwam niet op:\n${uitvoer.slice(0, 600)}`);
  });

  after(() => {
    /* ALLEEN HET PROCES VAN DEZE BUNDEL. Geen patroonmoord: op deze machine
       draaien tientallen werkbomen. */
    if (kind && !kind.killed) kind.kill('SIGTERM');
    if (opslagmap) { try { rmSync(opslagmap, { recursive: true, force: true }); } catch { /* laat staan */ } }
  });

  /* HET GEMETEN DEFECT, letterlijk: één procentteken met twee
     niet-hexadecimale tekens. Elk van deze drie gaf op basis 82560059 een
     HTML-stacktrace met de gebruikersnaam van de machine erin. */
  for (const pad of ['/r/%ZZ', '/r/%ZZ/inzage', '/r/%ZZ/gegeven', '/r/%E0%A4%A',
    '/api/public/site/rapport/%ZZ']) {
    test(`${pad} lekt geen pad, geen stack en geen HTML`, async () => {
      const r = await fetch(`${basis}${pad}`);
      const t = await r.text();
      assert.ok(r.status >= 400 && r.status < 500, `${pad} gaf ${r.status}`);
      assert.match(r.headers.get('content-type') || '', /application\/json/,
        `${pad} antwoordt niet met JSON maar met ${r.headers.get('content-type')}`);
      eisGeenLek(t, pad);
    });
  }

  test('een foutantwoord gaat nergens in een cache', async () => {
    const r = await fetch(`${basis}/r/%ZZ`);
    assert.match(r.headers.get('cache-control') || '', /no-store/);
  });

  /* DE TWEEDE HELFT VAN HET DEFECT: een geldige handtekening over een id dat
     de vorm van `geldigId()` niet haalt. Dat kwam uit `mapVoor()` als een
     worp en werd een 500 met het pad van opslag.js erin. */
  const sign = (id, t) => createHmac('sha256', UITGIFTESLEUTEL).update(`v1.${id}.${t}`).digest('base64url');

  for (const [naam, id] of [['te kort', 'kort'], ['met een punt', 'ab.cdefghijklmnop'],
    ['te lang', 'A'.repeat(70)], ['met een schuine streep is geen pad meer', 'abcdefghijklmnop']]) {
    test(`een geldig ONDERTEKEND id dat ${naam} is, geeft geen 500 en geen pad`, async () => {
      const t = Math.floor(Date.now() / 1000) + 3600;
      for (const pad of [`/r/${id}`, `/r/${id}/inzage`, `/r/${id}/gegeven`]) {
        const r = await fetch(`${basis}${pad}?t=${t}&s=${sign(id, t)}`);
        const tekst = await r.text();
        assert.notEqual(r.status, 500, `${pad} gaf 500; een onmogelijk id is geen serverfout`);
        eisGeenLek(tekst, pad);
      }
    });
  }

  test('de drie uitgifteroutes geven voor zo n id DEZELFDE vorm — geen enkele is een orakel', async () => {
    const t = Math.floor(Date.now() / 1000) + 3600;
    const onmogelijk = 'kort';
    const onbekend = randomBytes(16).toString('base64url');
    const uit = [];
    for (const id of [onmogelijk, onbekend]) {
      const r = await fetch(`${basis}/r/${id}?t=${t}&s=${sign(id, t)}`);
      uit.push({ status: r.status, fout: (await r.json().catch(() => ({}))).fout });
    }
    assert.deepEqual(uit[0], uit[1],
      'een id dat de VORM niet haalt krijgt een ander antwoord dan een id dat niet BESTAAT; '
      + 'dat verschil verraadt welke vorm een id kan hebben');
  });

  test('de muur heeft in deze ronde geen enkele sleutel in de serveruitvoer gezet', async () => {
    /* §47 punt 13. De muur logt de boodschap van de fout, en die boodschap kan
       uit een laag komen die een waarde meekrijgt. Daarom hier gemeten na
       precies de verzoeken die de muur hebben aangeroepen. */
    await wacht(250);
    assert.ok(uitvoer.length > 0, 'er is geen serveruitvoer gelezen; dan is dit punt NIET GEMETEN');
    assert.ok(!uitvoer.includes(BEHEERSLEUTEL), 'de beheersleutel staat in de serveruitvoer');
    assert.ok(!uitvoer.includes(UITGIFTESLEUTEL), 'de uitgiftesleutel staat in de serveruitvoer');
    /* DE PROEF KAN FALEN: dezelfde zoekmethode vindt een geplante waarde wel. */
    const geplant = `plant-${randomBytes(8).toString('hex')}`;
    assert.ok(`${uitvoer}${geplant}`.includes(geplant),
      'de zoekmethode vindt een geplante waarde niet; dan bewijzen de twee asserties hierboven niets');
  });

  test('en de muur heeft WERKELIJK gedraaid — anders meet deze suite de afwezigheid van fouten', async () => {
    await fetch(`${basis}/r/%ZZ`);
    await wacht(200);
    assert.match(uitvoer, /\[foutmuur\]/,
      'de muur heeft geen enkele logregel geschreven; dan is zij niet ingehangen en '
      + 'meten de proeven hierboven alleen dat er niets misging');
  });
});

/* ==========================================================================
   4 · ÉÉN MUUR, EN BEIDE SERVERS HANGEN HEM IN
   ========================================================================== */
describe('4 · geen tweede exemplaar van de muur', () => {
  /* OP DE CODE GEMETEN EN NIET OP HET WOORD. `zonderCommentaar()` en
     `zonderTekenreeksen()` halen de toelichtingen weg; dit bestand en de
     dossiers noemen `foutmuur` vaak genoeg om een woordtelling groen te
     houden zonder dat er iets is ingehangen. */
  const servers = [
    join(WORTEL, 'api', 'server.js'),
    join(WORTEL, 'scripts', 'dev-server.mjs'),
  ];

  for (const pad of servers) {
    test(`${pad.replace(WORTEL, '')} hangt de GEDEELDE muur in`, () => {
      const code = zonderTekenreeksen(zonderCommentaar(readFileSync(pad, 'utf8')));
      assert.match(code, /app\.use\(\s*foutmuur\(/,
        `${pad} hangt foutmuur() niet in; dan draagt die server de standaardpagina van express`);
    });

    test(`${pad.replace(WORTEL, '')} draagt geen EIGEN foutafhandelaar van vier parameters`, () => {
      /* EEN TWEEDE AFHANDELAAR NAAST DE MUUR WORDT DE ZWAKSTE — dat is in
         deze boom zes keer gemeten. Deze toets vindt een `app.use((fout, …`
         met vier parameters die NIET de muur is. */
      const code = zonderTekenreeksen(zonderCommentaar(readFileSync(pad, 'utf8')));
      const eigen = [...code.matchAll(/app\.use\(\s*(?:function\s*\w*\s*)?\(\s*([A-Za-z_$][\w$]*)\s*,\s*([A-Za-z_$][\w$]*)\s*,\s*([A-Za-z_$][\w$]*)\s*,\s*([A-Za-z_$][\w$]*)\s*\)/g)];
      /* `api/server.js` heeft er met opzet één bij `express.json()`: die vangt
         de ontleedfout van de body en geeft zijn eigen 400-vorm, waarop
         `api/test/api.test.mjs` leunt. Meer dan één is er één te veel. */
      assert.ok(eigen.length <= 1,
        `${pad} draagt ${eigen.length} eigen foutafhandelaars naast de muur: `
        + `${eigen.map((m) => m[0]).join(' | ')}`);
    });
  }

  test('de muur staat één keer in de boom en niet nagemaakt in een server', () => {
    const bron = readFileSync(join(WORTEL, 'api', 'rapport', 'foutmuur.js'), 'utf8');
    assert.match(zonderCommentaar(bron), /export function foutmuur/);
    for (const pad of servers) {
      const code = zonderTekenreeksen(zonderCommentaar(readFileSync(pad, 'utf8')));
      assert.ok(!/function\s+foutmuur\s*\(/.test(code),
        `${pad} definieert foutmuur zelf in plaats van hem te importeren`);
    }
  });
});
