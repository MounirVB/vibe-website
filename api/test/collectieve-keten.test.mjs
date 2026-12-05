/* ============================================================================
   TOETS — DE COLLECTIEVE KETEN OVER HTTP (FA §15)
   ----------------------------------------------------------------------------
   §15: "De energy-hubgebruikersreis bereikt volgens het onderliggende bewijs
   niet het volledige commerciële vervolgtraject. Los dit op."

   WAAROM DEZE TOETS NAAST `scripts/rapport/test/collectief.test.mjs` STAAT. Die
   bundel meet de LAAG: de vereisten, de gegevens, de voorbehouden. Deze bundel
   meet de REIS, en dat is een ander ding. Het gemeten defect zat in de laag
   maar werd ZICHTBAAR op de route:

     POST /api/intern/beheer/niveaus/:id/businesscase
       vóór de reparatie  HTTP 409 — "dit dossier staat op niveau 2
                          (Individuele verdieping); een businesscase vraagt
                          niveau 3"
       na de reparatie    HTTP 200 met een vastgelegde collectieve businesscase

   en daarachter weigerde de offerteroute met 'er is nog geen businesscase
   vastgelegd'. Een toets die alleen `stand()` meet, had dat nooit gezien —
   `api/rapport/intern-niveaus.js` leest het rapportobject in een ANDERE vorm
   dan `engine.mjs` het oplevert, en precies daar had de reparatie stil kunnen
   falen.

   DE GEGEVENS ZIJN SYNTHETISCH. Geen echte klant, geen echt bedrijventerrein,
   geen prijs van Vibe Energy: `projectprijzen` zijn projectprijzen van deze
   toets. Er gaat niets naar buiten — geen mail, geen CRM, geen netwerk behalve
   127.0.0.1 op een door het besturingssysteem gekozen poort.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

const SLEUTEL = randomBytes(36).toString('base64url');

/* De opslagmap moet VOOR de import van `opslag.js` vaststaan: die leest
   `RAPPORT_OPSLAG` bij het laden van de module. */
const WERKMAP = mkdtempSync(join(tmpdir(), 'vibe-collectief-'));
process.env.RAPPORT_OPSLAG = WERKMAP;

const express = (await import('express')).default;
const opslag = await import('../rapport/opslag.js');
const { maakNiveauRoutes } = await import('../rapport/intern-niveaus.js');
const { maakGeisoleerdeOmgeving } = await import('../rapport/opvolging.js');
const { maakBeheerRoutes, sleutelgrendel } = await import('../rapport/beheer.js');
const { GESPREK } = await import('../rapport/niveaus.js');
const { NIVEAU } = await import('../../scripts/rapport/niveaus.mjs');
const { COLLECTIEVE_NIVEAULABEL } = await import('../../scripts/rapport/collectief.mjs');

/* DE MODULES VAN EEN GEBIEDSRAPPORTAGE. `dak` en `gebouwkenmerken` staan er met
   opzet NIET in: `MODULES` in scripts/rapport/modules.mjs sluit ze uit voor
   `entiteit: 'gebied'`. Zou deze fixture ze toch opvoeren, dan meet de toets
   een rapportage die de engine nooit oplevert — en dan bewijst een groene
   uitslag niets over de echte reis. */
const GEBIEDSMODULES = [
  'samenvatting', 'locatieprofiel', 'gebied', 'kansen', 'subsidies',
  'infrastructuur', 'wetgeving', 'initiatieven', 'netbeheerder',
  'praktijkcases', 'vervolgstappen',
];

/* De collectieve opgave van een parkmanager. Geen individuele aansluitwaarde
   van een deelnemer — §15 verbiedt die te verzinnen, en dit formulier vraagt
   hem dus ook niet. */
const COLLECTIEVE_GEGEVENS = [
  ['deelnemers', [
    { naam: 'Deelnemer A', soort: 'logistiek', eigen_aansluiting: true, doet_mee: true },
    { naam: 'Deelnemer B', soort: 'productie', eigen_aansluiting: true, doet_mee: true },
    { naam: 'Deelnemer C', soort: 'kantoor', doet_mee: true },
  ]],
  ['gezamenlijk_verbruik_kwh', 4200000],
  ['gezamenlijke_piek_kw', 900],
  ['collectief_transportvermogen_kw', 750],
  ['collectieve_opwek_kwp', 450],
  ['collectieve_batterij_kwh', 0],
  ['gezamenlijke_ems_sturing', 'niet_aanwezig'],
];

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

let server;
let basis;
let isolatie;

const metSleutel = { 'x-beheer-sleutel': SLEUTEL, 'content-type': 'application/json' };

async function vraag(pad, opties = {}) {
  const a = await fetch(`${basis}${pad}`, opties);
  let json = null;
  try { json = await a.json(); } catch { /* geen json */ }
  return { status: a.status, json };
}

/**
 * Een collectief dossier, met of zonder de collectieve gegevens.
 *
 * `rapport.json` draagt het vastgoedtype op het TOPNIVEAU, zoals `stelSamen()`
 * in engine.mjs het oplevert — én onder `aanvraag`, zoals de terugvalvorm van
 * `rapportUit(meta)` het leest. Beide vormen bestaan in deze boom.
 */
async function nieuwCollectiefDossier({ metGegevens = true, type = 'bedrijventerrein' } = {}) {
  const id = opslag.nieuwId();
  opslag.maakAan(id, {
    vastgoedtype: type, rol: 'parkmanager', gemeente: 'Arnhem',
    bedrijventerrein: 'Kleefse Waard',
    kwalificatie: { collectief_onderzoeken: true, netbeperking: true },
    herkomst_url: '/energy-hubs',
    campagne: 'toets-collectief',
    synthetisch: true,
  });
  opslag.werkBij(id, {
    status: opslag.STATUS.GEREED,
    titel: 'Energie-inzicht Arnhem',
    modules: GEBIEDSMODULES.map((sleutel) => ({ sleutel, naam: sleutel, status: 'GEREED' })),
  });
  writeFileSync(join(WERKMAP, id, 'rapport.json'), JSON.stringify({
    rapport_id: id,
    titel: 'Energie-inzicht Arnhem',
    status: 'GEREED',
    vastgoedtype: type,
    aanvraag: { vastgoedtype: type, rol: 'parkmanager', gemeente: 'Arnhem' },
    modules: GEBIEDSMODULES.map((sleutel) => ({ sleutel, naam: sleutel, status: 'GEREED' })),
  }, null, 2));

  if (metGegevens) {
    for (const [sleutel, waarde] of COLLECTIEVE_GEGEVENS) {
      const a = await vraag(`/api/intern/beheer/niveaus/${id}/gegeven`, {
        method: 'POST', headers: metSleutel,
        body: JSON.stringify({ sleutel, waarde, door: 'de parkmanager' }),
      });
      assert.equal(a.status, 200,
        `het collectieve gegeven '${sleutel}' werd geweigerd: ${JSON.stringify(a.json)}`);
    }
  }
  return id;
}

before(async () => {
  const app = express();
  app.use(express.json({ limit: '4mb' }));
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
});

after(() => {
  try { server?.close(); } catch { /* al dicht */ }
  try { rmSync(WERKMAP, { recursive: true, force: true }); } catch { /* laat staan */ }
});

/* ==========================================================================
   1 · DE REIS DIE DOODLIEP
   ========================================================================== */
describe('de collectieve reis bereikt het volledige vervolgtraject', () => {
  test('de stand van een collectief dossier noemt zich collectief', async () => {
    const id = await nieuwCollectiefDossier();
    const a = await vraag(`/api/intern/beheer/niveaus/${id}`, { headers: metSleutel });
    assert.equal(a.status, 200);
    const s = a.json.stand || a.json;
    assert.equal(s.niveau, NIVEAU.BUSINESSCASE,
      `het dossier staat op niveau ${s.niveau} (${s.niveaulabel}) in plaats van 3; `
      + `nog nodig: ${JSON.stringify((s.nog_nodig || []).map((v) => v.sleutel))}`);
    assert.equal(s.niveaulabel, COLLECTIEVE_NIVEAULABEL[NIVEAU.BUSINESSCASE]);
  });

  test('de businesscaseroute geeft 200 en niet langer 409', async () => {
    const id = await nieuwCollectiefDossier();
    for (const naar of [GESPREK.UITGENODIGD_VOOR_GEGEVENS, GESPREK.GEGEVENS_ONTVANGEN,
      GESPREK.ANALYSE_GEREED]) {
      const v = await vraag(`/api/intern/beheer/niveaus/${id}/verzet`, {
        method: 'POST', headers: metSleutel,
        body: JSON.stringify({ naar, waarom: 'de toets loopt de collectieve keten', door: 'de toets' }),
      });
      assert.equal(v.status, 200, `${naar} werd geweigerd: ${JSON.stringify(v.json)}`);
    }

    /* EERST DE VOLLEDIGE UITKOMST VIA DE GET. Die draagt de dimensies en het
       niveaulabel; de POST legt met opzet alleen een SAMENVATTING vast, zodat
       het dossier licht blijft. Twee routes, twee vormen, en beide horen bij de
       reparatie: het label en de maat zitten in de ene, de vastlegging en de
       bedragen in de andere. */
    const vol = await vraag(`/api/intern/beheer/niveaus/${id}/businesscase`, { headers: metSleutel });
    assert.equal(vol.status, 200,
      `de collectieve businesscase werd geweigerd met ${vol.status}: ${JSON.stringify(vol.json).slice(0, 400)}`);
    const uit = vol.json.businesscase;
    assert.equal(uit.niveau, NIVEAU.BUSINESSCASE);
    assert.match(uit.niveaulabel, /collectieve/i);

    /* DE MAAT IS NIET LEEG. Een niveau 3 dat niets dimensioneert, is een label
       en geen businesscase — §34: de maatstaf is een betrouwbare rapportage en
       niet een bereikte status. */
    assert.equal(uit.dimensies.peakshaving.ok, true,
      `peak shaving is niet gedimensioneerd: ${uit.dimensies.peakshaving.waarom}`);
    assert.ok(uit.dimensies.peakshaving.piek_na_kw < uit.dimensies.peakshaving.piek_nu_kw);

    /* EN DE VOORBEHOUDEN REIZEN MEE TOT HIER. */
    assert.ok((uit.voorbehouden || []).some((v) => v.vereiste === 'groepstransportovereenkomst'),
      'de businesscase zwijgt over het collectieve contractrecht');
    assert.ok((uit.voorbehouden || []).some((v) => v.vereiste === 'individuele_aansluitgegevens'));

    /* DAN DE VASTLEGGING, MET PROJECTPRIJZEN. Dit is de route die vóór de
       reparatie HTTP 409 gaf met 'dit dossier staat op niveau 2'. */
    const bc = await vraag(`/api/intern/beheer/niveaus/${id}/businesscase`, {
      method: 'POST', headers: metSleutel,
      body: JSON.stringify({ door: 'A. Toetser', project: 'toets-hub', projectprijzen: PROJECTPRIJZEN }),
    });
    assert.equal(bc.status, 200,
      `de collectieve businesscase werd niet vastgelegd (${bc.status}): ${JSON.stringify(bc.json).slice(0, 400)}`);
    const vastgelegd = bc.json.businesscase;
    assert.equal(vastgelegd.niveau, NIVEAU.BUSINESSCASE);
    assert.ok(Number.isFinite(vastgelegd.investering) && vastgelegd.investering > 0,
      `er staat geen bedrag in de vastgelegde collectieve businesscase: ${vastgelegd.investering}`);
    assert.ok((vastgelegd.voorbehouden || []).length > 0,
      'de vastgelegde businesscase draagt geen voorbehouden');
    assert.match(bc.json.stand.niveaulabel, /collectieve/i,
      'de stand na vastleggen noemt een individueel niveau');
  });

  test('de offerte-overdracht van een collectief levert regels en een controletotaal', async () => {
    const id = await nieuwCollectiefDossier();
    for (const naar of [GESPREK.UITGENODIGD_VOOR_GEGEVENS, GESPREK.GEGEVENS_ONTVANGEN,
      GESPREK.ANALYSE_GEREED]) {
      await vraag(`/api/intern/beheer/niveaus/${id}/verzet`, {
        method: 'POST', headers: metSleutel,
        body: JSON.stringify({ naar, waarom: 'de toets', door: 'de toets' }),
      });
    }
    for (const soort of ['technisch', 'financieel']) {
      const r = await vraag(`/api/intern/beheer/niveaus/${id}/review`, {
        method: 'POST', headers: metSleutel,
        body: JSON.stringify({ soort, door: `${soort}e reviewer`, akkoord: true }),
      });
      assert.equal(r.status, 200, `review '${soort}': ${JSON.stringify(r.json)}`);
    }
    const leg = await vraag(`/api/intern/beheer/niveaus/${id}/businesscase`, {
      method: 'POST', headers: metSleutel,
      body: JSON.stringify({ door: 'A. Toetser', project: 'toets-hub', projectprijzen: PROJECTPRIJZEN }),
    });
    assert.equal(leg.status, 200, `vastleggen mislukte: ${JSON.stringify(leg.json).slice(0, 300)}`);
    const naarGereed = await vraag(`/api/intern/beheer/niveaus/${id}/verzet`, {
      method: 'POST', headers: metSleutel,
      body: JSON.stringify({ naar: GESPREK.BUSINESSCASE_GEREED, door: 'de toets' }),
    });
    assert.equal(naarGereed.status, 200, JSON.stringify(naarGereed.json));

    const off = await vraag(`/api/intern/beheer/niveaus/${id}/offerte`, {
      method: 'POST', headers: metSleutel,
      body: JSON.stringify({
        door: 'A. Toetser', deal: `collectief-${id}`,
        project: 'toets-hub', projectprijzen: PROJECTPRIJZEN,
      }),
    });
    assert.equal(off.status, 200,
      `de collectieve offerte-overdracht werd geweigerd: ${JSON.stringify(off.json).slice(0, 400)}`);
    const o = off.json.overdracht;
    assert.ok(o.regels.length > 0, 'de overdracht draagt geen enkele offerteregel');
    assert.ok(Number.isFinite(o.controletotaal_excl) && o.controletotaal_excl > 0,
      `het controletotaal is geen bruikbaar bedrag: ${o.controletotaal_excl}`);
  });
});

/* ==========================================================================
   2 · DE WEIGERING BLIJFT EEN WEIGERING ALS ER NIETS IS AANGELEVERD
   ========================================================================== */
describe('een leeg collectief dossier wordt nog steeds geweigerd', () => {
  test('zonder collectieve gegevens blijft de businesscase 409 met de collectieve reden', async () => {
    /* DE TEGENPROEF. Zou de reparatie niveau 3 onvoorwaardelijk toekennen aan
       elke gebiedsaanvraag, dan was de poort weg in plaats van verlegd — en dan
       zou een rapportage zonder enige opgave een businesscase opleveren. */
    const id = await nieuwCollectiefDossier({ metGegevens: false });
    const a = await vraag(`/api/intern/beheer/niveaus/${id}/businesscase`, {
      method: 'POST', headers: metSleutel,
      body: JSON.stringify({ door: 'A. Toetser', project: 'toets-hub', projectprijzen: PROJECTPRIJZEN }),
    });
    assert.equal(a.status, 409,
      `een leeg collectief dossier leverde HTTP ${a.status}: ${JSON.stringify(a.json).slice(0, 300)}`);
    assert.match(String(a.json.waarom), /collectieve|gebiedsverkenning/i,
      'de weigering van een collectief dossier noemt een individueel niveau');
    assert.ok((a.json.nog_nodig || []).length > 0,
      'de weigering noemt niet wat er nog nodig is');
  });

  test('een individueel gegeven op een collectief dossier vervult geen collectieve vereiste', async () => {
    /* `valideer()` kent alle sleutels, dus dit gegeven wordt AANGENOMEN — maar
       het mag niets openen: niveau 3 van een collectief hangt niet aan een
       aansluiting van één pand. */
    const id = await nieuwCollectiefDossier({ metGegevens: false });
    const g = await vraag(`/api/intern/beheer/niveaus/${id}/gegeven`, {
      method: 'POST', headers: metSleutel,
      body: JSON.stringify({ sleutel: 'aansluiting', waarde: '3x80A', door: 'de toets' }),
    });
    assert.equal(g.status, 200, 'een geldig gegeven hoort te worden aangenomen');
    const a = await vraag(`/api/intern/beheer/niveaus/${id}`, { headers: metSleutel });
    const s = a.json.stand || a.json;
    assert.equal(s.niveau, NIVEAU.EERSTE_ANALYSE,
      'een individuele aansluiting heeft een collectief niveau geopend');
  });
});
