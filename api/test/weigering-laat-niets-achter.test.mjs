/* ============================================================================
   TOETS — EEN AFGEWEZEN AANVRAAG LAAT GEEN RAPPORTAGE OP SCHIJF ACHTER
   ----------------------------------------------------------------------------
   node --test api/test/weigering-laat-niets-achter.test.mjs

   DE BEVINDING (B5 van de schaalbaarheidsreview, 3 december 2026).
   `api/rapport/index.js` maakte de opslagmap AAN vóór het werk aan de wachtrij
   werd aangeboden, en zette bij een weigering `markeerMislukt()`. Gemeten met
   zes aanvragen tegen een rij van één:

     HTTP 202 × 2, HTTP 503 × 4
     mappen op schijf direct na de burst: {"IN_BEHANDELING":2,"MISLUKT":4}
     wachtrij: mislukt 0, afgewezen 4

   Twee dingen klopten daar niet. ER IS NIETS MISLUKT — de server heeft
   afgewezen, en de wachtrij zei dat zelf met `afgewezen: 4` naast
   `mislukt: 0`. EN ER BLEEF EEN PERSOONSGEGEVEN STAAN: de meta.json van een
   geweigerde aanvraag draagt de straat, het huisnummer en de plaats, en de
   aanvrager kreeg `rapport_id: null`, dus hij kon die map niet opvragen en niet
   laten verwijderen.

   ER GAAT GEEN ENKEL EXTERN VERZOEK UIT. De bronlaag komt uit
   `scripts/qa/privacy/synthetische-bronnen.mjs` via het injectiepunt van
   `bronnen.mjs`, en `globalThis.fetch` laat alleen 127.0.0.1 door — dezelfde
   opstelling als `keten-privacy.test.mjs`. Zonder die grendel zou een toets
   over een VOLLE wachtrij de aangenomen aanvragen wel degelijk naar PDOK, de
   3DBAG en PVGIS sturen.

   WAT HIER NIET WORDT GEËIST, en dat is met opzet: de EINDSTATUS van de twee
   aangenomen aanvragen. Of die GEREED of MISLUKT worden, hangt van de
   PDF-browser en van de kwaliteitspoorten af; een toets die daarop vertrouwt,
   is intermitterend. Geteld wordt het AANTAL mappen tegenover het aantal
   aangenomen aanvragen, en dat is deterministisch.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const OPSLAG = mkdtempSync(join(tmpdir(), 'vibe-weigering-'));
process.env.RAPPORT_OPSLAG = OPSLAG;
process.env.RAPPORT_UITGIFTE_SLEUTEL = 'w'.repeat(48);
process.env.MAIL_MODUS = 'test';
process.env.CRM_MODUS = 'test';
/* De tempogrenzen staan hoog: deze toets meet de weigering door de WACHTRIJ en
   niet de begrenzer per IP. */
process.env.RAPPORT_MAX_PER_IP = '1000';
process.env.RAPPORT_MAX_PER_EMAIL = '1000';
/* Rijlengte 1 en één werker: zo is een volle rij te bereiken met een handvol
   aanvragen in plaats van met eenenvijftig. */
process.env.RAPPORT_RIJLENGTE = '1';
process.env.RAPPORT_GELIJKTIJDIG = '1';

const echteFetch = globalThis.fetch;
const externePogingen = [];
globalThis.fetch = (bron, opties) => {
  const url = typeof bron === 'string' ? bron : (bron?.url || String(bron));
  if (/^https?:\/\/127\.0\.0\.1(:\d+)?\//.test(url)) return echteFetch(bron, opties);
  externePogingen.push(url);
  return Promise.reject(new Error(`EXTERNE AANROEP GEBLOKKEERD in de toets: ${url}`));
};

const B = await import('../../scripts/rapport/bronnen.mjs');
const { maakSynthetischeBronnen, synthetischeAanvraag } = await import('../../scripts/qa/privacy/synthetische-bronnen.mjs');
B._zetHaalVoorTests(maakSynthetischeBronnen().antwoord);

const express = (await import('express')).default;
const opslag = await import('../rapport/opslag.js');
const { maakRapportRoutes } = await import('../rapport/index.js');

let server;
let basis;
let keten;

before(async () => {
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
});

const mappenOpSchijf = () => readdirSync(OPSLAG).filter((naam) => {
  try { return existsSync(join(OPSLAG, naam, 'meta.json')); } catch { return false; }
});

function statussenOpSchijf() {
  const uit = {};
  for (const naam of mappenOpSchijf()) {
    try {
      const meta = JSON.parse(readFileSync(join(OPSLAG, naam, 'meta.json'), 'utf8'));
      const s = meta.status ?? 'ZONDER_STATUS';
      uit[s] = (uit[s] || 0) + 1;
    } catch { /* onleesbaar; telt niet mee */ }
  }
  return uit;
}

async function wachtTot(id, maxMs = 180_000) {
  const tot = Date.now() + maxMs;
  for (;;) {
    const r = await fetch(`${basis}/api/public/site/rapport/${id}`);
    const j = await r.json();
    if (['GEREED', 'ONVOLDOENDE_DATA', 'MISLUKT'].includes(j.status)) return j;
    if (!r.ok) return j;
    if (Date.now() > tot) throw new Error(`rapportage ${id} bleef op ${j.status}`);
    await new Promise((k) => { setTimeout(k, 150); });
  }
}

/* ========================================================================== */
describe('zes aanvragen tegen een wachtrij van één', () => {
  let antwoorden;
  let directNaDeBurst;

  before(async () => {
    antwoorden = await Promise.all([0, 1, 2, 3, 4, 5].map(async (n) => {
      const r = await fetch(`${basis}/api/public/site/rapport`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'Idempotency-Key': `weigering-${n}` },
        body: JSON.stringify(synthetischeAanvraag(5100 + n, 'weigering')),
      });
      return { http: r.status, ...(await r.json()) };
    }));
    /* DE METING STAAT HIER EN NIET AAN HET EIND. Direct na de burst is de
       opslag op haar drukst; wachten tot de aangenomen aanvragen klaar zijn,
       zou de MISLUKT-mappen van de weigeringen laten samenvallen met een
       rapportage die onderweg werkelijk is misgegaan. */
    directNaDeBurst = statussenOpSchijf();
  });

  after(async () => {
    /* Het aangenomen werk uitlopen, zodat er geen rapportage half op schijf
       staat als deze toets afsluit. */
    for (const a of antwoorden.filter((x) => x.http === 202 && x.rapport_id)) {
      try { await wachtTot(a.rapport_id); } catch { /* het geduld was op */ }
    }
  });

  test('de rij raakte werkelijk vol — anders meet deze toets niets', () => {
    const afgewezen = antwoorden.filter((a) => a.http === 503);
    assert.ok(afgewezen.length >= 1,
      `geen enkele aanvraag is afgewezen: ${JSON.stringify(antwoorden.map((a) => a.http))}`);
    for (const a of afgewezen) assert.equal(a.fout, 'druk');
  });

  test('een afgewezen aanvraag krijgt GEEN rapport_id — dat was en blijft zo', () => {
    /* Dit hoort zo te blijven: een id uitgeven voor werk dat is afgewezen, zou
       een rapportage beloven die nooit komt. Het is wél de reden dat een
       achtergebleven map onopvraagbaar is, en dus de reden dat hij weg moet. */
    for (const a of antwoorden.filter((x) => x.http === 503)) {
      assert.equal(a.rapport_id, undefined);
    }
  });

  test('NAAD · er staan precies zoveel mappen op schijf als er aanvragen zijn AANGENOMEN', () => {
    const aangenomen = antwoorden.filter((a) => a.http === 202).length;
    const afgewezen = antwoorden.filter((a) => a.http === 503).length;
    const mappen = mappenOpSchijf().length;
    assert.equal(mappen, aangenomen,
      `er staan ${mappen} mappen op schijf bij ${aangenomen} aangenomen en ${afgewezen} afgewezen `
      + `aanvragen; statussen direct na de burst: ${JSON.stringify(directNaDeBurst)}`);
  });

  test('NAAD · geen enkele weigering heeft een MISLUKT-map met een adres achtergelaten', () => {
    /* De oude meting gaf hier {"IN_BEHANDELING":2,"MISLUKT":4}. Een weigering
       is geen mislukking, en een afgewezen aanvraag hoort geen straat, geen
       huisnummer en geen plaats achter te laten. */
    const mislukt = (directNaDeBurst.MISLUKT || 0);
    assert.equal(mislukt, 0,
      `${mislukt} weigering(en) lieten een MISLUKT-map achter: ${JSON.stringify(directNaDeBurst)}`);
  });

  test('NAAD · de wachtrij telt de weigeringen als AFGEWEZEN en niet als MISLUKT', () => {
    const afgewezen = antwoorden.filter((a) => a.http === 503).length;
    const w = keten.wachtrij.toestand();
    assert.equal(w.afgewezen, afgewezen,
      'de teller `afgewezen` van de wachtrij komt niet overeen met het aantal 503-antwoorden');
    assert.equal(w.aangeboden, antwoorden.filter((a) => a.http === 202).length,
      'de teller `aangeboden` komt niet overeen met het aantal 202-antwoorden');
  });

  test('een nieuwe poging na een weigering is een NIEUWE aanvraag en geen herhaling', () => {
    /* De idempotentiesleutel van een afgewezen aanvraag wordt vrijgegeven. Bleef
       hij staan, dan kreeg de aanvrager tien minuten lang `herhaling: true`
       zonder rapport_id voor iets wat nooit heeft bestaan. */
    const geweigerd = antwoorden.find((a) => a.http === 503);
    assert.ok(geweigerd, 'er is geen geweigerde aanvraag om op te volgen');
    return fetch(`${basis}/api/public/site/rapport`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'Idempotency-Key': `weigering-${antwoorden.indexOf(geweigerd)}`,
      },
      body: JSON.stringify(synthetischeAanvraag(5100 + antwoorden.indexOf(geweigerd), 'weigering')),
    }).then(async (r) => {
      const j = await r.json();
      assert.notEqual(j.herhaling, true,
        'een afgewezen aanvraag wordt bij een nieuwe poging als herhaling erkend');
    });
  });

  test('er is geen enkel extern verzoek gedaan', () => {
    assert.deepEqual(externePogingen, [],
      `deze toets heeft externe bronnen aangeroepen: ${externePogingen.join(', ')}`);
  });

  test('de opslaglaag kent geen enkele verwijsvorm naar een verwijderde map', () => {
    /* `lijst()` voert geen mappen op die niet bestaan, en `overgeslagen` blijft
       nul: een opgeruimde weigering is geen onleesbare meta. */
    const l = opslag.lijst({});
    assert.equal(l.overgeslagen, 0,
      'er staan onleesbare mappen in de opslag; een opruiming heeft een halve map achtergelaten');
    assert.equal(l.totaal, mappenOpSchijf().length);
  });
});
