/* ============================================================================
   TOETS — DE GEADVERTEERDE PORTEFEUILLEGRENS IS OOK DE AFGEDWONGEN GRENS
   ----------------------------------------------------------------------------
   node --test api/test/portefeuillegrens.test.mjs

   DE BEVINDING (B4 van de schaalbaarheidsreview, 3 december 2026). De
   droogloop van `/api/intern/beheer/portefeuille` adverteerde
   `max_bytes: 2097152`, en gemeten op de ontwikkelserver kwam de grootste
   AANGENOMEN lijst uit op 7.951 bytes: een factor 256 die onbereikbaar was. De
   413 kwam niet van de route maar van `express.json({ limit: '8kb' })`, die in
   `scripts/dev-server.mjs` en `api/server.js` VÓÓR deze router staat. Een
   middleware die het lichaam al heeft geweigerd, laat een route-eigen plafond
   nooit aan bod komen.

   DAAROM STAAT DIE 8 kB-ONTLEDER OOK IN DEZE TOETS. Zonder hem meet de toets
   een opstelling die in geen enkele server bestaat, en zou de reparatie groen
   zijn zonder iets te bewijzen. De grens die hier wordt gemeten, is de grens
   die een klant werkelijk tegenkomt.

   ER GAAT NIETS NAAR BUITEN. De portefeuilleroute doet geen enkel extern
   verzoek; er is alleen 127.0.0.1 op een door het besturingssysteem gekozen
   poort, en er wordt niets op schijf bewaard.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/* De opslagmap moet VOOR de import van `opslag.js` vaststaan: die leest
   `RAPPORT_OPSLAG` bij het laden van de module. Deze route bewaart niets, maar
   een module die de echte opslag van deze machine aanwijst, is een risico dat
   een toets niet hoort te nemen. */
const WERKMAP = mkdtempSync(join(tmpdir(), 'vibe-portefeuillegrens-'));
process.env.RAPPORT_OPSLAG = WERKMAP;

const express = (await import('express')).default;
const niveaus = await import('../rapport/intern-niveaus.js');
const { maakNiveauRoutes, MAX_PORTEFEUILLE_BYTES } = niveaus;

/* DE INHOUDSSOORT STAAT HIER ALS LITERAL, en dat is geen verdubbeling maar een
   grendel op deze toets zelf. Mijn eerste versie bouwde elk verzoek met de
   geëxporteerde constante, en op code waar die constante niet bestond werd de
   kopregel `content-type: undefined` en matchte `new RegExp(undefined)` —
   dat is `/(?:)/` — op elke tekst. Twee toetsen werden daardoor groen op een
   route die niets van een CSV-inhoudssoort wist. Wat de route exporteert, wordt
   hieronder apart tegen deze literal gemeten. */
const CSV_SOORT = 'text/csv';

let server;
let basis;

before(async () => {
  const app = express();
  /* EXACT DE REGEL UIT DE ECHTE SERVERS. Zie de kop. */
  app.use(express.json({ limit: '8kb' }));
  app.use('/api/intern/beheer', maakNiveauRoutes({}));
  await new Promise((k) => { server = app.listen(0, '127.0.0.1', k); });
  basis = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((k) => server.close(k));
  try { rmSync(WERKMAP, { recursive: true, force: true }); } catch { /* laat staan */ }
});

/** Een CSV van `rijen` panden, met elke tiende een dubbele. */
function csvVan(rijen) {
  const uit = ['straat,huisnummer,postcode,plaats,type'];
  for (let i = 0; i < rijen; i += 1) {
    const k = i % 10 === 0 ? i - 1 : i;
    uit.push(`Teststraat ${k % 500},${(k % 180) + 1},${3000 + (k % 999)}AB,Rotterdam,kantoor`);
  }
  return uit.join('\n');
}

/**
 * Een CSV van exact `bytes` bytes, met lege regels als opvulling.
 *
 * ALLES IS ASCII, dus de tekenlengte IS de bytelengte. Dat wordt onderaan
 * nagemeten in plaats van aangenomen: een niet-ASCII teken in deze opbouw zou
 * de maat verschuiven en dan zou de toets een andere grens meten dan hij zegt.
 */
function csvVanExact(bytes) {
  const delen = ['straat,huisnummer,postcode,plaats,type'];
  let lengte = delen[0].length;
  for (let i = 0; ; i += 1) {
    const k = i % 10 === 0 ? i - 1 : i;
    const regel = `Teststraat ${k % 500},${(k % 180) + 1},${3000 + (k % 999)}AB,Rotterdam,kantoor`;
    if (lengte + 1 + regel.length > bytes) break;
    delen.push(regel);
    lengte += 1 + regel.length;
  }
  const csv = delen.join('\n') + '\n'.repeat(bytes - lengte);
  assert.equal(Buffer.byteLength(csv, 'utf8'), bytes, 'de opbouw van de CSV is geen exacte maat');
  return csv;
}

const alsCsv = (csv) => fetch(`${basis}/api/intern/beheer/portefeuille`, {
  method: 'POST', headers: { 'content-type': CSV_SOORT }, body: csv,
});
const alsJson = (body) => fetch(`${basis}/api/intern/beheer/portefeuille`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});

/* ========================================================================== */
describe('de droogloop adverteert per weg welk plafond geldt', () => {
  let droog;
  before(async () => { droog = await (await alsJson({ droog: true })).json(); });

  test('zij noemt een eigen inhoudssoort voor de lijst', () => {
    assert.equal(droog.ok, true);
    /* EERST DE EXPORT, dan de droogloop. Een route zonder eigen inhoudssoort
       exporteert `undefined`, en dan zouden twee `undefined` gelijk zijn en de
       toets groen worden op een route die niets weet. */
    assert.equal(niveaus.PORTEFEUILLE_INHOUDSSOORT, CSV_SOORT,
      'de route exporteert geen eigen inhoudssoort voor een objectlijst');
    assert.equal(droog.inhoudssoort, CSV_SOORT,
      'de droogloop zegt niet op welke inhoudssoort de lijst wordt aangenomen');
  });

  test('de weg met het eigen plafond zegt dat de ROUTE dat plafond zet', () => {
    assert.ok(Array.isArray(droog.wegen), 'de droogloop draagt geen wegen');
    const eigen = droog.wegen.find((w) => w.inhoudssoort === CSV_SOORT);
    assert.ok(eigen, `er is geen weg voor ${CSV_SOORT}`);
    assert.equal(eigen.max_bytes, MAX_PORTEFEUILLE_BYTES);
    assert.match(String(eigen.plafond_gezet_door), /deze route/);
  });

  test('de JSON-weg belooft GEEN plafond, want zij zet er geen', () => {
    /* Dit is de kern van de bevinding. Het plafond van de JSON-weg staat in
       `express.json()` van de server; een route die daar een getal bij
       adverteert, adverteert een getal dat zij niet kan waarmaken.
       `null` is hier dus de juiste waarde en niet een gat. */
    const weg = droog.wegen.find((w) => w.inhoudssoort === 'application/json');
    assert.ok(weg, 'de JSON-weg staat niet in de droogloop');
    assert.equal(weg.max_bytes, null,
      'de JSON-weg adverteert een plafond dat niet door deze route wordt gezet');
    assert.match(String(weg.waarschuwing), /NIET door deze route gezet/);
  });
});

/* ========================================================================== */
describe('wat de droogloop adverteert, neemt de route ook werkelijk aan', () => {
  test('NAAD · een lijst van 500 rijen gaat erdoor, ver boven de 8 kB van de JSON-ontleder', async () => {
    /* GEMETEN GRENS VAN DE OUDE WEG: 185 rijen (8.146 B lichaam) kwam door,
       190 rijen (8.362 B) gaf 413. Vijfhonderd rijen is daar ruim boven. */
    const csv = csvVan(500);
    assert.ok(Buffer.byteLength(csv, 'utf8') > 8 * 1024,
      'deze lijst is kleiner dan 8 kB en bewijst dus niets');
    const r = await alsCsv(csv);
    const j = await r.json();
    assert.equal(r.status, 200, `HTTP ${r.status}: ${JSON.stringify(j).slice(0, 300)}`);
    assert.ok(j.portefeuille?.panden?.length > 0, 'er zijn geen panden verwerkt');
    assert.equal(j.bewaard, false, 'een klantlijst is bewaard; dat mag deze route niet');
  });

  test('NAAD · een lijst van EXACT het geadverteerde plafond wordt niet geweigerd', async () => {
    /* Een geadverteerd plafond dat de route zelf niet aanneemt, is geen
       plafond. Dit is één aanroep van twee megabyte; de verwerking daarvan
       kostte in deze werkboom ongeveer één seconde (één meting, machine bezet
       met negen andere sessies). */
    const csv = csvVanExact(MAX_PORTEFEUILLE_BYTES);
    const r = await alsCsv(csv);
    const j = await r.json();
    assert.notEqual(r.status, 413,
      `de route weigert haar eigen geadverteerde plafond: ${JSON.stringify(j).slice(0, 300)}`);
    assert.equal(r.status, 200, `HTTP ${r.status}: ${JSON.stringify(j).slice(0, 300)}`);
    assert.equal(j.bytes, MAX_PORTEFEUILLE_BYTES);
  });

  test('één byte boven het plafond geeft 413 met de tekst van DEZE route', async () => {
    /* Niet `{"fout":"onverwacht"}` uit een foutafhandelaar van de app: dat was
       het antwoord dat de oude weg gaf, en daaruit is niet te lezen dat er een
       grens is geraakt. */
    const r = await alsCsv(csvVanExact(MAX_PORTEFEUILLE_BYTES + 1));
    const j = await r.json();
    assert.equal(r.status, 413, `HTTP ${r.status}: ${JSON.stringify(j).slice(0, 300)}`);
    assert.match(String(j.waarom), new RegExp(`groter dan ${MAX_PORTEFEUILLE_BYTES} bytes`));
    assert.equal(j.max_bytes, MAX_PORTEFEUILLE_BYTES);
  });
});

/* ========================================================================== */
describe('de JSON-weg blijft bestaan voor een kleine lijst', () => {
  test('een lijst van tien rijen in het veld `csv` wordt gewoon verwerkt', async () => {
    const r = await alsJson({ csv: csvVan(10) });
    const j = await r.json();
    assert.equal(r.status, 200, `HTTP ${r.status}: ${JSON.stringify(j).slice(0, 200)}`);
    assert.equal(j.weg, 'application/json');
  });

  test('een lichaam zonder lijst zegt op WELKE twee manieren het wel mag', () => {
    /* Een 422 die alleen 'geef de objectlijst mee' zegt, laat de aanvrager op
       de JSON-weg zitten — precies de weg met het onbereikbare plafond. */
    return alsJson({}).then(async (r) => {
      const j = await r.json();
      assert.equal(r.status, 422);
      assert.ok(String(j.waarom).includes(CSV_SOORT),
        `de 422 wijst de aanvrager niet op ${CSV_SOORT}: "${j.waarom}"`);
    });
  });
});
