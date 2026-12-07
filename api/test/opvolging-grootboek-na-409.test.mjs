/* ============================================================================
   TOETS — EEN GEDEELTELIJK GELUKTE OPVOLGACTIE WORDT GEBOEKT, OOK BIJ 409
   ----------------------------------------------------------------------------
   HET GEMETEN GAT (G-99a36e74, de helft die in deze laag ligt).
   `POST /api/intern/beheer/niveaus/:id/opvolging` antwoordde `409` op
   `uit.ok === false` en kwam daarmee NIET meer bij `bewaarDossier()` — die
   stond één regel lager. Een actie met een MAILPOOT die slaagde en een
   CRM-POOT die weigerde, is precies zo'n geval: de mail is dan de deur uit en
   het grootboek is weg.

   HET GEVOLG IS EEN DUBBEL BERICHT AAN EEN KLANT. De idempotentiegrendel van
   `voerUit()` leest `dossier.opvolging`; is dat bij het volgende verzoek weer
   leeg, dan gaat dezelfde actie opnieuw af. Gemeten op de oude code met twee
   identieke verzoeken: twee berichten in de mailadapter. Op de nieuwe code:
   één.

   WAT HIER MET OPZET NIET VERANDERT. Een actie die NIETS heeft gedaan — een
   bezwaar vóór de adapters, een lekpoort, een geweigerde ontvanger — levert
   geen boeking op en mag dus ook niet worden vastgelegd: zij hoort OPEN te
   blijven staan. Dat onderscheid is hieronder een eigen toets, want 'altijd
   bewaren' zou de dubbele mail oplossen door een actie te verliezen.

   ER GAAT NIETS NAAR BUITEN: `maakGeisoleerdeOmgeving()` draagt een verzendweg
   die GOOIT, en `naarBuiten()` hoort nul te blijven.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

const SLEUTEL = randomBytes(36).toString('base64url');
const WERKMAP = mkdtempSync(join(tmpdir(), 'vibe-grootboek409-'));
process.env.RAPPORT_OPSLAG = WERKMAP;
process.env.MAIL_MODUS = 'test';
process.env.CRM_MODUS = 'test';

const express = (await import('express')).default;
const opslag = await import('../rapport/opslag.js');
const { maakNiveauRoutes } = await import('../rapport/intern-niveaus.js');
const { sleutelgrendel } = await import('../rapport/beheer.js');
const { maakGeisoleerdeOmgeving, TESTBESTEMMING } = await import('../rapport/opvolging.js');

let server; let basis; let isolatie; let rapportId;

const MODULES = ['samenvatting', 'locatieprofiel', 'gebouwkenmerken', 'dak', 'kansen', 'vervolgstappen'];

/* HET CONTACT KOMT UIT HET VERZOEK EN NIET UIT DE OPSLAG, want
   `schoonAanvraag()` haalt het e-mailadres er bij het aanmaken uit. Het adres
   staat onder een gereserveerd domein; `keurOntvanger()` weigert alles
   daarbuiten. */
const CONTACT = { naam: 'T. Oetser', email: `toets@${TESTBESTEMMING.split('@')[1]}` };

function vraag(pad, opties = {}) {
  return fetch(basis + pad, {
    ...opties,
    headers: { 'Content-Type': 'application/json', 'X-Beheer-Sleutel': SLEUTEL, ...(opties.headers || {}) },
  });
}

async function json(pad, opties) {
  const r = await vraag(pad, opties);
  return { status: r.status, json: await r.json() };
}

before(async () => {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  isolatie = maakGeisoleerdeOmgeving();
  app.use('/api/intern/beheer', sleutelgrendel(SLEUTEL), maakNiveauRoutes({
    mail: isolatie.mail, crm: isolatie.crm,
  }));
  await new Promise((klaar) => {
    server = app.listen(0, '127.0.0.1', () => {
      basis = `http://127.0.0.1:${server.address().port}`;
      klaar();
    });
  });

  rapportId = opslag.nieuwId();
  opslag.maakAan(rapportId, {
    vastgoedtype: 'kantoorpand', rol: 'eigenaar',
    straat: 'Utrechtseweg', huisnummer: '310', plaats: 'Arnhem',
  });
  opslag.werkBij(rapportId, {
    status: opslag.STATUS.GEREED,
    titel: 'Utrechtseweg 310',
    modules: MODULES.map((sleutel) => ({ sleutel, naam: sleutel, status: 'GEREED' })),
    /* `geleverd` gevuld, zoals een geslaagde levering het zet. Zonder dit
       staat actie 1 open en meet deze toets een ander geval dan zij bedoelt. */
    geleverd: new Date().toISOString(),
  });

  /* DE AANLEIDING VAN ACTIE 2 IS EEN OVERGANG, niet een toestand:
     UITGENODIGD_VOOR_GEGEVENS → GEGEVENS_ONTVANGEN. Die wordt hier over de
     ECHTE route gezet, zodat de historieregel klopt waar `plan()` naar kijkt. */
  await json(`/api/intern/beheer/niveaus/${rapportId}/verzet`, {
    method: 'POST',
    body: JSON.stringify({ naar: 'UITGENODIGD_VOOR_GEGEVENS', door: 'A. Toetser' }),
  });
  await json(`/api/intern/beheer/niveaus/${rapportId}/gegeven`, {
    method: 'POST',
    body: JSON.stringify({ sleutel: 'jaarverbruik_kwh', waarde: 480000, door: 'de aanvrager' }),
  });
  const o = await json(`/api/intern/beheer/niveaus/${rapportId}/verzet`, {
    method: 'POST',
    body: JSON.stringify({ naar: 'GEGEVENS_ONTVANGEN', door: 'A. Toetser' }),
  });
  assert.equal(o.status, 200, `de opbouw van het dossier mislukte: ${JSON.stringify(o.json).slice(0, 300)}`);
});

after(async () => {
  await new Promise((klaar) => server.close(klaar));
  rmSync(WERKMAP, { recursive: true, force: true });
});

describe('de voorwaarde van deze meting is zelf gemeten', () => {
  test('dit CRM kent geen bevestigde lead voor dit dossier, dus de CRM-poot FAALT', () => {
    assert.equal(isolatie.crm.status(rapportId), null,
      'zonder een bevestigde lead weigert zetStatus(); dat is wat deze toets nodig heeft');
  });

  test('de ontvangstbevestiging is gepland en wacht op een ontvanger', async () => {
    /* GEMETEN EN NIET AANGENOMEN: in de PRODUCTIESTAND is er geen contact in de
       opslag, dus `geenOntvanger()` zet deze actie op geblokkeerd. Zij gaat pas
       open zodra het verzoek een contact meelevert — en dat is precies wat de
       POST hieronder doet. Mijn eerste versie eiste hier `open`, en dat is een
       toets die een fictie meet. */
    const p = await json(`/api/intern/beheer/niveaus/${rapportId}/opvolging`);
    assert.equal(p.status, 200);
    const geblokkeerd = p.json.plan.geblokkeerd.find((r) => r.actie === 'ONTVANGSTBEVESTIGING');
    assert.ok(geblokkeerd,
      `ONTVANGSTBEVESTIGING staat in geen enkele bak; open=${JSON.stringify(p.json.plan.open)}`);
    assert.match(geblokkeerd.waarom, /e-mailadres/);
  });
});

describe('een gedeeltelijk gelukte actie: de mail ging, het CRM niet', () => {
  let eerste;

  before(async () => {
    isolatie.leeg();
    eerste = await json(`/api/intern/beheer/niveaus/${rapportId}/opvolging`, {
      method: 'POST',
      body: JSON.stringify({ actie: 'ONTVANGSTBEVESTIGING', door: 'A. Toetser', contact: CONTACT }),
    });
  });

  test('de route antwoordt 409, want de actie is niet volledig gelukt', () => {
    assert.equal(eerste.status, 409);
    assert.equal(eerste.json.ok, false);
  });

  test('en de mail IS werkelijk uitgegaan — precies één keer', () => {
    assert.equal(isolatie.mail.verzonden.length, 1,
      'de mailpoot van deze actie slaagt; dat is de reden dat een verloren grootboek een dubbel bericht geeft');
  });

  test('het grootboek staat in de OPSLAG, ondanks de 409', () => {
    const meta = opslag.lees(rapportId);
    const grootboek = meta.dossier?.opvolging;
    assert.ok(Array.isArray(grootboek) && grootboek.length === 1,
      `het grootboek draagt ${JSON.stringify(grootboek)}; zonder boeking is de grendel bij het `
      + 'volgende verzoek weer leeg en gaat dezelfde mail opnieuw');
    assert.equal(grootboek[0].actie, 'ONTVANGSTBEVESTIGING');
    assert.equal(grootboek[0].ok, false, 'de boeking hoort te melden dat de actie niet volledig lukte');
    assert.equal(grootboek[0].mail.ok, true, 'en dat de mail wél is uitgegaan');
  });

  test('het antwoord zegt dat de grendel staat; een beheerder mag niet denken dat niets is gebeurd', () => {
    assert.equal(eerste.json.geboekt, true);
    assert.match(String(eerste.json.waarom_geboekt || ''), /grootboek|opnieuw/i);
  });

  test('een tweede identiek verzoek stuurt GEEN tweede bericht', async () => {
    const tweede = await json(`/api/intern/beheer/niveaus/${rapportId}/opvolging`, {
      method: 'POST',
      body: JSON.stringify({ actie: 'ONTVANGSTBEVESTIGING', door: 'A. Toetser', contact: CONTACT }),
    });
    assert.equal(tweede.status, 409);
    assert.equal(isolatie.mail.verzonden.length, 1,
      `${isolatie.mail.verzonden.length} berichten na twee verzoeken. Dezelfde klant krijgt dezelfde `
      + 'mail twee keer; dat is het gat dat deze toets dekt.');
    /* DE GEMETEN WEIGERINGSTEKST, en niet de tekst die ik verwachtte. Met het
       grootboek in de opslag komt de actie al in `plan()` niet meer in `open`;
       `voerUit()` weigert daarom met 'staat niet open voor dit dossier' en
       bereikt de idempotentiegrendel ('al afgegaan') niet eens. Beide teksten
       zijn een geldige weigering; dat de tweede mail wegblijft, is de eis. */
    assert.match(String(tweede.json.waarom || ''), /niet open|al afgegaan/i);
    assert.equal(tweede.json.geboekt, false, 'een geweigerd tweede verzoek boekt niets bij');
  });

  test('en het plan meldt de actie daarna als GEDAAN', async () => {
    const p = await json(`/api/intern/beheer/niveaus/${rapportId}/opvolging`);
    const gedaan = (p.json.plan.gedaan || []).map((r) => r.actie);
    assert.ok(gedaan.includes('ONTVANGSTBEVESTIGING'),
      `het plan meldt gedaan=${JSON.stringify(gedaan)}; zonder grootboek in de opslag staat de `
      + 'actie weer open en gaat de mail opnieuw');
  });

  test('het grootboek is niet gegroeid van het tweede verzoek', () => {
    assert.equal(opslag.lees(rapportId).dossier.opvolging.length, 1);
  });
});

describe('een actie die NIETS heeft gedaan, blijft openstaan', () => {
  test('een geblokkeerde actie levert geen boeking op en wordt niet vastgelegd', async () => {
    const voor = opslag.lees(rapportId).dossier.opvolging.length;
    /* TECHNISCHE_REVIEW hangt aan de toestand ANALYSE_GEREED; het dossier staat
       op GEGEVENS_ONTVANGEN. Er gaat dus niets uit, en er hoort niets te worden
       geboekt — anders is de actie opgebruikt zonder dat zij heeft gedraaid. */
    const uit = await json(`/api/intern/beheer/niveaus/${rapportId}/opvolging`, {
      method: 'POST',
      body: JSON.stringify({ actie: 'TECHNISCHE_REVIEW', door: 'A. Toetser', contact: CONTACT }),
    });
    assert.equal(uit.status, 409);
    assert.equal(uit.json.geboekt ?? false, false, 'er is niets gebeurd, dus er hoort niets geboekt te zijn');
    assert.equal(opslag.lees(rapportId).dossier.opvolging.length, voor);
  });

  test('en die actie staat daarna nog in het plan', async () => {
    const p = await json(`/api/intern/beheer/niveaus/${rapportId}/opvolging`);
    const gedaan = (p.json.plan.gedaan || []).map((r) => r.actie);
    assert.equal(gedaan.includes('TECHNISCHE_REVIEW'), false,
      'een actie die niet heeft gedraaid mag niet als gedaan gelden');
  });
});

describe('de isolatie is niet doorbroken', () => {
  test('er is nul keer iets aan een weg naar buiten aangeboden', () => {
    assert.equal(isolatie.naarBuiten(), 0,
      `${isolatie.naarBuiten()} poging(en) naar buiten; de verzendweg van de geïsoleerde omgeving gooit`);
  });
});
