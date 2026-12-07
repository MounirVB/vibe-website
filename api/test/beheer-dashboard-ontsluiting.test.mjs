/* ============================================================================
   TOETS — HET BEHEERSCHERM ONTSLUIT WAT DE API AL LEVERT
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAAND BESTAAT. Het gatenregister van 3 december 2026 vond op
   dit dashboard zes keer hetzelfde patroon: de API berekent iets, de route
   staat achter de grendel, de toetsen zijn groen — en het SCHERM vraagt het
   nooit op. Vijf grootheden kwamen in de /overzicht-lading binnen en werden
   weggegooid; de congestietelling werd gerekend en nergens gerenderd;
   `herkansUitzondering()` had nul aanroepers; /niveaus/:id werd nooit
   opgevraagd.

   DEZE TOETS MEET DE ONTSLUITING EN NIET DE LAAG. De lagen zelf staan in
   beheer.test.mjs, beheer-naad.test.mjs en intern-niveaus.test.mjs. Hier gaat
   het om de vraag of de brug tussen route en scherm er werkelijk ligt — in
   beide richtingen:

     1. de ROUTE geeft het veld werkelijk terug (gemeten op een draaiende
        express-app met een echte opslag), en
     2. het SCHERM leest datzelfde veld werkelijk uit (gemeten op de BRON van
        beheer/beheer.js, met het commentaar eruit).

   Alleen de tweede helft zou een toelichting kunnen goedkeuren; alleen de
   eerste helft zou een scherm met lege vakjes kunnen goedkeuren.

   ER GAAT NIETS NAAR BUITEN. Geen mail, geen CRM, geen netwerk behalve
   127.0.0.1 op een door het besturingssysteem gekozen poort. De opslag staat
   in een tijdelijke map die na de toets wordt opgeruimd.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

const HIER = dirname(fileURLToPath(import.meta.url));
const SLEUTEL = randomBytes(36).toString('base64url');

/* De opslagmap moet VOOR de import van `opslag.js` vaststaan: die leest
   `RAPPORT_OPSLAG` bij het laden van de module. Een toets die de variabele
   later zet, schrijft in de echte opslag van deze machine. */
const WERKMAP = mkdtempSync(join(tmpdir(), 'vibe-beheerontsluiting-'));
process.env.RAPPORT_OPSLAG = WERKMAP;

const express = (await import('express')).default;
const opslag = await import('../rapport/opslag.js');
const beheer = await import('../rapport/beheer.js');
const { maakNiveauRoutes } = await import('../rapport/intern-niveaus.js');
const { Wachtrij } = await import('../rapport/wachtrij.js');
const { zonderCommentaar } = await import('../../scripts/qa/statisch.mjs');

const SCHERMPAD = join(HIER, '..', '..', 'beheer', 'beheer.js');
const HTMLPAD = join(HIER, '..', '..', 'beheer', 'index.html');

/** De bron van het scherm, met het commentaar eruit. */
const schermcode = () => zonderCommentaar(readFileSync(SCHERMPAD, 'utf8'));
const schermhtml = () => readFileSync(HTMLPAD, 'utf8');

let server;
let basis;
let rapportId;
let rij;
const metSleutel = { authorization: `Bearer ${SLEUTEL}`, 'content-type': 'application/json' };

async function vraag(pad, opties = {}) {
  const r = await fetch(`${basis}${pad}`, opties);
  let json = null;
  try { json = await r.json(); } catch { /* geen JSON */ }
  return { status: r.status, json };
}

before(async () => {
  /* ==========================================================================
     EEN ECHTE WACHTRIJ MET EEN ECHTE UITZONDERING.
     --------------------------------------------------------------------------
     De werker gooit altijd, en `pogingen: 1` betekent: geen herkansing, direct
     de uitzonderingenrij. De taak draagt met opzet een `contact`-veld, want
     dat is precies wat `wachtrij.bied()` in productie meekrijgt
     (api/rapport/index.js) en wat NOOIT op een beheerscherm mag belanden.
     ======================================================================== */
  rij = new Wachtrij(async () => { throw new Error('de proefwerker gooit altijd'); }, { pogingen: 1 });

  const app = express();
  app.use(express.json({ limit: '4mb' }));
  app.use('/api/intern/beheer', beheer.maakBeheerRoutes({
    wachtrij: rij,
    mail: { modus: 'opslaan', verzonden: [] },
    crm: { modus: 'opslaan', geregistreerd: [] },
    verwerkOpnieuw: async () => ({ gedaan: true }),
    sleutel: SLEUTEL,
  }));
  app.use('/api/intern/beheer', beheer.sleutelgrendel(SLEUTEL), maakNiveauRoutes({}));

  await new Promise((klaar) => {
    server = app.listen(0, '127.0.0.1', () => {
      basis = `http://127.0.0.1:${server.address().port}`;
      klaar();
    });
  });

  /* Eén rapportage op schijf, met een congestiestand en een kansenmodule. */
  rapportId = opslag.nieuwId();
  opslag.maakAan(rapportId, {
    vastgoedtype: 'kantoorpand', rol: 'eigenaar',
    straat: 'Utrechtseweg', huisnummer: '310', plaats: 'Arnhem',
    gemeente: 'Arnhem', herkomst_url: '/netcongestie', campagne: 'toets',
  });
  opslag.bewaarResultaat(rapportId, {
    rapport: {
      status: 'GEREED',
      dataversie: 'toets-1',
      modules: [
        {
          sleutel: 'netbeheerder', naam: 'netbeheerder', status: 'GEREED',
          /* PER_RICHTING met twee booleans — de vorm die opslag.js bewaart. */
          congestie: { vorm: 'PER_RICHTING', beperkt_afname: true, beperkt_teruglevering: false },
        },
        {
          sleutel: 'kansen', naam: 'kansen', status: 'GEREED',
          /* De telling zoals `tel()` uit scripts/rapport/kansen/matrix.mjs haar
             oplevert. De klassenamen komen uit KLASSE en zijn geen verzinsel:
             een toets op een klasse die de bron niet kent, meet een fictie. */
          telling: {
            totaal: 3,
            perKlasse: { CONCREET: 2, ONVOLDOENDE: 1 },
            perCollectief: { GEEN: 2, MOGELIJK: 1 },
            perUrgentie: { GEEN: 3 },
            perBewijs: { GEMETEN: 2, GEEN: 1 },
          },
        },
      ],
    },
    duurMs: 1234,
  });
});

/**
 * Sluit een server ECHT, en niet 'bijna'.
 *
 * `server.close()` wacht op openstaande verbindingen, en de ingebouwde `fetch`
 * houdt er een in zijn verbindingspoel. Zonder `closeAllConnections()` liep dit
 * toetsbestand volledig groen en EINDIGDE het proces nooit — gemeten: alle
 * suites klaar, daarna een hangend proces zonder uitvoer.
 */
async function sluit(s) {
  if (!s) return;
  s.closeAllConnections?.();
  await new Promise((klaar) => { s.close(() => klaar()); });
}

after(async () => {
  rij?.stop?.();
  await sluit(server);
  try { rmSync(WERKMAP, { recursive: true, force: true }); } catch { /* laat staan */ }
});

/* ==========================================================================
   A · DE UITZONDERINGENRIJ IS EEN RIJ MET EEN ACTIE, GEEN GETAL — §42
   ========================================================================== */
describe('A · de uitzonderingenrij', () => {
  /** Wacht tot de rij werkelijk een uitzondering heeft; geen vaste pauze. */
  async function metUitzondering(taak) {
    rij.bied(taak);
    for (let i = 0; i < 200 && !rij.uitzonderingen.length; i += 1) {
      await new Promise((k) => { setTimeout(k, 5); });
    }
    assert.ok(rij.uitzonderingen.length, 'de nagemaakte werker leverde geen uitzondering op');
  }

  test('A1 · de route geeft de rij terug, met rapport_id, reden, tijd en pogingen', async () => {
    await metUitzondering({ rapport_id: rapportId, contact: { naam: 'Proefpersoon' } });
    const a = await vraag('/api/intern/beheer/uitzonderingen', { headers: metSleutel });
    assert.equal(a.status, 200,
      `de uitzonderingenrij is niet op te vragen (${a.status}); dan staat zij als getal op het `
      + 'scherm en kan niemand er iets mee');
    assert.ok(Array.isArray(a.json.uitzonderingen), 'het antwoord draagt geen lijst');
    const u = a.json.uitzonderingen.find((x) => x.rapport_id === rapportId);
    assert.ok(u, 'de uitzondering van deze rapportage staat niet in de lijst');
    assert.match(u.waarom, /gooit altijd/, 'de reden van de mislukking reist niet mee');
    assert.ok(u.tijd, 'de uitzondering draagt geen tijdstip');
    assert.equal(typeof u.pogingen, 'number', 'het aantal pogingen is geen getal');
  });

  test('A2 · er gaat GEEN klantgegeven mee naar het beheerscherm', async () => {
    /* `wachtrij.bied()` krijgt in productie `{ rapport_id, aanvraag, contact }`
       mee (api/rapport/index.js). Wie de uitzonderingenrij ruw doorgeeft,
       publiceert daarmee de contactgegevens op precies het scherm waarvan de
       kop belooft dat het er geen kán tonen. */
    const a = await vraag('/api/intern/beheer/uitzonderingen', { headers: metSleutel });
    assert.equal(a.status, 200,
      `de route gaf ${a.status}; zonder lading meet deze haak niets en keurt zij alles goed`);
    const tekst = JSON.stringify(a.json);
    assert.ok(!tekst.includes('Proefpersoon'),
      'de naam uit de taak staat in het antwoord; de uitzonderingenrij wordt ruw doorgegeven');
    assert.ok(!tekst.includes('contact'), 'het veld contact reist mee uit de taak');
    assert.ok(!tekst.includes('aanvraag'), 'de hele aanvraag reist mee uit de taak');
  });

  test('A3 · een uitzondering ZONDER taak is herkansbaar: false en geen uitzondering', () => {
    /* `stop()` zet een regel in de rij met `taak: null` en `pogingen: null`.
       Dat is een afwezige waarde die als waarde moet lezen — niet als een
       rapport_id dat toevallig leeg is. */
    assert.equal(typeof beheer.schoonUitzondering, 'function',
      'beheer.js draagt geen projectie voor een uitzondering');
    const u = beheer.schoonUitzondering({ taak: null, fout: '3 herkansing(en) afgebroken', tijd: 'nu', pogingen: null });
    assert.equal(u.rapport_id, null);
    assert.equal(u.herkansbaar, false,
      'een regel zonder taak wordt als herkansbaar gemeld; dan geeft de knop altijd een 404');
    assert.equal(u.pogingen, null, 'null pogingen worden tot een getal gemaakt');
  });

  test('A4 · de knop biedt de taak werkelijk opnieuw aan, via herkansUitzondering()', async () => {
    /* HET MECHANISME EN NIET DE KLOK. De taak die opnieuw wordt aangeboden,
       valt bij deze werker meteen weer om en komt dus terug in de rij. Wat
       hier wordt gemeten is dat `bied()` werkelijk is aangeroepen — die teller
       loopt SYNCHROON op — en niet hoe snel de rij daarna weer vult. */
    const aangebodenVoor = rij.statistiek.aangeboden;
    const a = await vraag('/api/intern/beheer/herkans-uitzondering', {
      method: 'POST', headers: metSleutel, body: JSON.stringify({ rapport_id: rapportId }),
    });
    assert.equal(a.status, 200, `de herkansing vanuit de uitzonderingenrij gaf ${a.status}`);
    assert.equal(a.json.aangeboden?.ok, true, 'het antwoord meldt niet dat de taak is aangeboden');
    assert.equal(rij.statistiek.aangeboden, aangebodenVoor + 1,
      'de wachtrij kreeg niets aangeboden; dan draait de route langs herkansUitzondering() heen');
  });

  test('A5a · de route gebruikt herkansUitzondering() en niet de hele keten opnieuw', () => {
    /* `/herkans` draait de HELE keten opnieuw via verwerkOpnieuw(); de
       uitzonderingenrij vraagt om het omgekeerde: de bewaarde taak terug in de
       rij. Stonden die twee op dezelfde weg, dan verdween de uitzondering uit
       de rij zonder dat zij ooit opnieuw is aangeboden. */
    const code = zonderCommentaar(readFileSync(join(HIER, '..', 'rapport', 'beheer.js'), 'utf8'));
    assert.match(code, /herkansUitzondering\s*\(/,
      'api/rapport/beheer.js roept herkansUitzondering() niet aan — de functie houdt nul aanroepers');
  });

  test('A5 · een onbekende rapportage is 404 en niet stil', async () => {
    const a = await vraag('/api/intern/beheer/herkans-uitzondering', {
      method: 'POST', headers: metSleutel, body: JSON.stringify({ rapport_id: opslag.nieuwId() }),
    });
    assert.equal(a.status, 404, `een rapportage die niet in de rij staat gaf ${a.status}`);
    assert.match(a.json.waarom, /uitzondering/i);
  });

  test('A6 · zonder wachtrij is het 501 met de reden, en geen 500', async () => {
    /* Een server zonder wachtrij is een geldige opstelling — `maakBeheerRoutes`
       laat `wachtrij` toe als null en /overzicht meldt dat ook. Dan hoort deze
       route te zeggen dat de opstelling het niet kan, niet om te vallen. */
    const app = express();
    app.use(express.json());
    app.use('/x', beheer.maakBeheerRoutes({ sleutel: SLEUTEL }));
    const s = await new Promise((k) => { const q = app.listen(0, '127.0.0.1', () => k(q)); });
    /* SLUITEN IN EEN finally, EN DAT IS GEEN NETHEID. Zonder dit bleef deze
       server open zodra de haak ROOD werd, en dan eindigt het toetsproces
       nooit: gemeten op de oude code liepen alle 45 haken af en bleef het
       proces daarna hangen zonder ooit een eindtelling te drukken. Een
       basislijnmeting die niet afloopt, is geen basislijnmeting. */
    try {
      const p = `http://127.0.0.1:${s.address().port}`;
      const r = await fetch(`${p}/x/uitzonderingen`, { headers: metSleutel });
      await r.text();
      assert.equal(r.status, 501, `zonder wachtrij gaf /uitzonderingen ${r.status}`);
    } finally {
      await sluit(s);
    }
  });

  test('A7 · het SCHERM vraagt de rij op en draagt een knop', () => {
    const code = schermcode();
    assert.match(code, /haal\('\/uitzonderingen'\)/,
      'het scherm vraagt /uitzonderingen niet op; dan blijft de rij een getal');
    assert.match(code, /herkans-uitzondering/,
      'het scherm biedt niets opnieuw aan vanuit de uitzonderingenrij');
    assert.ok(schermhtml().includes('id="uitzonderingen"'),
      'beheer/index.html draagt geen anker voor de uitzonderingenrij');
  });
});

/* ==========================================================================
   B · DE VIJF GROOTHEDEN DIE HET SCHERM WEGGOOIDE — §42
   ========================================================================== */
describe('B · de vijf weggegooide grootheden', () => {
  test('B1 · de route levert ze alle vijf werkelijk', async () => {
    const a = await vraag('/api/intern/beheer/overzicht', { headers: metSleutel });
    assert.equal(a.status, 200);
    const bron = (a.json.bronnen?.overzicht || [])[0];
    assert.ok(bron, '/overzicht draagt geen bronoverzicht');
    for (const veld of ['laatste_synchronisatie', 'secret_aanwezig', 'kosten', 'rechten']) {
      assert.ok(Object.hasOwn(bron, veld), `het bronoverzicht draagt geen '${veld}'`);
    }
    assert.ok(a.json.adapters, '/overzicht draagt geen adapterstanden');
    assert.equal(a.json.adapters.mail.modus, 'opslaan');
  });

  test('B2 · het scherm leest alle vijf uit', () => {
    const code = schermcode();
    for (const veld of [
      'bronnen.overzicht', 'laatste_synchronisatie', 'secret_aanwezig', 'kosten',
      'licentie', 'adapters',
    ]) {
      assert.ok(code.includes(veld),
        `het scherm leest '${veld}' niet uit, terwijl /overzicht het levert — dat is de gemeten `
        + 'vorm van het gat: de lading komt binnen en wordt weggegooid');
    }
  });

  test('B3 · de bronnentabel toont de GEMETEN stand en niet alleen de beleidsfrequentie', () => {
    /* Hier stond alleen `b.actualisatie.dagen` — de BELEIDSfrequentie uit het
       register. Dat botst met de acceptatie van DASH-03 dat elke grootheid uit
       een meting komt: een bron die een jaar niet is gesynchroniseerd, stond
       met '30 d' in de tabel. */
    const code = schermcode();
    const i = code.indexOf('function tekenBronnen');
    assert.ok(i > 0, 'tekenBronnen() bestaat niet meer; dan meet deze haak niets');
    const blok = code.slice(i, i + 2500);
    assert.match(blok, /laatste_synchronisatie/,
      'de bronnentabel toont de laatste geslaagde synchronisatie niet');
  });

  test('B4 · een adapter die niet verzendt, wordt als zodanig gemerkt', () => {
    /* DE KOPPELING EN NIET DE OMGEVING. `maakAdapterstand()` krijgt de modus
       mee en hoort te zeggen of er werkelijk iets uit gaat. Zonder dit meldt
       het scherm groene cijfers boven een keten waarvan mail en CRM in
       testmodus staan. */
    assert.equal(typeof beheer.adapterstand, 'function',
      'beheer.js draagt geen beoordeling van een adapterstand');
    assert.equal(beheer.adapterstand({ modus: 'live' }).verzendt, true);
    assert.equal(beheer.adapterstand({ modus: 'opslaan' }).verzendt, false);
    assert.equal(beheer.adapterstand({ modus: 'opslaan' }).waarschuwing !== null, true,
      'een adapter in opslagmodus levert geen waarschuwing op');
    /* Afwezig is een derde uitkomst en niet 'verzendt niet'. */
    assert.equal(beheer.adapterstand(null).verzendt, null);
    assert.equal(beheer.adapterstand({ modus: null }).verzendt, null);
  });
});

/* ==========================================================================
   C · DE CONGESTIETELLING STAAT OP HET SCHERM — §42, §13
   ========================================================================== */
describe('C · de congestietelling', () => {
  test('C1 · de route rekent haar op de echte opslag', async () => {
    const a = await vraag('/api/intern/beheer/overzicht', { headers: metSleutel });
    const c = a.json.congestie;
    assert.ok(c, '/overzicht draagt geen congestietelling');
    assert.equal(c.afname.beperkt, 1, 'de afname van de gezaaide rapportage wordt niet geteld');
    assert.equal(c.teruglevering.ruimte, 1, 'de teruglevering wordt niet apart geteld');
  });

  test('C2 · het scherm rendert haar, met beide richtingen apart', () => {
    const code = schermcode();
    assert.match(code, /congestie/,
      'het scherm noemt congestie niet; de telling wordt gerekend en nergens gerenderd');
    const i = code.indexOf('function tekenCongestie');
    assert.ok(i > 0, 'er is geen tekenCongestie() op het scherm');
    const blok = code.slice(i, i + 2000);
    assert.match(blok, /afname/, 'de afname staat niet in het congestiepaneel');
    assert.match(blok, /teruglevering/, 'de teruglevering staat niet in het congestiepaneel');
    assert.ok(schermhtml().includes('id="congestie"'),
      'beheer/index.html draagt geen anker voor de congestietelling');
  });

  test('C3 · het voorbehoud van §11 staat op het scherm en niet alleen in de lading', () => {
    const code = schermcode();
    assert.match(code, /voorbehoud/,
      'het voorbehoud uit de lading wordt niet gerenderd; een scherm wordt gelezen zonder '
      + 'toelichting, en dan leest een gebiedstelling als een uitspraak over een aansluiting');
  });

  test('C4 · het scherm belooft GEEN netvlak, want de opslag bewaart er geen', () => {
    /* GEMETEN TEGENSPRAAK. Het bewijsveld van DASH-03 claimt de telling 'per
       richting en netvlak'. api/rapport/opslag.js bewaart met opzet alleen
       vorm en twee booleans, en api/test/beheer-naad.test.mjs:187 maakt een
       netvlakveld in die opslag zelfs ROOD. Een scherm dat een netvlakkolom
       zou tonen, zou dus een dimensie tonen die niet bestaat. */
    const code = schermcode();
    assert.ok(!/netvlak/i.test(code),
      'het scherm noemt een netvlak terwijl de opslag er geen bewaart; dan toont het dashboard '
      + 'een dimensie die in geen enkele meting bestaat');
    /* En de bron waar hij vandaan zou moeten komen, draagt hem ook niet. */
    const opslagcode = zonderCommentaar(readFileSync(join(HIER, '..', 'rapport', 'opslag.js'), 'utf8'));
    assert.ok(!/netvlak/i.test(opslagcode),
      'api/rapport/opslag.js is een netvlak gaan bewaren; dan klopt deze haak niet meer en moet '
      + 'het scherm de dimensie alsnog tonen');
  });
});

/* ==========================================================================
   D · HET DOSSIERDETAIL — /niveaus/:id WORDT WERKELIJK OPGEVRAAGD
   ========================================================================== */
describe('D · het dossierdetail', () => {
  test('D1 · de route levert de vijf velden die op het dashboard onbereikbaar waren', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}`, { headers: metSleutel });
    assert.equal(a.status, 200, `/niveaus/:id gaf ${a.status}`);
    for (const veld of ['nog_nodig', 'ontsluit_nog', 'volgende_stappen', 'reviews', 'heeft_businesscase']) {
      assert.ok(Object.hasOwn(a.json.stand, veld), `de stand draagt geen '${veld}'`);
    }
  });

  test('D2 · het scherm vraagt het detail op en leest die vijf velden', () => {
    const code = schermcode();
    assert.match(code, /\/niveaus\/\$\{/,
      'het scherm vraagt /niveaus/:id nooit op; dan zijn nog_nodig, ontsluit_nog, '
      + 'volgende_stappen, reviews en heeft_businesscase op het dashboard onbereikbaar');
    for (const veld of ['nog_nodig', 'ontsluit_nog', 'volgende_stappen', 'reviews', 'heeft_businesscase']) {
      assert.ok(code.includes(veld), `het scherm leest '${veld}' niet uit`);
    }
    assert.ok(schermhtml().includes('id="dossier"'),
      'beheer/index.html draagt geen anker voor het dossierdetail');
  });

  test('D3 · de ketentabel draagt een kolom voor de offerte-overdracht', () => {
    /* C18 uit de rapportniveaustroom: de overdracht sluit de attributieketen
       en werd door het scherm niet ontsloten. De kopregel van de tabel bevatte
       geen offertekolom. */
    const code = schermcode();
    const i = code.indexOf('function tekenKeten');
    assert.ok(i > 0, 'tekenKeten() bestaat niet meer');
    const blok = code.slice(i, i + 3000);
    assert.match(blok, /offerte_overdracht/,
      'de ketentabel leest offerte_overdracht niet uit; dan is niet te zien welk dossier een '
      + 'offerte heeft gekregen');
    assert.match(blok, /Offerte/, 'de tabel draagt geen offertekolom');
  });
});

/* ==========================================================================
   E · HET DASHBOARD IS NIET MEER ALLEEN-LEZEN — §41
   ========================================================================== */
describe('E · de mutatieroutes worden werkelijk aangeroepen', () => {
  /**
   * Elk intern pad dat het scherm werkelijk aanroept, uit de bron gelezen.
   *
   * TWEE WEGEN, EN WIE ER ÉÉN VERGEET MEET TE LAAG. Het ophalen loopt via
   * `haal(pad)`; een mutatie loopt via `muteer(pad, lichaam, knop)`, en het pad
   * komt daar uit een sjabloonregel die `actieblok()` als functie meekrijgt.
   * Een meting op alleen `haal(` telde dertien paden waar er achttien worden
   * aangeroepen, en zou de vijf mutatiepaden als 'zonder aanroeper' hebben
   * gerapporteerd.
   *
   * Een pad met een id wordt tot `:id` genormaliseerd, zodat
   * `/niveaus/${id}/verzet` één eindpunt is en geen twee.
   */
  function aangeroepenPaden() {
    const code = schermcode();
    const paden = new Set();
    /* `haal('/x')`, `muteer('/x', …)` en een los sjabloonpad dat als
       padfunctie aan `actieblok()` wordt meegegeven: `() => `/niveaus/…``. */
    const bronnen = [
      /haal\(\s*([`'"])((?:(?!\1).)*)\1/g,
      /muteer\(\s*([`'"])((?:(?!\1).)*)\1/g,
      /=>\s*([`'"])(\/(?:(?!\1).)*)\1/g,
    ];
    for (const patroon of bronnen) {
      for (const m of code.matchAll(patroon)) {
        const pad = m[2].replace(/\$\{[^}]*\}/g, ':id');
        if (pad.startsWith('/')) paden.add(pad);
      }
    }
    return paden;
  }

  /* DE ZEVEN MUTATIEROUTES, ZELF NAGEMETEN OP DE OUDE CODE. Achter
     `/api/intern/beheer` stonden zestien routeregistraties (vijf in
     api/rapport/beheer.js, elf in api/rapport/intern-niveaus.js) over veertien
     verschillende paden; het scherm riep er VIJF van aan. Van de negen paden
     zonder aanroeper waren er zeven een POST — precies de zeven die het gat
     noemt. Deze lijst is die meting en geen schatting. */
  const ZEVEN_MUTATIEPADEN = [
    '/niveaus/:id/gegeven',
    '/niveaus/:id/verzet',
    '/niveaus/:id/review',
    '/niveaus/:id/businesscase',
    '/niveaus/:id/offerte',
    '/niveaus/:id/opvolging',
  ];

  test('E1 · de zeven mutatieroutes staan niet langer zonder aanroeper', () => {
    /* De zevende POST zonder aanroeper was `/portefeuille`. Die blijft met
       opzet onaangeroepen: hij leest een objectlijst uit een CSV en hoort bij
       een andere ingang dan een beheerscherm dat per rapportage werkt. Dat
       staat zo in de kop van beheer/beheer.js, en E2 meet het. */
    const paden = aangeroepenPaden();
    const ontbreekt = ZEVEN_MUTATIEPADEN.filter((p) => !paden.has(p));
    assert.deepEqual(ontbreekt, [],
      `het scherm roept deze beveiligde en gebouwde mutatieroutes niet aan: ${ontbreekt.join(', ')}`);
  });

  test('E2 · het aantal ontsloten eindpunten is gemeten en niet geschat', () => {
    /* DE NOEMER KOMT UIT DE ROUTERBESTANDEN ZELF en niet uit een getal in een
       toelichting. Hij wordt hier GERAPPORTEERD en niet vastgepind: een andere
       stroom mag deze ronde een route toevoegen, en dan hoort dit niet rood te
       worden. Vastgepind wordt alleen de KOPPELING: elk pad dat vóór deze
       ronde zonder aanroeper stond, wordt nu aangeroepen. */
    const registraties = [];
    for (const bestand of ['beheer.js', 'intern-niveaus.js']) {
      const code = zonderCommentaar(readFileSync(join(HIER, '..', 'rapport', bestand), 'utf8'));
      for (const m of code.matchAll(/\b[a-zA-Z_$][\w$]*\.(get|post|put|patch|delete)\(\s*(['"`])([^'"`]*)\2/g)) {
        registraties.push(m[3].replace(/:[A-Za-z_]\w*/g, ':id'));
      }
    }
    const noemer = new Set(registraties);
    assert.ok(noemer.size >= 14,
      `er staan ${noemer.size} verschillende paden achter de grendel; vóór deze ronde waren het `
      + 'veertien, dus deze meting leest de routerbestanden niet meer');

    const paden = aangeroepenPaden();
    const zonderAanroeper = [...noemer].filter((p) => !paden.has(p)).sort();
    assert.deepEqual(zonderAanroeper, ['/portefeuille'],
      `van de ${noemer.size} paden achter de grendel roept het scherm er ${noemer.size - zonderAanroeper.length} `
      + `aan. Zonder aanroeper: ${zonderAanroeper.join(', ') || 'geen'}. Vóór deze ronde waren dat `
      + 'negen paden van veertien, waarvan zeven een POST.');
  });

  test('E3 · een geweigerde overgang wordt op het scherm UITGELEGD', async () => {
    /* De route antwoordt 409 met de reden uit de overgangstabel. Een scherm dat
       die reden niet laat zien, levert een knop waar iemand op blijft klikken. */
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/verzet`, {
      method: 'POST', headers: metSleutel, body: JSON.stringify({ naar: 'AFGEROND', door: 'de toets' }),
    });
    assert.equal(a.status, 409, `een onmogelijke overgang gaf ${a.status}`);
    assert.ok(a.json.waarom, 'de weigering draagt geen reden');
    const code = schermcode();
    assert.match(code, /function\s+muteer|async function muteer/,
      'er is geen gedeelde mutatieweg op het scherm; dan krijgt elke knop zijn eigen '
      + 'foutafhandeling en gaat er een keer één vergeten');
  });

  test('E4 · een mutatieknop stuurt geen contactgegeven mee', () => {
    const code = schermcode();
    assert.ok(!/\bemail\b/i.test(code), 'het beheerscherm noemt een e-mailveld');
    assert.ok(!/telefoon/i.test(code), 'het beheerscherm noemt een telefoonveld');
  });
});

/* ==========================================================================
   F · OPPORTUNITY INTELLIGENCE HEEFT EEN DASHBOARDOPPERVLAK — §40, §41
   ========================================================================== */
describe('F · de kansenaggregatie', () => {
  test('F1 · de route aggregeert de klassen over de opslag, met de noemer erbij', async () => {
    const a = await vraag('/api/intern/beheer/kansen', { headers: metSleutel });
    assert.equal(a.status, 200, `/kansen gaf ${a.status}`);
    assert.equal(a.json.per_klasse.CONCREET, 2,
      'de concrete kansen van de gezaaide rapportage worden niet geteld');
    assert.equal(a.json.met_kansenmodule, 1, 'de noemer ontbreekt: hoeveel rapportages droegen de module');
    assert.equal(typeof a.json.zonder_kansenmodule, 'number',
      'zonder noemer is een percentage geen meting');
    assert.ok(a.json.klassevolgorde.includes('CONCREET'),
      'de volgorde komt niet uit de bron; dan bepaalt het scherm zijn eigen rangorde');
  });

  test('F2 · de collectieve kansen van §41 zijn apart te lezen', async () => {
    const a = await vraag('/api/intern/beheer/kansen', { headers: metSleutel });
    assert.ok(a.json.per_collectief, 'de collectieve as wordt niet geteld');
    assert.equal(a.json.per_collectief.MOGELIJK, 1);
  });

  test('F3 · een lege opslag levert nullen met de reden, en geen fout', async () => {
    /* `aantal: 0` mag geen `|| 1` tegenkomen en een lege opslag is geen defect.
       Deze haak meet de KOPPELING: zonder kansenmodule nul, met module één. */
    const leeg = beheer.kansenAggregatie([]);
    assert.equal(leeg.met_kansenmodule, 0);
    assert.equal(leeg.zonder_kansenmodule, 0);
    assert.equal(leeg.kansen_totaal, 0);
    assert.deepEqual(leeg.per_klasse, {});
    const een = beheer.kansenAggregatie([{ modules: [{ sleutel: 'kansen', telling: { totaal: 1, perKlasse: { CONCREET: 1 } } }] }]);
    assert.equal(een.met_kansenmodule, 1);
    assert.equal(een.per_klasse.CONCREET, 1);
  });

  test('F4 · een module met een rare sleutel maakt geen functie van de teller', () => {
    /* `TABEL['constructor']` levert een functie op; een teller die op een
       objectliteral optelt, telt dan op een prototypewaarde. */
    const uit = beheer.kansenAggregatie([
      { modules: [{ sleutel: 'kansen', telling: { totaal: 1, perKlasse: { constructor: 1, __proto__: 2 } } }] },
    ]);
    assert.equal(typeof uit.per_klasse.constructor, 'number',
      'de teller heeft een prototypewaarde geraakt in plaats van een eigen sleutel');
    assert.equal(uit.per_klasse.constructor, 1);
  });

  test('F5 · het scherm rendert het paneel', () => {
    assert.match(schermcode(), /haal\('\/kansen'\)/, 'het scherm vraagt /kansen niet op');
    assert.ok(schermhtml().includes('id="kansen"'), 'beheer/index.html draagt geen kansenanker');
  });
});

/* ==========================================================================
   G · NETBEHEERDER INTELLIGENCE OP HET DASHBOARD — §40
   ========================================================================== */
describe('G · netbeheerder intelligence', () => {
  test('G1 · de route levert de transportvormen per status, uit het echte register', async () => {
    const a = await vraag('/api/intern/beheer/netbeheerders', { headers: metSleutel });
    assert.equal(a.status, 200, `/netbeheerders gaf ${a.status}`);
    assert.ok(a.json.vormen_totaal > 0,
      'het register levert nul transportvormen; dan meet dit paneel niets');
    assert.ok(a.json.per_status.VOORWAARDELIJK > 0, 'de telling per status is leeg');
    assert.ok(Array.isArray(a.json.verouderd), 'de verouderde vormen worden niet apart gemeld');
    assert.ok(a.json.actualiteitsdatum, 'het register draagt geen actualiteitsdatum in het antwoord');
  });

  test('G2 · een verouderde vorm draagt de REDEN en niet alleen een vlag', async () => {
    const a = await vraag('/api/intern/beheer/netbeheerders', { headers: metSleutel });
    for (const v of a.json.verouderd) {
      assert.ok(v.waarom, `de verouderde vorm '${v.sleutel}' draagt geen reden`);
    }
  });

  test('G3 · het scherm rendert het paneel', () => {
    assert.match(schermcode(), /haal\('\/netbeheerders'\)/,
      'het scherm vraagt /netbeheerders niet op; §40 noemt Netbeheerder Intelligence expliciet');
    assert.ok(schermhtml().includes('id="netbeheerders"'),
      'beheer/index.html draagt geen anker voor de netbeheerders');
  });
});

/* ==========================================================================
   H · DE REGISTERS VAN §40 DIE LOKAAL LEESBAAR ZIJN
   ========================================================================== */
describe('H · de lokale registers op het dashboard', () => {
  test('H1 · de route meldt per onderdeel een GEMETEN stand of een reden', async () => {
    const a = await vraag('/api/intern/beheer/onderdelen', { headers: metSleutel });
    assert.equal(a.status, 200, `/onderdelen gaf ${a.status}`);
    assert.ok(Array.isArray(a.json.onderdelen), 'het antwoord draagt geen lijst onderdelen');
    for (const o of a.json.onderdelen) {
      assert.ok(o.naam, 'een onderdeel zonder naam');
      assert.ok(o.paragraaf, `onderdeel '${o.naam}' draagt geen paragraafherkomst`);
      assert.equal(typeof o.gemeten, 'boolean', `onderdeel '${o.naam}' meldt niet OF het is gemeten`);
      if (!o.gemeten) {
        assert.ok(o.waarom, `onderdeel '${o.naam}' is niet gemeten en noemt geen reden`);
      } else {
        assert.ok(o.stand && Object.keys(o.stand).length,
          `onderdeel '${o.naam}' heet gemeten en draagt geen enkele waarde`);
      }
    }
  });

  test('H2 · de drie registers die op schijf staan, worden werkelijk geteld', async () => {
    const a = await vraag('/api/intern/beheer/onderdelen', { headers: metSleutel });
    const per = Object.fromEntries(a.json.onderdelen.map((o) => [o.sleutel, o]));
    for (const s of ['gebiedsprofielen', 'initiatieven', 'bedrijventerreinen']) {
      assert.ok(per[s], `onderdeel '${s}' staat niet in de lijst`);
      assert.equal(per[s].gemeten, true, `'${s}' staat op niet-gemeten: ${per[s].waarom}`);
    }
    assert.ok(per.gebiedsprofielen.stand.aantal > 300,
      `het gebiedsprofielregister meldt ${per.gebiedsprofielen.stand.aantal} profielen`);
    assert.ok(per.bedrijventerreinen.stand.terreinen > 1000);
  });

  test('H3 · een ontbrekend register is NIET_GEMETEN met de reden, en laat de route staan', async () => {
    /* DE KOPPELING EN NIET DE OMGEVING. Een verse werkboom kan een register
       missen; dan hoort het onderdeel 'niet gemeten' te melden met het pad
       erbij — en niet de hele route om te leggen. */
    const uit = beheer.onderdeelUitBestand({
      sleutel: 'proef', naam: 'Proef', paragraaf: '§40', pad: 'dit/bestaat/niet.json', meet: () => ({ a: 1 }),
    });
    assert.equal(uit.gemeten, false);
    assert.match(uit.waarom, /niet/);
    const goed = beheer.onderdeelUitBestand({
      sleutel: 'proef', naam: 'Proef', paragraaf: '§40', pad: null, meet: () => ({ a: 1 }),
    });
    assert.equal(goed.gemeten, true);
    assert.equal(goed.stand.a, 1);
  });

  test('H4 · een meting die GOOIT levert niet-gemeten op en geen 500', () => {
    const uit = beheer.onderdeelUitBestand({
      sleutel: 'proef', naam: 'Proef', paragraaf: '§40', pad: null, meet: () => { throw new Error('kapot register'); },
    });
    assert.equal(uit.gemeten, false);
    assert.match(uit.waarom, /kapot register/);
  });

  test('H5 · het scherm rendert de onderdelenlijst', () => {
    assert.match(schermcode(), /haal\('\/onderdelen'\)/, 'het scherm vraagt /onderdelen niet op');
    assert.ok(schermhtml().includes('id="onderdelen"'), 'beheer/index.html draagt geen anker');
  });

  test('H6 · het terreinonderdeel noemt UIT WELK register zijn getal komt', async () => {
    /* ======================================================================
       DE KOPPELING, EN ZIJ IS HIER EEN GEMETEN KEUZE.

       `laadTerreinregister()` leest ibis-kenmerken.json met 37 attributen en
       valt op data/bewijs/bedrijventerreinen.json terug als het eerste er
       niet ligt — met `soort: BEWIJS_TERUGVAL` erbij. Alleen het TWEEDE
       bestand valt binnen de insluitlijst van het api-bouwcontract. Een
       padproef op het eerste zou dit onderdeel dus 'niet gemeten' laten
       melden in precies de opstelling die wordt uitgeleverd, terwijl de laag
       daar nog een telling mét herkomst geeft.

       Daarom wordt hier de HERKOMST geëist en niet een vast register: welk
       van de twee het was, moet uit de stand te lezen zijn. Een telling
       zonder herkomst is op dit onderdeel niet te beoordelen.
       ==================================================================== */
    const a = await vraag('/api/intern/beheer/onderdelen', { headers: metSleutel });
    const o = a.json.onderdelen.find((x) => x.sleutel === 'bedrijventerreinen');
    assert.ok(o, "onderdeel 'bedrijventerreinen' staat niet in de lijst");
    assert.equal(o.gemeten, true, `het terreinregister is niet gemeten: ${o.waarom}`);
    assert.ok(['KENMERKEN', 'BEWIJS_TERUGVAL'].includes(o.stand.soort),
      `de stand meldt registersoort '${o.stand.soort}'; dan is niet te zien of dit getal uit de `
      + '37 attributen komt of uit de zeven van de terugval');
    assert.ok(o.stand.register_pad,
      'de stand noemt het register niet waaruit het getal komt; dan leest een telling uit de '
      + 'terugval als een telling uit het kenmerkenregister');

    /* En de keuze zelf, op de bron: GEEN padproef op een register dat de
       laag mag missen. Met een padproef erbij zou de haak hierboven groen
       zijn op deze machine en rood op de uitgeleverde boom. */
    const code = zonderCommentaar(readFileSync(join(HIER, '..', 'rapport', 'beheer.js'), 'utf8'));
    const i = code.indexOf("sleutel: 'bedrijventerreinen'");
    assert.ok(i > 0, "het onderdeel 'bedrijventerreinen' staat niet meer in de bron");
    const blok = code.slice(i, i + 400);
    assert.ok(!/pad:\s*'data\/bedrijventerreinen/.test(blok),
      'het terreinonderdeel hangt zijn meting aan een padproef op ibis-kenmerken.json; die valt '
      + 'buiten de insluitlijst van het api-bouwcontract, en dan meldt dit onderdeel in de '
      + 'uitgeleverde API niet-gemeten terwijl de terugval nog een getal geeft');
  });
});

/* ==========================================================================
   I · DE DEKKING VAN §40 EN §41, GEMETEN MET ÉÉN METHODE
   --------------------------------------------------------------------------
   DE TEGENSPRAAK. Twee onafhankelijke lezers kwamen op een ander getal: één
   meldde 'twaalf van de negentien onderdelen van §40 staan niet op het
   dashboard', de ander 'zes van de twaalf ingangen van §41 bestaan niet'. Het
   README van het gatenregister noemt dat twee noemers voor twee paragrafen —
   waar, en het zegt nog niets over de getallen zelf.

   DEZE HAAK IS DE METHODE. Per onderdeel één anker dat ALLEEN in de
   dashboardbron kan staan als het onderdeel werkelijk wordt ontsloten. De
   eerste meting met losse woorden gaf valse treffers: 'lead' trof de
   CSS-klasse `bh-lead`, 'kans' trof `herkans` en 'businesscase' trof een
   KPI-ondertitel. Daarom staat hier per onderdeel een anker met een
   woordgrens, en wordt de bron zonder commentaar gelezen.
   ========================================================================== */
describe('I · de dekking van §40 en §41', () => {
  /* ==========================================================================
     TWEE SOORTEN ANKER, en het onderscheid is de hele methode.

       `scherm`    — een naam uit de BRON van beheer/beheer.js. Hij mag alleen
                     iets zijn dat een renderfunctie of een veldnaam is; nooit
                     een woord uit een opschrift, want dan keurt een opschrift
                     het onderdeel goed.
       `onderdeel` — een sleutel die /onderdelen WERKELIJK teruggeeft. Dat is
                     geen tekst maar data: het onderdeel is er alleen als de
                     route hem meet.

     Een onderdeel telt pas als ontsloten wanneer zijn anker treft ÉN het
     scherm de bijbehorende lading ophaalt.
     ======================================================================== */
  const PARAGRAAF_40 = [
    ['Rapportages', { scherm: /tekenRapportages/ }],
    ['Leads', { scherm: /tekenKeten/ }],
    ['Commerciele kansen', { scherm: /tekenKansen/ }],
    ['Geografische entiteiten', { onderdeel: 'geografische_entiteiten' }],
    ['Gebiedsprofielen', { onderdeel: 'gebiedsprofielen' }],
    ['Capacity Intelligence', { scherm: /tekenCongestie/ }],
    ['Netbeheerder Intelligence', { scherm: /tekenNetbeheerders/ }],
    ['Lokale initiatieven', { onderdeel: 'initiatieven' }],
    ['Opportunity Intelligence', { scherm: /haal\('\/kansen'\)/ }],
    ['Databronnen', { scherm: /tekenBronnen/ }],
    /* ======================================================================
       DIT ANKER IS AANGESCHERPT — 5 december 2026.
       ----------------------------------------------------------------------
       Het was `/laatste_synchronisatie/`, en dat veld is de tijdstempel per
       BRON in de bronnentabel. Daarmee gold 'Synchronisaties' als ontsloten
       terwijl de synchronisatieLAAG — de cyclus, haar oordeel, de dode
       letters, de onderbroken taken, de volgende geplande cyclus — nergens op
       het scherm stond. Precies dat hield het gatenregister vast als
       G-4f531efe: "de volledige operationele staat wordt per cyclus berekend
       en naar dashboardstaat.json geschreven, en geen route en geen scherm
       leest dat bestand".

       EEN ANKER DAT EEN ZWAKKER FEIT ACCEPTEERT DAN HET ONDERDEEL VRAAGT, IS
       EEN POORT DIE NIETS MEET. Het anker is daarom de renderfunctie van de
       nieuwe sectie; die bestaat alleen als het scherm de laag werkelijk
       ophaalt en tekent. ================================================ */
    ['Synchronisaties', { scherm: /tekenSynchronisaties/ }],
    ['Uitzonderingen', { scherm: /tekenUitzonderingen/ }],
    ['Licenties', { scherm: /licentie/ }],
    ['SEO-publicatiekandidaten', { onderdeel: 'seo_publicatiekandidaten' }],
    ['Authority-producten', { onderdeel: 'authority_producten' }],
    ['Financiele analyses', { scherm: /\/businesscase/ }],
    ['Commerciele opvolging', { scherm: /\/opvolging/ }],
    ['Productieconfiguratie', { onderdeel: 'productieconfiguratie' }],
    ['Operationele monitoring', { scherm: /tekenWachtrij/ }],
  ];

  /** De twaalf ingangen van §41:1123-1134. */
  const PARAGRAAF_41 = [
    ['Geografische prioritering', { onderdeel: 'geografische_entiteiten' }],
    ['Relevante bedrijventerreinen', { onderdeel: 'bedrijventerreinen' }],
    ['Vastgoedtypen', { scherm: /vastgoedtype/ }],
    ['Congestiesignalen', { scherm: /tekenCongestie/ }],
    ['Collectieve kansen', { scherm: /per_collectief/ }],
    ['Lokale initiatieven', { onderdeel: 'initiatieven' }],
    ['Openstaande leads', { scherm: /tekenKeten/ }],
    ['Rapportagestatus', { scherm: /statusSoort/ }],
    ['Gegevensvolledigheid', { scherm: /gegevens_gereed/ }],
    ['Technische vervolgstappen', { scherm: /volgende_stappen/ }],
    ['Businesscasestatus', { scherm: /heeft_businesscase/ }],
    ['Offertestatus', { scherm: /offerte_overdracht/ }],
  ];

  let sleutels = new Set();
  let bron = '';
  before(async () => {
    const a = await vraag('/api/intern/beheer/onderdelen', { headers: metSleutel });
    sleutels = new Set((a.json?.onderdelen || []).filter((o) => o.gemeten).map((o) => o.sleutel));
    bron = schermcode();
  });

  function meet(lijst) {
    const mist = [];
    for (const [naam, anker] of lijst) {
      const treft = anker.scherm ? anker.scherm.test(bron) : sleutels.has(anker.onderdeel);
      if (!treft) mist.push(naam);
    }
    return { van: lijst.length, aanwezig: lijst.length - mist.length, mist };
  }

  test('I1 · het scherm haalt de onderdelenlading werkelijk op', () => {
    /* Zonder deze haak zou een onderdeel 'ontsloten' heten omdat de ROUTE hem
       meet, terwijl geen scherm hem ooit opvraagt — precies het patroon dat
       dit hele toetsbestand meet. */
    assert.match(bron, /haal\('\/onderdelen'\)/,
      'het scherm vraagt /onderdelen niet op; dan is de helft van deze meting een route zonder '
      + 'aanroeper');
    assert.ok(sleutels.size > 0, 'de route meldt nul gemeten onderdelen');
  });

  test('I2 · §40 — negentien onderdelen, gemeten', () => {
    const u = meet(PARAGRAAF_40);
    assert.equal(u.van, 19, 'de lijst van §40 draagt geen negentien onderdelen');
    assert.deepEqual(u.mist, [],
      `van de ${u.van} onderdelen van §40 ontbreken er ${u.mist.length} op het dashboard: `
      + `${u.mist.join(', ')}`);
  });

  test('I3 · §41 — twaalf ingangen, gemeten', () => {
    const u = meet(PARAGRAAF_41);
    assert.equal(u.van, 12, 'de lijst van §41 draagt geen twaalf ingangen');
    assert.deepEqual(u.mist, [],
      `van de ${u.van} ingangen van §41 ontbreken er ${u.mist.length}: ${u.mist.join(', ')}`);
  });
});

/* ==========================================================================
   J · DE WEERGAVEHAAK DIE ONTBRAK — de capaciteitsvoorraad
   --------------------------------------------------------------------------
   Er was een toets op de API-aggregatie (api/test/beheer-naad.test.mjs:113-188)
   en geen op de WEERGAVE. Dat is de tweede helft van G-7ec0f64f; de eerste
   helft — een toets dat de scheduler de capaciteitsvoorraad werkelijk dagelijks
   ververst — ligt in scripts/sync/scheduler/ en buiten dit eigendom.
   ========================================================================== */
describe('J · de weergave van de aggregatie', () => {
  test('J1 · zonder stand meldt het scherm "niet vastgesteld" en niet "geen beperking"', () => {
    /* GEMETEN KOPPELING. `niet_vastgesteld` is een eigen bak in de lading. Een
       scherm dat alleen `beperkt` en `ruimte` toont, maakt van 'wij weten het
       niet' stil 'er is ruimte'. */
    const code = schermcode();
    const i = code.indexOf('function tekenCongestie');
    assert.ok(i > 0, 'er is geen tekenCongestie()');
    const blok = code.slice(i, i + 2000);
    assert.match(blok, /niet_vastgesteld/,
      'het congestiepaneel toont de bak niet_vastgesteld niet; dan leest "niet gemeten" als '
      + '"geen beperking"');
  });

  test('J2 · de route meldt zonder stand ook werkelijk niet_vastgesteld', async () => {
    /* Een tweede rapportage ZONDER congestiemodule: de route hoort haar in
       niet_vastgesteld en zonder_stand te zetten. */
    const id = opslag.nieuwId();
    opslag.maakAan(id, { vastgoedtype: 'kantoorpand', rol: 'eigenaar', plaats: 'Arnhem' });
    opslag.bewaarResultaat(id, { rapport: { status: 'GEREED', modules: [] }, duurMs: 10 });
    const a = await vraag('/api/intern/beheer/overzicht', { headers: metSleutel });
    assert.ok(a.json.congestie.zonder_stand >= 1,
      'een rapportage zonder netbeheerdermodule komt niet in zonder_stand terecht');
    assert.ok(a.json.congestie.afname.niet_vastgesteld >= 1);
  });
});

/* ==========================================================================
   K · WAT ER NIET MOCHT VERANDEREN
   ========================================================================== */
describe('K · de grendel en de privacygrens staan er nog', () => {
  test('K1 · elk NIEUW pad BESTAAT en geeft zonder sleutel 401', async () => {
    /* TWEE METINGEN PER PAD, en de tweede is er omdat de eerste alles goedkeurt.
       De grendel staat vooraan in de router, dus een pad dat NIET bestaat geeft
       óók 401. Op de oude code gaf deze haak dus groen voor vier routes die
       nergens stonden. Daarom eerst: bestaat het pad met een geldige sleutel? */
    for (const pad of ['/uitzonderingen', '/kansen', '/netbeheerders', '/onderdelen']) {
      const met = await vraag(`/api/intern/beheer${pad}`, { headers: metSleutel });
      assert.notEqual(met.status, 404, `${pad} bestaat niet`);
      assert.equal(met.status, 200, `${pad} gaf ${met.status} met een geldige sleutel`);
      const zonder = await vraag(`/api/intern/beheer${pad}`);
      assert.equal(zonder.status, 401,
        `${pad} antwoordde ${zonder.status} zonder sleutel; een nieuw pad achter dezelfde router `
        + 'erft de grendel alleen als hij ERVOOR staat');
    }
    const p = await vraag('/api/intern/beheer/herkans-uitzondering', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
    });
    assert.equal(p.status, 401);
  });

  test('K2 · geen enkel nieuw antwoord draagt een sleutelwaarde of een contactgegeven', async () => {
    for (const pad of ['/overzicht', '/uitzonderingen', '/kansen', '/netbeheerders', '/onderdelen']) {
      const a = await vraag(`/api/intern/beheer${pad}`, { headers: metSleutel });
      const tekst = JSON.stringify(a.json || {});
      assert.ok(!tekst.includes(SLEUTEL), `${pad} geeft de beheersleutel terug`);
      assert.ok(!/@[a-z0-9-]+\.[a-z]{2,}/i.test(tekst), `${pad} draagt een adresvorm in de lading`);
    }
  });

  test('K3 · het scherm plaatst nog steeds niets via innerHTML', () => {
    const code = schermcode();
    assert.ok(!/\.innerHTML\s*=/.test(code), 'het beheerscherm schrijft via innerHTML');
    assert.ok(!/insertAdjacentHTML/.test(code), 'het beheerscherm schrijft via insertAdjacentHTML');
  });

  test('K4 · een fout in één paneel legt de rest van het scherm niet om', () => {
    /* Zeven panelen meer betekent zeven keer meer kans dat één route struikelt.
       Een beheerder die de wachtrij wil zien omdat er iets misgaat, hoort niet
       op een leeg scherm te kijken. */
    const code = schermcode();
    assert.match(code, /function\s+paneel|async function paneel/,
      'er is geen gedeelde paneelweg die een fout per paneel afvangt');
  });
});
