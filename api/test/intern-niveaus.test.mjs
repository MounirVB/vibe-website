/* ============================================================================
   TOETS — DE INTERNE ONTSLUITING VAN DE COMMERCIËLE KETEN
   ----------------------------------------------------------------------------
   WAAROM DEZE TOETS ANDERS IS DAN `niveauketen.test.mjs`. Die toetst de
   BIBLIOTHEEK: de overgangstabel, de versies, de reviews. Deze toetst de
   ONTSLUITING: komt een verzoek over HTTP werkelijk bij die bibliotheek uit,
   staat de grendel ervoor, en landt de uitkomst in de opslag.

   Dat onderscheid is geen fijnslijperij. De startprocedure
   (`scripts/start.mjs --controleer`) mat dat `/api/intern/beheer/niveaus` 404
   gaf terwijl de niveaulaag twintig groene toetsen had. Twintig toetsen op een
   laag die door geen enkele route werd aangeroepen. Dit bestand is de haak die
   dat voortaan rood maakt.

   DE ZWAARSTE TOETS HIERONDER is de grendel. `app.use(pad, router)` neemt de
   middleware van een ANDERE router op datzelfde pad niet over. Twee routers
   onder `/api/intern/beheer` waarvan er één zijn eigen grendel heeft, levert
   dus een pad op dat beveiligd LIJKT en open STAAT. Daarom draait hier een
   echte express-app met beide routers erop, en wordt elk interne pad zonder
   sleutel bevraagd.

   ER GAAT NIETS NAAR BUITEN. Geen mail, geen CRM, geen netwerk behalve
   127.0.0.1 op een door het besturingssysteem gekozen poort.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

const SLEUTEL = randomBytes(36).toString('base64url');

/* De opslagmap moet VOOR de import van `opslag.js` vaststaan: die leest
   `RAPPORT_OPSLAG` bij het laden van de module. Een toets die de variabele
   later zet, schrijft in de echte opslag van deze machine. */
const WERKMAP = mkdtempSync(join(tmpdir(), 'vibe-internniveaus-'));
process.env.RAPPORT_OPSLAG = WERKMAP;

const express = (await import('express')).default;
const opslag = await import('../rapport/opslag.js');
const { maakNiveauRoutes } = await import('../rapport/intern-niveaus.js');
const { ACTIES, maakGeisoleerdeOmgeving } = await import('../rapport/opvolging.js');
const { maakBeheerRoutes, sleutelgrendel } = await import('../rapport/beheer.js');
const { GESPREK } = await import('../rapport/niveaus.js');
const { GEGEVENS, NIVEAU } = await import('../../scripts/rapport/niveaus.mjs');

/* Dezelfde kern als `niveauketen.test.mjs`. Met opzet dezelfde waarden: twee
   verschillende fixtures voor dezelfde keten betekent dat één van de twee een
   keer gaat afwijken zonder dat iemand weet welke de echte is. */
const KERN = [
  ['aansluiting', '3x80A'],
  ['transportvermogen_kw', 250],
  ['jaarverbruik_kwh', 480000],
  ['energiefacturen', { naam: 'jaarnota.pdf', bytes: 220000 }],
  ['kwartierdata', { naam: 'kwartier.csv', bytes: 1800000, regels: 35040 }],
];

let server;
let basis;
let rapportId;
let isolatie;

before(async () => {
  const app = express();
  app.use(express.json({ limit: '4mb' }));
  /* DE GEÏSOLEERDE OMGEVING uit `opvolging.js` zelf, en geen eigen nabootsing.
     Zij weigert te bouwen bij MAIL_MODUS=live en bij een bestemming buiten een
     gereserveerd domein, en haar verzendweg GOOIT. `naarBuiten()` hoort dus
     nul te blijven, en dat is hieronder een toets en geen aanname. */
  isolatie = maakGeisoleerdeOmgeving();
  app.use('/api/intern/beheer', maakBeheerRoutes({ sleutel: SLEUTEL }));
  app.use('/api/intern/beheer', sleutelgrendel(SLEUTEL), maakNiveauRoutes({
    mail: isolatie.mail, crm: isolatie.crm,
  }));

  await new Promise((klaar) => {
    server = app.listen(0, '127.0.0.1', () => {
      basis = `http://127.0.0.1:${server.address().port}`;
      klaar();
    });
  });

  /* Eén rapportage in de opslag, met de modules die een echte keten oplevert.
     De sleutels zijn GEMETEN op de draaiende opstelling en niet verzonnen:
     samenvatting, locatieprofiel, gebouwkenmerken, dak, kansen, subsidies,
     infrastructuur, wetgeving, initiatieven, netbeheerder, praktijkcases,
     vervolgstappen. */
  rapportId = opslag.nieuwId();
  opslag.maakAan(rapportId, {
    vastgoedtype: 'kantoorpand', rol: 'eigenaar',
    straat: 'Utrechtseweg', huisnummer: '310', plaats: 'Arnhem',
    naam: 'Toets', email: 'toets@voorbeeld.invalid',
    /* DE KWALIFICATIE HOORT IN DE AANVRAAG, en dit is precies de val die deze
       toets heeft gevonden. `beoordeelNiveau()` vinkt met de kwalificatie
       gegevens af die de aanvrager al bij de aanvraag heeft beantwoord. Liet
       de router haar weg, dan bleef dit dossier met alle vijf kerngegevens op
       niveau 1 staan en meldde de route dat er gegevens ontbraken die de klant
       al had gegeven. */
    kwalificatie: { heeft_zonnepanelen: false },
    /* DE HERKOMST, want zonder dit veld is de attributieketen niet te meten.
       `schoonAanvraag()` houdt `herkomst_url` en `campagne` met opzet over —
       het zijn geen contactgegevens — en zij zijn de enige weg terug van een
       offerte naar de landingspagina waar de bezoeker binnenkwam. */
    herkomst_url: '/netcongestie',
    campagne: 'toets',
  });
  const MODULESLEUTELS = [
    'samenvatting', 'locatieprofiel', 'gebouwkenmerken', 'dak', 'kansen',
    'subsidies', 'infrastructuur', 'wetgeving', 'initiatieven',
    'netbeheerder', 'praktijkcases', 'vervolgstappen',
  ];
  opslag.werkBij(rapportId, {
    status: opslag.STATUS.GEREED,
    titel: 'Utrechtseweg 310',
    modules: MODULESLEUTELS.map((sleutel) => ({ sleutel, naam: sleutel, status: 'GEREED' })),
  });

  /* ==========================================================================
     HET VOLLEDIGE RAPPORT OP SCHIJF, en dat is geen extra moeite maar de kern.
     --------------------------------------------------------------------------
     `opslag.lees()` geeft de META, en die houdt per module alleen naam,
     sleutel, status en reden over. Het DAKOPPERVLAK — dat de businesscase
     nodig heeft voor de bovengrens van zonnestroom — staat in het volledige
     rapport, in `rapport.json`, als regel met het label 'Dakoppervlak'.

     Zonder dit bestand kwam `dimensioneerPv()` uit op 'geen bovengrens voor
     zonnestroom', was er geen investering, en droeg de offerte-overdracht nul
     regels. De route leverde dan netjes 200 met een lege lijst. Deze fixture
     zet daarom het rapport weg zoals `bewaarResultaat()` dat doet.

     1.200 m² IS EEN FIXTUREWAARDE en geen meting van een echt pand. Zij staat
     hier omdat de keten een getal nodig heeft; de bedragen die eruit volgen
     zijn dus toetswaarden en geen uitspraak over Utrechtseweg 310.
     ======================================================================== */
  writeFileSync(join(WERKMAP, rapportId, 'rapport.json'), JSON.stringify({
    rapport_id: rapportId,
    titel: 'Utrechtseweg 310',
    status: 'GEREED',
    aanvraag: { vastgoedtype: 'kantoorpand', rol: 'eigenaar' },
    modules: MODULESLEUTELS.map((sleutel) => ({
      sleutel, naam: sleutel, status: 'GEREED',
      /* DE DAKMODULE IN TWEE VORMEN, en dat is niet overdaad maar de gemeten
         werkelijkheid. Een echte dakmodule (Utrechtseweg 310-B01, 3 december
         2026) draagt het OPPERVLAK als kenmerk met `label`/`waarde`, en de
         OPBRENGST als rekenstap met `wat`/`getal`. Twee vormen in dezelfde
         module.

         Een fixture met alleen het kenmerk leek te werken: de investering
         kwam eruit, want die hangt alleen aan het vermogen. De BESPARING en
         daarmee de terugverdientijd bleven stil null, omdat er geen
         jaaropbrengst was. Een investering zonder terugverdientijd is precies
         het soort halve uitkomst dat een offerte onbruikbaar maakt — en het
         gaf geen fout. */
      ...(sleutel === 'dak'
        ? {
          blokken: [
            { soort: 'kenmerken', regels: [{ label: 'Dakoppervlak totaal', waarde: '1.200 m²' }] },
            {
              soort: 'rekenstap',
              stappen: [{ wat: 'Opbrengst bij 12° helling, 0° azimut (zuid)', getal: '938 kWh per kWp per jaar' }],
            },
          ],
        }
        : {}),
    })),
  }, null, 2));
});

after(() => {
  try { server?.close(); } catch { /* al dicht */ }
  try { rmSync(WERKMAP, { recursive: true, force: true }); } catch { /* laat staan */ }
});

const metSleutel = { 'x-beheer-sleutel': SLEUTEL, 'content-type': 'application/json' };

/* ============================================================================
   DE PROJECTPRIJZEN VAN DEZE TOETS — EN WAAROM ZE ER MOETEN ZIJN
   ----------------------------------------------------------------------------
   Het prijsregister van Vibe Energy kent GEEN vastgestelde staffel. De
   rekenkern antwoordt dat letterlijk: "De prijsstaffel van Vibe Energy is nog
   niet vastgesteld, en een investeringsbedrag verzinnen is het enige wat deze
   rapportage nergens doet." Zonder prijzen is er dus geen investering, geen
   terugverdientijd en geen offerteregel — en dat is het JUISTE gedrag.

   Een toets die daarom geen offerte kan maken, zou de hele offerteketen
   ontoetsbaar laten tot de directie een staffel vaststelt. `projectregister()`
   is precies voor dat geval gebouwd: een overlay met projectprijzen, met de
   naam van wie ze heeft vastgesteld, uitsluitend in een offertecontext.

   DEZE BEDRAGEN ZIJN TOETSWAARDEN. Zij komen uit `contract.test.mjs` — met
   opzet dezelfde, zodat er niet twee fixtures zijn die uiteen gaan lopen — en
   zij zijn GEEN prijslijst van Vibe Energy. De bedragen die eruit volgen zijn
   daarmee ook toetswaarden en geen uitspraak over een echt project.
   ========================================================================== */
const PROJECTPRIJZEN = {
  pv_investering_per_kwp: 620,
  onderhoud_pv_per_kwp_per_jaar: 9,
  verzekering_deel_van_investering_per_jaar: 0.004,
  elektriciteitstarief_afname_per_kwh: 0.19,
  teruglevertarief_per_kwh: 0.05,
  batterij_investering_per_kwh: 410,
  ems_investering_per_locatie: 8500,
  monitoring_per_locatie_per_jaar: 480,
};

/* De gemeten piek. Deze keten leest het kwartierbestand NIET — zij neemt er
   alleen de metadata van aan — dus de piek komt van degene die de technische
   review doet. 310 kW is de waarde uit `contract.test.mjs`. */
const ANALYSE = { piek_kw: 310 };

const METPRIJZEN = (extra = {}) => JSON.stringify({
  door: 'A. Toetser', project: 'toets', projectprijzen: PROJECTPRIJZEN, analyse: ANALYSE, ...extra,
});

async function vraag(pad, opties = {}) {
  const a = await fetch(`${basis}${pad}`, opties);
  let json = null;
  try { json = await a.json(); } catch { /* geen json */ }
  return { status: a.status, json, koppen: a.headers };
}

/* ========================================================================== */
describe('de grendel staat voor ELK intern pad', () => {
  /* De lijst staat als LITERAL. Zou hij uit de router worden gelezen, dan
     keurt deze toets elke router goed — inclusief een router zonder grendel. */
  const PADEN = [
    ['GET', '/api/intern/beheer/overzicht'],
    ['GET', '/api/intern/beheer/bronnen'],
    ['GET', '/api/intern/beheer/niveaus'],
    ['GET', '/api/intern/beheer/niveaus/abc'],
    ['POST', '/api/intern/beheer/niveaus/abc/gegeven'],
    ['POST', '/api/intern/beheer/niveaus/abc/verzet'],
    ['POST', '/api/intern/beheer/niveaus/abc/review'],
    ['GET', '/api/intern/beheer/niveaus/abc/businesscase'],
    ['POST', '/api/intern/beheer/niveaus/abc/offerte'],
    ['GET', '/api/intern/beheer/niveaus/abc/opvolging'],
    ['POST', '/api/intern/beheer/niveaus/abc/opvolging'],
    ['POST', '/api/intern/beheer/portefeuille'],
  ];

  test('zonder sleutel antwoordt elk pad 401 en nooit 200', async () => {
    for (const [methode, pad] of PADEN) {
      const a = await vraag(pad, { method: methode, headers: { 'content-type': 'application/json' }, body: methode === 'POST' ? '{}' : undefined });
      assert.equal(a.status, 401,
        `${methode} ${pad} gaf ${a.status} zonder sleutel. Een intern pad dat zonder sleutel `
        + 'antwoordt, is open. Hang de router achter sleutelgrendel() in BEIDE servers.');
    }
  });

  test('met een VERKEERDE sleutel ook 401, en het antwoord verraadt de goede niet', async () => {
    const fout = randomBytes(36).toString('base64url');
    const a = await vraag('/api/intern/beheer/niveaus', { headers: { 'x-beheer-sleutel': fout } });
    assert.equal(a.status, 401);
    const tekst = JSON.stringify(a.json);
    assert.ok(!tekst.includes(SLEUTEL), 'het antwoord draagt de geldige sleutel');
    assert.ok(!tekst.includes(SLEUTEL.slice(0, 8)), 'het antwoord draagt een begin van de geldige sleutel');
  });

  test('met sleutel staat er noindex en no-store op', async () => {
    const a = await vraag('/api/intern/beheer/niveaus', { headers: metSleutel });
    assert.equal(a.status, 200);
    assert.match(a.koppen.get('cache-control') || '', /no-store/);
    assert.match(a.koppen.get('x-robots-tag') || '', /noindex/);
  });
});

/* ========================================================================== */
describe('BEIDE servers mounten deze router achter de grendel', () => {
  /* DEZE TOETS BESTAAT OMDAT EEN MUTATIEPROEF HEM AFDWONG. Op 3 december 2026
     is de grendel uit de mountregel van `scripts/dev-server.mjs` gehaald —
     `app.use('/api/intern/beheer', maakNiveauRoutes({…}))` zonder
     `sleutelgrendel()` — en de toetsen bleven GROEN. Dat kon ook niet anders:
     de toetsen hierboven bouwen hun EIGEN express-app en lezen de servers
     nooit.

     EN DIT IS PRECIES HET GEVAARLIJKSTE GAT dat deze router kent.
     `app.use(pad, router)` neemt de middleware van een ÁNDERE router op
     datzelfde pad niet over. Twee routers onder `/api/intern/beheer` waarvan er
     één zijn grendel binnenin heeft, levert dus een pad op dat beveiligd
     LIJKT en open STAAT. Dat gat is in deze repository werkelijk gevonden —
     `/api/intern/rapportage/testadapters` gaf de volledige HTML van elk
     bericht terug zonder enige controle.

     `scripts/release/releasebranch.mjs` controle 9 meet dit ook, maar die
     poort draait in de opleverronde en niet in de suite. Deze haak hoort in de
     SUITE te staan, want zij gaat over code die elke dag verandert. */
  const SERVERS = ['api/server.js', 'scripts/dev-server.mjs'];

  test('elke server mount maakNiveauRoutes ACHTER sleutelgrendel()', async () => {
    const { readFileSync: lees } = await import('node:fs');
    const { join: voeg } = await import('node:path');
    const wortel = new URL('../../', import.meta.url).pathname;
    for (const pad of SERVERS) {
      const bron = lees(voeg(wortel, pad), 'utf8');
      const code = bron.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      const mount = /app\.use\(\s*["'`]\/api\/intern\/beheer["'`]\s*,([^;]*maakNiveauRoutes)/.exec(code);
      assert.ok(mount, `${pad} mount maakNiveauRoutes niet op /api/intern/beheer`);
      assert.match(mount[1], /sleutelgrendel\s*\(/,
        `${pad} mount de niveauroutes ZONDER sleutelgrendel(). app.use(pad, router) neemt de `
        + 'middleware van een ANDERE router op dat pad niet over, dus het pad lijkt dan beveiligd '
        + 'en staat open.');
    }
  });

  test('en beide geven de ADAPTERS uit dezelfde fabriek mee', () => {
    /* Twee keer een mailadapter aanmaken geeft twee grootboeken, en dan toont
       het beheerscherm een ander verzendoverzicht dan de keten die verstuurt. */
    const wortel = new URL('../../', import.meta.url).pathname;
    for (const [pad, veld] of [['api/server.js', 'rapportage'], ['scripts/dev-server.mjs', 'keten']]) {
      const bron = readFileSync(join(wortel, pad), 'utf8');
      const code = bron.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      const blok = new RegExp(`maakNiveauRoutes\\(\\{[\\s\\S]*?\\}\\)`).exec(code);
      assert.ok(blok, `${pad} geeft maakNiveauRoutes geen opties mee`);
      assert.match(blok[0], new RegExp(`mail:\\s*${veld}\\.mail`), `${pad} geeft geen mailadapter mee`);
      assert.match(blok[0], new RegExp(`crm:\\s*${veld}\\.crm`), `${pad} geeft geen CRM-adapter mee`);
    }
  });
});

/* ========================================================================== */
describe('de keten als geheel', () => {
  test('het overzicht noemt de tien toestanden en de overgangen per toestand', async () => {
    /* ER WAREN ACHT TOESTANDEN. GEWONNEN en VERLOREN zijn erbij gekomen voor
       G-231c2ac1 (§54 eindigt de keten bij een gewonnen opdracht). Deze toets
       pinde het oude aantal vast en is OMGEGAAN. */
    const a = await vraag('/api/intern/beheer/niveaus', { headers: metSleutel });
    assert.equal(a.status, 200);
    assert.deepEqual([...a.json.toestanden].sort(), [
      'AFGEROND', 'AFGEWEZEN', 'ANALYSE_GEREED', 'BUSINESSCASE_GEREED',
      'GEGEVENS_ONTVANGEN', 'GEWONNEN', 'OFFERTE_IN_VOORBEREIDING',
      'RAPPORTAGE_VERSTREKT', 'UITGENODIGD_VOOR_GEGEVENS', 'VERLOREN',
    ]);
    /* De vier EINDstanden gaan nergens naartoe, en dat moet het scherm ook
       zo te zien krijgen; anders staat er een knop die niets doet. */
    assert.deepEqual(a.json.overgangen.AFGEROND, []);
    assert.deepEqual(a.json.overgangen.AFGEWEZEN, []);
    assert.deepEqual(a.json.overgangen.GEWONNEN, []);
    assert.deepEqual(a.json.overgangen.VERLOREN, []);
    assert.ok(a.json.overgangen.RAPPORTAGE_VERSTREKT.length >= 2);
  });

  test('het overzicht telt de gegevenssoorten die de keten kent', async () => {
    /* ======================================================================
       DEZE TOETS PINDE HET AANTAL OP `GEGEVENS.length`, EN DAARMEE HIELD HIJ
       DE REPARATIE TEGEN DIE HIJ MOEST BEWAKEN.
       ----------------------------------------------------------------------
       FA §15 voegt de COLLECTIEVE gegevensset toe (`collectief.mjs`), en
       `GEGEVENSSLEUTELS` in api/rapport/niveaus.js is sinds die reparatie de
       UNIE van beide — anders weigeren beide schrijfroutes elk collectief
       gegeven met 422. Deze toets gaf toen `27 !== 17`.

       DE EIGENSCHAP DIE ERTOE DOET is niet het aantal maar de DEKKING: de
       keten mag geen enkele §8-post zijn kwijtgeraakt, en het getal mag niet
       stil naar nul zakken. Het aantal wordt AFGEDRUKT in de meldingen, niet
       vastgepind.
       ==================================================================== */
    const a = await vraag('/api/intern/beheer/niveaus', { headers: metSleutel });
    const lijst = await vraag(`/api/intern/beheer/niveaus/${rapportId}/gegeven`, {
      method: 'POST', headers: metSleutel,
      body: JSON.stringify({ sleutel: 'bestaat-niet', waarde: 1, door: 'de toets' }),
    });
    assert.equal(lijst.status, 422);
    const bekend = new Set(lijst.json.bekend);
    assert.equal(a.json.gegevenssoorten, bekend.size,
      `het overzicht noemt ${a.json.gegevenssoorten} soorten en de weigering ${bekend.size}`);
    for (const g of GEGEVENS) {
      assert.ok(bekend.has(g.sleutel),
        `'${g.sleutel}' uit §8 is uit de keten verdwenen (${bekend.size} soorten bekend)`);
    }
    assert.ok(a.json.gegevenssoorten >= GEGEVENS.length,
      `slechts ${a.json.gegevenssoorten} gegevenssoorten; §8 noemt er al ${GEGEVENS.length}`);
  });

  test('een rapportage zonder dossier staat op RAPPORTAGE_VERSTREKT en niveau 1', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}`, { headers: metSleutel });
    assert.equal(a.status, 200);
    assert.equal(a.json.vastgelegd, false,
      'er is al een dossier vastgelegd; dan meet deze toets niet de luie aanleg');
    assert.equal(a.json.stand.gesprek, GESPREK.RAPPORTAGE_VERSTREKT);
    assert.equal(a.json.stand.niveau, 1);
  });

  test('een onbekende rapportage geeft 404 en een ongeldig id 400', async () => {
    assert.equal((await vraag('/api/intern/beheer/niveaus/../../etc', { headers: metSleutel })).status, 404);
    assert.equal((await vraag('/api/intern/beheer/niveaus/een%20ongeldig%20id', { headers: metSleutel })).status, 400);
    assert.equal((await vraag('/api/intern/beheer/niveaus/aaaaaaaaaaaaaaaaaaaaaa', { headers: metSleutel })).status, 404);
  });
});

/* ========================================================================== */
describe('gegevens aanleveren', () => {
  test('een onbekende gegevenssoort wordt geweigerd en de bekende lijst komt mee', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/gegeven`, {
      method: 'POST', headers: metSleutel,
      body: JSON.stringify({ sleutel: 'verzonnen_veld', waarde: 1 }),
    });
    assert.equal(a.status, 422);
    assert.ok(Array.isArray(a.json.bekend) && a.json.bekend.length >= 15);
  });

  test('een waarde buiten de keuzelijst wordt geweigerd met de keuzelijst erbij', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/gegeven`, {
      method: 'POST', headers: metSleutel,
      body: JSON.stringify({ sleutel: 'aansluiting', waarde: '9x999A' }),
    });
    assert.equal(a.status, 422);
    assert.match(a.json.waarom, /keuzelijst/);
  });

  test('de vijf kerngegevens brengen het dossier op niveau 2, en het dossier staat in de OPSLAG', async () => {
    for (const [sleutel, waarde] of KERN) {
      const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/gegeven`, {
        method: 'POST', headers: metSleutel,
        body: JSON.stringify({ sleutel, waarde, door: 'de toets' }),
      });
      assert.equal(a.status, 200, `${sleutel} werd geweigerd: ${JSON.stringify(a.json)}`);
    }
    /* NIET via de route nameten maar via de OPSLAG. Een route die zijn eigen
       antwoord teruggeeft, bewijst niet dat er iets is bewaard; en zonder
       bewaren is het dossier bij het volgende verzoek weer leeg. */
    const meta = opslag.lees(rapportId);
    assert.ok(meta.dossier, 'het dossier staat niet in de meta van de rapportage');
    assert.equal(Object.keys(meta.dossier.gegevens).length, KERN.length);

    /* HET NIVEAU WORDT GEREKEND EN NIET BEWAARD, en die verwachting had ik
       eerst verkeerd om. `nieuwDossier()` zet `niveau: 1` als STARTWAARDE en
       `leverAan()` raakt dat veld niet aan; het werkelijke niveau komt uit
       `metAfgeleidNiveau()` op het moment van lezen. Een toets die het
       OPGESLAGEN veld nameet, meet de startwaarde — en zou rood blijven ook
       als de keten perfect werkt. Nameten dus bij de route die het afleidt. */
    const stand = await vraag(`/api/intern/beheer/niveaus/${rapportId}`, { headers: metSleutel });
    assert.ok(stand.json.stand.niveau >= NIVEAU.VERDIEPING,
      `de stand geeft niveau ${stand.json.stand.niveau} na vijf kerngegevens`);
  });

  test('een tweede waarde OVERSCHRIJFT de eerste niet maar wordt een versie', async () => {
    await vraag(`/api/intern/beheer/niveaus/${rapportId}/gegeven`, {
      method: 'POST', headers: metSleutel,
      body: JSON.stringify({ sleutel: 'jaarverbruik_kwh', waarde: 520000, door: 'de toets (correctie)' }),
    });
    const meta = opslag.lees(rapportId);
    const versies = meta.dossier.versies.jaarverbruik_kwh;
    assert.equal(versies.length, 2,
      `${versies.length} versie(s) van jaarverbruik_kwh. Een correctie van 480.000 naar 520.000 `
      + 'verandert de hele businesscase; dan moet navraagbaar blijven welke versie onder welk bedrag lag.');
    assert.equal(versies[0].waarde, 480000);
    assert.equal(versies[1].waarde, 520000);
  });
});

/* ========================================================================== */
describe('de toestand verzetten', () => {
  test('een overgang die niet mag geeft 409 met de reden uit de tabel', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/verzet`, {
      method: 'POST', headers: metSleutel,
      body: JSON.stringify({ naar: 'AFGEROND', door: 'de toets' }),
    });
    assert.equal(a.status, 409);
    assert.match(a.json.waarom, /RAPPORTAGE_VERSTREKT/);
  });

  test('een onbekende toestand geeft 422 met de bekende lijst', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/verzet`, {
      method: 'POST', headers: metSleutel,
      body: JSON.stringify({ naar: 'VERZONNEN', door: 'de toets' }),
    });
    assert.equal(a.status, 422);
    assert.equal(a.json.bekend.length, 10,
      'tien gespreksstanden sinds G-231c2ac1: GEWONNEN en VERLOREN zijn erbij gekomen');
  });

  test('de keten tot BUSINESSCASE_GEREED loopt, en de route schrijft geen toestand zelf', async () => {
    const weg = ['UITGENODIGD_VOOR_GEGEVENS', 'GEGEVENS_ONTVANGEN', 'ANALYSE_GEREED'];
    for (const naar of weg) {
      const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/verzet`, {
        method: 'POST', headers: metSleutel,
        body: JSON.stringify({ naar, waarom: 'de toets loopt de keten', door: 'de toets' }),
      });
      assert.equal(a.status, 200, `${naar} werd geweigerd: ${JSON.stringify(a.json)}`);
      assert.equal(a.json.gesprek, naar);
    }
    /* BUSINESSCASE_GEREED kan pas NA het vastleggen. De voorwaarde in de
       overgangstabel is letterlijk `d.businesscase ? null : 'er is nog geen
       businesscase vastgelegd'`; een overgang die daaraan voorbij zou gaan,
       zou een dossier op BUSINESSCASE_GEREED zetten zonder dat er ooit een
       bedrag is vastgesteld. Eerst de weigering meten, dan de weg. */
    const zonder = await vraag(`/api/intern/beheer/niveaus/${rapportId}/verzet`, {
      method: 'POST', headers: metSleutel,
      body: JSON.stringify({ naar: 'BUSINESSCASE_GEREED', door: 'de toets' }),
    });
    assert.equal(zonder.status, 409);
    assert.match(zonder.json.waarom, /businesscase/);

    const leg = await vraag(`/api/intern/beheer/niveaus/${rapportId}/businesscase`, {
      method: 'POST', headers: metSleutel, body: METPRIJZEN(),
    });
    assert.equal(leg.status, 200, `vastleggen mislukte: ${JSON.stringify(leg.json).slice(0, 400)}`);
    assert.equal(leg.json.vastgelegd, true);

    const naBc = await vraag(`/api/intern/beheer/niveaus/${rapportId}/verzet`, {
      method: 'POST', headers: metSleutel,
      body: JSON.stringify({ naar: 'BUSINESSCASE_GEREED', door: 'de toets' }),
    });
    assert.equal(naBc.status, 200, `BUSINESSCASE_GEREED werd geweigerd: ${JSON.stringify(naBc.json)}`);
    weg.push('BUSINESSCASE_GEREED');

    /* De HISTORIE is het bewijs dat de overgangen door `verzet()` zijn gegaan
       en niet door een route die een veld heeft gezet: `verzet()` schrijft de
       regel, een toekenning doet dat niet. */
    const meta = opslag.lees(rapportId);
    assert.ok(meta.dossier.historie.length >= weg.length + 1,
      `${meta.dossier.historie.length} historieregels bij ${weg.length} overgangen`);
    for (const naar of weg) {
      assert.ok(meta.dossier.historie.some((h) => h.naar === naar), `${naar} staat niet in de historie`);
    }
  });
});

/* ========================================================================== */
describe('de reviews', () => {
  test('een review zonder naam wordt geweigerd', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/review`, {
      method: 'POST', headers: metSleutel,
      body: JSON.stringify({ soort: 'technisch', akkoord: true }),
    });
    assert.equal(a.status, 422);
    assert.match(a.json.waarom, /naam/);
  });

  test('beide reviews worden vastgelegd met naam en akkoord', async () => {
    for (const soort of ['technisch', 'financieel']) {
      const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/review`, {
        method: 'POST', headers: metSleutel,
        body: JSON.stringify({ soort, door: 'A. Toetser', akkoord: true, bevinding: 'binnen de bandbreedte' }),
      });
      assert.equal(a.status, 200, `review ${soort}: ${JSON.stringify(a.json)}`);
    }
    const meta = opslag.lees(rapportId);
    assert.equal(meta.dossier.technische_review.door, 'A. Toetser');
    assert.equal(meta.dossier.financiele_review.akkoord, true);
  });
});

/* ========================================================================== */
describe('de businesscase achter de route', () => {
  test('een dossier onder niveau 3 krijgt 409 MET de vraaglijst, niet een lege businesscase', async () => {
    /* DE VAL DIE DEZE TOETS VASTLEGT. `businesscase()` weigert NIET: met een
       leeg gegevensblok antwoordt hij `ok: true` met `niveau: 1`. Een route
       die op `ok === false` test, laat dus altijd door en levert een
       businesscase van niveau 1 uit alsof het een businesscase was. */
    const leeg = opslag.nieuwId();
    opslag.maakAan(leeg, { vastgoedtype: 'kantoorpand', rol: 'eigenaar', naam: 'x', email: 'x@voorbeeld.invalid' });
    opslag.werkBij(leeg, { status: opslag.STATUS.GEREED, modules: [] });

    const a = await vraag(`/api/intern/beheer/niveaus/${leeg}/businesscase`, { headers: metSleutel });
    assert.equal(a.status, 409,
      `een leeg dossier gaf ${a.status}. Een businesscase van niveau 1 uitleveren is erger dan `
      + 'weigeren: de lezer ziet bedragen die op niets rusten.');
    assert.match(a.json.waarom, /niveau/);
  });

  test('een volledig dossier levert een businesscase op, maar ZONDER bedrag', async () => {
    /* DIT IS DE ECHTE STAND EN GEEN TEKORTKOMING VAN DE ROUTE. Er is geen
       vastgestelde prijsstaffel, dus de rekenkern weigert een bedrag. De
       businesscase komt er wel: de DIMENSIES (hoeveel kWp, hoeveel kWh
       batterij, hoeveel piek af te toppen) rusten op metingen en niet op
       prijzen. */
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/businesscase`, { headers: metSleutel });
    assert.equal(a.status, 200, `de businesscase werd geweigerd: ${JSON.stringify(a.json).slice(0, 400)}`);
    assert.ok(a.json.businesscase.niveau >= NIVEAU.BUSINESSCASE);
    assert.ok(a.json.businesscase.dimensies.pv.ok, 'de PV-dimensionering is niet gelukt');
    assert.equal(a.json.prijsbron, 'het vastgestelde prijsregister');
    assert.equal(a.json.businesscase.financieel.toonbaar, false,
      'er komt een bedrag uit zonder vastgestelde prijsstaffel');
  });

  test('MET projectprijzen komen de bedragen er wel, en de prijsbron staat erbij', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/businesscase`, {
      method: 'POST', headers: metSleutel, body: METPRIJZEN(),
    });
    assert.equal(a.status, 200, `vastleggen mislukte: ${JSON.stringify(a.json).slice(0, 500)}`);
    assert.ok(a.json.businesscase.investering > 0,
      `investering ${a.json.businesscase.investering}; met projectprijzen hoort er een bedrag te staan`);
    assert.ok(a.json.businesscase.terugverdientijd_jaar > 0);
    assert.match(a.json.businesscase.prijsbron, /projectprijzen/);
    assert.match(a.json.businesscase.prijsbron, /A\. Toetser/);
  });

  test('de jaaropbrengst per kWp wordt uit de dakmodule gelezen', async () => {
    /* Zonder dit getal is er geen besparing en dus geen terugverdientijd —
       terwijl de investering er wél uit komt. Die halve uitkomst gaf geen
       fout; deze haak maakt haar zichtbaar. De vorm is GEMETEN op een echte
       rapportage: een rekenstap met `wat` en `getal`, met harde spaties in
       "938 kWh per kWp per jaar". */
    const { opbrengstPerKwpUit } = await import('../rapport/intern-niveaus.js');
    assert.equal(opbrengstPerKwpUit(opslag.leesRapport(rapportId)), 938);
    assert.equal(opbrengstPerKwpUit({ modules: [{ sleutel: 'dak', status: 'LEEG' }] }), null,
      'een module die niet GEREED is, levert geen opbrengst');
    assert.equal(opbrengstPerKwpUit({
      modules: [{
        sleutel: 'dak',
        status: 'GEREED',
        blokken: [{ stappen: [{ wat: 'Opbrengst', getal: '1.250\u00a0kWh per\u00a0kWp per\u00a0jaar' }] }],
      }],
    }), 1250, 'een getal met een duizendpunt en harde spaties wordt niet gelezen');
  });

  test('projectprijzen zonder naam worden geweigerd', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/businesscase`, {
      method: 'POST', headers: metSleutel,
      body: JSON.stringify({ door: 'A', projectprijzen: PROJECTPRIJZEN }),
    });
    assert.equal(a.status, 422);
  });

  test('het dakvoorbehoud reist mee in de uitkomst', async () => {
    /* DE NAAD DIE DEZE TOETS VASTLEGT. `NIVEAUVEREISTEN[3]` eist
       `dakconstructie`, en in `stand()` stond `dakconstructie: []` — geen
       enkel §8-gegeven vervulde die vereiste. Gevolg: elk dossier bleef op
       niveau 2 en niveau 3 was langs deze weg ONBEREIKBAAR. Twee lagen met
       groene toetsen en daartussen een vereiste die niemand kon leveren.

       De vereiste wordt nu vervuld door de DAKMODULE van de eerste
       rapportage, en die meet het oppervlak en niet de draagkracht. Dat
       voorbehoud moet in de uitkomst staan; een businesscase die het laat
       vallen, is stiller dan de rapportage waarop hij rust. */
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/businesscase`, { headers: metSleutel });
    const v = a.json.businesscase.voorbehouden || [];
    const dak = v.find((x) => x.vereiste === 'dakconstructie');
    assert.ok(dak, `geen dakvoorbehoud in de uitkomst; voorbehouden: ${JSON.stringify(v)}`);
    assert.equal(dak.uit_module, 'dak');
    assert.match(dak.voorbehoud, /opname op locatie/);
  });

  test('zonder een GEREDE dakmodule blijft het dossier op niveau 2', async () => {
    /* De keerzijde van dezelfde haak: de vereiste mag niet zomaar vervuld
       raken. Een dakmodule met status LEEG heeft geen oppervlak gevonden en
       levert dus ook geen bovengrens. */
    const leeg = opslag.nieuwId();
    opslag.maakAan(leeg, {
      vastgoedtype: 'kantoorpand', rol: 'eigenaar', naam: 'x', email: 'x@voorbeeld.invalid',
      kwalificatie: { heeft_zonnepanelen: false },
    });
    opslag.werkBij(leeg, {
      status: opslag.STATUS.GEREED,
      modules: [{ sleutel: 'dak', naam: 'dak', status: 'LEEG', waarom: 'geen dakvlak gevonden' }],
    });
    for (const [sleutel, waarde] of KERN) {
      await vraag(`/api/intern/beheer/niveaus/${leeg}/gegeven`, {
        method: 'POST', headers: metSleutel, body: JSON.stringify({ sleutel, waarde, door: 'de toets' }),
      });
    }
    const a = await vraag(`/api/intern/beheer/niveaus/${leeg}/businesscase`, { headers: metSleutel });
    assert.equal(a.status, 409,
      'een dossier met een LEGE dakmodule kwam toch op niveau 3; dan vervult de vereiste zich '
      + 'zonder dat er een dakoppervlak is gemeten');
  });

  test('de lekpoort zit in het pad van deze route', async () => {
    /* GEEN BEWERING OVER DE BRONTEKST maar een meting op het gedrag: de route
       moet de poort AANROEPEN. Dat is hier zichtbaar te maken door de route
       te laten draaien op een dossier dat een businesscase oplevert — gaat de
       poort eruit, dan verandert het antwoord niet, en dan zou deze toets
       niets meten. Daarom leest hij de bron én meet hij het gedrag.

       Dit is het soort haak waar dit project al drie keer een laag met nul
       aanroepers mee heeft gevonden. */
    const { readFileSync } = await import('node:fs');
    const bron = readFileSync(new URL('../rapport/intern-niveaus.js', import.meta.url), 'utf8');
    const zonderCommentaar = bron.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    assert.match(zonderCommentaar, /eisGeenLek\(\s*\{\s*json:/,
      'de businesscaseroute roept eisGeenLek() niet op de uitkomst aan. De kop van lekpoort.mjs '
      + 'legt vast: wie een businesscase RENDERT, haalt de poort erbij. Deze route is de plek '
      + 'waar een businesscase met bedragen de server verlaat.');
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/businesscase`, { headers: metSleutel });
    assert.equal(a.status, 200, 'de poort verwerpt de eigen businesscase van deze toets');
  });
});

/* ========================================================================== */
describe('de offertevoorbereiding', () => {
  /* Deze beschrijving hangt aan de keten die `de toestand verzetten` heeft
     gelopen: het dossier staat op BUSINESSCASE_GEREED met beide reviews. Die
     volgorde is met opzet; een offerte-overdracht die ZONDER die voorwaarden
     te maken is, is precies wat §11 verbiedt. */
  test('zonder dealaanduiding: 422 en GEEN lege overdracht', async () => {
    /* GEMETEN VAL. `naarOfferteregels()` ANTWOORDT `{ok:false, waarom}` bij
       een ontbrekende deal; hij gooit niet. De eerste versie van de route zette
       er alleen een try/catch om en gaf die uitkomst door als 200 — een scherm
       zou dan 'overdracht gereed' tonen bij een lijst zonder regels. */
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/offerte`, {
      method: 'POST', headers: metSleutel, body: METPRIJZEN(),
    });
    assert.equal(a.status, 422);
    assert.match(a.json.waarom, /deal/);
  });

  test('zonder naam van de opsteller: 422', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/offerte`, {
      method: 'POST', headers: metSleutel, body: JSON.stringify({}),
    });
    assert.equal(a.status, 422);
    assert.match(a.json.waarom, /naam/);
  });

  test('de overdracht komt er, en zij is NIET verstuurd en NIET in een CRM', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/offerte`, {
      method: 'POST', headers: metSleutel,
      body: METPRIJZEN({ deal: { id: 'proef-deal-1', naam: 'Toetsdeal' } }),
    });
    assert.equal(a.status, 200, `de overdracht werd geweigerd: ${JSON.stringify(a.json).slice(0, 400)}`);
    assert.ok(Array.isArray(a.json.overdracht.regels) && a.json.overdracht.regels.length > 0,
      'de overdracht draagt geen offerteregels');
    assert.equal(a.json.verstuurd, false);
    assert.equal(a.json.in_crm, false);
    assert.match(a.json.waarom_niet, /expliciete opdracht/);

    /* ====================================================================
       HET DEALVELD ZELF, EN DAT STOND HIER NIET — G-d66f1eae.
       --------------------------------------------------------------------
       Deze toets stuurde de deal als OBJECT — precies de vorm die een CRM
       teruggeeft — en keek daarna nooit na WAT er in de overdracht belandde.
       Negenenveertig groene toetsen bewezen daarmee het dealveld niet.

       DE VAL STAAT IN `contract.mjs` MET DE METING ERBIJ: `String({id: 42})`
       levert de letterlijke tekst `[object Object]`, en twee verschillende
       deals vielen daarmee op één adaptersleutel samen — de offerte van de
       ene klant kwam als generatie van de andere terug. De route hoort de
       aanduiding uit het object te LEZEN; dit is de haak die dat vastlegt.
       ==================================================================== */
    assert.equal(a.json.overdracht.deal, 'proef-deal-1',
      'de overdracht hoort de dealAANDUIDING te dragen en niet het dealobject.\n'
      + `Gemeten: ${JSON.stringify(a.json.overdracht.deal)}. Staat hier "[object Object]" of een `
      + 'object, dan vallen twee verschillende deals op één offerte samen.');
    assert.equal(typeof a.json.overdracht.deal, 'string',
      'het dealveld is in de offerteomgeving één verwijzing naar één deal en dus primitief');
    assert.equal(String(a.json.overdracht.deal).includes('[object '), false,
      'een al verongelukte objectconversie wijst geen deal aan');
  });

  test('twee VERSCHILLENDE dealobjecten leveren twee verschillende offertes op', async () => {
    /* DE NEGATIEVE PROEF VAN DE HAAK HIERBOVEN, en zij meet het GEVOLG in
       plaats van de vorm. Zolang de aanduiding uit het object wordt gelezen,
       zijn dit twee deals; wordt het object naar tekst omgezet, dan zijn het
       twee keer `[object Object]` en komt de tweede overdracht terug als een
       generatie van de eerste. */
    const een = await vraag(`/api/intern/beheer/niveaus/${rapportId}/offerte`, {
      method: 'POST', headers: metSleutel,
      body: METPRIJZEN({ deal: { id: 'proef-deal-A', naam: 'Deal A' } }),
    });
    const twee = await vraag(`/api/intern/beheer/niveaus/${rapportId}/offerte`, {
      method: 'POST', headers: metSleutel,
      body: METPRIJZEN({ deal: { id: 'proef-deal-B', naam: 'Deal B' } }),
    });
    assert.equal(een.status, 200, JSON.stringify(een.json).slice(0, 300));
    assert.equal(twee.status, 200, JSON.stringify(twee.json).slice(0, 300));
    assert.equal(een.json.overdracht.deal, 'proef-deal-A');
    assert.equal(twee.json.overdracht.deal, 'proef-deal-B');
    assert.notEqual(een.json.overdracht.deal, twee.json.overdracht.deal,
      'twee verschillende deals horen twee verschillende aanduidingen op te leveren. Vallen zij '
      + 'samen, dan krijgt de ene klant de offerte van de andere — dat is op 3 december 2026 '
      + 'werkelijk gemeten.');
  });

  test('een dealobject ZONDER bruikbare aanduiding wordt geweigerd, met de reden', async () => {
    /* DE DERDE KANT: de route mag niet zelf een aanduiding verzinnen. Een
       object zonder id, deal_id of crm_deal_id hoort 422 te geven en niet een
       overdracht op een naam of op een index. */
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/offerte`, {
      method: 'POST', headers: metSleutel,
      body: METPRIJZEN({ deal: { naam: 'alleen een naam' } }),
    });
    assert.equal(a.status, 422,
      `een dealobject zonder aanduiding hoort te worden geweigerd; gemeten ${a.status} met `
      + JSON.stringify(a.json).slice(0, 200));
    assert.match(a.json.waarom, /aanduiding|deal/i, 'en de reden hoort de deal te noemen');
  });

  test('elke offerteregel draagt een prijs per eenheid boven nul', async () => {
    /* GEMETEN VAL uit een eerdere ronde: `prijsPerEenheidUit()` las
       `per_eenheid` en `hoeveelheid` — twee velden die de rekenkern niet
       heeft — en leverde drie regels van nul euro op. Een offerteregel van
       nul euro gaat als korting de deur uit. */
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/offerte`, {
      method: 'POST', headers: metSleutel,
      body: METPRIJZEN({ deal: { id: 'proef-deal-1', naam: 'Toetsdeal' } }),
    });
    for (const r of a.json.overdracht.regels) {
      assert.ok(Number(r.prijs_excl) > 0, `regel '${r.omschrijving}' heeft prijs ${r.prijs_excl}`);
      assert.ok(Number(r.aantal) > 0, `regel '${r.omschrijving}' heeft aantal ${r.aantal}`);
      assert.ok(!Object.hasOwn(r, 'regel_totaal'),
        `regel '${r.omschrijving}' draagt regel_totaal; dat is in Supabase een GEGENEREERDE kolom en `
        + 'een insert erop wordt geweigerd');
    }
  });
});

/* ========================================================================== */
describe('de opvolging achter de route', () => {
  test('het plan noemt alle negen acties met hun stand', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/opvolging`, { headers: metSleutel });
    assert.equal(a.status, 200);
    assert.equal(a.json.acties, ACTIES.length);
    assert.ok(a.json.acties >= 9, `${a.json.acties} acties; §12 noemt negen opvolgvormen`);
    const genoemd = [
      ...a.json.plan.open, ...a.json.plan.wacht, ...a.json.plan.geblokkeerd, ...(a.json.plan.gemist || []),
    ].map((r) => r.actie);
    for (const actie of ACTIES.map((x) => x.sleutel)) {
      assert.ok(genoemd.includes(actie),
        `actie '${actie}' komt in geen enkele bak van het plan voor; dan is zij onzichtbaar`);
    }
  });

  test('de mailadapter is aangesloten en staat in testmodus', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/opvolging`, { headers: metSleutel });
    assert.deepEqual([...a.json.adapters_aangesloten].sort(), ['crm', 'mail']);
  });

  test('een onbekende actie geeft 422 met de bekende lijst', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/opvolging`, {
      method: 'POST', headers: metSleutel,
      body: JSON.stringify({ actie: 'verzonnen', door: 'A. Toetser' }),
    });
    assert.equal(a.status, 422);
    assert.equal(a.json.bekend.length, ACTIES.length);
  });

  test('zonder naam van wie hem aanzet: 422', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/opvolging`, {
      method: 'POST', headers: metSleutel,
      body: JSON.stringify({ actie: ACTIES[0].sleutel }),
    });
    assert.equal(a.status, 422);
    assert.match(a.json.waarom, /naam/);
  });

  test('een uitgevoerde actie landt in het GROOTBOEK in de opslag, en gaat niet twee keer af', async () => {
    /* ZONDER DIT ZOU DE IDEMPOTENTIEGRENDEL NIETS ZIJN. De grendel leest het
       grootboek van het dossier; bewaart de route dat niet, dan is het bij het
       volgende verzoek weer leeg en gaat dezelfde actie opnieuw af — een klant
       die vier keer dezelfde herinnering krijgt. */
    const plan = await vraag(`/api/intern/beheer/niveaus/${rapportId}/opvolging`, { headers: metSleutel });
    const open = plan.json.plan.open[0];
    if (!open) {
      /* Geen openstaande actie is een geldige uitkomst — het dossier staat op
         BUSINESSCASE_GEREED met alles gedaan. Dan meet deze toets niets, en dat
         zeggen wij in plaats van hem groen te laten lijken. */
      assert.ok(Array.isArray(plan.json.plan.open), 'het plan draagt geen open-lijst');
      return;
    }
    const een = await vraag(`/api/intern/beheer/niveaus/${rapportId}/opvolging`, {
      method: 'POST', headers: metSleutel,
      body: JSON.stringify({ actie: open.actie, door: 'A. Toetser' }),
    });
    assert.equal(een.status, 200, `${open.actie} mislukte: ${JSON.stringify(een.json).slice(0, 300)}`);

    /* HET GROOTBOEK IS `dossier.opvolging`, een LIJST — gemeten in
       `grootboek()`: `Array.isArray(dossier?.opvolging) ? dossier.opvolging : []`.
       Mijn eerste versie zocht een `dossier.opvolging.grootboek`, en die
       bestaat niet; dan is de toets groen te maken door een veld te verzinnen
       in plaats van het bestaande te meten. */
    const meta = opslag.lees(rapportId);
    assert.ok(Array.isArray(meta.dossier.opvolging) && meta.dossier.opvolging.length > 0,
      `het grootboek staat niet in de opslag (dossier.opvolging = ${JSON.stringify(meta.dossier.opvolging)}); `
      + 'de idempotentiegrendel is bij het volgende verzoek leeg');

    const twee = await vraag(`/api/intern/beheer/niveaus/${rapportId}/opvolging`, {
      method: 'POST', headers: metSleutel,
      body: JSON.stringify({ actie: open.actie, door: 'A. Toetser' }),
    });
    assert.equal(twee.status, 409,
      `dezelfde actie ging een tweede keer af (${twee.status}). De grendel hoort per dossier per `
      + 'aanleiding één keer te laten passeren.');
  });

  test('er is NIETS naar buiten gegaan', async () => {
    assert.equal(isolatie.naarBuiten(), 0,
      `${isolatie.naarBuiten()} poging(en) naar buiten. De verzendweg van de geïsoleerde omgeving `
      + 'gooit; is dit getal niet nul, dan is de isolatie doorbroken en niet "bijna".');
  });
});

/* ========================================================================== */
describe('het beheerSCHERM toont de keten ook werkelijk', () => {
  /* DE ROUTE EN HET SCHERM ZIJN TWEE DINGEN, en dit project heeft het verschil
     al duur betaald: `maakBeheerRoutes()` bestond met een eigen toetsbestand
     van 281 regels en werd NERGENS aangeroepen, dus elke knop in `beheer/`
     wees naar een pad dat 404 gaf. Nu is het omgekeerde mogelijk: de route
     draait en het scherm vraagt haar niet op.

     Deze haken lezen daarom de BRON van het scherm en meten dat zij het pad
     aanroept, de velden gebruikt die de route werkelijk teruggeeft, en de
     waarden via `textContent` plaatst — nooit via `innerHTML`, want op dit
     scherm staat de beheersleutel in het geheugen. */
  const SCHERM = new URL('../../beheer/beheer.js', import.meta.url);
  const HTML = new URL('../../beheer/index.html', import.meta.url);

  test('het scherm vraagt /niveaus op', async () => {
    const { readFileSync } = await import('node:fs');
    const bron = readFileSync(SCHERM, 'utf8');
    const code = bron.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    assert.match(code, /haal\('\/niveaus'\)/,
      'het beheerscherm roept /niveaus niet op; dan draait de route en ziet niemand haar');
  });

  test('het scherm gebruikt velden die de route WERKELIJK teruggeeft', async () => {
    const { readFileSync } = await import('node:fs');
    const code = readFileSync(SCHERM, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const a = await vraag('/api/intern/beheer/niveaus', { headers: metSleutel });
    assert.equal(a.status, 200);
    /* Elk veld dat het scherm uitleest, moet in het antwoord bestaan. Een
       scherm dat `d.niveau_label` leest terwijl de route `niveaulabel` geeft,
       toont stil een leeg vakje. */
    for (const veld of ['dossiers', 'overgangen', 'gegevenssoorten', 'verdeling', 'toelichting']) {
      assert.ok(code.includes(veld), `het scherm leest '${veld}' niet uit`);
      assert.ok(Object.hasOwn(a.json, veld), `de route geeft geen '${veld}' terug`);
    }
    for (const veld of ['rapport_id', 'gesprek', 'niveau', 'gegevens_gereed', 'toegewezen_aan', 'aangelegd']) {
      assert.ok(code.includes(veld), `het scherm leest dossierveld '${veld}' niet uit`);
    }
  });

  test('de twee nieuwe secties staan in de HTML, met hun ankers', async () => {
    const { readFileSync } = await import('node:fs');
    const html = readFileSync(HTML, 'utf8');
    for (const id of ['keten', 'keten-kpi', 'keten-telling', 'overgangen']) {
      assert.ok(html.includes(`id="${id}"`), `het anker '${id}' staat niet in beheer/index.html`);
    }
  });

  test('het scherm plaatst niets via innerHTML', async () => {
    /* Op dit scherm staan foutmeldingen en bestandsnamen die hun oorsprong in
       een aanvraag van BUITEN hebben. Eén innerHTML met zo'n waarde is een
       scriptinjectie op precies het scherm waar de beheersleutel staat. */
    const { readFileSync } = await import('node:fs');
    const code = readFileSync(SCHERM, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    assert.ok(!/\.innerHTML\s*=/.test(code), 'het beheerscherm schrijft via innerHTML');
    assert.ok(!/insertAdjacentHTML/.test(code), 'het beheerscherm schrijft via insertAdjacentHTML');
  });

  test('een fout in de ketenroute legt de REST van het scherm niet om', async () => {
    const { readFileSync } = await import('node:fs');
    const code = readFileSync(SCHERM, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    /* Een beheerder die de wachtrij wil zien omdat er iets misgaat, hoort niet
       op een leeg scherm te kijken omdat één paneel struikelt. */
    assert.match(code, /try \{\s*const k = await haal\('\/niveaus'\)/,
      'de ketenroute wordt niet apart afgevangen');
  });
});

/* ========================================================================== */
describe('de attributieketen sluit tot en met de offerte', () => {
  /* GEMETEN GAT, gevonden door een parallelle meting van de attributielaag.
     De offerteroute gaf HTTP 200 met offerteregels, en daarna stond het
     dossier nog op BUSINESSCASE_GEREED met twaalf sleutels waarvan geen enkele
     een overdracht droeg. Gevolg: de vraag "hoeveel offertes komen uit
     /netcongestie" was uit de opslag NIET te beantwoorden, terwijl elke andere
     schakel wel sluit.

     Deze beschrijving hangt aan de keten die hierboven is gelopen: het dossier
     staat op BUSINESSCASE_GEREED met beide reviews en er is een overdracht
     gebouwd. */
  test('de overdracht is VASTGELEGD in het dossier, met de herkomst erbij', () => {
    const meta = opslag.lees(rapportId);
    const o = meta.dossier.offerte_overdracht;
    assert.ok(o, 'het dossier draagt geen offerte_overdracht; de attributieketen is hier open');
    assert.equal(o.herkomst_url, '/netcongestie',
      'de overdracht draagt de herkomst van de aanvraag niet; dan is de offerte niet terug te '
      + 'leiden naar de landingspagina');
    assert.equal(o.campagne, 'toets');
    assert.ok(o.regels > 0, 'de vastgelegde overdracht noemt geen aantal regels');
    assert.ok(o.door && o.door.length > 2, 'de overdracht draagt geen naam van de opsteller');
    assert.ok(o.op, 'de overdracht draagt geen tijdstip');
    assert.equal(o.verstuurd, false);
    assert.equal(o.in_crm, false);
  });

  test('de VOLLEDIGE overdracht wordt NIET bewaard — alleen de samenvatting', () => {
    /* De regels zijn uit de businesscase opnieuw te bouwen; wat navraagbaar
       moet blijven is DAT er een overdracht is, door wie, voor welke deal en
       onder welke prijsbron. Het hele object bewaren maakt de opslag zwaar en
       de uitkomst dubbel — en een dubbele waarheid loopt uiteen. */
    const o = opslag.lees(rapportId).dossier.offerte_overdracht;
    assert.equal(typeof o.regels, 'number',
      'het dossier bewaart de offerteREGELS; dat hoort een telling te zijn');
    assert.ok(!Array.isArray(o.regels));
  });

  test('het overzicht meldt per dossier OF er een overdracht is', async () => {
    const a = await vraag('/api/intern/beheer/niveaus', { headers: metSleutel });
    const d = a.json.dossiers.find((x) => x.rapport_id === rapportId);
    assert.ok(d, 'het dossier staat niet in het overzicht');
    assert.ok(d.offerte_overdracht, 'het overzicht meldt de overdracht niet');
    assert.equal(d.offerte_overdracht.herkomst_url, '/netcongestie');
  });

  test('het NIVEAU in het overzicht wordt AFGELEID en niet uit het dode veld gelezen', async () => {
    /* `dossier.niveau` is een STARTWAARDE die `nieuwDossier()` op 1 zet, en
       geen enkele schrijver werkt hem bij. Hier stond `d?.niveau || 1`, en
       daarmee meldde dit overzicht ELK dossier op niveau 1 — ook een dossier
       met een vastgelegde businesscase op niveau 3. Dat is erger dan geen
       cijfer: een beheerder leest dat de keten niet vooruitkomt terwijl zij af
       is. */
    const opgeslagen = opslag.lees(rapportId).dossier;
    assert.equal(opgeslagen.niveau, 1,
      'het opgeslagen veld is niet meer 1; dan meet deze toets niet het verschil tussen het '
      + 'bewaarde en het afgeleide niveau');

    const a = await vraag('/api/intern/beheer/niveaus', { headers: metSleutel });
    const d = a.json.dossiers.find((x) => x.rapport_id === rapportId);
    assert.ok(d.niveau >= NIVEAU.BUSINESSCASE,
      `het overzicht meldt niveau ${d.niveau} terwijl het dossier een businesscase op niveau 3 `
      + 'draagt; dan wordt het dode veld gelezen in plaats van de stand');
    assert.ok(d.niveaulabel, 'het overzicht draagt geen niveaulabel');
  });
});

/* ========================================================================== */
describe('de portefeuille', () => {
  test('de droogloop zegt wat de route aanneemt en dat zij niets bewaart', async () => {
    const a = await vraag('/api/intern/beheer/portefeuille', {
      method: 'POST', headers: metSleutel, body: JSON.stringify({ droog: true }),
    });
    assert.equal(a.status, 200);
    assert.equal(a.json.bewaart, false);
    assert.ok(a.json.max_bytes > 0);
  });

  test('een echte objectlijst wordt gelezen, ontdubbeld en NIET bewaard', async () => {
    const csv = [
      'straat,huisnummer,postcode,plaats,type',
      'Utrechtseweg,310,6812AR,Arnhem,kantoor',
      'Utrechtseweg,310,6812AR,Arnhem,kantoor',
      'Westblaak,180,3012KN,Rotterdam,kantoor',
    ].join('\n');
    const a = await vraag('/api/intern/beheer/portefeuille', {
      method: 'POST', headers: metSleutel, body: JSON.stringify({ csv }),
    });
    assert.equal(a.status, 200, JSON.stringify(a.json).slice(0, 300));
    assert.equal(a.json.bewaard, false);
    assert.ok(a.json.portefeuille, 'er komt geen portefeuille-uitkomst terug');
  });

  test('een lijst boven de grens wordt geweigerd met 413 en niet gelezen', async () => {
    const groot = `straat,huisnummer,plaats\n${'Utrechtseweg,310,Arnhem\n'.repeat(120000)}`;
    const a = await vraag('/api/intern/beheer/portefeuille', {
      method: 'POST', headers: metSleutel, body: JSON.stringify({ csv: groot }),
    });
    assert.equal(a.status, 413,
      `een lijst van ${Buffer.byteLength(groot)} bytes gaf ${a.status}. Zonder grens leest de `
      + 'ontleder de hele tekst in en legt het verzoek de server om.');
  });

  test('zonder csv en zonder droogloop: 422 met wat er wordt verwacht', async () => {
    const a = await vraag('/api/intern/beheer/portefeuille', {
      method: 'POST', headers: metSleutel, body: JSON.stringify({}),
    });
    assert.equal(a.status, 422);
    assert.match(a.json.waarom, /csv/);
  });
});
