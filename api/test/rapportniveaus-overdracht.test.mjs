/* ============================================================================
   TOETS — DE OFFERTEKETEN OVER HTTP: DE ADAPTER, DE HISTORIE EN HET 422-ANTWOORD
   ----------------------------------------------------------------------------
   WAAROM DEZE TOETS NAAST `intern-niveaus.test.mjs` STAAT. Die bundel meet de
   ONTSLUITING: komt een verzoek bij de bibliotheek uit, staat de grendel
   ervoor, landt de uitkomst in de opslag. Deze bundel meet vier gaten die
   daarbinnen vielen en die met 49 groene toetsen onzichtbaar bleven.

   1. HET 422-ANTWOORD VAN DE PROJECTPRIJZEN WAS ALTIJD LEEG. De route riep
      `watOntbreekt()` aan zonder argument; die functie leidt haar lijst af uit
      de parameter `invoer`, dus bij een leeg object komt er
      `{ontbreekt: [], volledig: true}` terug. Nagemeten op een volledig
      gedimensioneerd dossier: 0 posten tegenover 10. Het enige antwoord dat
      een accountmanager vertelt WELKE prijzen hij moet invoeren, meldde dat
      alles volledig was.

   2. DE OFFERTEADAPTER ZAT IN GEEN ENKELE KETEN. `maakOfferteadapter()` had
      buiten zijn eigen toets nul aanroepers; generatienummering, ontdubbeling
      op regelhash en de status CONCEPT waren over HTTP niet te bereiken.

   3. HET DOSSIER DROEG ÉÉN SLEUTEL `offerte_overdracht`, en een tweede
      overdracht overschreef de eerste. Het gemeten schema houdt elke generatie
      apart en bevriest haar.

   4. HET DEALVELD WERD NOOIT NAGEKEKEN. De bestaande HTTP-toets stuurt de deal
      zelf als OBJECT en leest `overdracht.deal` nergens na — dus die 49 groene
      toetsen bewijzen dat veld niet. `String({id: …})` levert de letterlijke
      tekst van een objectafdruk, en daarmee vallen twee verschillende deals op
      één offerte samen.

   ER GAAT NIETS NAAR BUITEN: geen mail, geen CRM, geen netwerk behalve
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
const WERKMAP = mkdtempSync(join(tmpdir(), 'vibe-overdracht-'));
process.env.RAPPORT_OPSLAG = WERKMAP;

const express = (await import('express')).default;
const opslag = await import('../rapport/opslag.js');
const { maakNiveauRoutes } = await import('../rapport/intern-niveaus.js');
const { maakGeisoleerdeOmgeving } = await import('../rapport/opvolging.js');
const { maakBeheerRoutes, sleutelgrendel } = await import('../rapport/beheer.js');
const { GESPREK } = await import('../rapport/niveaus.js');
/* VOOR BLOK 5 — §14. `naarLead()` bouwt de lead zoals de keten hem bouwt, en
   `meetKeten()` is de laag die de directie leest. Beide worden NA het zetten
   van RAPPORT_OPSLAG geladen, net als `opslag.js` hierboven: keten.mjs laadt
   die module zelf opnieuw per wortel. */
const { naarLead } = await import('../rapport/leadmapping.js');
const { meetKeten, EINDPUNTEN } = await import('../../scripts/seo/analytics/keten.mjs');

/* Dezelfde kerngegevens als `intern-niveaus.test.mjs` en
   `niveauketen.test.mjs`. Met opzet dezelfde: twee fixtures voor dezelfde
   keten betekent dat er één een keer gaat afwijken zonder dat iemand weet
   welke de echte is. */
const KERN = [
  ['aansluiting', '3x80A'],
  ['transportvermogen_kw', 250],
  ['jaarverbruik_kwh', 480000],
  ['energiefacturen', { naam: 'jaarnota.pdf', bytes: 220000 }],
  ['kwartierdata', { naam: 'kwartier.csv', bytes: 1800000, regels: 35040 }],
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

const MODULESLEUTELS = [
  'samenvatting', 'locatieprofiel', 'gebouwkenmerken', 'dak', 'kansen',
  'subsidies', 'infrastructuur', 'wetgeving', 'initiatieven',
  'netbeheerder', 'praktijkcases', 'vervolgstappen',
];

let server;
let basis;
let rapportId;
let isolatie;

const metSleutel = { 'x-beheer-sleutel': SLEUTEL, 'content-type': 'application/json' };

async function vraag(pad, opties = {}) {
  const a = await fetch(`${basis}${pad}`, opties);
  let json = null;
  try { json = await a.json(); } catch { /* geen json */ }
  return { status: a.status, json };
}

const lichaam = (extra = {}) => JSON.stringify({
  door: 'A. Toetser', project: 'toets', projectprijzen: PROJECTPRIJZEN,
  analyse: { piek_kw: 310 }, ...extra,
});

/** Een dossier dat op BUSINESSCASE_GEREED staat met beide reviews. */
async function nieuwDossierMetReviews() {
  const id = opslag.nieuwId();
  opslag.maakAan(id, {
    vastgoedtype: 'kantoorpand', rol: 'eigenaar',
    straat: 'Utrechtseweg', huisnummer: '310', plaats: 'Arnhem',
    naam: 'Toets',
    kwalificatie: { heeft_zonnepanelen: false },
    herkomst_url: '/netcongestie',
    campagne: 'toets',
  });
  opslag.werkBij(id, {
    status: opslag.STATUS.GEREED,
    titel: 'Utrechtseweg 310',
    modules: MODULESLEUTELS.map((sleutel) => ({ sleutel, naam: sleutel, status: 'GEREED' })),
  });
  /* 1.200 m² IS EEN FIXTUREWAARDE en geen meting van een echt pand; de
     dakmodule draagt het oppervlak als kenmerk en de opbrengst als rekenstap,
     precies zoals een echte dakmodule dat doet. */
  writeFileSync(join(WERKMAP, id, 'rapport.json'), JSON.stringify({
    rapport_id: id,
    titel: 'Utrechtseweg 310',
    status: 'GEREED',
    aanvraag: { vastgoedtype: 'kantoorpand', rol: 'eigenaar' },
    modules: MODULESLEUTELS.map((sleutel) => ({
      sleutel, naam: sleutel, status: 'GEREED',
      ...(sleutel === 'dak' ? {
        blokken: [
          { soort: 'kenmerken', regels: [{ label: 'Dakoppervlak totaal', waarde: '1.200 m²' }] },
          { soort: 'rekenstap', stappen: [{ wat: 'Opbrengst bij 12° helling, 0° azimut (zuid)', getal: '938 kWh per kWp per jaar' }] },
        ],
      } : {}),
    })),
  }, null, 2));

  for (const [sleutel, waarde] of KERN) {
    const a = await vraag(`/api/intern/beheer/niveaus/${id}/gegeven`, {
      method: 'POST', headers: metSleutel, body: JSON.stringify({ sleutel, waarde, door: 'de toets' }),
    });
    assert.equal(a.status, 200, `gegeven '${sleutel}' werd geweigerd: ${JSON.stringify(a.json)}`);
  }
  for (const soort of ['technisch', 'financieel']) {
    const a = await vraag(`/api/intern/beheer/niveaus/${id}/review`, {
      method: 'POST', headers: metSleutel,
      body: JSON.stringify({ soort, door: soort === 'technisch' ? 'B. Techniek' : 'C. Financieel', akkoord: true }),
    });
    assert.equal(a.status, 200, `review '${soort}' werd geweigerd: ${JSON.stringify(a.json)}`);
  }
  /* DE KETEN LOOPT ÉÉN OVERGANG PER KEER. De overgangstabel laat geen sprong
     toe, en BUSINESSCASE_GEREED vraagt bovendien een VASTGELEGDE businesscase
     — de voorwaarde is letterlijk 'er is nog geen businesscase vastgelegd'.
     Deze reeks is daarom dezelfde als die van `intern-niveaus.test.mjs`. */
  for (const naar of [
    GESPREK.UITGENODIGD_VOOR_GEGEVENS, GESPREK.GEGEVENS_ONTVANGEN, GESPREK.ANALYSE_GEREED,
  ]) {
    const a = await vraag(`/api/intern/beheer/niveaus/${id}/verzet`, {
      method: 'POST', headers: metSleutel,
      body: JSON.stringify({ naar, waarom: 'de toets loopt de keten', door: 'de toets' }),
    });
    assert.equal(a.status, 200, `${naar} werd geweigerd: ${JSON.stringify(a.json)}`);
  }
  const leg = await vraag(`/api/intern/beheer/niveaus/${id}/businesscase`, {
    method: 'POST', headers: metSleutel, body: lichaam({}),
  });
  assert.equal(leg.status, 200, `vastleggen mislukte: ${JSON.stringify(leg.json).slice(0, 400)}`);
  const verzet = await vraag(`/api/intern/beheer/niveaus/${id}/verzet`, {
    method: 'POST', headers: metSleutel,
    body: JSON.stringify({ naar: GESPREK.BUSINESSCASE_GEREED, door: 'de toets' }),
  });
  assert.equal(verzet.status, 200, `de overgang werd geweigerd: ${JSON.stringify(verzet.json)}`);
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
  rapportId = await nieuwDossierMetReviews();
});

after(() => {
  try { server?.close(); } catch { /* al dicht */ }
  try { rmSync(WERKMAP, { recursive: true, force: true }); } catch { /* laat staan */ }
});

/* ============================================================================
   1 · HET 422-ANTWOORD NOEMT DE POSTEN DIE DIT DOSSIER NODIG HEEFT
   ========================================================================== */
describe('een afgewezen projectprijs levert de posten van DIT dossier', () => {
  test('een onbekende prijspost geeft 422 met de ontbrekende posten erbij', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/businesscase`, {
      method: 'POST', headers: metSleutel,
      body: lichaam({ projectprijzen: { verzonnen_post_per_kwp: 100 } }),
    });
    assert.equal(a.status, 422, `de route gaf ${a.status}: ${JSON.stringify(a.json).slice(0, 300)}`);
    assert.ok(a.json.ontbrekende_posten, 'het antwoord draagt geen ontbrekende_posten');
    assert.ok(a.json.ontbrekende_posten.ontbreekt.length > 0,
      'de lijst ontbrekende posten is LEEG en `volledig` staat op '
      + `${a.json.ontbrekende_posten.volledig}. Dat is het antwoord dat een accountmanager moet `
      + 'vertellen welke prijzen hij moet invoeren; leeg betekent hier "alles is volledig" terwijl '
      + 'het register ze alle op ONTBREEKT heeft staan.');
    assert.equal(a.json.ontbrekende_posten.volledig, false);
    const sleutels = a.json.ontbrekende_posten.ontbreekt.map((p) => p.sleutel);
    /* DE POSTEN HOREN BIJ DE DIMENSIONERING VAN DIT DOSSIER: zon en batterij
       zijn gedimensioneerd, dus hun posten staan erin. De EMS-post staat er
       NIET in, en dat is juist: dit dossier heeft `ems_aanwezig` niet
       aangeleverd, dus er is geen EMS-investering gedimensioneerd. Precies dat
       onderscheid is wat een lijst-op-maat van een vaste lijst scheidt. */
    for (const nodig of ['pv_investering_per_kwp', 'batterij_investering_per_kwh']) {
      assert.ok(sleutels.includes(nodig), `'${nodig}' staat niet in de lijst: ${sleutels.join(', ')}`);
    }
    assert.ok(!sleutels.includes('ems_investering_per_locatie'),
      'de lijst noemt de EMS-post terwijl dit dossier geen EMS heeft gedimensioneerd; dan is het '
      + 'geen lijst op maat maar een vaste lijst');
    assert.ok(a.json.ontbrekende_posten.hoe, 'de lijst hoort te zeggen WAT de aanroeper moet doen');
  });

  test('elke genoemde post bestaat werkelijk in het register', async () => {
    /* GEEN VERZONNEN SLEUTEL. Een post die niemand kan vullen, leest als een
       blokkade die er niet is. */
    const { laadPrijzen } = await import('../../scripts/rapport/financieel.mjs');
    const bekend = new Set(laadPrijzen().posten.map((p) => p.sleutel));
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/businesscase`, {
      method: 'POST', headers: metSleutel,
      body: lichaam({ projectprijzen: { verzonnen_post_per_kwp: 100 } }),
    });
    /* EERST DAT ER IETS TE METEN IS. Een lus over een lege lijst keurt alles
       goed; dat is precies hoe een haak nul keer treft en niets meet. */
    assert.ok(a.json.ontbrekende_posten.ontbreekt.length >= 3,
      `er staan ${a.json.ontbrekende_posten.ontbreekt.length} posten in de lijst; dan meet deze haak niets`);
    for (const p of a.json.ontbrekende_posten.ontbreekt) {
      assert.ok(bekend.has(p.sleutel), `'${p.sleutel}' bestaat niet in het prijsregister`);
    }
  });
});

/* ============================================================================
   2 · DE ADAPTER ZIT IN DE KETEN, EN DE HISTORIE BLIJFT STAAN
   ========================================================================== */
describe('de offerteroute gaat langs de adapter en bewaart elke generatie', () => {
  test('de eerste overdracht is generatie 1, met status CONCEPT', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/offerte`, {
      method: 'POST', headers: metSleutel, body: lichaam({ deal: 'DEAL-OVERDRACHT-1' }),
    });
    assert.equal(a.status, 200, `de overdracht werd geweigerd: ${JSON.stringify(a.json).slice(0, 400)}`);
    assert.equal(a.json.generatie, 1,
      'het antwoord draagt geen generatienummer; dan is de adapter niet aangeroepen en zijn de '
      + 'nummering, de ontdubbeling en de status CONCEPT over HTTP niet te bereiken');
    assert.equal(a.json.nieuwe_generatie, true);
    assert.equal(a.json.offerte.status, 'CONCEPT');
    assert.equal(a.json.offerte.verstuurd_op, null, 'de adapter heeft geen verstuurfunctie');
    assert.equal(a.json.offerte.modus, 'test');
    assert.equal(a.json.verstuurd, false);
    assert.equal(a.json.in_crm, false);
  });

  test('DEZELFDE overdracht opnieuw levert GEEN nieuwe generatie', async () => {
    /* Anders groeit het nummer bij elke klik en betekent het niets meer. */
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/offerte`, {
      method: 'POST', headers: metSleutel, body: lichaam({ deal: 'DEAL-OVERDRACHT-1' }),
    });
    assert.equal(a.status, 200, JSON.stringify(a.json).slice(0, 300));
    assert.equal(a.json.generatie, 1);
    assert.equal(a.json.nieuwe_generatie, false);
    assert.equal(a.json.generaties, 1, 'er staan twee generaties in het dossier voor één overdracht');
  });

  test('een GEWIJZIGDE overdracht wordt generatie 2 en WIST de eerste niet', async () => {
    /* HET GEMETEN GAT. Het dossier droeg één sleutel `offerte_overdracht`;
       een tweede overdracht overschreef de eerste, en daarmee was de vraag
       "welke offerte lag er bij de klant" uit de opslag niet te beantwoorden. */
    const gewijzigd = { ...PROJECTPRIJZEN, pv_investering_per_kwp: 640 };
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/offerte`, {
      method: 'POST', headers: metSleutel,
      body: lichaam({ deal: 'DEAL-OVERDRACHT-1', projectprijzen: gewijzigd }),
    });
    assert.equal(a.status, 200, JSON.stringify(a.json).slice(0, 300));
    assert.equal(a.json.generatie, 2,
      'een gewijzigde overdracht kreeg geen nieuw generatienummer');
    assert.equal(a.json.nieuwe_generatie, true);

    const dossier = opslag.lees(rapportId).dossier;
    assert.ok(Array.isArray(dossier.offerte_overdrachten),
      'het dossier draagt geen LIJST offerte_overdrachten; dan overschrijft elke overdracht de vorige');
    const vanDezeDeal = dossier.offerte_overdrachten.filter((g) => g.deal === 'DEAL-OVERDRACHT-1');
    assert.equal(vanDezeDeal.length, 2,
      `het dossier bewaart ${vanDezeDeal.length} generatie(s) van deze deal in plaats van 2`);
    assert.deepEqual(vanDezeDeal.map((g) => g.generatie), [1, 2]);
    assert.notEqual(vanDezeDeal[0].offerte_regelhash, vanDezeDeal[1].offerte_regelhash,
      'twee generaties met dezelfde regelhash horen één generatie te zijn');
    /* EN DE REGELS ZELF STAAN ER NIET IN: dat zou de bedragen van een klant in
       de opslag leggen, en zij zijn uit de businesscase opnieuw te bouwen. */
    for (const g of vanDezeDeal) {
      assert.equal(typeof g.regels, 'number', 'het dossier bewaart de offerteREGELS in plaats van een telling');
    }
  });

  test('het laatste veld `offerte_overdracht` blijft bestaan voor de attributieketen', () => {
    /* DE BESTAANDE SCHAKEL MAG NIET SNEUVELEN om een nieuwe toe te voegen.
       Het beheeroverzicht en de attributielaag lezen dit veld. */
    const d = opslag.lees(rapportId).dossier;
    assert.ok(d.offerte_overdracht, 'het veld offerte_overdracht is verdwenen');
    assert.equal(d.offerte_overdracht.generatie, 2, 'het laatste veld wijst niet naar de laatste generatie');
    assert.equal(d.offerte_overdracht.herkomst_url, '/netcongestie');
    assert.equal(d.offerte_overdracht.campagne, 'toets');
  });

  test('een tweede DEAL krijgt zijn eigen generatie 1', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/offerte`, {
      method: 'POST', headers: metSleutel, body: lichaam({ deal: 'DEAL-OVERDRACHT-2' }),
    });
    assert.equal(a.status, 200, JSON.stringify(a.json).slice(0, 300));
    assert.equal(a.json.generatie, 1, 'een andere deal erfde het generatienummer van de eerste');
    const d = opslag.lees(rapportId).dossier;
    assert.equal(d.offerte_overdrachten.filter((g) => g.deal === 'DEAL-OVERDRACHT-2').length, 1);
  });
});

/* ============================================================================
   3 · HET DEALVELD WORDT NAGEKEKEN
   ========================================================================== */
describe('het dealveld van de overdracht wijst één deal aan', () => {
  test('een deal als OBJECT met id levert de id en nooit een objectafdruk', async () => {
    /* Een CRM geeft een deal vaak als object terug. De route leest de
       aanduiding eruit; het contract weigert het object zelf. */
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/offerte`, {
      method: 'POST', headers: metSleutel,
      body: lichaam({ deal: { id: 'DEAL-UIT-OBJECT', naam: 'Toetsdeal' } }),
    });
    assert.equal(a.status, 200, JSON.stringify(a.json).slice(0, 400));
    assert.equal(a.json.overdracht.deal, 'DEAL-UIT-OBJECT',
      `de overdracht draagt ${JSON.stringify(a.json.overdracht.deal)} als dealaanduiding`);
    assert.equal(a.json.vastgelegd.deal, 'DEAL-UIT-OBJECT',
      'het dossier bewaart het ruwe dealobject in plaats van de aanduiding');
    assert.equal(typeof opslag.lees(rapportId).dossier.offerte_overdracht.deal, 'string');
  });

  test('een deal als object ZONDER aanduiding is 422 met de reden', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/offerte`, {
      method: 'POST', headers: metSleutel, body: lichaam({ deal: { naam: 'alleen een naam' } }),
    });
    assert.equal(a.status, 422,
      'een dealobject zonder aanduiding werd aangenomen; dan vallen twee verschillende deals op '
      + 'dezelfde offerte samen');
    assert.match(a.json.waarom, /deal/);
  });

  test('twee verschillende dealobjecten krijgen twee verschillende aanduidingen', async () => {
    const een = await vraag(`/api/intern/beheer/niveaus/${rapportId}/offerte`, {
      method: 'POST', headers: metSleutel, body: lichaam({ deal: { id: 42 } }),
    });
    const twee = await vraag(`/api/intern/beheer/niveaus/${rapportId}/offerte`, {
      method: 'POST', headers: metSleutel, body: lichaam({ deal: { id: 99 } }),
    });
    assert.equal(een.status, 200, JSON.stringify(een.json).slice(0, 200));
    assert.equal(twee.status, 200, JSON.stringify(twee.json).slice(0, 200));
    assert.notEqual(een.json.overdracht.deal, twee.json.overdracht.deal,
      `beide deals kregen de aanduiding ${JSON.stringify(een.json.overdracht.deal)}`);
    const d = opslag.lees(rapportId).dossier;
    const dealsInHistorie = new Set(d.offerte_overdrachten.map((g) => g.deal));
    assert.ok(dealsInHistorie.has('42') && dealsInHistorie.has('99'),
      `de historie draagt de deals ${[...dealsInHistorie].join(', ')}`);
  });

  test('een deal als lijst wordt geweigerd', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/offerte`, {
      method: 'POST', headers: metSleutel, body: lichaam({ deal: ['DEAL-1'] }),
    });
    assert.equal(a.status, 422);
  });
});

/* ============================================================================
   4 · DE CONFIGURATIE REIST OVER HTTP MEE
   ========================================================================== */
describe('de configuratie van §55 is over HTTP te bereiken', () => {
  test('een bedrijfsgrootte levert een subsidiebedrag in de vastlegging', async () => {
    /* HET ANTWOORD VAN DE POST DRAAGT DE SAMENVATTING, en die is ook wat er in
       het dossier belandt. Een subsidiebedrag dat alleen in een vluchtig
       antwoord zou staan, is bij een geschil niet navraagbaar. */
    const zonder = await vraag(`/api/intern/beheer/niveaus/${rapportId}/businesscase`, {
      method: 'POST', headers: metSleutel, body: lichaam({}),
    });
    assert.equal(zonder.status, 200, JSON.stringify(zonder.json).slice(0, 300));
    assert.equal(zonder.json.businesscase.subsidie, null,
      'zonder bedrijfsgrootte hoort er GEEN subsidiebedrag te staan; null is hier iets anders dan nul');

    const met = await vraag(`/api/intern/beheer/niveaus/${rapportId}/businesscase`, {
      method: 'POST', headers: metSleutel, body: lichaam({ bedrijfsgrootte: 'mkb' }),
    });
    assert.equal(met.status, 200, JSON.stringify(met.json).slice(0, 300));
    assert.ok(typeof met.json.businesscase.subsidie === 'number' && met.json.businesscase.subsidie > 0,
      `de bedrijfsgrootte uit het verzoek komt niet bij de rekenkern aan: subsidie = `
      + `${JSON.stringify(met.json.businesscase.subsidie)}`);
    assert.equal(opslag.lees(rapportId).dossier.businesscase.subsidie, met.json.businesscase.subsidie,
      'het subsidiebedrag staat niet in het dossier');
  });

  test('een opgegeven netbeheertarief en financiering komen in de vastlegging', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/businesscase`, {
      method: 'POST', headers: metSleutel,
      body: lichaam({
        netbeheertarief: { euro_per_kw_per_jaar: 42, door: 'D. Directie', bron: 'tariefblad netbeheerder 2026' },
        financiering: { rentevoet: 0.05, looptijd_jaar: 10, door: 'D. Directie' },
      }),
    });
    assert.equal(a.status, 200, JSON.stringify(a.json).slice(0, 300));
    assert.equal(a.json.businesscase.vermogensbesparing_per_jaar, 62 * 42,
      '62 kW à 42 euro is met de hand 2.604 euro per jaar');
    assert.ok(a.json.businesscase.financiering_per_jaar > 0,
      'de financieringsvoorwaarden uit het verzoek komen niet aan');
  });

  test('een onbruikbare parameter uit het verzoek geeft 422 en geen uitkomst', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/businesscase`, {
      method: 'POST', headers: metSleutel,
      body: lichaam({ parameters: { disconteringsvoet: 0.9 } }),
    });
    assert.equal(a.status, 422,
      'een disconteringsvoet van 90 % werd aangenomen; dan rekent de uitkomst onder een voorwaarde '
      + 'die buiten elke grens valt');
  });

  test('de twintig onderwerpen staan in het antwoord en de korte vorm in het dossier', async () => {
    const a = await vraag(`/api/intern/beheer/niveaus/${rapportId}/businesscase`, {
      method: 'POST', headers: metSleutel, body: lichaam({ bedrijfsgrootte: 'mkb' }),
    });
    assert.equal(a.status, 200);
    assert.ok(a.json.dekking, 'het antwoord draagt de dekking van §8 niveau 3 niet');
    assert.equal(a.json.dekking.regels.length, 20);
    for (const r of a.json.dekking.regels) {
      assert.ok(r.onderwerp && r.status, `een dekkingsregel zonder onderwerp of status: ${JSON.stringify(r)}`);
    }
    /* IN HET DOSSIER DE KORTE VORM: een telling en de onderwerpen zonder
       waardering. De volledige tabel zou de opslag onnodig zwaar maken. */
    const bewaard = opslag.lees(rapportId).dossier.businesscase.onderwerpen;
    assert.ok(bewaard, 'het dossier bewaart de dekking niet');
    assert.equal(bewaard.van, 20);
    assert.ok(Array.isArray(bewaard.zonder_waardering));
    assert.ok(!Object.hasOwn(bewaard, 'regels'), 'het dossier bewaart de volledige tabel');
  });
});

/* ============================================================================
   5 · §14 — DE ACQUISITIEBRON BIJ DE LEAD, DE BUSINESSCASE ÉN DE OFFERTE
   ----------------------------------------------------------------------------
   §14 van de Final Activation Order eist: *"Bewijs dat de oorspronkelijke
   acquisitiebron teruggevonden kan worden bij de lead, businesscase en
   offerte."*

   DIT BLOK MEET DIE DRIE OVER ÉÉN ECHTE KETEN. De rapportage in deze bundel is
   aangemaakt met `herkomst_url: '/netcongestie'` en `campagne: 'toets'`
   (zie `nieuwDossierMetReviews()`), en is daarna over HTTP langs alle
   overgangen gegaan tot en met de offerte-overdracht. Er is dus precies één
   dossier waarop alle drie de vragen gelijktijdig te stellen zijn.

   WAT ER GEMETEN IS OP 5 DECEMBER 2026, vóór de reparatie:

     lead         `velden.herkomst_url` en `velden.campagne`   WEL
     offerte      `offerte_overdracht.herkomst_url`            WEL
     businesscase —                                            NIET

   Twaalf velden in de vastgelegde businesscase, geen enkele over herkomst.
   Gevolg: de vraag "welke landingspagina levert businesscases op" was uit de
   opslag niet te beantwoorden, terwijl zij één schakel eerder en één schakel
   later wél sluit. `scripts/seo/analytics/keten.mjs` meldde schakel 5
   ondertussen als SLUITEND — die schakel kijkt of er een businesscase IS, niet
   of de bron er nog in zit. Dat is het soort poort dat geen defect kan vinden.

   DRIE AFZONDERLIJKE TOETSEN EN NIET ÉÉN. Zouden zij samen in één assertie
   staan, dan zegt een rode uitslag "de attributie is stuk" zonder te zeggen
   waar — en de reparatie zit per eindpunt op een andere plek.
   ========================================================================== */
describe('de acquisitiebron is bij alle drie de eindpunten terug te vinden', () => {
  test('bij de LEAD', () => {
    const meta = opslag.lees(rapportId);
    const lead = naarLead({
      rapport_id: meta.rapport_id,
      aanvraag: meta.aanvraag || {},
      contact: null,
      rapport: { modules: meta.modules || [], titel: meta.titel || null },
      correlatie: null,
    });
    assert.equal(lead.velden.herkomst_url?.waarde, '/netcongestie',
      'de lead draagt de bronpagina niet; een verkoper ziet dan niet waar deze aanvraag vandaan kwam');
    assert.equal(lead.velden.campagne?.waarde, 'toets',
      'de campagneparameter komt niet tot de lead');
  });

  test('bij de BUSINESSCASE', () => {
    const bc = opslag.lees(rapportId).dossier.businesscase;
    assert.ok(bc, 'er is geen vastgelegde businesscase; deze toets meet dan niets');
    assert.equal(bc.herkomst_url, '/netcongestie',
      'de vastgelegde businesscase draagt de bronpagina niet. De lead draagt hem en de '
      + 'offerte-overdracht draagt hem; de schakel ERTUSSEN laat hem vallen, en §14 eist hem bij '
      + 'alle drie. Zonder dit veld is "welke landingspagina levert businesscases op" uit de '
      + 'opslag niet te beantwoorden');
    assert.equal(bc.campagne, 'toets',
      'de campagneparameter komt niet tot de vastgelegde businesscase');
    assert.ok(Object.hasOwn(bc, 'intentie'),
      'de zoekintentie staat niet in de vastlegging; dan is de VRAAG van de bezoeker bij de '
      + 'businesscase niet meer bekend');
  });

  test('bij de OFFERTE, en met dezelfde veldnamen als de businesscase', () => {
    const o = opslag.lees(rapportId).dossier.offerte_overdracht;
    assert.ok(o, 'er is geen vastgelegde overdracht; deze toets meet dan niets');
    assert.equal(o.herkomst_url, '/netcongestie');
    assert.equal(o.campagne, 'toets');
    /* DEZELFDE NAMEN BIJ BEIDE. Twee lagen die hetzelfde feit onder een andere
       naam bewaren, zijn met een vertaaltabel te verbinden — en die tabel gaat
       een keer verkeerd staan. */
    const bc = opslag.lees(rapportId).dossier.businesscase;
    for (const veld of ['herkomst_url', 'campagne', 'intentie']) {
      assert.ok(Object.hasOwn(o, veld) && Object.hasOwn(bc, veld),
        `'${veld}' staat niet onder dezelfde naam in de businesscase én de overdracht`);
    }
  });

  test('de ketenmeting ziet de bron bij alle drie, en meldt geen breuk', async () => {
    /* DE MEETLAAG ZELF, en niet alleen de opslag. `keten.mjs` is wat de
       directie leest; een gerepareerde opslag met een meetlaag die het niet
       ziet, levert geen bewijs. */
    const m = await meetKeten({ wortel: WERKMAP });
    const rij = m.rapportages.find((r) => r.rapport_id === rapportId);
    assert.ok(rij, 'de ketenmeting vindt deze rapportage niet');
    assert.equal(rij.acquisitiebron.bron, '/netcongestie');
    for (const eindpunt of EINDPUNTEN) {
      assert.equal(rij.acquisitiebron[eindpunt].draagt, true,
        `de ketenmeting ziet de bron niet bij ${eindpunt}: ${rij.acquisitiebron[eindpunt].grond}`);
    }
    assert.equal(rij.acquisitiebron.sluit, true, rij.acquisitiebron.grond);
    assert.equal(m.acquisitiebron_valt_uit, 0,
      `de ketenmeting meldt ${m.acquisitiebron_valt_uit} rapportage(s) waar de bron uitvalt`);
    for (const eindpunt of EINDPUNTEN) {
      assert.equal(m.acquisitiebron_per_eindpunt[eindpunt].valt_uit, 0,
        `bij ${eindpunt} valt de bron uit: `
        + JSON.stringify(m.acquisitiebron_per_eindpunt[eindpunt].valt_uit_op));
    }
  });
});
