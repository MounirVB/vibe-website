/* ============================================================================
   TOETS — WAS DE OPHAALRONDE WERKELIJK EXTERN?
   ----------------------------------------------------------------------------
   node --test scripts/sync/scheduler/test/externe-ronde.test.mjs

   HET DEFECT DAT HIER WORDT VASTGEHOUDEN, en het is gemeten en niet bedacht.
   `draaiEchteKeten()` leidde de echtheid van zijn ronde af uit een PARAMETER:

       const echt = haal === null;

   en schreef er in schakel 2 bij: "de ophaalfunctie is het globale `fetch`;
   deze twee verzoeken zijn werkelijk de deur uit". Wie `globalThis.fetch`
   vervangt, krijgt diezelfde zin te lezen zonder dat er één pakketje de deur
   uit is gegaan — en `verzoeken_naar_buiten` stond dan op 2.

   DAT IS PRECIES HET ACCEPTATIECRITERIUM VAN AUT-02 ("gemeten met synthetische
   én echte toegestane bronactualisaties"): een ketenproef die zijn eigen ronde
   niet van een surrogaat kan onderscheiden, kan dat criterium niet aantonen.

   DE REGRESSIE STAAT ONDERAAN: de keten draait met `haal: null` — de ECHTE
   modus — terwijl `globalThis.fetch` is vervangen door het PDOK-surrogaat.
   Zonder de reparatie meldt die run `echt: true`, `verzoeken_naar_buiten: 2` en
   schakel 2 PASS. Met de reparatie is `extern_gemeten` GEMETEN `false`, is
   schakel 2 een GAT met de reden erbij, en is de telling 0.

   WAT HIER NIET WORDT VASTGEPIND: geen hostnaam, geen regelnummer, geen
   verzoekaantal uit de echte ronde. De aangekondigde herkomst komt uit het
   journaal van de bron zelf en wordt per geval meegegeven.

   NUL VERZOEKEN NAAR BUITEN. Elke ronde hier loopt op het surrogaat of op een
   opname die in de toets zelf wordt opgeschreven.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  antwoordbewijs, meetExterneRonde, isBinnenwaarts, onderDeHerkomst, ANTWOORDVELDEN,
} from '../externe-ronde.mjs';
import { opnemer, pdokSurrogaat, draaiEchteKeten, SCHAKEL } from '../echte-keten.mjs';

const HERKOMST = 'https://api.pdok.nl/kadaster/bestuurlijkegebieden/ogc/v1';
const URL_A = `${HERKOMST}/collections?f=json`;
const URL_B = `${HERKOMST}/collections/gemeentegebied/items?limit=1000&f=json`;

/** Een opgenomen antwoord zoals het van een ECHTE ronde af komt. */
const extern = (url) => ({
  url,
  ok: true,
  status: 200,
  duur_ms: 800,
  is_uitvoeromgeving_response: true,
  antwoord_url: url,
  koptekstsoort: 'Headers',
  server_datum: 'Sat, 05 Dec 2026 12:51:03 GMT',
  inhoudssoort: 'application/json',
});

/* ========================================================================== */
describe('het bewijs wordt op het ANTWOORD gemeten, en de meter ziet verschil', () => {
  test('een plaatselijk gebouwd object draagt geen enkel kenmerk van het netwerk', () => {
    const b = antwoordbewijs({ ok: true, status: 200, json: async () => ({}) });
    assert.equal(b.is_uitvoeromgeving_response, false);
    assert.equal(b.antwoord_url, null);
    assert.equal(b.server_datum, null);
    assert.equal(b.koptekstsoort, null);
  });

  test('een met `new Response()` gebouwd antwoord IS een Response maar heeft een LEGE url', () => {
    /* DIT IS DE SCHERPE ZAAK. Een surrogaat dat zich beter voordoet en een
       echte `Response` teruggeeft, haalt de eerste controle. De webstandaard
       zegt dat `Response.url` leeg is bij een gebouwd antwoord en gevuld bij
       een antwoord van het netwerk; dat is wat hem alsnog onderscheidt. */
    const r = new Response(JSON.stringify({ features: [] }), {
      status: 200, headers: { 'content-type': 'application/json' },
    });
    const b = antwoordbewijs(r);
    assert.equal(b.is_uitvoeromgeving_response, true, 'hij is wel degelijk een Response');
    assert.equal(b.antwoord_url, null, '`Response.url` is leeg bij een gebouwd antwoord');
    assert.equal(b.server_datum, null, 'een gebouwd antwoord draagt geen Date van een server');
    assert.equal(b.inhoudssoort, 'application/json', 'de koptekst die de bouwer zelf zette, is leesbaar');
  });

  test('een antwoord dat bij zijn koptekst gooit laat de meting niet omvallen', () => {
    /* Een wikkel die hier gooit, zou de hele ophaalronde omleggen op een pad
       dat alleen over meten gaat. */
    const b = antwoordbewijs({
      ok: true,
      get url() { throw new Error('nee'); },
      headers: { get: () => { throw new Error('nee'); } },
    });
    assert.equal(b.server_datum, null);
    assert.equal(b.antwoord_url, null);
  });

  test('`opnemer()` legt elk bewijsveld vast en draagt zijn onderliggende functie', async () => {
    const sur = pdokSurrogaat();
    const op = opnemer(sur.haal);
    assert.equal(op.onderliggend, sur.haal,
      'zonder deze koppeling kan een toets niet meten welke functie deze wikkel wikkelt');
    const r = await op.haal(URL_A);
    assert.ok(await r.json(), 'het lichaam blijft leesbaar na het meten');
    assert.equal(op.opname.length, 1);
    for (const veld of ANTWOORDVELDEN) {
      assert.ok(veld in op.opname[0], `de opname mist ${veld}; dan heeft de meting niets om op te lezen`);
    }
    assert.equal(op.opname[0].is_uitvoeromgeving_response, false);
  });
});

/* ========================================================================== */
describe('de uitspraak is drietallig en `null` betekent NIET GEMETEN', () => {
  test('zonder opgenomen antwoord is de uitspraak null en niet false', () => {
    const u = meetExterneRonde({ opname: [], herkomst: HERKOMST });
    assert.equal(u.extern, null);
    assert.equal(u.extern_gemeten_aantal, 0);
    assert.match(u.reden, /geen antwoord opgenomen/);
  });

  test('zonder aangekondigde herkomst is de uitspraak null: er is niets om tegen te houden', () => {
    const u = meetExterneRonde({ opname: [extern(URL_A)], herkomst: null });
    assert.equal(u.extern, null);
    assert.match(u.reden, /geen herkomst aan/);
  });

  test('alle antwoorden extern geeft true, met de herkomst in de reden', () => {
    const u = meetExterneRonde({ opname: [extern(URL_A), extern(URL_B)], herkomst: HERKOMST });
    assert.equal(u.extern, true);
    assert.equal(u.extern_gemeten_aantal, 2);
    assert.ok(u.reden.includes(HERKOMST), 'de reden noemt het adres waartegen is gehouden');
    assert.equal(u.antwoorden.length, 2);
  });

  test('ÉÉN antwoord dat niet extern is, maakt de hele ronde niet-extern', () => {
    const half = { ...extern(URL_B), is_uitvoeromgeving_response: false, antwoord_url: null };
    const u = meetExterneRonde({ opname: [extern(URL_A), half], herkomst: HERKOMST });
    assert.equal(u.extern, false);
    assert.equal(u.extern_gemeten_aantal, 1,
      'de telling blijft zeggen hoeveel er wél extern waren; anders verdwijnt die helft');
    assert.ok(u.reden.includes(URL_B), 'de reden noemt het antwoord dat de uitspraak omzette');
  });

  test('een gebouwde Response haalt de eerste controle en valt op zijn lege url', () => {
    const geschminkt = { ...extern(URL_A), antwoord_url: null };
    const u = meetExterneRonde({ opname: [geschminkt], herkomst: HERKOMST });
    assert.equal(u.extern, false);
    assert.match(u.reden, /`Response\.url` is leeg/);
  });

  test('een antwoord van een ANDERE oorsprong dan de aangekondigde is niet extern', () => {
    const elders = `https://elders.example.org/kadaster/bestuurlijkegebieden/ogc/v1/collections?f=json`;
    const u = meetExterneRonde({ opname: [extern(elders)], herkomst: HERKOMST });
    assert.equal(u.extern, false);
    assert.ok(u.reden.includes('aangekondigde herkomst'));
  });

  test('een ronde naar deze machine zelf is geen ronde naar een dienst van een derde', () => {
    const lokaal = 'https://127.0.0.1:8443/kadaster/bestuurlijkegebieden/ogc/v1/collections?f=json';
    const u = meetExterneRonde({ opname: [extern(lokaal)], herkomst: 'https://127.0.0.1:8443/kadaster/bestuurlijkegebieden/ogc/v1' });
    assert.equal(u.extern, false);
    assert.match(u.reden, /lus- of priv/);
  });
});

/* ========================================================================== */
describe('de twee kleine metingen meten een KOPPELING en geen omgeving', () => {
  test('lus- en privé-adressen tegen een adres op het open net', () => {
    for (const h of ['localhost', 'iets.localhost', 'mijn.local', '127.0.0.1', '::1',
      '10.1.2.3', '192.168.1.1', '172.16.0.1', '172.31.255.255', '169.254.1.1', '', null]) {
      assert.equal(isBinnenwaarts(h), true, `${h} hoort binnenwaarts te heten`);
    }
    for (const h of ['api.pdok.nl', '8.8.8.8', '172.32.0.1', '11.0.0.1', '193.168.1.1']) {
      assert.equal(isBinnenwaarts(h), false, `${h} hoort niet binnenwaarts te heten`);
    }
  });

  test('onder de herkomst betekent dezelfde oorsprong EN hetzelfde padvoorvoegsel', () => {
    assert.equal(onderDeHerkomst(URL_A, HERKOMST), true);
    assert.equal(onderDeHerkomst(URL_B, HERKOMST), true);
    assert.equal(onderDeHerkomst(HERKOMST, HERKOMST), true, 'de wortel zelf valt eronder');
    assert.equal(onderDeHerkomst(`${HERKOMST}/`, `${HERKOMST}/`), true, 'een slotschuinstreep verandert niets');
    assert.equal(onderDeHerkomst('https://api.pdok.nl/kadaster/iets-anders/x', HERKOMST), false,
      'een ander pad op dezelfde host valt er NIET onder');
    assert.equal(onderDeHerkomst('http://api.pdok.nl/kadaster/bestuurlijkegebieden/ogc/v1/x', HERKOMST), false,
      'een ander schema is een andere oorsprong');
    assert.equal(onderDeHerkomst('geen url', HERKOMST), false);
    assert.equal(onderDeHerkomst(URL_A, 'geen url'), false);
  });
});

/* ========================================================================== */
describe('DE REGRESSIE — de ECHTE modus met een vervangen `fetch`', () => {
  test('de keten meldt dan GEEN echte ronde, en de telling staat op nul', async () => {
    /* ======================================================================
       DE GEVRAAGDE MODUS IS ECHT (`haal: null`) EN ER GAAT NIETS DE DEUR UIT.
       `globalThis.fetch` wordt vervangen door het PDOK-surrogaat: de keten
       loopt netjes door, de bronversie is geldig, en toch is er geen enkel
       pakketje op de lijn geweest.

       ZONDER DE REPARATIE: `echt: true`, `verzoeken_naar_buiten: 2`, schakel 2
       PASS en de grond "deze twee verzoeken zijn werkelijk de deur uit".
       MET DE REPARATIE: `extern_gemeten: false`, schakel 2 GAT, telling 0.
       ====================================================================== */
    const echteFetch = globalThis.fetch;
    let uitslag = null;
    try {
      globalThis.fetch = pdokSurrogaat().haal;
      uitslag = await draaiEchteKeten({ haal: null, log: () => {} });
    } finally {
      globalThis.fetch = echteFetch;
    }

    assert.equal(uitslag.echt, true, 'de GEVRAAGDE modus blijft ECHT; die wordt niet weggepoetst');
    assert.equal(uitslag.extern_gemeten, false,
      'de GEMETEN stand hoort false te zijn: er is niets de deur uit gegaan');
    assert.equal(uitslag.verzoeken_naar_buiten, 0,
      'dit getal hoort een TELLING van gemeten externe antwoorden te zijn en geen afleiding uit de '
      + 'gevraagde modus');
    assert.ok(uitslag.ophaalronden_opgenomen > 0,
      'er zijn wél ophaalronden geweest; die telling hoort te blijven staan');

    const s2 = uitslag.schakels.find((s) => s.nr === 2);
    assert.equal(s2.uitkomst, SCHAKEL.GAT,
      'een gevraagde ECHTE ronde die gemeten niet extern was, mag geen PASS heten');
    assert.equal(s2.bewijs.gevraagde_modus, 'ECHT');
    assert.equal(s2.bewijs.extern_gemeten, false);
    assert.equal(s2.bewijs.verzoeken_naar_buiten, 0);
    assert.ok(/gevraagde modus is ECHT/.test(s2.waarom),
      `de reden hoort het uiteenlopen te benoemen; er staat: ${s2.waarom}`);
    assert.ok(!/werkelijk de deur uit/.test(JSON.stringify(s2.bewijs)),
      'de oude bewering mag hier niet meer staan: er ging niets de deur uit');
    assert.equal(uitslag.oordeel, 'FAIL',
      'een GAT in schakel 2 hoort het eindoordeel om te zetten');

    /* EN DE REST VAN DE KETEN LOOPT WEL DOOR. Een ronde die niet extern bleek,
       is geen onbereikbare bron: de bronversie is er, dus de schakels erna
       horen gemeten te zijn en niet weggelaten. */
    const stil = uitslag.schakels.filter((s) => s.nr > 2 && s.uitkomst === SCHAKEL.NIET_GEMETEN);
    assert.deepEqual(stil.map((s) => s.schakel), [],
      'de schakels na 2 horen gewoon gemeten te zijn; de bronversie bestaat');
  });
});
