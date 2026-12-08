/* ============================================================================
   TOETS — DE MISLUKTE OPVOLGING IS VOOR EEN MENS ZICHTBAAR, EN DE UITKOMST
            HEEFT EEN AANROEPER
   ----------------------------------------------------------------------------
   TWEE GEMETEN GATEN, beide in dezelfde naad tussen `api/rapport/opvolging.js`
   en `beheer/`.

   1. G-b6bdba8e — `openstaandeFouten()` HAD GEEN PRODUCTIE-AANROEPER. De kop
      van `opvolging.js` voert die functie op als "de plek waar mislukkingen
      zichtbaar worden", maar buiten de testbestanden riep niets hem aan:
      `GET /niveaus/:id/opvolging` leverde alleen `plan`. Een mislukte mail of
      een mislukte CRM-doorgifte stond daardoor in het grootboek op schijf en
      nergens op een scherm. Het opvolgPANEEL zelf bestaat wél — dat deel van
      het gat is in de reparatieronde van §4 gedicht, en deze toets meet dat
      ook, zodat de telling niet op een aanname rust.

   2. G-231c2ac1, tweede helft — de nieuwe route `POST /niveaus/:id/uitkomst`
      stond achter de beheergrendel ZONDER aanroeper in het scherm. Dat is
      precies wat `beheer-dashboard-ontsluiting.test.mjs` E2 bewaakt, en die
      poort vuurde meteen. Het antwoord is een aanroeper en niet een zwakkere
      poort.

   DE TOETS LEEST DE SCHERMCODE ZONDER COMMENTAAR. Een poort die zijn eigen
   beschrijving leest, is in deze boom negen keer fout gegaan; `zonderCommentaar()`
   uit `scripts/qa/statisch.mjs` is daar het antwoord op.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

const HIER = dirname(fileURLToPath(import.meta.url));

/* DE OPSLAGMAP STAAT VAST VÓÓR DE IMPORT VAN `opslag.js`: die leest
   `RAPPORT_OPSLAG` bij het laden van de module. Een toets die de variabele
   later zet, schrijft in de echte opslag van deze machine. */
const WERKMAP = mkdtempSync(join(tmpdir(), 'vibe-opvolgpaneel-'));
process.env.RAPPORT_OPSLAG = WERKMAP;

const SLEUTEL = randomBytes(16).toString('hex');

const express = (await import('express')).default;
const opslag = await import('../rapport/opslag.js');
const beheer = await import('../rapport/beheer.js');
const { maakNiveauRoutes } = await import('../rapport/intern-niveaus.js');
const { zonderCommentaar } = await import('../../scripts/qa/statisch.mjs');

const SCHERMPAD = join(HIER, '..', '..', 'beheer', 'beheer.js');
const schermcode = () => zonderCommentaar(readFileSync(SCHERMPAD, 'utf8'));

let server;
let basis;
let rapportId;
const metSleutel = { authorization: `Bearer ${SLEUTEL}`, 'content-type': 'application/json' };

async function vraag(pad, opties = {}) {
  const r = await fetch(`${basis}${pad}`, opties);
  let json = null;
  try { json = await r.json(); } catch { /* geen JSON */ }
  return { status: r.status, json };
}

before(async () => {
  const app = express();
  app.use(express.json({ limit: '4mb' }));
  app.use('/api/intern/beheer', beheer.sleutelgrendel(SLEUTEL), maakNiveauRoutes({}));
  await new Promise((klaar) => {
    server = app.listen(0, '127.0.0.1', () => {
      basis = `http://127.0.0.1:${server.address().port}`;
      klaar();
    });
  });

  rapportId = opslag.nieuwId();
  opslag.maakAan(rapportId, {
    vastgoedtype: 'bedrijfspand', rol: 'eigenaar',
    straat: 'Utrechtseweg', huisnummer: '310', plaats: 'Arnhem',
  });
});

after(() => {
  server?.close();
  rmSync(WERKMAP, { recursive: true, force: true });
});

/* ========================================================================== */
describe('de mislukte opvolging is voor een mens zichtbaar', () => {
  test('de opvolgroute levert de openstaande fouten mee, als lijst', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/opvolging`, { headers: metSleutel });
    assert.equal(a.status, 200, JSON.stringify(a.json));
    assert.ok(Object.hasOwn(a.json, 'openstaande_fouten'),
      'de route levert `openstaande_fouten` niet; dan heeft openstaandeFouten() nog geen aanroeper '
      + 'buiten zijn eigen toets, terwijl de kop van opvolging.js hem opvoert als de plek waar '
      + 'mislukkingen zichtbaar worden');
    assert.ok(Array.isArray(a.json.openstaande_fouten), 'openstaande_fouten hoort een lijst te zijn');
    /* OP EEN VERS DOSSIER IS DE LIJST LEEG, en dat is een MEETWAARDE en geen
       ontbrekende meting: er is nog niets afgegaan dat kon mislukken. De
       route zegt dat zelf, zodat een leeg paneel niet als storing leest. */
    assert.deepEqual(a.json.openstaande_fouten, []);
    assert.ok(a.json.waarom_geen_openstaande_fouten,
      'een lege lijst zonder reden leest als een mislukte meting');
  });

  test('het scherm roept de opvolgroute aan en rendert de openstaande fouten', () => {
    const code = schermcode();
    assert.match(code, /\/niveaus\/\$\{id\}\/opvolging/,
      'het beheerscherm haalt het opvolgplan niet op');
    assert.match(code, /openstaande_fouten/,
      'het scherm leest `openstaande_fouten` niet; dan staat een mislukte doorgifte nog steeds '
      + 'uitsluitend in het grootboek op schijf');
  });
});

/* ========================================================================== */
describe('de commerciële uitkomst heeft een aanroeper in het scherm', () => {
  test('het scherm roept POST /niveaus/:id/uitkomst aan', () => {
    const code = schermcode();
    assert.match(code, /\/niveaus\/\$\{id\}\/uitkomst/,
      'de route POST /niveaus/:id/uitkomst staat achter de beheergrendel zonder aanroeper. '
      + 'Dat is precies wat E2 van beheer-dashboard-ontsluiting.test.mjs weigert, en het antwoord '
      + 'is een aanroeper en niet een zwakkere poort.');
  });

  test('het scherm biedt beide uitkomstsoorten en een veld voor de opdrachtwaarde', () => {
    const code = schermcode();
    assert.match(code, /GEWONNEN/, 'het scherm kent de uitkomst GEWONNEN niet');
    assert.match(code, /VERLOREN/, 'het scherm kent de uitkomst VERLOREN niet');
    assert.match(code, /opdrachtwaarde_excl/,
      'zonder veld voor de opdrachtwaarde kan een gewonnen opdracht niet worden vastgelegd, en dan '
      + 'weigert de overgang naar GEWONNEN altijd');
  });

  test('de route werkt over HTTP en weigert nul euro met een eigen reden', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/uitkomst`, {
      method: 'POST',
      headers: metSleutel,
      body: JSON.stringify({ soort: 'GEWONNEN', door: 'de toets', opdrachtwaarde_excl: 0 }),
    });
    assert.equal(a.status, 422, JSON.stringify(a.json));
    assert.match(a.json.waarom, /nul/);
  });

  test('een geldige uitkomst wordt vastgelegd en de route zegt welke eindstand nu kan', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/uitkomst`, {
      method: 'POST',
      headers: metSleutel,
      body: JSON.stringify({ soort: 'GEWONNEN', door: 'de toets', opdrachtwaarde_excl: 184500 }),
    });
    assert.equal(a.status, 200, JSON.stringify(a.json));
    assert.equal(a.json.uitkomst.opdrachtwaarde_excl, 184500);
    assert.ok(Array.isArray(a.json.kan_verzetten_naar));
    /* DIT DOSSIER STAAT OP RAPPORTAGE_VERSTREKT, dus GEWONNEN kan hier NIET:
       de uitkomst vastleggen is niet hetzelfde als de stand verzetten, en de
       enige poort blijft `mag()`. */
    assert.equal(a.json.kan_verzetten_naar.includes('GEWONNEN'), false,
      'een vastgelegde uitkomst mag de overgangstabel niet omzeilen');
  });
});
