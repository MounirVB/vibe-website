/* ============================================================================
   ADRESKETEN — DE WEIGERING EN DE ZEVEN GEVALLEN VAN §10
   ----------------------------------------------------------------------------
   Draaien:  node --test api/test/adresketen-weigering.test.mjs

   OFFLINE. PDOK en de BAG worden NIET aangeroepen: `_zetHaalVoorTests()`
   vervangt het netwerk en de vervanger WERPT op elke url die deze toets niet
   zelf heeft voorzien. Een toets die stil naar het echte netwerk uitwijkt,
   meet iets anders dan hij beweert.

   De gevallen horen bij de bevindingen 17, 18 en 28 van de acceptatiereview en
   bij de zeven gevallen die §10 wil onderscheiden:

     geen zoekresultaat · meerdere zoekresultaten · ongeldig adres ·
     onbereikbare bron · ontbrekende API-configuratie · interne serverfout ·
     tijdelijke netwerkfout

   DE EIS DIE ZE SAMEN AFDWINGEN. Elk van de zeven draagt een EIGEN
   machineleesbare code. Een voorkant die de zeven uit elkaar moet houden, mag
   dat niet aan de vrije tekst van `waarom` hoeven doen — die tekst is voor een
   mens en verandert.
   ========================================================================== */
import { test, describe, afterEach, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

/* De opslag staat in de tijdelijke map van het besturingssysteem en nooit in
   de werkboom: deze toets draait naast negen andere sessies. */
process.env.RAPPORT_OPSLAG = mkdtempSync(join(tmpdir(), 'vibe-adresketen-'));
process.env.RAPPORT_UITGIFTE_SLEUTEL = 'x'.repeat(48);
process.env.MAIL_MODUS = 'test';
process.env.CRM_MODUS = 'test';

const { _zetHaalVoorTests, STATUS, adres } = await import('../../scripts/rapport/bronnen.mjs');
const { zoek, bevestig, deelAdresregel, UITKOMST } = await import('../rapport/adres.js');
const { maakRapportRoutes } = await import('../rapport/index.js');

/* ---------------------------------------------------------------- fixtures */

/** Een treffer van de Locatieserver, met uitsluitend velden uit de `fl`. */
function adresdoc({ straat, nummer, letter, toev, postcode, plaats, gemeentecode, gemeente, provincie, vbo }) {
  const nummerdeel = `${nummer}${letter || ''}${toev ? `-${toev}` : ''}`;
  const d = {
    type: 'adres',
    weergavenaam: `${straat} ${nummerdeel}, ${postcode} ${plaats}`,
    straatnaam: straat,
    huisnummer: nummer,
    postcode,
    woonplaatsnaam: plaats,
    gemeentecode,
    gemeentenaam: gemeente,
    provincienaam: provincie || 'Noord-Holland',
    adresseerbaarobject_id: vbo,
    centroide_ll: 'POINT(4.89 52.37)',
  };
  if (letter) d.huisletter = letter;
  if (toev) d.huisnummertoevoeging = toev;
  return d;
}

const VIER_OP_EEN_POSTCODE = [1, 3, 5, 7].map((n) => adresdoc({
  straat: 'Damstraat', nummer: n, postcode: '1012AB', plaats: 'Amsterdam',
  gemeentecode: '0363', gemeente: 'Amsterdam', vbo: `036301000000000${n}`,
}));

/* Een verblijfsobject zoals bag:verblijfsobject het levert. De veldnamen komen
   uit de gemeten fixture in scripts/rapport/test/bronnen.test.mjs. */
const VBO_DAMSTRAAT = {
  identificatie: '0363010000000005', pandidentificatie: '0363100000000005',
  oppervlakte: 240, gebruiksdoel: 'kantoorfunctie', status: 'Verblijfsobject in gebruik',
  openbare_ruimte: 'Damstraat', huisnummer: 5, huisletter: '', toevoeging: '',
  postcode: '1012AB', woonplaats: 'Amsterdam', bouwjaar: 1912,
};

const VBO_VREEMD = {
  identificatie: '0518010000009999', pandidentificatie: '0518100000009999',
  oppervlakte: 4000, gebruiksdoel: 'industriefunctie', status: 'Verblijfsobject in gebruik',
  openbare_ruimte: 'Willekeurigeweg', huisnummer: 12, huisletter: '', toevoeging: '',
  postcode: '2516AA', woonplaats: "'s-Gravenhage", bouwjaar: 1979,
};

const LOCATIESERVER = /locatieserver/;
const BAG = /typeNames=bag:verblijfsobject/;

/**
 * Vervang het netwerk. Elke url die niet in de kaart staat laat de toets
 * WERPEN in plaats van doorvallen naar het echte PDOK.
 */
function stub(kaart) {
  const aanroepen = [];
  _zetHaalVoorTests(async (url) => {
    aanroepen.push(url);
    for (const [patroon, antwoord] of kaart) {
      if (patroon.test(url)) return typeof antwoord === 'function' ? antwoord(url) : antwoord;
    }
    throw new Error(`de toets voorzag deze bronaanroep niet: ${url.slice(0, 120)}`);
  });
  return aanroepen;
}

const JSONOK = (body) => ({ ok: true, status: 200, ct: 'application/json', body });
const DOCS = (docs) => JSONOK({ response: { numFound: docs.length, docs } });
const FEATURES = (props) => JSONOK({ features: [{ properties: props }] });

afterEach(() => _zetHaalVoorTests(null));

/* ============================================= bevinding 17 · de stille keuze */
describe('bevinding 17 — POST /adres kiest niet voor de aanvrager', () => {
  test('"1012AB Amsterdam" met vier adressen geeft AMBIGU met vier kandidaten', async () => {
    /* GEMETEN FAALSCENARIO (reproductiestap): HTTP 200 met uitkomst EXACT,
       treffer Damstraat 1, vbo 0363010000000001, klasse A, kandidaten []. Vier
       adressen in, één willekeurig adres uit, geen keuze aan de gebruiker. */
    stub([[LOCATIESERVER, DOCS(VIER_OP_EEN_POSTCODE)]]);
    const uit = await zoek({ query: '1012AB Amsterdam' });
    assert.notEqual(uit.uitkomst, UITKOMST.EXACT, `de server koos stil: ${JSON.stringify(uit).slice(0, 240)}`);
    assert.equal(uit.uitkomst, UITKOMST.AMBIGU);
    assert.equal(uit.reden, 'MEERDERE_RESULTATEN');
    assert.equal(uit.kandidaten.length, 4);
    for (const k of uit.kandidaten) {
      assert.match(String(k.vbo_id), /^[0-9]{16}$/, 'een kandidaat zonder bruikbaar vbo-id is niet te kiezen');
    }
  });

  test('de matchkwaliteit van een postcodevraag met vier adressen is niet A', async () => {
    stub([[LOCATIESERVER, DOCS(VIER_OP_EEN_POSTCODE)]]);
    const a = await adres({ postcode: '1012AB', plaats: 'Amsterdam' });
    assert.equal(a.status, STATUS.GEMETEN);
    assert.equal(a.matchkwaliteit, 'B', 'klasse A betekent "eenduidig" en dat was dit niet');
  });

  test('één adres op de postcode blijft wél EXACT', async () => {
    stub([[LOCATIESERVER, DOCS([VIER_OP_EEN_POSTCODE[0]])]]);
    const uit = await zoek({ query: '1012AB Amsterdam' });
    assert.equal(uit.uitkomst, UITKOMST.EXACT);
    assert.equal(uit.treffer.vbo_id, '0363010000000001');
  });
});

describe('de strengere beoordeling wijst de EIGEN aanvraag niet af', () => {
  /* De engine stuurt alle vijf de velden mee die uit een bevestigd adres
     komen (`engine.mjs` geeft de hele aanvraag aan `adres()`). Nu de postcode
     en de toevoeging worden VERGELEKEN, moet die aanvraag nog steeds klasse A
     halen — anders verruilt deze reparatie een stille verkeerde match voor een
     stille afwijzing, en dat is geen winst. */
  const UTRECHTSEWEG = {
    straat: 'Utrechtseweg', nummer: 310, postcode: '6812AR', plaats: 'Arnhem',
    gemeentecode: '0202', gemeente: 'Arnhem', provincie: 'Gelderland', vbo: '0202010000838007',
  };

  test('een bevestigd adres met een huisnummertoevoeging blijft klasse A', async () => {
    stub([[LOCATIESERVER, DOCS([adresdoc({ ...UTRECHTSEWEG, toev: 'B01' })])]]);
    const a = await adres({
      straat: 'Utrechtseweg', huisnummer: '310', toevoeging: 'B01', postcode: '6812AR', plaats: 'Arnhem',
    });
    assert.equal(a.status, STATUS.GEMETEN);
    assert.equal(a.matchkwaliteit, 'A', `een eigen bevestigd adres werd gedegradeerd: ${a.waarom}`);
    assert.deepEqual(a.conflict, []);
  });

  test('een huisLETTER in plaats van een toevoeging blijft klasse A', async () => {
    stub([[LOCATIESERVER, DOCS([adresdoc({ ...UTRECHTSEWEG, letter: 'A' })])]]);
    const a = await adres({
      straat: 'Utrechtseweg', huisnummer: '310', toevoeging: 'A', postcode: '6812AR', plaats: 'Arnhem',
    });
    assert.equal(a.matchkwaliteit, 'A');
  });

  test('de postcode met een spatie erin is dezelfde postcode', async () => {
    stub([[LOCATIESERVER, DOCS([adresdoc(UTRECHTSEWEG)])]]);
    const a = await adres({ straat: 'Utrechtseweg', huisnummer: '310', postcode: '6812 ar', plaats: 'Arnhem' });
    assert.equal(a.matchkwaliteit, 'A');
  });
});

/* ===================================== bevinding 18 en 28 · de bevestiging */
describe('bevinding 18 en 28 — bevestigen zonder vraag', () => {
  test('bevestig() ZONDER query weigert, en raakt de BAG niet aan', async () => {
    /* GEMETEN FAALSCENARIO (reproductiestap): een POST met alleen
       {"bevestig":{"vbo_id":"0518010000009999"}} gaf EXACT met bevestigd=true
       en de adresregel, postcode, het gebruiksdoel en 4000 m2 van een
       verblijfsobject waar de aanvrager nooit om heeft gevraagd. Beide
       bezwaren hingen aan een gevraagde plaats of straat, en zonder vraag
       waren die leeg. */
    const aanroepen = stub([[BAG, FEATURES(VBO_VREEMD)]]);
    const uit = await bevestig({ vbo_id: '0518010000009999' });
    assert.equal(uit.uitkomst, UITKOMST.GEEN);
    assert.notEqual(uit.bevestigd, true);
    assert.equal(uit.reden, 'VRAAG_ONTBREEKT');
    assert.ok(!uit.treffer, 'er zijn pandgegevens teruggegeven zonder dat er een vraag was');
    assert.equal(aanroepen.length, 0, 'zonder vraag hoort de BAG niet bevraagd te worden');
  });

  test('de route POST /adres weigert hetzelfde verzoek', async () => {
    stub([[BAG, FEATURES(VBO_VREEMD)]]);
    const r = await post('/api/public/site/adres', { bevestig: { vbo_id: '0518010000009999' } });
    const j = await r.json();
    assert.equal(j.ok, false);
    assert.equal(j.uitkomst, 'GEEN');
    assert.equal(j.reden, 'VRAAG_ONTBREEKT');
    assert.ok(!j.treffer, `de route gaf pandgegevens prijs: ${JSON.stringify(j).slice(0, 240)}`);
  });

  test('een bevestiging MET de eigen vraag wordt wel bevestigd', async () => {
    /* De tegenproof: de weigering mag de echte reis niet breken. */
    stub([[BAG, FEATURES(VBO_DAMSTRAAT)]]);
    const uit = await bevestig({ vbo_id: '0363010000000005', query: 'Damstraat 5, 1012AB Amsterdam' });
    assert.equal(uit.uitkomst, UITKOMST.EXACT);
    assert.equal(uit.bevestigd, true);
    assert.equal(uit.treffer.pand_id, '0363100000000005');
  });

  test('een vbo-id uit een HEEL ANDERE vraag blijft geweigerd', async () => {
    stub([[BAG, FEATURES(VBO_VREEMD)]]);
    const uit = await bevestig({ vbo_id: '0518010000009999', query: 'Damstraat 5, 1012AB Amsterdam' });
    assert.equal(uit.uitkomst, UITKOMST.GEEN);
    assert.equal(uit.inconsistent, true);
  });

  test('een ander HUISNUMMER in dezelfde straat en plaats wordt geweigerd', async () => {
    /* Zonder huisnummervergelijking is een vbo-id van nummer 5 te bevestigen
       op een vraag om nummer 99: dezelfde straat, een ander pand, een ander
       dak. */
    stub([[BAG, FEATURES(VBO_DAMSTRAAT)]]);
    const uit = await bevestig({ vbo_id: '0363010000000005', query: 'Damstraat 99, 1012AB Amsterdam' });
    assert.equal(uit.uitkomst, UITKOMST.GEEN);
    assert.equal(uit.inconsistent, true);
  });

  test('een afwijkende postcode blokkeert niet, maar wordt wel gemeld', async () => {
    /* De aanvrager heeft deze kandidaat zelf uit de lijst gekozen; dat is een
       correctie van zijn eigen typefout. De straat, het nummer en de plaats
       kloppen, dus dit is hetzelfde adres — met een afwijking die zichtbaar
       hoort te zijn in plaats van weggepoetst. */
    stub([[BAG, FEATURES(VBO_DAMSTRAAT)]]);
    const uit = await bevestig({ vbo_id: '0363010000000005', query: 'Damstraat 5, 9999ZZ Amsterdam' });
    assert.equal(uit.uitkomst, UITKOMST.EXACT);
    assert.deepEqual(uit.afwijkingen, ['postcode']);
  });

  test('een vbo-id met de verkeerde vorm wordt geweigerd zonder de bron te raken', async () => {
    const aanroepen = stub([[BAG, FEATURES(VBO_DAMSTRAAT)]]);
    for (const slecht of ['../../etc/passwd', '12', 'abc', '', null]) {
      const uit = await bevestig({ vbo_id: slecht, query: 'Damstraat 5 Amsterdam' });
      assert.equal(uit.uitkomst, UITKOMST.GEEN, `'${slecht}' werd niet geweigerd`);
    }
    assert.equal(aanroepen.length, 0);
  });
});

/* ------------------------------------------------- de BAG-adresregel ontleden */
describe('deelAdresregel() — het laatste nummer is het huisnummer', () => {
  /* De vergelijking in bevestig() staat op deze ontleding. Las zij bij
     'Plein 1944 12' het jaartal als huisnummer, dan weigert de server een
     keuze die de aanvrager zelf uit onze eigen lijst heeft gehaald. */
  const gevallen = [
    ['Utrechtseweg 310-B01, 6812AR Arnhem', { straat: 'Utrechtseweg', huisnummer: '310', toevoeging: 'B01' }],
    ['Plein 1944 12, 6511JA Nijmegen', { straat: 'Plein 1944', huisnummer: '12', toevoeging: null }],
    ['Kerkstraat 1A, Arnhem', { straat: 'Kerkstraat', huisnummer: '1', toevoeging: 'A' }],
    ['Kerkstraat 1-20, 1234AB Arnhem', { straat: 'Kerkstraat', huisnummer: '1', toevoeging: '20' }],
    ['Kerkstraat', { straat: 'Kerkstraat', huisnummer: null, toevoeging: null }],
    [null, { straat: null, huisnummer: null, toevoeging: null }],
  ];
  for (const [regel, verwacht] of gevallen) {
    test(JSON.stringify(regel), () => assert.deepEqual(deelAdresregel(regel), verwacht));
  }
});

/* ======================================================= §10 · zeven gevallen */
describe('§10 — de zeven gevallen dragen zeven codes', () => {
  const vraag = { straat: 'Damstraat', huisnummer: '5', plaats: 'Amsterdam' };

  /** De reden van een zoekvraag, of de reden van de fout die eruit kwam. */
  async function redenVan(antwoord) {
    stub([[LOCATIESERVER, antwoord]]);
    try {
      const uit = await zoek(vraag);
      return { soort: 'uitkomst', uitkomst: uit.uitkomst, reden: uit.reden };
    } catch (e) {
      return { soort: 'fout', code: e.code, reden: e.reden };
    }
  }

  test('1 · geen zoekresultaat', async () => {
    const r = await redenVan(DOCS([]));
    assert.deepEqual(r, { soort: 'uitkomst', uitkomst: 'GEEN', reden: 'GEEN_RESULTAAT' });
  });

  test('2 · meerdere zoekresultaten', async () => {
    const r = await redenVan(DOCS([
      adresdoc({ straat: 'Damstraat', nummer: 5, postcode: '1012AB', plaats: 'Amsterdam', gemeentecode: '0363', gemeente: 'Amsterdam', vbo: '0363010000000005' }),
      adresdoc({ straat: 'Damstraat', nummer: 5, postcode: '1012AB', plaats: 'Amsterdam', gemeentecode: '0363', gemeente: 'Amsterdam', vbo: '0363010000000055' }),
    ]));
    assert.deepEqual(r, { soort: 'uitkomst', uitkomst: 'AMBIGU', reden: 'MEERDERE_RESULTATEN' });
  });

  test('3 · ongeldig adres: wel treffers, geen passende', async () => {
    const r = await redenVan(DOCS([adresdoc({
      straat: 'Vergeet mij niet', nummer: 9, postcode: '4261CZ', plaats: 'Wijk en Aalburg',
      gemeentecode: '0874', gemeente: 'Altena', provincie: 'Noord-Brabant', vbo: '0874010000000009',
    })]));
    assert.deepEqual(r, { soort: 'uitkomst', uitkomst: 'GEEN', reden: 'ADRES_ONGELDIG' });
  });

  test('4 · onbereikbare bron (HTTP 503)', async () => {
    const r = await redenVan({ ok: false, status: 503 });
    assert.deepEqual(r, { soort: 'fout', code: 'BRON_ONBEREIKBAAR', reden: 'BRON_ONBEREIKBAAR' });
  });

  test('5 · ontbrekende API-configuratie (HTTP 401)', async () => {
    const r = await redenVan({ ok: false, status: 401 });
    assert.deepEqual(r, { soort: 'fout', code: 'BRON_ONBEREIKBAAR', reden: 'BRON_NIET_GECONFIGUREERD' });
  });

  test('5b · een endpoint dat niet meer bestaat (HTTP 404) is ook configuratie', async () => {
    const r = await redenVan({ ok: false, status: 404 });
    assert.equal(r.reden, 'BRON_NIET_GECONFIGUREERD');
  });

  test('6 · interne serverfout: de keten breekt af', async () => {
    _zetHaalVoorTests(async () => { throw new Error('kapotte lezer'); });
    await assert.rejects(() => zoek(vraag), (e) => {
      assert.equal(e.code, 'INTERNE_FOUT');
      assert.equal(e.reden, 'INTERNE_FOUT');
      return true;
    });
  });

  test('7 · tijdelijke netwerkfout (geen antwoord, timeout)', async () => {
    const r = await redenVan({ ok: false, status: 0, fout: 'timeout' });
    assert.deepEqual(r, { soort: 'fout', code: 'BRON_ONBEREIKBAAR', reden: 'BRON_TIJDELIJK_ONBEREIKBAAR' });
  });

  test('de zeven gevallen leveren ZEVEN verschillende codes', async () => {
    /* Dit is de toets die het onderscheid meet in plaats van de losse
       gevallen. Vóór de reparatie vielen de zeven op VIER waarden: GEEN (1 en
       3), AMBIGU (2), BRON_ONBEREIKBAAR (4, 5 en 7) en een codeloze fout (6).
       Het verschil zat uitsluitend in de vrije tekst van `waarom`. */
    const redenen = [];
    for (const antwoord of [
      DOCS([]),
      DOCS([
        adresdoc({ straat: 'Damstraat', nummer: 5, postcode: '1012AB', plaats: 'Amsterdam', gemeentecode: '0363', gemeente: 'Amsterdam', vbo: '0363010000000005' }),
        adresdoc({ straat: 'Damstraat', nummer: 5, postcode: '1012AB', plaats: 'Amsterdam', gemeentecode: '0363', gemeente: 'Amsterdam', vbo: '0363010000000055' }),
      ]),
      DOCS([adresdoc({
        straat: 'Vergeet mij niet', nummer: 9, postcode: '4261CZ', plaats: 'Wijk en Aalburg',
        gemeentecode: '0874', gemeente: 'Altena', provincie: 'Noord-Brabant', vbo: '0874010000000009',
      })]),
      { ok: false, status: 503 },
      { ok: false, status: 401 },
      { ok: false, status: 0, fout: 'timeout' },
    ]) {
      redenen.push((await redenVan(antwoord)).reden);
    }
    _zetHaalVoorTests(async () => { throw new Error('kapotte lezer'); });
    await zoek(vraag).catch((e) => redenen.push(e.reden));

    assert.equal(redenen.length, 7);
    assert.equal(new Set(redenen).size, 7, `de zeven gevallen vielen op ${new Set(redenen).size} codes: ${redenen.join(', ')}`);
    assert.ok(!redenen.includes(undefined), 'een geval zonder code is niet te onderscheiden');
  });

  test('een storing is GEEN uitspraak over het adres van de bezoeker', async () => {
    /* §10: een geldig adres mag niet als onbekend worden afgewezen vanwege een
       technische fout. Geen van de vier technische gevallen mag daarom als
       uitkomst GEEN terugkomen — ze werpen. */
    for (const antwoord of [
      { ok: false, status: 503 },
      { ok: false, status: 401 },
      { ok: false, status: 404 },
      { ok: false, status: 0, fout: 'timeout' },
    ]) {
      const r = await redenVan(antwoord);
      assert.equal(r.soort, 'fout', `status ${antwoord.status} werd een uitspraak over het adres`);
    }
  });

  test('zonder adres is er geen zoekvraag, en dat is een eigen geval', async () => {
    const aanroepen = stub([[LOCATIESERVER, DOCS([])]]);
    const uit = await zoek({});
    assert.equal(uit.uitkomst, UITKOMST.GEEN);
    assert.equal(uit.reden, 'ADRES_NIET_OPGEGEVEN');
    assert.equal(aanroepen.length, 0, 'een lege vraag hoort de bron niet te belasten');
  });
});

/* ------------------------------------------------------------------ de route */
let server; let basis; let keten;

before(async () => {
  const app = express();
  app.use(express.json({ limit: '8kb' }));
  keten = maakRapportRoutes({ log: () => {} });
  app.use('/api/public/site', keten.routes);
  await new Promise((klaar) => { server = app.listen(0, '127.0.0.1', klaar); });
  basis = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((klaar) => server.close(klaar));
  keten?.stop?.();
  try { rmSync(process.env.RAPPORT_OPSLAG, { recursive: true, force: true }); } catch { /* laat staan */ }
});

function post(pad, body) {
  return fetch(basis + pad, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
}

/* ============================================================================
   BEVINDING 28, TWEEDE HELFT — DE TEMPOGRENS OP /adres
   ----------------------------------------------------------------------------
   Bevinding 28 noemde twee dingen. Het eerste — een bevestiging zonder
   oorspronkelijke vraag gaf EXACT met de gegevens van een WILLEKEURIG
   BAG-object — is gerepareerd en staat hierboven als eigen geval. Het tweede,
   "zonder tempogrens", stond nog open: nagemeten op 5 december 2026 droeg de
   route geen enkele begrenzing.

   DEZE TOETS FAALT OP DE OUDE CODE. Zonder de grens geeft het 61e verzoek
   dezelfde 200 als het eerste; met de grens een 429 met een `Retry-After`.

   HIJ MEET OOK WAT ER NIET MAG GEBEUREN. Een 429 die als "adres niet gevonden"
   leest, is erger dan geen grens: dan vertelt de site de bezoeker dat zijn
   adres niet bestaat terwijl wij hem tegenhouden. Daarom wordt geëist dat het
   antwoord een EIGEN foutcode draagt en geen adresuitkomst.
   ========================================================================== */
describe('bevinding 28 · de tempogrens op de adresroute', () => {
  test('het verzoek boven de grens krijgt 429 met Retry-After', async () => {
    /* De grens komt uit de code en staat niet hier: een getal hier zou stil
       uiteenlopen met de instelling. */
    const { MAX_ADRES_PER_IP, VENSTER_MS: venster } = await import('../rapport/aanvraag.js');
    assert.ok(MAX_ADRES_PER_IP >= 10 && MAX_ADRES_PER_IP <= 10000,
      `MAX_ADRES_PER_IP is ${MAX_ADRES_PER_IP}; dat is geen bruikbare grens voor een zoekroute`);

    /* Een lege vraag: die wordt vóór de bronaanroep geweigerd, dus belast deze
       toets de (vervangen) bron niet en meet zij uitsluitend de grens. */
    let laatste = null;
    for (let i = 0; i < MAX_ADRES_PER_IP + 1; i += 1) {
      laatste = await post('/api/public/site/adres', { query: '' });
    }
    assert.equal(laatste.status, 429,
      `het verzoek NA de grens gaf ${laatste.status} in plaats van 429; dan begrenst de route niet`);
    assert.ok(laatste.headers.get('retry-after'),
      'de 429 draagt geen Retry-After; dan weet een client niet dat hij later mag terugkomen');
    assert.equal(Number(laatste.headers.get('retry-after')), Math.ceil(venster / 1000),
      'de Retry-After loopt niet gelijk met het venster van de teller');

    const body = await laatste.json();
    assert.equal(body.ok, false);
    assert.equal(body.fout, 'te_veel_adresverzoeken',
      `de 429 draagt foutcode ${JSON.stringify(body.fout)}; een eigen code is nodig omdat een `
      + 'voorkant een tempogrens niet als "adres niet gevonden" mag presenteren');
    assert.equal(body.uitkomst, undefined,
      'het antwoord draagt een adresuitkomst; dan leest een tempogrens als een uitspraak over het adres');
  });

  test('en de verzoeken TOT de grens komen gewoon door', async () => {
    /* De spiegel. Zonder haar bewijst de toets hierboven alleen dat de route
       429 kan geven — ook als zij dat altijd zou doen. Deze loopt op een
       ANDERE routeketen, want de teller van de vorige toets zit vol. */
    const app2 = express();
    app2.use(express.json({ limit: '8kb' }));
    const keten2 = maakRapportRoutes({ log: () => {} });
    app2.use('/api/public/site', keten2.routes);
    const server2 = await new Promise((klaar) => {
      const s = app2.listen(0, '127.0.0.1', () => klaar(s));
    });
    const basis2 = `http://127.0.0.1:${server2.address().port}`;
    try {
      for (let i = 0; i < 5; i += 1) {
        const r = await fetch(`${basis2}/api/public/site/adres`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: '' }),
        });
        assert.notEqual(r.status, 429, `verzoek ${i + 1} werd al begrensd; de grens staat te laag`);
      }
    } finally {
      await new Promise((klaar) => server2.close(klaar));
      keten2?.stop?.();
    }
  });
});
