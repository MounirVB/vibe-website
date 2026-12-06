/* ============================================================================
   TOETS — DE LEAD LEVERT ZIJN EIGEN GEGEVENS AAN, VIA DE ONDERTEKENDE WEG
   ----------------------------------------------------------------------------
   HET GEMETEN GAT (C50 / G-c9fcc001). §8 niveau 2 vraagt letterlijk een
   geïntegreerde vervolgflow waarin DE LEAD de aanvullende gegevens aanlevert,
   en §9 vraagt een uitnodiging daarvoor. Wat er stond, was één schrijfingang:
   `POST /niveaus/:id/gegeven`, gemonteerd onder `/api/intern/beheer` ACHTER
   `sleutelgrendel()`. Dat is een beheerdersingang. De publieke router
   (`api/rapport/index.js`) kende geen enkele niveauroute, dus een lead kon
   niets aanleveren zonder dat een medewerker het voor hem intypte.

   DE AUTHENTICATIE IS DEZELFDE ALS VAN DE PDF EN VAN DE INZAGE, en dat is een
   keuze met dezelfde grond als in `api/server.js`: een inlog per aanvrager
   vraagt een wachtwoord en dus een NIEUW persoonsgegeven; een ingang op
   e-mailadres laat iedereen het dossier van een ander openen. Blijft over: de
   ondertekende verwijzing die de aanvrager al per mail heeft.

   WAT DEZE WEG NIET MAG, en dat is hieronder een eigen toets: een toestand
   verzetten, een review vastleggen, een businesscase vaststellen of iets
   lezen dat intern is. De naam van een toegewezen medewerker, de historie en
   de reviews horen NIET in een antwoord aan een lead.

   GEEN NETWERK EN GEEN ENGINE: de rapportage wordt rechtstreeks in een
   wegwerpopslag neergelegd. De wachtrij wordt niet aangeboden.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const WERKMAP = mkdtempSync(join(tmpdir(), 'vibe-vervolgflow-'));
process.env.RAPPORT_OPSLAG = WERKMAP;
process.env.RAPPORT_UITGIFTE_SLEUTEL = 'u'.repeat(48);
process.env.MAIL_MODUS = 'test';
process.env.CRM_MODUS = 'test';

const express = (await import('express')).default;
const opslag = await import('../rapport/opslag.js');
const { maakRapportRoutes } = await import('../rapport/index.js');
const { maakVerwijzing } = await import('../../scripts/rapport/uitgifte.mjs');
const { GEGEVENS } = await import('../../scripts/rapport/niveaus.mjs');

let server; let basis; let keten;
let gereed; let onvoldoende; let bezig;

function legNeer(status, { titel = 'Utrechtseweg 310' } = {}) {
  const id = opslag.nieuwId();
  opslag.maakAan(id, {
    vastgoedtype: 'kantoorpand', rol: 'eigenaar',
    straat: 'Utrechtseweg', huisnummer: '310', plaats: 'Arnhem', gemeente: 'Arnhem',
  });
  if (status !== opslag.STATUS.IN_BEHANDELING) {
    opslag.werkBij(id, {
      status, titel,
      modules: [{ sleutel: 'dak', naam: 'Dak', status: 'GEREED' }],
    });
  }
  return id;
}

/** Het pad van de vervolgflow voor dit rapport, met geldige handtekening. */
function vervolgpad(id) {
  const v = maakVerwijzing(id);
  assert.ok(v.pad, `geen verwijzing: ${v.waarom || v.fout}`);
  return v.pad.replace(`/r/${id}?`, `/r/${id}/gegeven?`);
}

before(async () => {
  const app = express();
  app.use(express.json({ limit: '8kb' }));
  keten = maakRapportRoutes({ log: () => {} });
  app.use('/api/public/site', keten.routes);
  app.use('/', keten.uitgifteRoutes);
  await new Promise((klaar) => { server = app.listen(0, '127.0.0.1', klaar); });
  basis = `http://127.0.0.1:${server.address().port}`;

  gereed = legNeer(opslag.STATUS.GEREED);
  onvoldoende = legNeer(opslag.STATUS.ONVOLDOENDE_DATA);
  bezig = legNeer(opslag.STATUS.IN_BEHANDELING);
});

after(async () => {
  await new Promise((klaar) => server.close(klaar));
  rmSync(WERKMAP, { recursive: true, force: true });
});

const haal = (pad) => fetch(basis + pad);
const stuur = (pad, body) => fetch(basis + pad, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});

describe('de vraaglijst: wat de lead nog kan aanleveren', () => {
  test('met een geldige handtekening geeft de route de openstaande gegevens', async () => {
    const r = await haal(vervolgpad(gereed));
    assert.equal(r.status, 200, `de vervolgroute bestaat niet of weigert: HTTP ${r.status}`);
    const j = await r.json();
    assert.equal(j.ok, true);
    assert.ok(Array.isArray(j.nog_nodig) && j.nog_nodig.length > 0,
      'zonder openstaande gegevens kan een formulier niets vragen');
    /* DE SLEUTELS MOETEN UIT HET REGISTER KOMEN, anders vraagt het formulier
       iets waarvan de validatielaag niets weet. */
    const bekend = new Set(GEGEVENS.map((g) => g.sleutel));
    for (const n of j.nog_nodig) {
      assert.ok(bekend.has(n.sleutel), `'${n.sleutel}' staat niet in het gegevensregister`);
    }
  });

  test('het antwoord draagt GEEN intern veld', async () => {
    const j = await (await haal(vervolgpad(gereed))).json();
    for (const verboden of ['historie', 'toegewezen_aan', 'reviews', 'vervolgactie', 'businesscase', 'heeft_businesscase']) {
      assert.equal(Object.hasOwn(j, verboden), false,
        `'${verboden}' hoort niet in een antwoord aan een lead; dat is interne informatie`);
    }
  });

  test('zonder handtekening: dezelfde weigering als de PDF-route, en geen 200', async () => {
    const r = await haal(`/r/${gereed}/gegeven`);
    assert.notEqual(r.status, 200);
    const j = await r.json();
    assert.equal(j.ok, false);
  });

  test('met een geknoeide handtekening: geweigerd', async () => {
    const pad = vervolgpad(gereed).replace(/s=(.)/, (m, c) => `s=${c === 'a' ? 'b' : 'a'}`);
    const r = await haal(pad);
    assert.notEqual(r.status, 200);
  });

  test('een onbekend rapport-id geeft hetzelfde antwoord als de PDF-route', async () => {
    /* GEMETEN EN NIET AANGENOMEN: dit is 410 en niet 404. `meldingBij(VERLOPEN)`
       is wat de bestaande uitgifteroute ook geeft, en het verschil tussen
       'onbekend' en 'verlopen' hoort onzichtbaar te blijven — anders verraadt
       het antwoord welke id's bestaan. De eis is dus GELIJKHEID met de
       bestaande route, niet een getal dat ik zelf kies. */
    const onbekend = opslag.nieuwId();
    const vervolg = await haal(vervolgpad(onbekend));
    const pdf = await haal(vervolgpad(onbekend).replace('/gegeven?', '?'));
    assert.equal(vervolg.status, pdf.status);
    const a = await vervolg.json();
    const b = await pdf.json();
    assert.deepEqual(a, b);
    assert.equal(a.ok, false);
  });
});

describe('aanleveren', () => {
  test('een geldig gegeven wordt opgeslagen en de stand gaat vooruit', async () => {
    const voor = await (await haal(vervolgpad(gereed))).json();
    const r = await stuur(vervolgpad(gereed), { sleutel: 'jaarverbruik_kwh', waarde: 480000 });
    const j = await r.json();
    assert.equal(r.status, 200, `aanleveren mislukte: ${JSON.stringify(j).slice(0, 300)}`);
    assert.equal(j.ok, true);
    assert.equal(j.sleutel, 'jaarverbruik_kwh');
    assert.ok(j.nog_nodig.length < voor.nog_nodig.length,
      `er staan nog ${j.nog_nodig.length} gegevens open en daarvoor ${voor.nog_nodig.length}; `
      + 'een aanlevering die niets verandert, is geen aanlevering');
  });

  test('het gegeven staat werkelijk in de OPSLAG, met een versie en een naam', () => {
    const d = opslag.lees(gereed).dossier;
    assert.equal(d.gegevens.jaarverbruik_kwh, 480000);
    assert.equal(d.versies.jaarverbruik_kwh.length, 1);
    assert.equal(d.versies.jaarverbruik_kwh[0].door, 'de aanvrager');
  });

  test('een tweede opgave OVERSCHRIJFT niet maar komt als versie 2 ernaast', async () => {
    const r = await stuur(vervolgpad(gereed), { sleutel: 'jaarverbruik_kwh', waarde: 520000 });
    assert.equal(r.status, 200);
    const d = opslag.lees(gereed).dossier;
    assert.equal(d.versies.jaarverbruik_kwh.length, 2);
    assert.deepEqual(d.versies.jaarverbruik_kwh.map((v) => v.waarde), [480000, 520000]);
  });

  test('een onbekende gegevenssoort geeft 422 met de bekende lijst', async () => {
    const r = await stuur(vervolgpad(gereed), { sleutel: 'verzonnen_veld', waarde: 1 });
    assert.equal(r.status, 422);
    const j = await r.json();
    /* HET AANTAL STOND HIER VASTGEPIND OP `GEGEVENS.length`, en daarmee hield
       deze toets de reparatie van FA §15 tegen: met de collectieve gegevensset
       erbij kent de route de UNIE van beide sets (zie `GEGEVENSSLEUTELS` in
       api/rapport/niveaus.js) en gaf deze regel `27 !== 17`.

       WAT ER WERKELIJK MOET KLOPPEN: de weigering biedt een BRUIKBARE lijst, en
       er is geen §8-post uit gevallen. Het aantal wordt afgedrukt, niet geëist. */
    assert.ok(Array.isArray(j.bekend) && j.bekend.length > 0,
      'de weigering noemt geen enkele bekende gegevenssoort');
    const bekend = new Set(j.bekend);
    for (const g of GEGEVENS) {
      assert.ok(bekend.has(g.sleutel),
        `'${g.sleutel}' uit §8 staat niet in de lijst van ${j.bekend.length} bekende soorten`);
    }
  });

  test('een VEREISTENAAM uit de tabel krijgt het veld dat haar vervult', async () => {
    /* HET GEMETEN GEBREK, 6 december 2026. De collectieve vereistentabel noemt
       GROEPEN en deze route neemt VELDEN aan; geen enkele groepnaam is ook een
       aanleversleutel. Wie `deelnemersopgave` opgaf — de naam die de tabel hem
       gaf — kreeg 'is geen gegeven dat wij vragen' met zevenentwintig sleutels
       erachter en geen aanwijzing welke hij nodig had.

       DE PUBLIEKE ROUTE STAAT HIER APART VAN DE INTERNE, en dat is niet
       dubbelop: dit is de weg waarlangs een parkmanager zelf aanlevert, met een
       eigen antwoordvorm (`fout: 'onbekend_gegeven'`). Zij deelt uitsluitend de
       AFBEELDING met de interne route — `vereistenaamAlsSleutel()` — en die ene
       plek is precies wat hier wordt gemeten. */
    const { COLLECTIEVE_VEREISTEN, sleutelsVoorVereiste } = await import('../../scripts/rapport/collectief.mjs');
    for (const naam of COLLECTIEVE_VEREISTEN) {
      const r = await stuur(vervolgpad(gereed), { sleutel: naam, waarde: 1 });
      assert.equal(r.status, 422, `'${naam}' hoort geweigerd te worden, niet met ${r.status}`);
      const j = await r.json();
      assert.deepEqual(j.lever_in_plaats_daarvan, sleutelsVoorVereiste(naam),
        `de publieke route noemt voor '${naam}' andere velden dan de ene afbeelding in `
        + `collectief.mjs: ${JSON.stringify(j).slice(0, 300)}`);
      for (const veld of j.lever_in_plaats_daarvan) {
        assert.ok(j.bekend.includes(veld),
          `de wegwijzer van '${naam}' noemt '${veld}', dat niet in de bekende lijst van `
          + 'hetzelfde antwoord staat');
      }
    }
  });

  test('een waarde die de validatielaag afkeurt, geeft 422 en komt niet in de opslag', async () => {
    const r = await stuur(vervolgpad(gereed), { sleutel: 'jaarverbruik_kwh', waarde: 'geen getal' });
    assert.equal(r.status, 422);
    const d = opslag.lees(gereed).dossier;
    assert.equal(d.versies.jaarverbruik_kwh.length, 2, 'een afgekeurde waarde mag geen versie opleveren');
  });

  test('een leeg lichaam geeft 422 en geen uitzondering', async () => {
    const r = await stuur(vervolgpad(gereed), {});
    assert.equal(r.status, 422);
  });

  test('ONVOLDOENDE_DATA mag juist WEL aanleveren: dat is de hele bedoeling', async () => {
    const r = await stuur(vervolgpad(onvoldoende), { sleutel: 'aansluiting', waarde: '3x80A' });
    assert.equal(r.status, 200, `een rapportage met te weinig data hoort gegevens te kunnen ontvangen: ${JSON.stringify(await r.json()).slice(0, 200)}`);
  });

  test('een rapportage die nog IN BEHANDELING is, neemt niets aan', async () => {
    const r = await stuur(vervolgpad(bezig), { sleutel: 'aansluiting', waarde: '3x80A' });
    assert.equal(r.status, 409);
  });
});

describe('deze weg kan NIETS anders dan gegevens aanleveren', () => {
  test('een toestand verzetten via de publieke weg bestaat niet', async () => {
    const r = await stuur(vervolgpad(gereed).replace('/gegeven?', '/verzet?'), {
      naar: 'AFGEROND', door: 'een vreemde',
    });
    assert.equal(r.status, 404);
  });

  test('een review vastleggen via de publieke weg bestaat niet', async () => {
    const r = await stuur(vervolgpad(gereed).replace('/gegeven?', '/review?'), {
      soort: 'technisch', door: 'een vreemde', akkoord: true,
    });
    assert.equal(r.status, 404);
  });

  test('een meegestuurde `door` wordt NIET overgenomen', async () => {
    await stuur(vervolgpad(gereed), { sleutel: 'transportvermogen_kw', waarde: 250, door: 'V. Erkoper' });
    const v = opslag.lees(gereed).dossier.versies.transportvermogen_kw;
    assert.equal(v[v.length - 1].door, 'de aanvrager',
      'wie via de publieke weg aanlevert, IS de aanvrager; een eigen naam zou het grootboek vervuilen');
  });

  test('een meegestuurd `gesprek` of `businesscase` verandert het dossier niet', async () => {
    /* `ems_aanwezig` is een BOOLEAN-gegeven uit het register; `false` is daar
       een echte waarde en geen afwezigheid. */
    await stuur(vervolgpad(gereed), {
      sleutel: 'ems_aanwezig', waarde: false,
      gesprek: 'AFGEROND', businesscase: { bedrag: 1 }, toegewezen_aan: 'een vreemde',
    });
    const d = opslag.lees(gereed).dossier;
    assert.equal(d.gesprek, 'RAPPORTAGE_VERSTREKT');
    assert.equal(d.businesscase, null);
    assert.equal(d.toegewezen_aan, null);
  });
});

describe('de vervolgweg is te vinden zonder de code te lezen', () => {
  test('de publieke statusroute noemt het vervolgpad bij een gereed rapport', async () => {
    const j = await (await haal(`/api/public/site/rapport/${gereed}`)).json();
    assert.ok(typeof j.vervolg === 'string' && j.vervolg.includes('/gegeven'),
      `de statusroute geeft ${JSON.stringify(j.vervolg)}; zonder dit pad is de vervolgflow alleen `
      + 'uit de broncode te vinden');
  });

  test('en NIET bij een rapportage die nog in behandeling is', async () => {
    const j = await (await haal(`/api/public/site/rapport/${bezig}`)).json();
    assert.equal(j.vervolg ?? null, null);
  });
});

describe('de tempogrens op de vervolgweg', () => {
  test('aanleveren is begrensd per rapportage, en de grens zegt wat zij is', async () => {
    const eigen = legNeer(opslag.STATUS.GEREED);
    const pad = vervolgpad(eigen);
    const { MAX_VERVOLG_PER_RAPPORT } = await import('../rapport/aanvraag.js');
    assert.equal(typeof MAX_VERVOLG_PER_RAPPORT, 'number');
    let laatste = null;
    for (let i = 0; i < MAX_VERVOLG_PER_RAPPORT + 2; i += 1) {
      laatste = await stuur(pad, { sleutel: 'jaarverbruik_kwh', waarde: 400000 + i });
    }
    assert.equal(laatste.status, 429,
      `na ${MAX_VERVOLG_PER_RAPPORT + 2} opgaven antwoordt de route nog ${laatste.status}; `
      + 'een ondertekende link die eindeloos mag schrijven, is een ongegrensde schrijfingang');
    assert.equal(laatste.headers.get('retry-after'), '600');
  });
});
