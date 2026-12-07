/* ============================================================================
   TOETS — DE AANVRAAGREIS GOOIT DE WEIGERING VAN DE ROUTE NIET WEG (§4.4)
   ----------------------------------------------------------------------------
   HET GEMETEN GEBREK, 7 december 2026, in Chrome op de echte pagina. Een
   beheerder opende /aanvraag/?gebied=Rotterdam, koos type Corporatiebezit,
   plakte een objectlijst van 7.384 bytes, sloeg de vier kwalificatievragen over
   en verstuurde. De pagina zei:

     "Er ging iets mis. Probeert u het nog eens, of belt u ons."

   De server had in hetzelfde antwoord letterlijk geschreven hoe het wél kon:

     "de objectlijst is 7384 bytes; in de aanvraag zelf is de grens 7168 bytes.
      Vraagt u de rapportage aan zonder lijst en levert u hem daarna aan via de
      ondertekende documentroute die u bij uw aanvraag krijgt"

   `aanvraag/aanvraag.js` weegt 0, 404, 405, 429, 503 en 422 — en 413 niet, dus
   viel dat antwoord door naar de algemene regel. Daarmee was de afspraak die
   diezelfde pagina bij het objectlijstveld opschrijft maar half nagekomen: de
   maat wordt daar met opzet NIET gekeurd, "want de weigering dáár draagt de
   maat, de grens én de weg die wél werkt".

   WAT HIER WORDT GEMETEN, EN WAAROM IN DEZE TWEE DELEN.

   1 · DE NAAD OVER ECHTE HTTP. Of de pagina de reden KAN tonen, hangt aan wat
       er werkelijk uit de route komt — en dat zijn TWEE antwoorden met een
       verschillende vorm. De route weigert met een vindplaats (`veld`); de
       JSON-ontleder weigert vóór de route en heeft er geen. Wie alleen
       `leesObjectlijst()` toetst, meet de vorm die de functie teruggeeft en
       niet de vorm die bij de bezoeker aankomt: `POST /rapport` geeft van die
       uitkomst alleen `fout`, `veld` en soms `bekend` door, dus `max_bytes` en
       `anders` komen er niet uit. Daarom draait deze helft tegen een echte
       express-opstelling met dezelfde `express.json({ limit: '8kb' })` die
       api/server.js en scripts/dev-server.mjs gebruiken.

   2 · DAT DE PAGINA 413 WEEGT. De reis zelf is in de browser gemeten (zie de
       kop); een browser in deze suite zou van Chrome een voorwaarde maken voor
       elke toets hier, en geen enkele bestaande toets doet dat. Wat deze helft
       daarom leest, is de BRON van de pagina — commentaarvrij, want een poort
       die haar eigen toelichting leest, meet niets.

   GEEN ENKEL AANTAL IS GEPIND. De maten komen uit `MAX_OBJECTLIJST_IN_AANVRAAG`
   en `MAX_BODY` zelf, en de lijsten worden eruit afgeleid. Verzet iemand die
   grenzen, dan verschuift deze toets mee in plaats van rood te worden.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

process.env.RAPPORT_OPSLAG = mkdtempSync(join(tmpdir(), 'vibe-aanvraagreis-413-'));
process.env.RAPPORT_UITGIFTE_SLEUTEL = 'v'.repeat(48);
process.env.MAIL_MODUS = 'test';
process.env.CRM_MODUS = 'test';

const express = (await import('express')).default;
const { MAX_BODY, MAX_OBJECTLIJST_IN_AANVRAAG } = await import('../rapport/aanvraag.js');
const { maakRapportRoutes } = await import('../rapport/index.js');
const { foutmuur } = await import('../rapport/foutmuur.js');
const { zonderCommentaar } = await import('../../scripts/qa/statisch.mjs');

/* DE PAGINA ALS TEKST, COMMENTAARVRIJ. `zonderTekenreeksen()` blijft er met
   opzet af: de meldingen die de bezoeker leest ZIJN hier het gedrag, en die
   functie leest bovendien het aanhalingsteken in een regexliteral als
   stringbegin en slikt daarna code op. */
const REISJS = zonderCommentaar(readFileSync(resolve(WORTEL, 'aanvraag/aanvraag.js'), 'utf8'));

/* De objectlijst komt uit het voorbeeldbestand van de repository, zodat er geen
   adressenlijst in een toets wordt verzonnen. */
const BRONREGELS = readFileSync(resolve(WORTEL, 'data/voorbeeld/corporatiebezit-voorbeeld.csv'), 'utf8')
  .split('\n').filter((r) => r.trim() !== '' && !r.startsWith('#'));

/** Een lijst van exact `bytes` bytes, opgevuld met regeleinden. */
function lijstVanExact(bytes) {
  const delen = [BRONREGELS[0]];
  let lengte = Buffer.byteLength(BRONREGELS[0], 'utf8');
  for (let i = 0; ; i += 1) {
    const regel = BRONREGELS[1 + (i % (BRONREGELS.length - 1))];
    const erbij = 1 + Buffer.byteLength(regel, 'utf8');
    if (lengte + erbij > bytes) break;
    delen.push(regel);
    lengte += erbij;
  }
  const csv = delen.join('\n') + '\n'.repeat(bytes - lengte);
  assert.equal(Buffer.byteLength(csv, 'utf8'), bytes, 'de opbouw van de lijst is geen exacte maat');
  return csv;
}

const AANVRAAG = Object.freeze({
  vastgoedtype: 'corporatiebezit', rol: 'beheerder', gemeente: 'Rotterdam',
  naam: 'T. Testpersoon', website: '',
});

let server;
let basis;

before(async () => {
  const app = express();
  /* EXACT DE REGEL UIT api/server.js EN scripts/dev-server.mjs. Zonder hem meet
     deze toets een opstelling die in geen enkele server bestaat — en juist het
     samenspel van die grens met die van de route is wat hier wordt gemeten. */
  app.use(express.json({ limit: '8kb' }));
  const keten = maakRapportRoutes({ log: () => {} });
  app.use('/api/public/site', keten.routes);
  app.use('/', keten.uitgifteRoutes);
  /* ══════════════ DE FOUTMUUR HOORT HIER, EN DAT IS GEMETEN ════════════════
     Zonder deze regel gaf de weigering van de JSON-ONTLEDER de standaard
     HTML-foutpagina van express terug — "<!DOCTYPE …" — en viel deze toets om
     op `JSON.parse`. Dat was niet de route maar de OPSTELLING: zowel
     api/server.js als scripts/dev-server.mjs sluit af met `foutmuur()`, en die
     muur is het enige wat een 413 van vóór de router in JSON verandert. Een
     opstelling zonder haar is een andere weg dan de productiecode neemt, en
     daarmee geen toets. */
  app.use(foutmuur({ log: () => {} }));
  await new Promise((k) => { server = app.listen(0, '127.0.0.1', k); });
  server.keepAliveTimeout = 0;
  server.headersTimeout = 0;
  basis = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((k) => server.close(k));
  try { rmSync(process.env.RAPPORT_OPSLAG, { recursive: true, force: true }); } catch { /* laat staan */ }
});

const vraagAan = (body) => fetch(`${basis}/api/public/site/rapport`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});

/* ========================================================================== */
describe('1 · wat er bij een te grote aanvraag werkelijk uit de route komt', () => {
  test('boven het plafond VAN DE ROUTE: 413 met een vindplaats en een leesbare reden', async () => {
    const csv = lijstVanExact(MAX_OBJECTLIJST_IN_AANVRAAG + 1);
    const r = await vraagAan({ ...AANVRAAG, email: 'eigen@voorbeeld-domein-dat-niet-bestaat.nl', portefeuille_csv: csv });
    const j = await r.json();
    assert.equal(r.status, 413, JSON.stringify(j).slice(0, 300));
    assert.equal(j.veld, 'portefeuille_csv',
      'de weigering van de route noemt geen vindplaats; dan kan de pagina haar niet van die van '
      + `de ontleder onderscheiden: ${JSON.stringify(j).slice(0, 300)}`);
    assert.ok(typeof j.fout === 'string' && j.fout.length > 40,
      `de weigering draagt geen leesbare reden: ${JSON.stringify(j).slice(0, 300)}`);
  });

  test('boven het plafond VAN DE ONTLEDER: 413 ZONDER vindplaats, en dus zonder reden', async () => {
    /* AFGELEID EN NIET GEKOZEN: een lijst die alleen al groter is dan het hele
       toegestane lichaam kan de route nooit bereiken, wat er verder in staat. */
    const csv = lijstVanExact(MAX_BODY + 1);
    const r = await vraagAan({ ...AANVRAAG, email: 'ontleder@voorbeeld-domein-dat-niet-bestaat.nl', portefeuille_csv: csv });
    const j = await r.json();
    assert.equal(r.status, 413, JSON.stringify(j).slice(0, 300));
    assert.equal(j.veld, undefined,
      'de ontleder weigert vóór de route en kan geen veld kennen; staat hier wél een veld, dan '
      + `komt dit antwoord ergens anders vandaan dan gedacht: ${JSON.stringify(j).slice(0, 300)}`);
  });

  test('een 413 is óók zonder objectlijst te halen, en dus niet altijd de lijst', async () => {
    /* De toelichting is het enige veld van dit formulier dat zo groot kan
       worden; dat de pagina dáárover niets mag beweren wanneer er wél een lijst
       meeging, is precies het onderscheid dat deel 2 meet. */
    const r = await vraagAan({
      ...AANVRAAG, vastgoedtype: 'bedrijfspand',
      email: 'toelichting@voorbeeld-domein-dat-niet-bestaat.nl',
      doelstelling: 'x'.repeat(MAX_BODY + 1),
    });
    const j = await r.json();
    assert.equal(r.status, 413, JSON.stringify(j).slice(0, 300));
    assert.equal(j.veld, undefined);
  });
});

/* ========================================================================== */
describe('2 · de aanvraagpagina weegt 413 en toont de reden van de route', () => {
  /** De tak die bij een statuscode hoort: vanaf de vergelijking tot de volgende. */
  function takVan(code) {
    const begin = REISJS.indexOf(`uit.status === ${code}`);
    if (begin === -1) return null;
    const rest = REISJS.slice(begin + 1);
    const volgende = rest.search(/uit\.status === \d+|technischeFout\(/);
    return volgende === -1 ? rest : rest.slice(0, volgende);
  }

  test('de pagina weegt 413 — anders valt het antwoord door naar de algemene regel', () => {
    const gewogen = [...new Set([...REISJS.matchAll(/uit\.status === (\d+)/g)].map((m) => Number(m[1])))];
    assert.ok(gewogen.includes(413),
      'de aanvraagreis weegt geen 413. Dan krijgt wie een te grote objectlijst meestuurt "Er ging '
      + `iets mis. Probeert u het nog eens, of belt u ons." Gewogen worden nu: ${gewogen.join(', ')}`);
  });

  test('de tak toont de reden VAN DE SERVER en verzint er geen eigen tekst naast', () => {
    const tak = takVan(413);
    assert.ok(tak, 'er is geen 413-tak om te lezen');
    assert.match(tak, /uit\.body\.fout/,
      'de 413-tak geeft de reden van de server niet door. Die reden noemt de maat, de grens en de '
      + 'ondertekende documentroute; een eigen tekst ernaast loopt daar bij de eerste verzetting '
      + 'van de grens van weg');
    assert.match(tak, /uit\.body\.veld/,
      'de 413-tak onderscheidt de weigering VAN DE ROUTE niet van die van de ontleder. Alleen de '
      + 'eerste draagt een reden; de tekst van de tweede is "het verzoek is te groot"');
  });

  test('zonder reden van de server rust de melding op wat de PAGINA weet', () => {
    const tak = takVan(413);
    assert.match(tak, /body\.portefeuille_csv/,
      'de 413-tak van de ontleder noemt geen oorzaak die deze pagina zelf kan vaststellen. Of er '
      + 'een objectlijst meeging, staat hier in de hand; een oorzaak die niet is gemeten, hoort '
      + 'de bezoeker niet te lezen');
  });

  test('de pagina legt GEEN eigen bytegrens aan naast die van de route', () => {
    /* DE VERKEERDE REPARATIE, en zij is aantrekkelijk: een maat keuren vóór het
       versturen. Die tweede grens gaat achter de route aan lopen zodra iemand
       `MAX_BODY` verzet, en laat de bezoeker dan iets toe wat daarna wordt
       geweigerd — of weigert iets wat erdoor zou komen. */
    assert.doesNotMatch(REISJS, /byteLength/,
      'de pagina meet zelf bytes. De maat hoort bij de route, die haar grens uit MAX_BODY afleidt');
    assert.doesNotMatch(REISJS, /8192|8\s*\*\s*1024/,
      'de pagina draagt de JSON-grens van de server als eigen getal');
  });
});
