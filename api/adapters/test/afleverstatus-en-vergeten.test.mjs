/* ============================================================================
   §21 AFLEVERSTATUS, RETRIES EN MONITORING · §22 VERWIJDERING PER PERSOON
   ----------------------------------------------------------------------------
   Drie gemeten gaten uit de pakketopdracht crm-email-avg, en elk is hier een
   toets die op de code van basis 818ef707 ROOD staat:

     §21 · AFLEVERSTATUS, RETRIES EN MONITORING ONTBRAKEN. Gemeten op
       5 december 2026: `grep -rniE 'aflever|bezorg|herkans|retry|webhook'`
       over api/adapters/ gaf NUL treffers, en de enige monitoring was
       `adapterstand()` in api/rapport/beheer.js — die de MODUS en de LENGTE van
       `verzonden` afdrukt. Een mislukte rapportagemail verdween in een
       `{ok: false}` die niemand opnieuw aanbood en nergens werd geteld.

     §22 · DE VERWIJDERING KON DE ADAPTERS NIET BEREIKEN.
       `scripts/qa/privacy/bewaarbeleid.mjs` spliceerde `mail.verzonden` en
       `crm.geregistreerd` van buiten, en schreef dat zelf op als naad:
       *"mail.js en crm.js horen een eigen vergeet(email) te krijgen."*

     §22 · EN DE DEKKINGSTABEL WAS VEROUDERD. `BEWAARPLEKKEN` zette drie
       plekken op `gedekt: false` met `hoe: 'alleen leeg() voor ALLE leads'`
       terwijl `vergeet(rapport_id)` al bestond; `verwijderAanvrager()` meldde
       daardoor een rest op een naad die er niet meer was, en een geslaagde
       verwijdering las als ONVOLLEDIG.

   WAT DEZE TOETSEN NIET DOEN: één verzoek naar buiten. Elke verzendweg is
   meegegeven; `MAIL_MODUS` wordt nergens op live gezet.

   EN ZIJ PINNEN GEEN AANTAL EN GEEN VINDPLAATS. Er staat nergens "er zijn drie
   foutklassen" of "regel 412 draagt X": wat hier wordt gemeten is de
   EIGENSCHAP — dat een onbekende mislukking niet automatisch herkanst wordt,
   dat een opgeloste regel geen adres meer draagt, dat een bezorging NIET
   GEMETEN is. Een reparatie die die eigenschappen houdt, mag alles verzetten.
   ========================================================================== */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  maakMailadapter, klasseerFout, AFLEVERSTAND, FOUTKLASSE,
  TIJDELIJKE_STATUS, NETWERKCODES,
} from '../mail.js';
import { maakCrmAdapter } from '../crm.js';

/* Een adapter met een stilstaande klok, zodat een wachttijd te meten is zonder
   te wachten. Een toets die echt vijf seconden slaapt, wordt een toets die
   niemand meer draait. */
function opstelling({ antwoord, modus = 'live', start = 1_765_000_000_000 } = {}) {
  let klok = start;
  let laatste = null;
  const adapter = maakMailadapter({
    modus,
    nu: () => klok,
    verstuur: async (verzoek, idempotentie) => {
      laatste = { verzoek, idempotentie };
      const a = typeof antwoord === 'function' ? antwoord() : antwoord;
      if (a instanceof Error) throw a;
      return a;
    },
  });
  return {
    adapter,
    verzet: (ms) => { klok += ms; },
    get laatste() { return laatste; },
    nu: () => klok,
  };
}

const RAPPORTAGE = {
  aan: 'ontvanger@vibe-opvolging.test',
  naam: 'M. Ontvanger',
  titel: 'Teststraat 1',
  link: '/rapport/R1',
  vervalt: null,
  rapport_id: 'R1',
  status: 'GEREED',
};

/* ============================================================================
   1 · DE FOUTKLASSE IS DRIETALLIG
   ========================================================================== */
describe('§21 · een mislukking heeft drie soorten en niet twee', () => {
  test('een storing aan de andere kant is TIJDELIJK', () => {
    for (const status of [500, 502, 503, 504]) {
      const k = klasseerFout({ status });
      assert.equal(k.klasse, FOUTKLASSE.TIJDELIJK, `HTTP ${status} werd ${k.klasse}`);
      assert.equal(k.mag_automatisch, true);
    }
  });

  test('elke status uit TIJDELIJKE_STATUS mag opnieuw, en de tabel is niet leeg', () => {
    assert.ok(TIJDELIJKE_STATUS.length > 0, 'de tabel van tijdelijke statussen is leeg');
    for (const status of TIJDELIJKE_STATUS) {
      assert.equal(klasseerFout({ status }).klasse, FOUTKLASSE.TIJDELIJK, `HTTP ${status}`);
    }
  });

  test('een inhoudelijke weigering is DEFINITIEF en mag nooit opnieuw', () => {
    for (const status of [400, 401, 403, 404, 422]) {
      const k = klasseerFout({ status });
      assert.equal(k.klasse, FOUTKLASSE.DEFINITIEF, `HTTP ${status} werd ${k.klasse}`);
      assert.equal(k.mag_automatisch, false);
    }
  });

  test('elke netwerkcode uit NETWERKCODES is TIJDELIJK', () => {
    assert.ok(NETWERKCODES.length > 0);
    for (const code of NETWERKCODES) {
      assert.equal(klasseerFout({ code }).klasse, FOUTKLASSE.TIJDELIJK, code);
    }
  });

  test('zonder status en zonder bekende code is de klasse ONBEKEND — NIET GEMETEN', () => {
    const k = klasseerFout({ fout: 'iets onverklaarbaars' });
    assert.equal(k.klasse, FOUTKLASSE.ONBEKEND);
    assert.equal(k.mag_automatisch, false,
      'een mislukking die niemand heeft gemeten, wordt automatisch herkanst; dan handelt een poort '
      + 'op wat zij niet weet');
    assert.match(k.waarom, /NIET GEMETEN/);
  });

  test("het eigen `niet_geconfigureerd` is TIJDELIJK en niet definitief", () => {
    /* Anders is elk bericht dat vóór het zetten van de sleutel wordt
       aangeboden, voorgoed verloren — terwijl het na de configuratie wél uit
       zou gaan. */
    const k = klasseerFout({ status: 503, fout: 'niet_geconfigureerd' });
    assert.equal(k.klasse, FOUTKLASSE.TIJDELIJK);
    assert.match(k.waarom, /RESEND_API_KEY/);
  });
});

/* ============================================================================
   2 · DE AFLEVERSTAND VAN ÉÉN BERICHT
   ========================================================================== */
describe('§21 · elk aangeboden bericht heeft een afleverstand', () => {
  test('een aangenomen bericht staat op GEACCEPTEERD en niet op "bezorgd"', async () => {
    const o = opstelling({ antwoord: { ok: true, id: 're_1' } });
    const u = await o.adapter.stuurRapportage(RAPPORTAGE);
    assert.equal(u.ok, true);
    assert.equal(u.afleverstand, AFLEVERSTAND.GEACCEPTEERD);
    const regel = o.adapter.afleverboek()[0];
    assert.equal(regel.dienst_id, 're_1', 'de identificatie van de dienst is niet bewaard');
    assert.equal(regel.naar_buiten, true);
  });

  test('de monitoring zegt dat BEZORGING NIET GEMETEN is, en nooit dat zij goed ging', async () => {
    const o = opstelling({ antwoord: { ok: true, id: 're_2' } });
    await o.adapter.stuurRapportage(RAPPORTAGE);
    const stand = o.adapter.afleverstand();
    assert.equal(stand.bezorging.gemeten, null,
      `bezorging.gemeten staat op ${stand.bezorging.gemeten}. Resend antwoordt bij ACCEPTATIE; `
      + 'bezorging komt via een webhook die hier niet bestaat. Elke andere waarde is een valse meting.');
    assert.match(stand.bezorging.waarom, /NIET GEMETEN/);
    assert.ok(stand.bezorging.benodigd, 'er staat niet bij wat er nodig is om het wél te meten');
  });

  test('een testadapter meldt GEACCEPTEERD maar `naar_buiten` is onwaar', async () => {
    /* Zonder dat onderscheid leest een groen afleverboek in testmodus als een
       keten die alles heeft verstuurd. */
    const a = maakMailadapter({ modus: 'test' });
    const u = await a.stuurRapportage(RAPPORTAGE);
    assert.equal(u.afleverstand, AFLEVERSTAND.GEACCEPTEERD);
    assert.equal(a.afleverboek()[0].naar_buiten, false);
    assert.match(a.afleverstand().waarschuwing, /binnen deze machine/);
  });

  test('een uitgeschakelde adapter boekt NIETS; een afwezige poging is geen mislukte', async () => {
    const a = maakMailadapter({ modus: 'uit' });
    const u = await a.stuurRapportage(RAPPORTAGE);
    assert.equal(u.ok, false);
    assert.equal(a.afleverstand().regels, 0,
      'een adapter die niets heeft aangeboden gekregen, draagt een afleverregel');
  });
});

/* ============================================================================
   3 · DE RETRY
   ========================================================================== */
describe('§21 · een tijdelijke mislukking wordt opnieuw aangeboden', () => {
  test('met DEZELFDE idempotentiesleutel, zodat de dienst zelf ontdubbelt', async () => {
    let antwoord = { ok: false, status: 429 };
    const o = opstelling({ antwoord: () => antwoord });
    await o.adapter.stuurRapportage(RAPPORTAGE);
    const eerste = o.laatste.idempotentie;
    o.verzet(o.adapter.grenzen.herkanswachtMs);
    antwoord = { ok: true, id: 're_3' };
    const uit = await o.adapter.herkansAlles();
    assert.equal(uit.geslaagd, 1, JSON.stringify(uit.regels));
    assert.equal(o.laatste.idempotentie, eerste,
      'de herkansing gebruikte een andere sleutel; dan kan de dienst twee pogingen niet ontdubbelen '
      + 'en krijgt de klant twee keer dezelfde mail');
  });

  test('en niet binnen de wachttijd', async () => {
    const o = opstelling({ antwoord: { ok: false, status: 503 } });
    await o.adapter.stuurRapportage(RAPPORTAGE);
    const sleutel = o.adapter.afleverboek()[0].idempotentie;
    const te_vroeg = await o.adapter.herkans({ idempotentie: sleutel });
    assert.equal(te_vroeg.ok, false);
    assert.equal(te_vroeg.wacht, true, JSON.stringify(te_vroeg));
    assert.ok(te_vroeg.klaarOp, 'er staat niet bij wanneer hij wél mag');
    assert.equal((await o.adapter.herkansAlles()).herkanst, 0,
      'herkansAlles() negeerde de wachttijd');
  });

  test('de pogingengrens houdt, en zij staat in de uitkomst', async () => {
    const o = opstelling({ antwoord: { ok: false, status: 503 } });
    await o.adapter.stuurRapportage(RAPPORTAGE);
    const grens = o.adapter.grenzen.pogingen;
    assert.ok(grens >= 1, 'de pogingengrens is kleiner dan één');
    for (let i = 1; i < grens; i += 1) {
      o.verzet(o.adapter.grenzen.herkanswachtMs);
      assert.equal((await o.adapter.herkansAlles()).herkanst, 1, `poging ${i + 1} ging niet af`);
    }
    o.verzet(o.adapter.grenzen.herkanswachtMs);
    const over = await o.adapter.herkansAlles();
    assert.equal(over.herkanst, 0, `er ging een ${grens + 1}e poging af`);
    const stand = o.adapter.afleverstand();
    assert.equal(stand.uitgeput, 1, JSON.stringify(stand));
    assert.match(o.adapter.afleverboek()[0].herkansbaar.waarom, /MAIL_POGINGEN/,
      'de uitgeputte regel noemt de variabele niet waarmee de grens te verzetten is');
  });

  test('een DEFINITIEVE mislukking wordt nooit herkanst', async () => {
    const o = opstelling({ antwoord: { ok: false, status: 422, fout: 'invalid to' } });
    const u = await o.adapter.stuurRapportage(RAPPORTAGE);
    assert.equal(u.afleverstand, AFLEVERSTAND.MISLUKT_DEFINITIEF);
    const sleutel = o.adapter.afleverboek()[0].idempotentie;
    assert.equal((await o.adapter.herkansAlles()).herkanst, 0);
    const met = await o.adapter.herkans({ idempotentie: sleutel, ondanks: 'M. van Binsbergen' });
    assert.equal(met.ok, false,
      'een definitieve weigering is ook met een benoemde opdracht opnieuw aangeboden; vijf pogingen '
      + 'op een geweigerd adres zijn vijf verzoeken die niet aankomen');
  });

  test('een ONBEKENDE mislukking gaat niet automatisch, maar wel met een benoemde opdracht', async () => {
    let antwoord = new Error('iets onverklaarbaars');
    const o = opstelling({ antwoord: () => antwoord });
    const u = await o.adapter.stuurRapportage(RAPPORTAGE);
    assert.equal(u.afleverstand, AFLEVERSTAND.MISLUKT_ONBEKEND);
    const sleutel = o.adapter.afleverboek()[0].idempotentie;

    o.verzet(o.adapter.grenzen.herkanswachtMs);
    assert.equal((await o.adapter.herkansAlles()).herkanst, 0,
      'een NIET GEMETEN mislukking werd automatisch herkanst');
    const zonder = await o.adapter.herkans({ idempotentie: sleutel });
    assert.equal(zonder.ok, false);
    assert.match(zonder.waarom, /ondanks/, 'de weigering zegt niet hoe het dan wél kan');

    antwoord = { ok: true, id: 're_4' };
    const met = await o.adapter.herkans({ idempotentie: sleutel, ondanks: 'M. van Binsbergen' });
    assert.equal(met.ok, true, JSON.stringify(met));
    assert.equal(met.ondanks, 'M. van Binsbergen', 'er staat niet bij wie de herkansing opdroeg');
  });

  test('een geworpen netwerkfout van fetch() leest als TIJDELIJK en niet als onbekend', async () => {
    /* `fetch()` verpakt de code in `cause`; wie alleen `e.code` leest, noemt
       een wegvallende verbinding ONBEKEND en herkanst hem nooit. */
    const fout = new TypeError('fetch failed');
    fout.cause = { code: 'ECONNRESET' };
    const o = opstelling({ antwoord: fout });
    const u = await o.adapter.stuurRapportage(RAPPORTAGE);
    assert.equal(u.foutklasse, FOUTKLASSE.TIJDELIJK, `de klasse werd ${u.foutklasse}`);
  });

  test('een onbekende sleutel levert een weigering met reden en geen stille nul', async () => {
    const o = opstelling({ antwoord: { ok: true } });
    const u = await o.adapter.herkans({ idempotentie: 'bestaat-niet' });
    assert.equal(u.ok, false);
    assert.match(u.waarom, /kent geen bericht/);
  });
});

/* ============================================================================
   4 · DE MONITORING EN HAAR GRENZEN
   ========================================================================== */
describe('§21 · de monitoring telt wat er werkelijk open staat', () => {
  test('de afleverstand noemt de backlog, de oudste en de grenzen', async () => {
    const o = opstelling({ antwoord: { ok: false, status: 503 } });
    await o.adapter.stuurRapportage(RAPPORTAGE);
    await o.adapter.stuurRapportage({ ...RAPPORTAGE, rapport_id: 'R2' });
    const stand = o.adapter.afleverstand();
    assert.equal(stand.per_stand[AFLEVERSTAND.MISLUKT_TIJDELIJK], 2);
    assert.ok(stand.oudste_onopgelost, 'de oudste onopgeloste regel staat er niet bij');
    assert.equal(stand.grenzen.pogingen, o.adapter.grenzen.pogingen);
    assert.match(stand.waarschuwing, /tijdelijke/);
  });

  test('het boek loopt niet onbeperkt vol, en een verdrongen WACHTEND bericht wordt geteld', async () => {
    /* EEN GEHEUGENGRENS DIE STIL GEGEVENS VERLIEST, IS GEEN GRENS. Een
       verdrongen afgehandelde regel kost een teller; een verdrongen tijdelijke
       mislukking kost een bericht dat nooit meer wordt aangeboden. */
    process.env.MAIL_AFLEVERBOEK = '5';
    try {
      const o = opstelling({ antwoord: { ok: false, status: 503 } });
      assert.equal(o.adapter.grenzen.boeklengte, 5);
      for (let i = 0; i < 9; i += 1) {
        await o.adapter.stuurRapportage({ ...RAPPORTAGE, rapport_id: `V${i}` });
      }
      const stand = o.adapter.afleverstand();
      assert.equal(stand.regels, 5, `het boek draagt ${stand.regels} regels bij een grens van 5`);
      assert.equal(stand.verdrongen_onopgelost, 4,
        'de verdringing van onopgeloste berichten is niet geteld; dan krimpt een backlog zonder dat '
        + 'er iets is opgelost');
    } finally {
      delete process.env.MAIL_AFLEVERBOEK;
    }
  });

  test('een afgehandelde regel wordt als EERSTE verdrongen', async () => {
    process.env.MAIL_AFLEVERBOEK = '3';
    try {
      let antwoord = { ok: true, id: 're_ok' };
      const o = opstelling({ antwoord: () => antwoord });
      await o.adapter.stuurRapportage({ ...RAPPORTAGE, rapport_id: 'G1' });
      antwoord = { ok: false, status: 503 };
      for (const id of ['T1', 'T2']) {
        await o.adapter.stuurRapportage({ ...RAPPORTAGE, rapport_id: id });
      }
      await o.adapter.stuurRapportage({ ...RAPPORTAGE, rapport_id: 'T3' });
      const standen = o.adapter.afleverboek().map((r) => r.stand);
      assert.equal(o.adapter.afleverstand().verdrongen_onopgelost, 0,
        `er is een onopgeloste regel verdrongen terwijl er een afgehandelde stond: ${standen}`);
      assert.ok(!standen.includes(AFLEVERSTAND.GEACCEPTEERD),
        'de afgehandelde regel staat er nog en er is iets anders weggegaan');
    } finally {
      delete process.env.MAIL_AFLEVERBOEK;
    }
  });

  test('de monitoring draagt geen adres van een afgehandeld bericht', async () => {
    const o = opstelling({ antwoord: { ok: true, id: 're_5' } });
    await o.adapter.stuurRapportage(RAPPORTAGE);
    const tekst = JSON.stringify({ stand: o.adapter.afleverstand(), boek: o.adapter.afleverboek() });
    assert.ok(!tekst.includes(RAPPORTAGE.aan),
      'het afleverboek draagt het e-mailadres van een bericht dat niets meer nodig heeft');
    assert.ok(!tekst.includes(RAPPORTAGE.naam),
      'het afleverboek draagt de naam uit de aanhef van een afgehandeld bericht');
    assert.equal(o.adapter.afleverstand().met_persoonsgegeven, 0);
  });

  test('en WEL het adres van een bericht dat nog een poging kan krijgen', async () => {
    /* Anders is er niets om opnieuw aan te bieden, en is 'retries' een etiket.
       Deze haak is de keerzijde van de haak hierboven: samen meten zij dat de
       minimalisatie aan de STAND hangt en niet aan een voorkeur. */
    const o = opstelling({ antwoord: { ok: false, status: 503 } });
    await o.adapter.stuurRapportage(RAPPORTAGE);
    assert.equal(o.adapter.afleverstand().met_persoonsgegeven, 1);
    assert.equal(o.adapter.afleverboek()[0].aan, RAPPORTAGE.aan);
  });

  test('een onleesbare grens valt terug op de standaard en zet de grens niet uit', async () => {
    process.env.MAIL_POGINGEN = 'abc';
    try {
      const a = maakMailadapter({ modus: 'test' });
      assert.equal(Number.isFinite(a.grenzen.pogingen), true,
        `de pogingengrens werd ${a.grenzen.pogingen}; één typefout zet de grens dan uit`);
      assert.ok(a.grenzen.pogingen >= 1);
    } finally {
      delete process.env.MAIL_POGINGEN;
    }
  });
});

/* ============================================================================
   5 · §22 · VERWIJDERING PER PERSOON
   ========================================================================== */
describe('§22 · de mailadapter vergeet één ontvanger', () => {
  test('het bericht van A gaat weg en dat van B blijft staan', async () => {
    const a = maakMailadapter({ modus: 'test' });
    await a.stuurRapportage(RAPPORTAGE);
    await a.stuurRapportage({ ...RAPPORTAGE, rapport_id: 'R9', aan: 'ander@vibe-opvolging.test', naam: 'B. Ander' });
    assert.equal(a.verzonden.length, 2);

    const u = a.vergeetOntvanger({ email: RAPPORTAGE.aan, naalden: [RAPPORTAGE.naam] });
    assert.equal(u.ok, true, JSON.stringify(u.resterend));
    assert.equal(a.verzonden.length, 1, 'er is te veel of te weinig weggehaald');
    assert.ok(JSON.stringify(a.verzonden).includes('ander@vibe-opvolging.test'),
      'het bericht van B is ook verdwenen; dan is dit een leegVerzonden() met een andere naam');
  });

  test('ook de AANHEF met de voornaam gaat weg, en niet alleen het adres', async () => {
    /* Hetzelfde persoonsgegeven in een ander veld. Een verwijdering op alleen
       het adres laat "Beste M.," staan. */
    const a = maakMailadapter({ modus: 'test' });
    await a.stuurRapportage({ ...RAPPORTAGE, naam: 'Zeldzaamnaam Vandebeek' });
    a.vergeetOntvanger({ email: RAPPORTAGE.aan, naalden: ['Zeldzaamnaam'] });
    assert.ok(!JSON.stringify(a.verzonden).includes('Zeldzaamnaam'));
  });

  test('het AFLEVERBOEK wordt ook geraakt — die plek is van buiten niet te bereiken', async () => {
    const o = opstelling({ antwoord: { ok: false, status: 503 } });
    await o.adapter.stuurRapportage(RAPPORTAGE);
    assert.equal(o.adapter.afleverstand().met_persoonsgegeven, 1);
    const u = o.adapter.vergeetOntvanger({ email: RAPPORTAGE.aan, naalden: [RAPPORTAGE.naam] });
    assert.equal(u.ok, true, JSON.stringify(u.resterend));
    assert.equal(u.afleverregels, 1, JSON.stringify(u));
    assert.equal(o.adapter.afleverstand().met_persoonsgegeven, 0);
    /* DE REGEL BLIJFT, zodat de monitoring niet krimpt door een AVG-verzoek. */
    assert.equal(o.adapter.afleverstand().regels, 1);
    assert.equal(o.adapter.afleverboek()[0].herkansbaar.mag, false,
      'deze regel is nog herkansbaar zonder ontvanger; dan biedt zij een leeg bericht aan');
  });

  test('zonder zoekterm wordt er niets gewist, met de reden erbij', () => {
    const a = maakMailadapter({ modus: 'test' });
    const u = a.vergeetOntvanger({});
    assert.equal(u.ok, false);
    assert.match(u.waarom, /zonder zoekterm/);
    assert.equal(u.verzonden, 0);
  });
});

describe('§22 · de CRM-adapter vergeet één aanvrager, over meerdere rapportages', () => {
  const lead = (id, contact) => ({
    rapport_id: id,
    soort: 'netcongestie',
    titel: `Pand ${id}`,
    velden: { adres: { waarde: 'Teststraat 1', herkomst: 'VASTGESTELD_FEIT' } },
    contact,
  });
  const A = {
    naam: 'A. Aanvrager', email: 'a@vibe-opvolging.test', telefoon: '0600000001', organisatie: 'A BV',
  };
  const B = {
    naam: 'B. Blijft', email: 'b@vibe-opvolging.test', telefoon: '0600000002', organisatie: 'B BV',
  };

  test('beide rapportages van A gaan weg, inclusief de kaarten in de closure', async () => {
    const crm = maakCrmAdapter({ modus: 'test' });
    await crm.registreer(lead('A1', A));
    await crm.registreer(lead('A2', A));
    await crm.registreer(lead('B1', B));
    crm.zetStatus('A1', 'RAPPORTAGE_GEGENEREERD');

    const u = crm.vergeetAanvrager({ email: A.email, naalden: [A.naam, A.telefoon, A.organisatie] });
    assert.equal(u.ok, true, JSON.stringify(u.resterend));
    assert.deepEqual([...u.gevonden].sort(), ['A1', 'A2'],
      'de tweede rapportage van dezelfde persoon is niet gevonden; dan blijft zij staan na een '
      + 'verwijderingsverzoek');
    assert.equal(crm.status('A1'), null, 'de statuskaart draagt A1 nog');
    assert.equal(crm.status('A2'), null);
    assert.equal(crm.leadIdVan('A1'), null, 'de kaart met de externe leadsleutel draagt A1 nog');
    assert.equal(crm.status('B1'), 'RAPPORTAGE_AANGEVRAAGD',
      'de stand van B is ook weg; dan is dit een leeg() en geen verwijdering per persoon');
    assert.equal(crm.lees('B1').ok, true);
    assert.ok(!JSON.stringify(crm.geregistreerd).includes(A.email));
  });

  test('de idempotentiegrendel gaat mee weg, dus een nieuwe aanvraag kan weer', async () => {
    /* Bleef de grendel staan, dan gaf een nieuwe aanvraag van dezelfde persoon
       `herhaling: true` met een leadId waar niets achter zit. */
    const crm = maakCrmAdapter({ modus: 'test' });
    await crm.registreer(lead('A3', A));
    crm.vergeetAanvrager({ email: A.email });
    const opnieuw = await crm.registreer(lead('A3', A));
    assert.equal(opnieuw.ok, true);
    assert.notEqual(opnieuw.herhaling, true, 'de idempotentiegrendel bevestigt een lead die niet bestaat');
  });

  test('zonder zoekterm wordt er niets gewist, met de reden erbij', async () => {
    const crm = maakCrmAdapter({ modus: 'test' });
    await crm.registreer(lead('A4', A));
    const u = crm.vergeetAanvrager({});
    assert.equal(u.ok, false);
    assert.match(u.waarom, /zonder zoekterm/);
    assert.equal(crm.geregistreerd.length, 1, 'er is alsnog iets gewist');
  });

  test('zij werkt ook na destructureren — geen `this` in de aanroep', async () => {
    /* `verwijderAanvrager()` in bewaarbeleid.mjs doet precies dit met
       `adapters.crm`. Een methode die `this.vergeet()` aanroept, valt daar om. */
    const crm = maakCrmAdapter({ modus: 'test' });
    await crm.registreer(lead('A5', A));
    const { vergeetAanvrager } = crm;
    const u = vergeetAanvrager({ email: A.email });
    assert.equal(u.ok, true, JSON.stringify(u));
    assert.equal(crm.geregistreerd.length, 0);
  });
});
