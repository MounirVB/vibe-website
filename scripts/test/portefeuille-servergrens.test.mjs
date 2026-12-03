/* ============================================================================
   TOETS — DE PORTEFEUILLEROUTE WORDT GEMETEN MET DE GRENS DIE DE SERVERS DRAGEN
   ----------------------------------------------------------------------------
     node --test scripts/test/portefeuille-servergrens.test.mjs

   HET GAT DAT DEZE TOETS DICHT. De portefeuilleroute adverteert een plafond van
   twee megabyte. Beide uitgeleverde servers zetten vóór die router een JSON-
   ontleder met een grens van acht kilobyte. Het bestaande toetsharnas van die
   route (`api/test/intern-niveaus.test.mjs`) bouwt zijn eigen app met
   `express.json({ limit: '4mb' })` — vijfhonderd keer ruimer dan wat de servers
   werkelijk dragen. Negentien toetsen stonden daardoor groen op een grens die
   in de praktijk een ander antwoord geeft, en de bevinding bleef onzichtbaar
   tot iemand de twee lagen náást elkaar legde.

   DEZE TOETS LEEST DE GRENS UIT DE SERVERS en kiest hem niet zelf. Verandert
   een server zijn grens, dan verandert deze meting mee. Staat er geen grens
   meer in te lezen, dan FAALT deze toets met die reden — een toets die zijn
   eigen aanknopingspunt kwijt is, mag niet groen worden.

   WAT ER GEMETEN WORDT, met de echte voorbeeldlijst van 8.798 bytes:

     · over `text/csv`          — de route heeft haar EIGEN ontleder met haar
                                  eigen plafond, dus de lijst hoort erdoor te
                                  komen;
     · over `application/json`  — het lichaam gaat eerst langs de ontleder van
                                  de SERVER, en die is kleiner dan de lijst;
     · de droogloop             — zegt zij per weg welk plafond geldt, of
                                  adverteert zij één getal dat een andere laag
                                  weerlegt?

   ER GAAT NIETS NAAR BUITEN en er wordt niets in de werkboom geschreven: de
   rapportopslag wijst naar een wegwerpmap in de tijdelijke map van het
   besturingssysteem.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/* EXPRESS WOONT IN `api/node_modules` EN NIET IN DE WORTEL. Een toets onder
   `scripts/` lost `import 'express'` op vanuit de repositoriewortel en vindt
   hem daar niet; de api-toetsen vinden hem wel omdat zij ZELF onder `api/`
   staan. `createRequire` op `api/package.json` gebruikt dezelfde
   oplossingswortel als de uitgeleverde server, en dat is precies de express
   waarvan deze toets de grens wil meten. */
const vraagUitApi = createRequire(pathToFileURL(join(WORTEL, 'api', 'package.json')));

/* OP DE CODE EN NIET OP DE TOELICHTING. Negen poorten in deze repository hebben
   hun eigen commentaar gelezen; het commentaar gaat er daarom eerst uit. */
const zonderCommentaar = (s) => String(s)
  .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const SERVERS = [
  ['api/server.js', 'de uitgeleverde API'],
  ['scripts/dev-server.mjs', 'de ontwikkelserver'],
];

/** De grens van `express.json()` zoals één server hem werkelijk zet. */
function jsongrensVan(rel) {
  const pad = join(WORTEL, rel);
  if (!existsSync(pad)) return { rel, gevonden: false, grens: null, bytes: null };
  const code = zonderCommentaar(readFileSync(pad, 'utf8'));
  const m = /express\.json\(\s*\{[^}]*limit:\s*["']([^"']+)["']/.exec(code);
  if (!m) return { rel, gevonden: false, grens: null, bytes: null };
  const tekst = m[1];
  const g = /^([0-9.]+)\s*(b|kb|mb|gb)?$/i.exec(tekst.trim());
  const eenheid = { b: 1, kb: 1024, mb: 1024 * 1024, gb: 1024 * 1024 * 1024 };
  const bytes = g ? Math.round(Number(g[1]) * (eenheid[(g[2] || 'b').toLowerCase()] || 1)) : null;
  return { rel, gevonden: true, grens: tekst, bytes };
}

let express;
let niveaus;
let app;
let server;
let basis;
let opslagmap;
let grenzen;
let lijst;

before(async () => {
  grenzen = SERVERS.map(([rel]) => jsongrensVan(rel));
  opslagmap = mkdtempSync(join(tmpdir(), 'portefeuillegrens-'));
  process.env.RAPPORT_OPSLAG = opslagmap;
  express = vraagUitApi('express');
  niveaus = await import(pathToFileURL(join(WORTEL, 'api', 'rapport', 'intern-niveaus.js')).href);

  const grens = grenzen.find((g) => g.gevonden);
  app = express();
  /* DE GRENS KOMT UIT DE SERVER. Dit is de enige regel die deze toets anders
     maakt dan het bestaande harnas, en zij is het hele punt. */
  app.use(express.json({ limit: grens?.grens || '8kb' }));
  /* EN DE FOUTAFHANDELING OOK. `api/server.js` maakt van elke parserfout een
     400 met `bad_request`; zonder die middleware zou express zelf een 413
     teruggeven en dan meet deze toets een antwoord dat de servers niet geven. */
  app.use((err, _req, res, next) => {
    if (err) return res.status(400).json({ ok: false, error: 'bad_request' });
    return next();
  });
  app.use('/api/intern/beheer', niveaus.maakNiveauRoutes({}));

  await new Promise((k) => { server = app.listen(0, '127.0.0.1', k); });
  basis = `http://127.0.0.1:${server.address().port}`;
  lijst = readFileSync(join(WORTEL, 'data', 'voorbeeld', 'portefeuille-voorbeeld.csv'), 'utf8');
}, { timeout: 60000 });

after(() => {
  try { server?.close(); } catch { /* al dicht */ }
  if (opslagmap) rmSync(opslagmap, { recursive: true, force: true });
});

const post = async (lichaam, soort) => {
  const a = await fetch(`${basis}/api/intern/beheer/portefeuille`, {
    method: 'POST', headers: { 'content-type': soort }, body: lichaam,
  });
  const tekst = await a.text();
  let json = null;
  try { json = JSON.parse(tekst); } catch { /* geen json */ }
  return { status: a.status, json, tekst };
};

/* ========================================================================== */
describe('de grens die de servers werkelijk dragen', () => {
  test('beide uitgeleverde servers zetten een leesbare JSON-grens', () => {
    for (const g of grenzen) {
      assert.equal(g.gevonden, true,
        `in ${g.rel} is geen \`express.json({ limit: … })\` te lezen; dan kan deze toets niet `
        + 'vaststellen met welke grens de route in de praktijk wordt aangeroepen');
      assert.ok(g.bytes > 0, `${g.rel} draagt een onleesbare grens '${g.grens}'`);
    }
  });

  test('de twee servers dragen DEZELFDE grens', () => {
    /* Zouden zij uiteenlopen, dan bestaat "de grens die de servers dragen"
       niet en meet elk harnas iets anders dan ten minste één van de twee. */
    const uniek = [...new Set(grenzen.map((g) => g.bytes))];
    assert.equal(uniek.length, 1,
      `de servers dragen verschillende grenzen: ${grenzen.map((g) => `${g.rel}=${g.grens}`).join(', ')}`);
  });

  test('de voorbeeldlijst van deze repository is GROTER dan die grens', () => {
    /* Zonder dit is er niets te meten: een lijst die onder de grens past, komt
       langs elke ontleder en dan zegt een groene toets niets. */
    const bytes = Buffer.byteLength(lijst, 'utf8');
    assert.ok(bytes > grenzen[0].bytes,
      `de voorbeeldlijst is ${bytes} bytes en de servergrens ${grenzen[0].bytes}; dan raakt deze `
      + 'meting de grens niet');
  });

  test('het geadverteerde plafond van de route is groter dan de servergrens', () => {
    assert.ok(niveaus.MAX_PORTEFEUILLE_BYTES > grenzen[0].bytes,
      'de route adverteert geen hoger plafond dan de server draagt; dan bestaat de bevinding niet meer');
  });
});

/* ========================================================================== */
describe('de echte voorbeeldlijst over de twee wegen', () => {
  test('over text/csv komt de lijst door de EIGEN ontleder van de route', () => {
    /* DIT IS DE REPARATIE DIE GEMETEN MOEST WORDEN. `express.json()` ontleedt
       alleen `application/json`; een lichaam met `text/csv` laat hij ongemoeid,
       en dan geldt het plafond van de route zelf. */
    return post(lijst, niveaus.PORTEFEUILLE_INHOUDSSOORT).then((a) => {
      assert.equal(a.status, 200,
        `HTTP ${a.status} op de aanbevolen weg met ${Buffer.byteLength(lijst, 'utf8')} bytes: `
        + `${a.tekst.slice(0, 300)}`);
      assert.equal(a.json.ok, true);
      assert.equal(a.json.weg, niveaus.PORTEFEUILLE_INHOUDSSOORT);
      assert.ok(Array.isArray(a.json.portefeuille?.panden) && a.json.portefeuille.panden.length > 0,
        'de route gaf 200 maar geen panden terug; dan is de lijst niet verwerkt');
      assert.equal(a.json.bewaard, false,
        'een geüploade objectlijst van een klant werd bewaard; dat brengt een bewaartermijn mee');
    });
  });

  test('over application/json weigert de ontleder van de SERVER, met 400', () => {
    /* GEEN 413 EN GEEN EIGEN TEKST. Dat is de gemeten werkelijkheid van de
       twee uitgeleverde servers: de middleware vóór de router leest het lichaam
       en weigert het, en `api/server.js` maakt daar een 400 `bad_request` van.
       Deze toets legt dat niet vast als wenselijk — hij legt vast dat de JSON-
       weg NIET de weg is waarlangs een lijst van betekenis hoort te komen, en
       dat de droogloop dat zelf zegt (de toets hieronder). */
    return post(JSON.stringify({ csv: lijst }), 'application/json').then((a) => {
      assert.equal(a.status, 400,
        `de JSON-weg gaf HTTP ${a.status}; met een servergrens van ${grenzen[0].grens} en een `
        + `lijst van ${Buffer.byteLength(lijst, 'utf8')} bytes hoort de ontleder van de server te weigeren`);
      assert.equal(a.json?.error, 'bad_request');
    });
  });

  test('een kleine lijst komt over BEIDE wegen door', () => {
    const klein = lijst.split('\n').slice(0, 20).join('\n');
    assert.ok(Buffer.byteLength(klein, 'utf8') < grenzen[0].bytes);
    return Promise.all([
      post(klein, niveaus.PORTEFEUILLE_INHOUDSSOORT),
      post(JSON.stringify({ csv: klein }), 'application/json'),
    ]).then(([csvWeg, jsonWeg]) => {
      assert.equal(csvWeg.status, 200, csvWeg.tekst.slice(0, 200));
      assert.equal(jsonWeg.status, 200, jsonWeg.tekst.slice(0, 200));
      assert.equal(jsonWeg.json.weg, 'application/json');
    });
  });
});

/* ========================================================================== */
describe('de droogloop adverteert geen getal dat een andere laag weerlegt', () => {
  test('de droogloop noemt PER WEG welk plafond geldt', () => post(
    JSON.stringify({ droog: true }), 'application/json',
  ).then((a) => {
    assert.equal(a.status, 200, a.tekst.slice(0, 200));
    const wegen = a.json?.wegen;
    assert.ok(Array.isArray(wegen) && wegen.length >= 2,
      'de droogloop noemt geen wegen; dan adverteert zij één plafond voor twee lagen');
    const csvWeg = wegen.find((w) => w.inhoudssoort === niveaus.PORTEFEUILLE_INHOUDSSOORT);
    const jsonWeg = wegen.find((w) => w.inhoudssoort === 'application/json');
    assert.equal(csvWeg.max_bytes, niveaus.MAX_PORTEFEUILLE_BYTES);
    assert.equal(csvWeg.plafond_gezet_door, 'deze route');
    /* `null` EN NIET EEN GETAL. Het plafond van de JSON-weg wordt niet door
       deze route gezet; een getal invullen zou precies de bevinding herhalen.
       `null` is hier een eigen waarde en geen ontbrekend veld. */
    assert.equal(jsonWeg.max_bytes, null,
      'de droogloop noemt een plafond voor de JSON-weg; dat plafond zet deze route niet');
    assert.ok('max_bytes' in jsonWeg, 'het veld ontbreekt in plaats van null te zijn');
    assert.match(String(jsonWeg.plafond_gezet_door), /ontleder van de server/);
    assert.equal(jsonWeg.aanbevolen, false);
    assert.equal(csvWeg.aanbevolen, true);
  }));

  test('de droogloop zegt dat zij niets bewaart, en waarom', () => post(
    JSON.stringify({ droog: true }), 'application/json',
  ).then((a) => {
    assert.equal(a.json.bewaart, false);
    assert.match(String(a.json.waarom_niet_bewaard), /bewaartermijn|verwerkersgrondslag/);
  }));
});

/* ========================================================================== */
describe('het bestaande harnas meet een andere grens, en dat staat hier vast', () => {
  test('api/test/intern-niveaus.test.mjs gebruikt een ruimere grens dan de servers', () => {
    /* DIT IS GEEN ANKER. Repareert de eigenaar van dat harnas zijn grens, dan
       slaat deze toets om — en dan hoort hij om te slaan, want dan is de
       bevinding dicht. De faalboodschap zegt wat er dan moet gebeuren. */
    const pad = join(WORTEL, 'api', 'test', 'intern-niveaus.test.mjs');
    if (!existsSync(pad)) return;
    const code = zonderCommentaar(readFileSync(pad, 'utf8'));
    const m = /express\.json\(\s*\{[^}]*limit:\s*["']([^"']+)["']/.exec(code);
    assert.ok(m, 'het harnas zet geen leesbare JSON-grens meer');
    if (m[1] === grenzen[0].grens) {
      assert.fail(
        `het harnas van api/test/intern-niveaus.test.mjs draagt nu dezelfde grens (${m[1]}) als de `
        + 'uitgeleverde servers. Dat is GOED nieuws: haal deze toets weg of werk hem bij, want de '
        + 'bevinding is dan dicht.',
      );
    }
    assert.notEqual(m[1], grenzen[0].grens);
  });
});
