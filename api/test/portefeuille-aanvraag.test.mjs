/* ============================================================================
   TOETS — /vastgoedportefeuille LEVERT EEN PORTEFEUILLESCAN ALS DOCUMENT
   ----------------------------------------------------------------------------
   node --test api/test/portefeuille-aanvraag.test.mjs

   HET GAT (G-a1e5df68, en de schakel die ronde 1 openliet). De ingang
   /vastgoedportefeuille leverde een gekwalificeerde lead met volledige
   attributie en een werkende ondertekende aanleverroute — en nooit een
   rapportage. De oorzaak lag niet in de motor: `scripts/rapport/engine.mjs`
   leest `portefeuille_csv` bij stap 1c en `scripts/rapport/cli.mjs` maakt er al
   een document mee. `valideer()` in api/rapport/aanvraag.js liet het veld
   vallen, en `aanvraag/aanvraag.js` had geen plek om de lijst in te doen.
   Gevolg: elke publieke aanvraag met entiteit `portefeuille` kwam uit op
   ONVOLDOENDE_DATA met de reden "vraagt een objectlijst".

   WAT DEZE TOETS MEET, EN WAAROM ELK DEEL ER STAAT:

     1 · DE UITGANG IS EEN DOCUMENT. Niet "de route geeft 202" maar: de
         rapportage komt op GEREED en de portefeuillemodule staat erin. Een
         aanvraag die wordt aangenomen en daarna op een vraag eindigt, is
         precies de oude toestand.
     2 · DE OUDE UITGANG BLIJFT BESTAAN. Zonder lijst hoort de aanvrager de
         VASTGELEGDE VRAAG plus de ondertekende aanleverroute te krijgen.
         /vastgoedportefeuille belooft dat letterlijk in zijn eigen
         vragenlijst; die belofte mag door deze reparatie niet onwaar worden.
     3 · HET PLAFOND IS BEREIKBAAR. Dit is bevinding B4 van de
         schaalbaarheidsreview, nu op de PUBLIEKE weg: een plafond dat een
         ontleder vóór de router al weerlegt, is geen plafond. De 8 kB-ontleder
         staat daarom in deze opstelling, net als in
         api/test/portefeuillegrens.test.mjs.
     4 · DE GRENS DRAAGT EEN REDEN EN EEN WEG. Een 413 zonder reden stuurt de
         aanvrager nergens heen; die van deze route noemt de maat, de grens en
         de ondertekende route.
     5 · DE TWEE LIJSTEN IN DE REIS LOPEN NIET UIT ELKAAR. `aanvraag.js` draagt
         zijn eigen lijst portefeuilletypen, want de browser kan contracten.mjs
         niet lezen. Deze toets kruist die lijst tegen `VASTGOEDTYPEN`.
     6 · §29 · GEEN KUNSTMATIGE VERPLICHTING. Een portefeuilletype hoort niet
         in de lijst te staan waarvoor de reis één straatadres opzoekt.

   ER GAAT NIETS NAAR BUITEN WAT NIET MOET. De mail- en CRM-adapter staan in
   testmodus en leggen vast in plaats van te versturen; de opslag is een
   wegwerpmap. De objectlijst komt uit `data/voorbeeld/`, en dat bestand draagt
   in zijn eigen kop dat de gegevens VERZONNEN zijn.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

process.env.RAPPORT_OPSLAG = mkdtempSync(join(tmpdir(), 'vibe-portefeuille-aanvraag-'));
process.env.RAPPORT_UITGIFTE_SLEUTEL = 'p'.repeat(48);
process.env.MAIL_MODUS = 'test';
process.env.CRM_MODUS = 'test';

const express = (await import('express')).default;
const {
  valideer, idempotentiesleutel, leesObjectlijst, isPortefeuilletype,
  MAX_BODY, MAX_OBJECTLIJST_IN_AANVRAAG,
} = await import('../rapport/aanvraag.js');
const { VASTGOEDTYPEN } = await import('../../scripts/rapport/contracten.mjs');
const { maakRapportRoutes } = await import('../rapport/index.js');
const opslag = await import("../rapport/opslag.js");
const { schoonAanvraag } = opslag;

const { zonderCommentaar } = await import('../../scripts/qa/statisch.mjs');

const REISJS = readFileSync(resolve(WORTEL, 'aanvraag/aanvraag.js'), 'utf8');
const REISHTML = readFileSync(resolve(WORTEL, 'aanvraag/index.html'), 'utf8');
/* DE ROUTE ALS TEKST, commentaarvrij. Zij wordt hieronder op ÉÉN eigenschap
   gelezen; de tekenreeksen blijven er met opzet in staan, want een typenaam in
   `type === '…'` IS daar het gedrag — dat is precies waarom
   `zonderTekenreeksen()` hier niet wordt gebruikt. */
const ROUTEJS = zonderCommentaar(readFileSync(resolve(WORTEL, 'api/rapport/aanvraag.js'), 'utf8'));

/* ----------------------------------------------------------------------------
   DE OBJECTLIJST
   ----------------------------------------------------------------------------
   Uit het voorbeeldbestand van de repository, zodat er geen adressenlijst in
   een toets wordt verzonnen. De kopregel plus `n` objectregels; de
   commentaarregels van het bestand gaan er af.
---------------------------------------------------------------------------- */
const BRONREGELS = readFileSync(resolve(WORTEL, 'data/voorbeeld/corporatiebezit-voorbeeld.csv'), 'utf8')
  .split('\n').filter((r) => r.trim() !== '' && !r.startsWith('#'));
const KOP = BRONREGELS[0];
const OBJECTEN = BRONREGELS.slice(1);

/** Een lijst van `n` objecten; herhaalt de bron zodra zij op is. */
function lijstVan(n) {
  const uit = [KOP];
  for (let i = 0; i < n; i += 1) uit.push(OBJECTEN[i % OBJECTEN.length]);
  return uit.join('\n');
}

/** Een lijst van exact `bytes` bytes, met regeleinden als opvulling. */
function lijstVanExact(bytes) {
  const delen = [KOP];
  let lengte = Buffer.byteLength(KOP, 'utf8');
  for (let i = 0; ; i += 1) {
    const regel = OBJECTEN[i % OBJECTEN.length];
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
  vastgoedtype: 'corporatiebezit',
  rol: 'beheerder',
  gemeente: 'Rotterdam',
  naam: 'T. Testpersoon',
  email: 'testpersoon@voorbeeld-domein-dat-niet-bestaat.nl',
  website: '',
});

let server;
let basis;

before(async () => {
  const app = express();
  /* EXACT DE REGEL UIT api/server.js EN scripts/dev-server.mjs. Zonder hem
     meet deze toets een opstelling die in geen enkele server bestaat. */
  app.use(express.json({ limit: '8kb' }));
  const keten = maakRapportRoutes({ log: () => {} });
  app.use('/api/public/site', keten.routes);
  app.use('/', keten.uitgifteRoutes);
  await new Promise((k) => { server = app.listen(0, '127.0.0.1', k); });
  /* ════════════ EEN IDLE-TIJDSLIMIET WERD HIER EEN FOUTE UITSLAG ═══════════
     GEMETEN op 6 december 2026: de toets "een aanvraag ZONDER lijst geeft de
     vastgelegde vraag" viel om met `ECONNRESET` na 1,6 ms, terwijl hij ALLEEN
     gedraaid 1/1 slaagt en de secties eromheen 12 en 23 seconden duren en wel
     slagen.

     DE OORZAAK IS GEEN DEFECT IN DE ROUTE. `leesObjectlijst()` geeft bij een
     ontbrekende lijst netjes `{ ok: true }` terug; dat is nagemeten. Wat er
     gebeurt is dit: Node's globale fetch-agent houdt de verbinding open,
     `http.Server` sluit een inactieve verbinding na vijf seconden
     (`keepAliveTimeout`), en de eerstvolgende `fetch` na een trage buurtoets
     hergebruikt die dode socket — reset bij de eerste leesactie.

     Dat is dezelfde klasse als een stopwatch als eis: een tijdslimiet die
     dicht bij de duur van de BUURTOETS ligt, bepaalt de uitslag. Een
     toetsserver hoort geen verbinding te verbreken omdat de vorige meting lang
     duurde, dus staat de idle-limiet hier uit. */
  server.keepAliveTimeout = 0;
  server.headersTimeout = 0;
  basis = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((k) => server.close(k));
  try { rmSync(process.env.RAPPORT_OPSLAG, { recursive: true, force: true }); } catch { /* laat staan */ }
});

const vraagAan = (body, kop = {}) => fetch(`${basis}/api/public/site/rapport`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', ...kop },
  body: JSON.stringify(body),
});

async function wachtOpUitkomst(id, maxMs = 120_000) {
  const tot = Date.now() + maxMs;
  for (;;) {
    const j = await (await fetch(`${basis}/api/public/site/rapport/${id}`)).json();
    if (['GEREED', 'ONVOLDOENDE_DATA', 'MISLUKT'].includes(j.status)) return j;
    if (Date.now() > tot) throw new Error(`rapportage ${id} bleef op ${j.status}`);
    await new Promise((k) => setTimeout(k, 300));
  }
}

/* ========================================================================== */
describe('1 · de uitgang van /vastgoedportefeuille is een DOCUMENT', () => {
  test('NAAD · een aanvraag MET objectlijst komt op GEREED met de portefeuillemodule erin', async () => {
    /* TWINTIG OBJECTEN, het aantal dat de opdracht noemt. Gemeten lichaam:
       ruim onder de 8 kB — zie de kop van api/rapport/aanvraag.js. */
    const csv = lijstVan(20);
    const body = { ...AANVRAAG, portefeuille_csv: csv, portefeuille_naam: 'objectlijst.csv' };
    assert.ok(Buffer.byteLength(JSON.stringify(body), 'utf8') < MAX_BODY,
      'deze body haalt de JSON-ontleder niet; dan meet de toets de ontleder en niet de route');

    const r = await vraagAan(body);
    const j = await r.json();
    assert.equal(r.status, 202, `HTTP ${r.status}: ${JSON.stringify(j).slice(0, 300)}`);

    const uit = await wachtOpUitkomst(j.rapport_id);
    assert.equal(uit.status, 'GEREED',
      `de portefeuilleaanvraag kwam uit op ${uit.status}: ${uit.waarom || 'geen reden'}`);

    /* DE PORTEFEUILLEMODULE IN HET DOCUMENT, en niet alleen de status GEREED.
       `publiekeStatus()` draagt `modules`; dat is de lijst die het rapport
       werkelijk heeft opgebouwd. Een GEREED zonder portefeuillemodule zou een
       gemeenterapportage zijn met de naam van de aanvrager erop — precies de
       verwisseling waar `engine.mjs` bij stap 1c voor waarschuwt. */
    const port = (uit.modules || []).find((m) => m.sleutel === 'portefeuille');
    assert.ok(port,
      `de rapportage draagt geen portefeuillemodule; modules: ${(uit.modules || []).map((m) => m.sleutel).join(', ')}`);
    assert.equal(port.status, 'GEREED', `de portefeuillemodule staat op ${port.status}`);

    /* HET ARTEFACT OP SCHIJF. Een status en een modulelijst zijn nog geen
       document; dit is de leesbare uitkomst die de aanvrager krijgt. */
    const html = opslag.leesHtml(j.rapport_id);
    assert.ok(html && html.length > 0, 'er staat geen rapportage-HTML in de opslag');
  });

  test('de portefeuillemodule draagt de objecten die zijn aangeleverd', async () => {
    /* DE MOTOR APART, zodat bij een rood de oorzaak te zien is: ligt het aan de
       route of aan de engine? `verzamelFeiten()` is de stap die de lijst leest. */
    const { verzamelFeiten } = await import('../../scripts/rapport/engine.mjs');
    const v = valideer({ ...AANVRAAG, portefeuille_csv: lijstVan(20), portefeuille_naam: 'objectlijst.csv' });
    assert.equal(v.ok, true, JSON.stringify(v).slice(0, 300));
    const f = await verzamelFeiten(v.aanvraag);
    assert.equal(f._blokkade, undefined,
      `de engine blokkeert nog op: ${f._blokkade} (de objectlijst is niet aangekomen)`);
    assert.ok(f.portefeuille, 'er is geen portefeuille in de feiten');
    assert.equal(f.portefeuille.panden.length, 20,
      `verwachtte 20 objecten, kreeg ${f.portefeuille.panden.length}`);
  });
});

/* ==========================================================================
   1b · DE LIJST WORDT BEWAARD, ANDERS IS HET RAPPORT NIET HERBOUWBAAR
   --------------------------------------------------------------------------
   G-13b4726d: *"Een aangeleverde objectlijst wordt niet bewaard, dus er is geen
   portefeuillehistorie en geen versiebeheer per levering."*

   `schoonAanvraag()` in api/rapport/opslag.js bepaalt wat er van een aanvraag
   bewaard blijft, en haar eigen kop zegt: *"Wat hier staat is wat nodig is om
   het rapport te kunnen herbouwen."* `portefeuille_csv` stond niet in die
   witte lijst — dus sprak de functie haar eigen regel tegen: een
   portefeuillerapportage is zonder objectlijst niet te herbouwen maar komt uit
   op ONVOLDOENDE_DATA met de vraag om een lijst.

   DEZE TOETS MEET BEIDE KANTEN, want een witte lijst openzetten is de
   makkelijkste manier om dit "op te lossen" en meteen de privacygrens weg te
   halen. De lijst hoort erin; een contactgegeven hoort er nog steeds buiten.
   ========================================================================== */
describe('1b · de objectlijst blijft in de bewaarde aanvraag staan', () => {
  test('de lijst en haar bestandsnaam worden bewaard', () => {
    const uit = schoonAanvraag({
      vastgoedtype: 'corporatiebezit', gemeente: 'Rotterdam',
      portefeuille_csv: 'straat,huisnummer\nKelvinbaan,40\n',
      portefeuille_naam: 'objectlijst.csv',
    });
    assert.equal(uit.portefeuille_csv, 'straat,huisnummer\nKelvinbaan,40\n',
      'de objectlijst valt uit de bewaarde aanvraag; dan is het rapport niet te herbouwen en is er '
      + 'geen versiegeschiedenis per levering');
    assert.equal(uit.portefeuille_naam, 'objectlijst.csv',
      'de bestandsnaam valt weg; dan is een versiegeschiedenis niet na te lopen');
  });

  test('en een contactgegeven blijft er NIET in staan', () => {
    /* De tegenproef. Deze twee velden zijn toegevoegd omdat zij PANDEN dragen
       en geen personen — dezelfde klasse als straat en huisnummer. Zou de witte
       lijst daarmee zijn opengezet, dan komt een e-mailadres er ook door, en
       dan is de scheiding tussen CRM en rapportopslag weg. */
    const uit = schoonAanvraag({
      vastgoedtype: 'corporatiebezit', gemeente: 'Rotterdam',
      portefeuille_csv: 'straat\nKelvinbaan\n', portefeuille_naam: 'objectlijst.csv',
      email: 'iemand@voorbeeld-domein-dat-niet-bestaat.nl', naam: 'T. Testpersoon',
      organisatie: 'Proef',
    });
    assert.equal(uit.email, undefined, 'een e-mailadres komt door de witte lijst');
    assert.equal(uit.naam, undefined, 'een naam komt door de witte lijst');
    assert.equal(uit.organisatie, undefined, 'een organisatie komt door de witte lijst');
  });
});

/* ========================================================================== */
describe('2 · zonder lijst blijft de bestaande uitgang staan', () => {
  test('een aanvraag ZONDER lijst geeft de vastgelegde vraag plus een ondertekende aanleverroute', async () => {
    const r = await vraagAan({ ...AANVRAAG, email: 'zonderlijst@voorbeeld-domein-dat-niet-bestaat.nl' });
    const j = await r.json();
    assert.equal(r.status, 202, JSON.stringify(j).slice(0, 200));
    const uit = await wachtOpUitkomst(j.rapport_id);
    assert.equal(uit.status, 'ONVOLDOENDE_DATA',
      `zonder objectlijst hoort de uitgang een VRAAG te zijn, niet ${uit.status}`);
    assert.match(String(uit.waarom), /objectlijst/,
      'de reden noemt de objectlijst niet; dan weet de aanvrager niet wat er mist');
    assert.ok(uit.documenten,
      'er is geen ondertekende documentroute in het antwoord; dan is dit een doodlopend pad');
  });
});

/* ========================================================================== */
describe('3 · het plafond van DEZE route is bereikbaar, en zijn weigering wijst een weg', () => {
  test('het plafond van de route ligt STRIKT onder dat van de JSON-ontleder', () => {
    /* DE EIGENSCHAP EN NIET HET GETAL. Zou hier `=== 7168` staan, dan houdt
       deze toets elke verzetting van de ontleder tegen in plaats van haar te
       bewaken. Wat moet gelden: de route kan haar eigen plafond halen. */
    assert.ok(MAX_OBJECTLIJST_IN_AANVRAAG > 0, 'het plafond is nul; dan is de weg dicht');
    assert.ok(MAX_OBJECTLIJST_IN_AANVRAAG < MAX_BODY,
      `het plafond van de route (${MAX_OBJECTLIJST_IN_AANVRAAG}) ligt niet onder dat van de `
      + `ontleder (${MAX_BODY}); dan weigert de ontleder het eerst en krijgt de aanvrager geen reden`);
  });

  test('NAAD · een lijst van EXACT het plafond komt door de ontleder EN door de route', async () => {
    const csv = lijstVanExact(MAX_OBJECTLIJST_IN_AANVRAAG);
    const r = await vraagAan({
      ...AANVRAAG, email: 'plafond@voorbeeld-domein-dat-niet-bestaat.nl', portefeuille_csv: csv,
    });
    const j = await r.json();
    assert.notEqual(r.status, 413,
      `de route of de ontleder weigert het geadverteerde plafond: ${JSON.stringify(j).slice(0, 300)}`);
    assert.equal(r.status, 202, `HTTP ${r.status}: ${JSON.stringify(j).slice(0, 300)}`);
  });

  test('één byte boven het plafond geeft 413 MET de maat, de grens en de andere weg', () => {
    const uit = leesObjectlijst(
      { portefeuille_csv: lijstVanExact(MAX_OBJECTLIJST_IN_AANVRAAG + 1) }, 'corporatiebezit',
    );
    assert.equal(uit.ok, false);
    assert.equal(uit.fout.status, 413);
    assert.equal(uit.fout.max_bytes, MAX_OBJECTLIJST_IN_AANVRAAG);
    assert.match(String(uit.fout.fout), /bytes/);
    assert.match(String(uit.fout.anders), /ondertekende/,
      'de weigering wijst niet machineleesbaar naar de weg die wel werkt');
  });
});

/* ========================================================================== */
describe('4 · wat de lijst NIET mag zijn', () => {
  test('een padveld wordt hard geweigerd en is geen sluipweg', () => {
    const v = valideer({ ...AANVRAAG, portefeuille_bestand: '/etc/passwd' });
    assert.equal(v.ok, false);
    assert.equal(v.status, 422);
    assert.equal(v.veld, 'portefeuille_bestand');
  });

  test('stuurtekens in de lijst geven 422 en komen niet in een straatnaam terecht', () => {
    const vies = `${KOP}\nTeststraat${String.fromCharCode(0)};1;3000AB;Rotterdam;kantoor`;
    const uit = leesObjectlijst({ portefeuille_csv: vies }, 'corporatiebezit');
    assert.equal(uit.ok, false);
    assert.equal(uit.fout.status, 422);
  });

  test('tab, regelinvoer en regelterugloop mogen WEL — dat is een CSV', () => {
    for (const teken of ['\t', '\n', '\r\n']) {
      const uit = leesObjectlijst({ portefeuille_csv: `${KOP}${teken}${OBJECTEN[0]}` }, 'corporatiebezit');
      assert.equal(uit.ok, true, `${JSON.stringify(teken)} werd geweigerd`);
    }
  });

  test('de naam van de aanvrager wordt nooit een pad', () => {
    const uit = leesObjectlijst(
      { portefeuille_csv: lijstVan(2), portefeuille_naam: '../../../etc/passwd' }, 'corporatiebezit',
    );
    assert.equal(uit.ok, true);
    assert.ok(!String(uit.naam).includes('/'), `de naam draagt een pad: ${uit.naam}`);
    assert.ok(!String(uit.naam).includes('..'), `de naam draagt een padsprong: ${uit.naam}`);
  });

  test('bij een type ZONDER portefeuille-entiteit gaat de lijst stil niet mee', () => {
    const v = valideer({
      ...AANVRAAG, vastgoedtype: 'bedrijfspand', straat: 'Kelvinbaan', huisnummer: '40',
      plaats: 'Nieuwegein', portefeuille_csv: lijstVan(5),
    });
    assert.equal(v.ok, true, JSON.stringify(v).slice(0, 200));
    assert.equal(v.aanvraag.portefeuille_csv, undefined,
      'een objectlijst is bij een bedrijfspand bewaard, en daar betekent zij niets');
  });
});

/* ========================================================================== */
describe('5 · twee verschillende lijsten zijn twee verschillende aanvragen', () => {
  test('de idempotentiesleutel onderscheidt twee lijsten van dezelfde aanvrager', () => {
    const contact = { email: AANVRAAG.email };
    const a = valideer({ ...AANVRAAG, portefeuille_csv: lijstVan(5) }).aanvraag;
    const b = valideer({ ...AANVRAAG, portefeuille_csv: lijstVan(9) }).aanvraag;
    assert.notEqual(idempotentiesleutel(a, contact), idempotentiesleutel(b, contact),
      'twee verschillende objectlijsten geven dezelfde sleutel; dan krijgt de tweede aanvrager '
      + 'de portefeuillescan van de eerste');
  });

  test('en dezelfde lijst geeft WEL dezelfde sleutel', () => {
    const contact = { email: AANVRAAG.email };
    const a = valideer({ ...AANVRAAG, portefeuille_csv: lijstVan(5) }).aanvraag;
    const b = valideer({ ...AANVRAAG, portefeuille_csv: lijstVan(5) }).aanvraag;
    assert.equal(idempotentiesleutel(a, contact), idempotentiesleutel(b, contact));
  });
});

/* ========================================================================== */
describe('6 · de reis en het contract lopen niet uit elkaar', () => {
  /** De sleutels uit een `var NAAM = [['sleutel', …], …];` in aanvraag.js. */
  const lijst = (naam) => {
    const m = new RegExp(`var ${naam} = \\[([\\s\\S]*?)\\];`).exec(REISJS);
    return m ? [...m[1].matchAll(/\['([^']+)'/g)].map((x) => x[1]) : [];
  };

  const portefeuilletypen = Object.entries(VASTGOEDTYPEN)
    .filter(([, d]) => d.entiteit === 'portefeuille').map(([k]) => k);

  test('er IS een portefeuilletype; anders meet dit blok niets', () => {
    assert.ok(portefeuilletypen.length > 0,
      'geen enkel vastgoedtype draagt entiteit portefeuille; dan toetsen de regels hieronder niets');
  });

  test('de eigen lijst van de reis dekt alle portefeuilletypen van het contract', () => {
    const m = /var TYPEN_MET_OBJECTLIJST = \[([^\]]*)\]/.exec(REISJS);
    assert.ok(m, 'aanvraag.js draagt geen TYPEN_MET_OBJECTLIJST; dan weet de reis niet wanneer '
      + 'zij een objectlijst hoort te vragen');
    const inDeReis = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
    for (const t of portefeuilletypen) {
      assert.ok(inDeReis.includes(t),
        `VASTGOEDTYPEN kent portefeuilletype '${t}', en TYPEN_MET_OBJECTLIJST in aanvraag.js niet. `
        + 'Dan vraagt de reis voor dat type geen lijst en eindigt hij op ONVOLDOENDE_DATA.');
    }
  });

  test('G-e5e7a550 · de route kent die typen uit het CONTRACT en niet uit een eigen lijst', () => {
    /* ══════════ HET GAT ZEI "DE ROUTE KENT HET WOORD NIET" ═══════════════════
       G-e5e7a550: *"het type corporatiebezit staat wel in de publieke
       keuzelijst maar draagt dezelfde entiteit portefeuille en dus dezelfde
       objectlijsteis"*, met als sonde dat `corporatiebezit` nul keer in
       api/rapport/aanvraag.js voorkomt. Dat is gemeten en waar — en het is
       precies de GOEDE uitkomst, niet het gebrek. `isPortefeuilletype()`
       beslist op `VASTGOEDTYPEN[type].entiteit`, dus geldt de objectlijsteis
       voor ELK type dat het contract portefeuille noemt, ook voor een type dat
       er morgen bij komt.

       WAT DEZE TOETS DAAROM BEWAAKT, is de andere richting: dat niemand die
       beslissing met een typenaam gaat NAMAKEN. Een `type === 'corporatiebezit'`
       in deze route zou een tweede lijst zijn die hetzelfde bedoelt, en twee
       lijsten die hetzelfde bedoelen lopen uiteen — dat is in deze boom bij
       `terreinnaam` tegen `bedrijventerrein` gemeten gebeurd. De namen komen
       uit het contract en staan niet in deze toets: wordt er een
       portefeuilletype toegevoegd, dan dekt deze regel het mee.

       GEEN AANTAL EN GEEN REGELNUMMER. Wat hier faalt, faalt op de naam die het
       contract draagt, en de boodschap noemt die naam.

       ──────── MIJN EERSTE PATROON WAS TE RUIM, EN DAT STAAT HIER ────────────
       Het zocht eerst naar de typenaam ERGENS in de route, met woordgrenzen.
       Dat gaf een treffer op `portefeuille` — en terecht, want dat woord is
       hier drie verschillende dingen: een TYPENAAM, de ENTITEITNAAM waarop de
       route juist wél hoort te beslissen, en het voorvoegsel van de velden
       `portefeuille_csv` en `portefeuille_naam`. Een patroon dat die drie niet
       scheidt, verbiedt de reparatie die het moest bewaken. Daarom staat er nu
       de VERGELIJKING: `type` tegen een letterlijke typenaam, in beide
       richtingen. Dat is nauwer dan "de naam staat er" en het is precies de
       vorm die het gat afwijst. */
    const vergelijkingen = portefeuilletypen.filter((t) => (
      new RegExp(`type\\s*[=!]==?\\s*['"\`]${t}['"\`]`).test(ROUTEJS)
      || new RegExp(`['"\`]${t}['"\`]\\s*[=!]==?\\s*type`).test(ROUTEJS)
    ));
    assert.deepEqual(vergelijkingen, [],
      `api/rapport/aanvraag.js vergelijkt het vastgoedtype met deze letterlijke typenamen: `
      + `${vergelijkingen.join(', ')}. Dan hangt de objectlijsteis aan een opsomming in de route in `
      + 'plaats van aan VASTGOEDTYPEN[type].entiteit in het contract, en een type dat er later bij '
      + 'komt valt stil buiten de eis — de aanvraag wordt aangenomen, de lijst verdwijnt en de '
      + 'rapportage komt uit op ONVOLDOENDE_DATA. Beslis op de entiteit uit het contract.');

    /* EN DE KEERZIJDE, want zonder haar blijft de regel hierboven ook groen in
       een route die de beslissing hélemaal niet meer neemt. De afleiding zelf
       moet er staan: het contract wordt op `type` opgezocht en op zijn
       entiteit gelezen. */
    assert.match(ROUTEJS, /VASTGOEDTYPEN\[type\]\??\.entiteit/,
      'api/rapport/aanvraag.js leidt de portefeuillebeslissing niet uit VASTGOEDTYPEN[type].entiteit '
      + 'af; dan is er geen contract meer waar de regel hierboven naar verwijst');
  });

  test('en de route beoordeelt dezelfde typen als het contract', () => {
    for (const t of portefeuilletypen) {
      assert.equal(isPortefeuilletype(t), true, t);
    }
    assert.equal(isPortefeuilletype('bedrijfspand'), false);
    /* PROTOTYPELOOS GELEZEN. `VASTGOEDTYPEN['constructor']` mag geen functie
       opleveren die als type leest; die val staat in deze boom op naam. */
    assert.equal(isPortefeuilletype('constructor'), false);
    assert.equal(isPortefeuilletype('__proto__'), false);
  });

  test('§29 · geen portefeuilletype staat in de lijst waarvoor de reis één straatadres opzoekt', () => {
    /* DE KUNSTMATIGE VERPLICHTING, als eigenschap. `TYPEN_PAND` is de lijst
       waarvoor de reis een adres in de Basisregistratie opzoekt. Een
       portefeuillehouder die daar één adres moet kiezen, levert een gegeven aan
       dat in zijn rapportage niets betekent — hetzelfde gat dat bij de
       collectieve reis is gerepareerd. */
    const pand = lijst('TYPEN_PAND');
    assert.ok(pand.length > 0, 'TYPEN_PAND is niet gelezen; dan meet deze toets niets');
    const fout = portefeuilletypen.filter((t) => pand.includes(t));
    assert.deepEqual(fout, [],
      `deze portefeuilletypen vragen in de reis nog één straatadres: ${fout.join(', ')}`);
  });

  test('de unie van de twee keuzelijsten is niet gekrompen of gegroeid', () => {
    /* DE GRENDEL OP MIJN EIGEN VERHUIZING. `scripts/seo/test/conversie.test.mjs`
       kruist de UNIE van de twee lijsten tegen `in_aanvraagreis` in
       contracten.mjs. Verhuizen tussen de lijsten mag; een type toevoegen of
       weghalen raakt dat contract, en dan hoort het daar te worden gewogen en
       niet hier stil te gebeuren. */
    const unie = new Set([...lijst('TYPEN_PAND'), ...lijst('TYPEN_GEBIED')]);
    const verklaard = Object.entries(VASTGOEDTYPEN)
      .filter(([, d]) => d.in_aanvraagreis !== false).map(([k]) => k);
    assert.deepEqual([...unie].sort(), [...verklaard].sort(),
      'de keuzelijsten van de reis en `in_aanvraagreis` in contracten.mjs zeggen niet hetzelfde');
  });
});

/* ========================================================================== */
describe('7 · de reis draagt de velden die de route aanneemt', () => {
  test('de reis heeft een plek om de objectlijst in te doen', () => {
    assert.match(REISHTML, /id="portefeuille-csv"/,
      'aanvraag/index.html draagt geen veld voor de objectlijst');
    assert.match(REISHTML, /id="portefeuille-bestand"/,
      'aanvraag/index.html draagt geen bestandskeuze voor de objectlijst');
  });

  test('de reis stuurt de objectlijst als INHOUD mee, en nooit een pad', () => {
    assert.match(REISJS, /body\.portefeuille_csv\s*=/,
      'aanvraag.js stuurt portefeuille_csv niet mee');
    for (const verboden of ['portefeuille_bestand', 'bestandspad']) {
      assert.ok(!REISJS.includes(`body.${verboden}`),
        `aanvraag.js stuurt het verboden padveld '${verboden}' mee`);
    }
  });

  test('de reis leest de campagne uit de URL EN stuurt hem mee', () => {
    /* BEIDE HELFTEN, want elk kan apart ontbreken — en dat was precies de
       toestand: `valideer()` accepteerde `campagne`, `schoonAanvraag()`
       bewaarde hem, en deze pagina las hem niet uit de URL. Dan is het veld
       een parameter die niemand vult. */
    assert.match(REISJS, /'campagne'/,
      "aanvraag.js leest de sleutel 'campagne' niet uit de querystring");
    assert.match(REISJS, /body\.campagne\s*=/,
      'aanvraag.js stuurt de campagne niet mee in de aanvraag');
  });

  test('en de route neemt die campagne over', () => {
    const v = valideer({ ...AANVRAAG, campagne: 'winter-2026-vastgoed' });
    assert.equal(v.ok, true);
    assert.equal(v.aanvraag.campagne, 'winter-2026-vastgoed');
  });

  test('NAAD · de campagne komt tot in de CRM-lead, over de hele keten', async () => {
    /* §14 EN §29 VRAGEN DIT LETTERLIJK: "Bewijs dat de oorspronkelijke
       acquisitiebron teruggevonden kan worden bij de lead." De keten is vier
       schakels lang en elke schakel kan apart falen:

         1 · de URL                 ?campagne=…      (aanvraag/aanvraag.js)
         2 · het aanvraaglichaam    body.campagne    (aanvraag/aanvraag.js)
         3 · de route               valideer()       (api/rapport/aanvraag.js)
         4 · de bewaarde aanvraag   schoonAanvraag() (api/rapport/opslag.js)
         5 · de lead                naarLead()       (api/rapport/leadmapping.js)

       Schakel 3, 4 en 5 bestonden al; 1 en 2 ontbraken, en daardoor was het
       veld een parameter die niemand vulde. Deze toets legt de hele keten
       achter elkaar in plaats van elk stuk apart groen te laten zijn. */
    const { naarLead } = await import('../rapport/leadmapping.js');
    const CAMPAGNE = 'winter-2026-vastgoed';

    const v = valideer({ ...AANVRAAG, campagne: CAMPAGNE });
    assert.equal(v.aanvraag.campagne, CAMPAGNE, 'schakel 3: de route neemt de campagne niet over');

    /* SCHAKEL 4 · de bewaarde aanvraag. Zonder deze stap zou een herkansing de
       campagne kwijt zijn, en dan is de attributie van een herbouwd rapport
       anders dan die van het origineel. */
    const bewaard = opslag.schoonAanvraag(v.aanvraag);
    assert.equal(bewaard.campagne, CAMPAGNE,
      'schakel 4: schoonAanvraag() laat de campagne vallen');

    /* SCHAKEL 5 · de lead. */
    const lead = naarLead({
      rapport_id: 'CAMP01', aanvraag: bewaard, contact: { email: AANVRAAG.email }, rapport: null,
    });
    const uitLead = lead.velden?.campagne?.waarde ?? lead.velden?.campagne ?? null;
    assert.equal(uitLead, CAMPAGNE,
      `schakel 5: de lead draagt campagne=${uitLead}; de acquisitiebron is bij de lead niet terug te vinden`);
  });
});
