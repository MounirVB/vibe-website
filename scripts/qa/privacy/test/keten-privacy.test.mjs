/* ============================================================================
   DE PRIVACYVOORZIENINGEN OP DE ECHTE KETEN (QA-02)
   ----------------------------------------------------------------------------
   node --test "scripts/qa/privacy/test/keten-privacy.test.mjs"

   Dit is de toets die telt. Hij draait de ECHTE routes uit
   `api/rapport/index.js`, de echte wachtrij, de echte opslag, de echte
   uitgifte en de echte adapters in testmodus — en meet daarna met
   `controleerRestanten()` of er van de aanvrager iets in de bytes staat.

   GEEN ENKEL EXTERN VERZOEK. De bronlaag komt uit
   `synthetische-bronnen.mjs` via het injectiepunt van `bronnen.mjs`, en
   `globalThis.fetch` laat alleen 127.0.0.1 door. Een toets die PDOK bevraagt,
   is op een slechte dag rood zonder dat er iets kapot is — en belast een
   register van een derde.

   DE PDF-STAP VRAAGT EEN BROWSER. Is die er niet, dan staat er geen
   rapport.pdf op schijf; de toetsen die daarover gaan melden dat zelf. Een
   overgeslagen toets is geen geslaagde toets.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';

const OPSLAG = mkdtempSync(join(tmpdir(), 'vibe-qa02-keten-'));
process.env.RAPPORT_OPSLAG = OPSLAG;
process.env.RAPPORT_UITGIFTE_SLEUTEL = 'k'.repeat(48);
process.env.MAIL_MODUS = 'test';
process.env.CRM_MODUS = 'test';
/* De tempogrens staat hoog: deze toets meet de privacyvoorziening en niet de
   begrenzer. Die wordt apart gemeten met `doorzet.mjs --proef tempo`. */
process.env.RAPPORT_MAX_PER_IP = '1000';
process.env.RAPPORT_MAX_PER_EMAIL = '1000';
/* Rijlengte 1 en één werker: zo is de volle rij met vier gelijktijdige
   aanvragen te bereiken zonder er eenenvijftig te hoeven sturen. */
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

const B = await import('../../../rapport/bronnen.mjs');
const { maakSynthetischeBronnen, synthetischeAanvraag } = await import('../synthetische-bronnen.mjs');
const bronlaag = maakSynthetischeBronnen();
B._zetHaalVoorTests(bronlaag.antwoord);

const bewaar = await import('../bewaarbeleid.mjs');
const opslag = await import('../../../../api/rapport/opslag.js');
const { vindBrowser } = await import('../../../rapport/pdf.mjs');
const { maakVerwijzing } = await import('../../../rapport/uitgifte.mjs');
const { maakRapportRoutes } = await import('../../../../api/rapport/index.js');

const WORTEL = new URL('../../../../', import.meta.url).pathname;
const { default: express } = await import(
  pathToFileURL(join(WORTEL, 'api', 'node_modules', 'express', 'index.js')).href
);

const HEEFT_BROWSER = Boolean(vindBrowser());

let server; let basis; let keten;
/* Twee aanvragers. Beide volledig synthetisch: `.invalid` is bij RFC 2606
   gereserveerd, dus deze adressen kunnen nooit van een echt persoon zijn. */
const A = { merker: 4101, email: null, naam: null };
const Bb = { merker: 4202, email: null, naam: null };

before(async () => {
  const app = express();
  app.use(express.json({ limit: '8kb' }));
  keten = maakRapportRoutes({ log: () => {} });
  app.use('/api/public/site', keten.routes);
  app.use('/', keten.uitgifteRoutes);
  await new Promise((k) => { server = app.listen(0, '127.0.0.1', k); });
  basis = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((k) => server.close(k));
  try { rmSync(OPSLAG, { recursive: true, force: true }); } catch { /* laat staan */ }
});

const post = (pad, body) => fetch(basis + pad, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});

async function wachtTot(id, maxMs = 120_000) {
  const tot = Date.now() + maxMs;
  for (;;) {
    const r = await fetch(`${basis}/api/public/site/rapport/${id}`);
    const j = await r.json();
    if (['GEREED', 'ONVOLDOENDE_DATA', 'MISLUKT'].includes(j.status)) return j;
    if (Date.now() > tot) throw new Error(`rapportage ${id} bleef op ${j.status}`);
    await new Promise((k) => { setTimeout(k, 150); });
  }
}

/** Eén volledige aanvraag, van indienen tot een eindstatus. */
async function dienIn(aanvrager, merkerVerschuiving = 0) {
  const body = synthetischeAanvraag(aanvrager.merker + merkerVerschuiving, 'qa02');
  /* Beide aanvragen van dezelfde aanvrager dragen HETZELFDE e-mailadres; dat
     is wat 'alles van één aanvrager' betekent. */
  if (aanvrager.email) body.email = aanvrager.email;
  else { aanvrager.email = body.email; aanvrager.naam = body.naam; aanvrager.organisatie = body.organisatie; }
  if (aanvrager.naam) body.naam = aanvrager.naam;
  if (aanvrager.organisatie) body.organisatie = aanvrager.organisatie;
  const r = await post('/api/public/site/rapport', body);
  const j = await r.json();
  return { http: r.status, ...j, body };
}

/* ========================================================== 1 · de keten */
describe('de keten levert een volledige rapportage zonder één extern verzoek', () => {
  let eerste;

  before(async () => {
    eerste = await dienIn(A);
    assert.equal(eerste.http, 202, JSON.stringify(eerste).slice(0, 200));
    const uit = await wachtTot(eerste.rapport_id);
    assert.equal(uit.status, 'GEREED', `status ${uit.status}: ${uit.waarom || ''}`);
  });

  test('er is geen enkele externe bron aangeroepen', () => {
    assert.deepEqual(externePogingen, []);
    assert.equal(bronlaag.telling.onbekend, 0, 'de synthetische bronlaag kende een url niet');
    assert.equal(bronlaag.telling.pvgis >= 1, true, 'de keten heeft de opbrengstadapter niet geraakt');
  });

  test('de vijf artefacten staan op schijf en de meta draagt geen contactveld', () => {
    const inv = bewaar.inventariseer({ wortel: OPSLAG });
    const r = inv.rapportages.find((x) => x.id === eerste.rapport_id);
    assert.ok(r, 'de rapportage staat niet in de opslag');
    const namen = r.bestanden.map((b) => b.naam).sort();
    assert.ok(namen.includes('meta.json'));
    assert.ok(namen.includes('rapport.html'));
    assert.ok(namen.includes('momentopname.json'));
    assert.equal(namen.includes('rapport.pdf'), HEEFT_BROWSER,
      HEEFT_BROWSER ? 'met een browser hoort er een PDF te staan' : 'zonder browser hoort er GEEN PDF te staan');
    for (const v of bewaar.CONTACTVELDEN) assert.ok(!r.aanvraagvelden.includes(v));
  });

  test('GEEN contactgegeven van de aanvrager staat in de bytes op schijf', () => {
    /* Dit is de meting die telt. `schoonAanvraag()` haalt de velden uit de
       STRUCTUUR; of de WAARDE ergens in een PDF, een momentopname of een
       afgeleid bestand staat, is een andere vraag. */
    const u = bewaar.controleerRestanten({
      paden: [OPSLAG],
      naalden: [A.email, A.naam, A.organisatie],
    });
    assert.equal(u.schoon, true, JSON.stringify(u.treffers).slice(0, 400));
    assert.equal(u.gezocht.length, 3, 'alle drie de zoektermen horen werkelijk gezocht te zijn');
  });

  test('de testadapters hebben de contactgegevens WEL — in het geheugen', () => {
    /* Dat is geen fout maar de werkelijke plek waar zij blijven. Een
       verwijderingsverzoek dat alleen de schijf doet, laat dit staan. */
    const inGeheugen = bewaar.controleerRestanten({
      paden: [],
      naalden: [A.email],
      inGeheugen: [
        { naam: 'mail.verzonden', waarde: keten.mail.verzonden },
        { naam: 'crm.geregistreerd', waarde: keten.crm.geregistreerd },
      ],
    });
    assert.equal(inGeheugen.schoon, false);
    assert.deepEqual([...new Set(inGeheugen.treffers.map((t) => t.waar))].sort(),
      ['crm.geregistreerd', 'mail.verzonden']);
  });

  test('de PDF is bereikbaar via de ondertekende verwijzing', { skip: !HEEFT_BROWSER && 'geen browser' }, async () => {
    const v = maakVerwijzing(eerste.rapport_id);
    const r = await fetch(basis + v.pad);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('content-type'), 'application/pdf');
    const buf = Buffer.from(await r.arrayBuffer());
    assert.equal(buf.subarray(0, 5).toString(), '%PDF-');
  });
});

/* =============================================== 2 · verwijderen op verzoek */
describe('verwijdering op verzoek, over de hele keten', () => {
  let a1; let a2; let b1;

  before(async () => {
    a1 = await dienIn(A, 10);
    await wachtTot(a1.rapport_id);
    a2 = await dienIn(A, 11);
    await wachtTot(a2.rapport_id);
    b1 = await dienIn(Bb);
    await wachtTot(b1.rapport_id);
  });

  test('opzoeken op e-mailadres kan VANDAAG niet: geen meta draagt een sleutel', () => {
    /* Dit is de naad, en hij is te meten. `opslag.verwijderVoorSleutel()`
       zoekt op `meta.sleutel`; dat veld wordt door `maakAan()` nooit gezet. */
    const v = bewaar.vindVoorSleutel({ wortel: OPSLAG, sleutel: 'as1-maakt-niet-uit-welke' });
    assert.equal(v.vindbaar, false);
    assert.equal(v.zonderSleutel, v.totaal);
    assert.equal(opslag.verwijderVoorSleutel('welke-sleutel-dan-ook').verwijderd, 0);
    assert.equal(existsSync(join(OPSLAG, b1.rapport_id)), true,
      'verwijderVoorSleutel mag niets verwijderen als hij niets kan vinden');
  });

  test('alles van aanvrager A gaat weg, van B blijft alles staan', () => {
    const uit = bewaar.verwijderAanvrager({
      wortel: OPSLAG,
      rapportIds: [a1.rapport_id, a2.rapport_id],
      email: A.email, naam: A.naam, organisatie: A.organisatie,
      adapters: { mail: keten.mail, crm: keten.crm },
      wachtrij: keten.wachtrij,
    });
    assert.equal(existsSync(join(OPSLAG, a1.rapport_id)), false);
    assert.equal(existsSync(join(OPSLAG, a2.rapport_id)), false);
    assert.equal(existsSync(join(OPSLAG, b1.rapport_id)), true, 'de rapportage van B is verdwenen');

    /* ALLES WAT BEREIKBAAR IS, IS WEG: geen byte op schijf, geen regel in de
       mailadapter, de CRM-lijst, de rij of de uitzonderingen. */
    assert.equal(uit.controle.schoon, true, JSON.stringify(uit.controle.treffers).slice(0, 400));

    /* ==========================================================================
       EN DE UITKOMST IS NU VOLLEDIG — DE NAAD IS GELEGD (§22, 5 december 2026)
       --------------------------------------------------------------------------
       Hier stond `assert.equal(uit.uitkomst, 'ONVOLLEDIG')` met de aantekening:
       *"DE NAAD: maakCrmAdapter() moet een vergeet(rapport_id) teruggeven.
       Zodra die er is, hoort hier VOLLEDIG te staan en MOET deze toets
       omvallen."* Die functie is er, en zij is omgevallen; dit is wat haar
       instructie zei.

       WAT ER IS BIJGEKOMEN: `crm.vergeetAanvrager({email, naalden})` zoekt de
       rapportages van ÉÉN PERSOON op in `geregistreerd` en haalt ze daarna via
       `vergeet()` uit elke plek van de adapter — ook uit `statussen`,
       `leadIds` en de idempotentiegrendel, die in de closure zitten en van
       buiten niet te spliceren waren. En `mail.vergeetOntvanger()` doet
       hetzelfde voor `verzonden` én voor het afleverboek van §21, dat van
       buiten helemaal niet te bereiken is.

       WAAROM DIT MEER IS DAN EEN ETIKET: `uitkomst` is wat een
       verwerkingsregister en een antwoord aan een betrokkene uit dit systeem
       lezen. 'ONVOLLEDIG' op een opslag die leeg is, is een onjuiste
       mededeling over een AVG-verzoek.

       DEZE HAAK MEET DE EIGENSCHAP EN NIET DE UITKOMSTTEKST ALLEEN: de
       statuskaart van A is leeg, die van B is ongemoeid, en de verwijdering is
       dus geen `leeg()` met een andere naam.
       ======================================================================== */
    assert.equal(uit.uitkomst, 'VOLLEDIG',
      `de verwijdering meldt ${uit.uitkomst} terwijl er niets meer staat: ${JSON.stringify(uit.resterend)}`);
    assert.equal(uit.resterend.length, 0, JSON.stringify(uit.resterend));
    assert.equal(keten.crm.status(a1.rapport_id), null,
      'de statuskaart draagt de verwijderde aanvraag nog');
    assert.equal(keten.crm.status(a2.rapport_id), null);
    assert.equal(keten.crm.status(b1.rapport_id), 'RAPPORTAGE_AANGEVRAAGD',
      'de stand van B is ook weg; dan is dit een leeg() en geen verwijdering per persoon');

    /* DE WEG STAAT IN DE UITKOMST, zodat een adapter zonder deze functies niet
       stil langs de oude splice-weg loopt zonder dat iemand dat ziet. */
    const stap = uit.stappen.find((s) => /adapters/.test(s.stap));
    assert.match(stap.crm.via, /vergeetAanvrager/, JSON.stringify(stap.crm).slice(0, 200));
    assert.match(stap.mail.via, /vergeetOntvanger/, JSON.stringify(stap.mail).slice(0, 200));

    /* EN DE ONBEREIKBARE PLEKKEN ZIJN GEMETEN EN NIET OVERGESCHREVEN: de drie
       adapterplekken horen er niet meer bij te staan, de externe diensten wel. */
    const onbereikbaar = uit.onbereikbaar.map((p) => p.waar).join(' | ');
    assert.ok(!/adapters\/crm\.js/.test(onbereikbaar),
      `crm.js staat nog als onbereikbaar: ${onbereikbaar}`);
    assert.ok(!/adapters\/mail\.js/.test(onbereikbaar),
      `mail.js staat nog als onbereikbaar: ${onbereikbaar}`);
    assert.match(onbereikbaar, /LEAD_EINDPUNT|Resend/,
      'een externe dienst is per definitie onbereikbaar en hoort er WEL te staan');
  });

  test('er staat daarna NIETS van A meer op schijf of in het geheugen', () => {
    const u = bewaar.controleerRestanten({
      paden: [OPSLAG],
      naalden: [A.email, A.naam, A.organisatie, a1.rapport_id, a2.rapport_id],
      inGeheugen: [
        { naam: 'mail.verzonden', waarde: keten.mail.verzonden },
        { naam: 'crm.geregistreerd', waarde: keten.crm.geregistreerd },
        { naam: 'wachtrij.uitzonderingen', waarde: keten.wachtrij.uitzonderingen },
        { naam: 'wachtrij.rij', waarde: keten.wachtrij.rij },
      ],
    });
    assert.equal(u.schoon, true, JSON.stringify(u.treffers).slice(0, 400));
  });

  test('en WEL alles van B — anders meet deze controle niets', () => {
    const u = bewaar.controleerRestanten({
      paden: [OPSLAG],
      naalden: [Bb.email],
      inGeheugen: [
        { naam: 'mail.verzonden', waarde: keten.mail.verzonden },
        { naam: 'crm.geregistreerd', waarde: keten.crm.geregistreerd },
      ],
    });
    assert.equal(u.schoon, false, 'de gegevens van B horen er nog te zijn');
    assert.ok(u.treffers.some((t) => t.waar === 'mail.verzonden'));
  });

  test('de statusopvraging van een verwijderde rapportage geeft 404, niet een leeg 200', async () => {
    const r = await fetch(`${basis}/api/public/site/rapport/${a1.rapport_id}`);
    assert.equal(r.status, 404);
    const j = await r.json();
    assert.equal(j.fout, 'niet_gevonden');
  });

  test('een nog geldige ondertekende verwijzing geeft na verwijdering 410 VERLOPEN', async () => {
    /* HIER STAAN DE TWEE TERMIJNEN TEGENOVER ELKAAR. De handtekening is pas
       over zeven dagen verlopen; de data is nu al weg. De route moet dat
       afvangen met een eerlijke melding en niet met een 500 of een leeg
       bestand. */
    const v = maakVerwijzing(a2.rapport_id);
    const r = await fetch(basis + v.pad);
    assert.equal(r.status, 410);
    const j = await r.json();
    assert.equal(j.fout, 'VERLOPEN');
    assert.match(j.waarom, /zeven dagen/);
  });

  test('NAAD · dezelfde aanvraag binnen het venster levert na verwijdering GEEN nieuwe rapportage op', async () => {
    /* GEMETEN GEDRAG VANDAAG, en het hoort anders. De idempotentiekaart in
       `api/rapport/index.js` zit in een closure en is van buiten niet te
       wissen. Na een verwijderingsverzoek staat de sleutel er dus nog, wijst
       hij naar een rapport_id dat niet meer bestaat, en antwoordt de route
       `{ok:true, herhaling:true}` ZONDER rapport_id — want
       `publiekeStatus(null)` geeft null.
       Voor de aanvrager betekent dat: hij kan tien minuten lang geen nieuwe
       rapportage aanvragen en krijgt geen uitleg waarom.
       DE NAAD: `maakRapportRoutes()` moet een `vergeetIdempotentie(sleutel |
       rapport_id)` teruggeven, of de kaart moet bij `opslag.lees() === null`
       zijn eigen regel opruimen. Zodra dat is gebeurd, MOET deze toets
       omvallen — dan hoort hier 202 met een nieuw rapport_id. */
    const herhaling = await dienIn(A, 10);
    assert.equal(herhaling.http, 200);
    assert.equal(herhaling.herhaling, true);
    assert.equal(herhaling.rapport_id, undefined,
      'als hier WEL een rapport_id staat, is de naad gelegd en moet deze toets worden bijgewerkt');
  });
});

/* ====================================== 3 · wat een weigering achterlaat */
describe('een geweigerde aanvraag laat toch een rapportage op schijf achter', () => {
  test('bij een volle wachtrij leveren de weigeringen MISLUKT-mappen op', async () => {
    /* GEMETEN GEDRAG. `opslag.maakAan()` staat in de route VÓÓR
       `wachtrij.bied()`. Wordt het werk geweigerd, dan blijft er een
       meta.json staan met de straat, het huisnummer en de plaats van de
       aanvrager — voor een aanvraag die de server zelf heeft afgewezen met
       'het is nu te druk'.

       Die mappen dragen wél een vervaltijd, dus de bewaartermijn pakt ze
       uiteindelijk. Maar zij staan er zeven dagen voor niets, en zij tellen
       mee in het beheerscherm als mislukte rapportages.

       DE NAAD: bij `!aangeboden.ok` hoort `opslag.verwijder(rapport_id)` in
       plaats van `markeerMislukt()` — er is immers niets mislukt. */
    /* MET HETZELFDE INSTRUMENT ALS DE NAMETING. Hier stond
       `readdirSync(OPSLAG).length`, en dat telt MAPINGANGEN — inclusief
       bijvoorbeeld een `beheersleutel.txt` die geen rapportage is. De nameting
       gebruikt `bewaar.inventariseer()`, dat alleen RAPPORTAGES telt. Gemeten:
       4 ingangen tegenover 3 rapportages, en dan klopt elke som met één. Twee
       eenheden in één vergelijking leveren een verschil op dat geen defect is. */
    const voor = bewaar.inventariseer({ wortel: OPSLAG }).rapportages.length;
    const vloed = await Promise.all([0, 1, 2, 3].map((n) => dienIn(
      { merker: 4300 + n, email: `qa02-vloed-${n}@synthetisch.invalid`, naam: `Vloed ${n}` },
    )));
    const geweigerd = vloed.filter((v) => v.http === 503);
    assert.ok(geweigerd.length >= 1,
      `de rij (lengte ${keten.wachtrij.grenzen.rijlengte}) raakte niet vol: ${JSON.stringify(vloed.map((v) => v.http))}`);
    for (const w of geweigerd) assert.equal(w.fout, 'druk');

    /* Wachten tot de aangenomen aanvragen klaar zijn, zodat de meting stabiel
       is en er geen rapportage half op schijf staat. */
    for (const v of vloed.filter((x) => x.http === 202)) await wachtTot(v.rapport_id);

    /* ======================================================================
       DEZE TOETS IS OMGEDRAAID OP 3 DECEMBER 2026, EN DAT IS HET HELE PUNT.

       Hij pinde het DEFECT vast als "gemeten gedrag" — en zijn eigen
       toelichting hierboven beschreef dat defect met zoveel woorden, inclusief
       de reparatie: *"DE NAAD: bij `!aangeboden.ok` hoort
       `opslag.verwijder(rapport_id)` in plaats van `markeerMislukt()` — er is
       immers niets mislukt."*

       Een toets die een defect vastpint, is op zijn plaats zolang het defect
       er is: hij voorkomt dat het stil verergert en hij draagt de
       reparatie-instructie. Maar hij moet OMGAAN zodra de reparatie er is,
       anders houdt hij het defect in stand — en dan is hij van een vangnet een
       anker geworden.

       De reparatie staat in `api/rapport/index.js:249`, met de meting erbij:
       zes aanvragen tegen een rij van één gaven HTTP 202×2 en 503×4, en op
       schijf stonden vier MISLUKT-mappen met een straat, huisnummer en plaats
       erin — naast een wachtrij die zelf `mislukt: 0` meldde. De opslag en de
       teller spraken elkaar tegen, en de aanvrager kreeg `rapport_id: null`
       terug, dus hij kon die map niet opvragen en niet laten verwijderen.

       WAT NU GELDT: een weigering laat NIETS achter. Geen map, geen meta.json,
       geen adres. `MISLUKT` blijft de status van werk dat is geprobeerd en
       stukliep; een afwijzing aan de poort is iets anders.
       ====================================================================== */
    const na = bewaar.inventariseer({ wortel: OPSLAG });
    const mislukt = na.rapportages.filter((r) => r.status === 'MISLUKT');
    assert.equal(mislukt.length, 0,
      `een geweigerde aanvraag mag GEEN map achterlaten, en zeker geen meta.json met een adres. `
      + `Gevonden: ${mislukt.length} MISLUKT-map(pen) bij ${geweigerd.length} weigering(en). `
      + `Zie api/rapport/index.js:249 — bij !aangeboden.ok hoort opslag.verwijder() en niet `
      + `markeerMislukt(), want er is niets mislukt.`);

    /* En de aangenomen aanvragen staan er WEL, anders zou deze toets ook
       groen zijn als de hele opslag leeg bleef. */
    const aangenomen = vloed.filter((v) => v.http === 202);
    assert.equal(na.rapportages.length, voor + aangenomen.length,
      `op schijf horen precies de AANGENOMEN aanvragen te staan: ${voor} + ${aangenomen.length}. `
      + `Gevonden: ${na.rapportages.length}. Staat er niets, dan meet deze toets een lege opslag `
      + 'in plaats van een correcte weigering.');
  });
});
