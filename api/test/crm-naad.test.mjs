/* ============================================================================
   TOETS — DE CRM-NAAD: EEN LEAD DIE NIET BESTAAT, TELT NIET MEE
   ----------------------------------------------------------------------------
   §13. Deze toets bestaat omdat de CRM-adapter zijn EIGEN uitspraak negeerde.
   `beoordeelAntwoord()` keurde een HTTP 200 zonder leadId correct af — en de
   boekhouding eromheen deed alsof er een lead was. Zes gemeten gaten, elk met
   een eigen geval hieronder:

     19    `geregistreerd.push()` stond VÓÓR de ok-controle, dus droeg de lijst
           die 'geregistreerd' heet ook de AFGEKEURDE pogingen. Vijf lezers
           tellen RIJEN in die lijst (scripts/start.mjs, de twee browsertests,
           scripts/dev-server.mjs en api/rapport/beheer.js), dus gaven beide
           faalgevallen "1 lead(s) vastgelegd" bij NUL leads.
     20    `zetStatus()` las een AFWEZIGE stand als `LEADSTATUS[0]`, dus ging
           een lead vooruit die nooit was geregistreerd — of wiens registratie
           juist was AFGEKEURD. Gemeten: `→RAPPORTAGE_GELEVERD` bij nul leads.
     B-03  het bezwaar 'al geleverd' blokkeerde de HELE actie 1, en dat is de
           enige actie die de leadfasen 1 en 2 schrijft. Elke succesvol
           geleverde lead bleef daardoor op fase 0 en de fasen 3, 4 en 5
           werden door `magOvergaan()` geweigerd.
     B-07  het verzoek droeg van 23 leadvelden maar VIJF waarden; achttien
           reisden mee als KLASSE zonder FEIT.
     B-09  de idempotentiesleutel werd berekend en meegestuurd, maar nooit
           geraadpleegd: twee leads op één sleutel.
     B-10  `if (!body.leadId)` is een waarheidstoets, dus passeerden `[]`, `{}`
           en `true` en maakte `String()` er '[object Object]' van.

   WAT DEZE TOETS NIET MEET, en dat hoort erbij: het echte leadeindpunt op
   `dashboard.vibeenergy.nl`. Daar is geen toegang toe en `CRM_MODUS=live`
   staat hier nergens. Waar een LIVE PAD nodig is, gaat dat via
   `maakCrmAdapter({ modus: 'live', verstuur })`: die `verstuur` VERVANGT
   `verstuurEcht` volledig, dus gaat er geen enkel verzoek het netwerk op. De
   stub bootst `verstuurEcht` na door exact `beoordeelAntwoord(httpOk, body)`
   terug te geven, zoals die functie zelf doet.

   DE MODULES WORDEN ALS NAAMRUIMTE GEÏMPORTEERD en niet met `import {}`. Dat
   is geen stijl maar een eis van deze toets: een ONTBREKENDE export hoort te
   falen op de assertie die hem nodig heeft, met de reden erbij — niet op een
   linkfout die het hele bestand omlegt en elke oorzaak verbergt.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

const crmmod = await import('../adapters/crm.js');
const opvmod = await import('../rapport/opvolging.js');
const { naarLead, magOvergaan } = await import('../rapport/leadmapping.js');
const { LEADSTATUS } = await import('../../scripts/rapport/contracten.mjs');
const { GESPREK, nieuwDossier } = await import('../rapport/niveaus.js');

const { maakCrmAdapter, beoordeelAntwoord, naarVerzoek } = crmmod;
const { plan, voerUit, grootboek, openstaandeFouten, maakGeisoleerdeOmgeving } = opvmod;

/* Het adres staat onder `.invalid`, door RFC 2606 gereserveerd. Een fixture
   met een adres dat zou kunnen bestaan, is een fixture die op een dag iemand
   bereikt. */
const CONTACT = { naam: 'A. Aanvrager', email: 'aanvrager@voorbeeld.invalid', telefoon: '0612345678', organisatie: 'Voorbeeld BV' };
const KWAL = { heeft_zonnepanelen: false };
const T0 = Date.parse('2026-12-03T10:00:00.000Z');

/* ----------------------------------------------------------------- fixtures */

/** Een verzendweg die exact doet wat `verstuurEcht()` doet, zonder netwerk. */
function antwoordt(httpOk, body) {
  return async () => beoordeelAntwoord(httpOk, body);
}

/** Een lead met zoveel velden als een echte rapportage oplevert. */
function proeflead(rapport_id = 'R-NAAD') {
  return naarLead({
    rapport_id,
    correlatie: 'cor-naad',
    aanvraag: {
      vastgoedtype: 'kantoorpand',
      rol: 'eigenaar',
      intentie: 'netcongestie',
      doelstelling: 'uitbreiden',
      herkomst_url: '/netcongestie',
      campagne: 'naadtoets',
    },
    contact: CONTACT,
    rapport: {
      titel: 'Utrechtseweg 310',
      dataversie: 'VR-2026-0001',
      pand_id: '0202100000000001',
      matchkwaliteit: 'A',
      adres: { adresregel: 'Utrechtseweg 310, Arnhem' },
      gemeente: { naam: 'Arnhem', provincie: 'Gelderland' },
      modules: [
        {
          sleutel: 'gebouwkenmerken',
          status: 'GEREED',
          blokken: [{
            regels: [
              { label: 'Bouwjaar', waarde: 1978, bron: 'BAG' },
              { label: 'Gebruiksdoel', waarde: 'kantoorfunctie', bron: 'BAG' },
              /* NIET 4200: dat is de standaard `elapsed_ms` in naarVerzoek(), en
                 dan vindt de zoektocht naar deze waarde die van een ander veld.
                 Gemeten: met 4200 meldde de toets 17 velden zonder feit in
                 plaats van 18. */
              { label: 'Oppervlakte', waarde: 4250, bron: 'BAG' },
            ],
          }],
        },
        {
          sleutel: 'netbeheerder',
          status: 'GEREED',
          blokken: [{ regels: [{ label: 'Netbeheerder', waarde: 'Liander', bron: 'netbeheergebieden' }] }],
        },
        {
          sleutel: 'dak',
          status: 'GEREED',
          blokken: [
            { regels: [{ label: 'Dakoppervlak totaal', waarde: 1200, bron: 'BAG-pandvlak' }] },
            { soort: 'rekenstap', stappen: [{ wat: 'jaaropbrengst', getal: 184000 }] },
          ],
        },
      ],
    },
  });
}

/** Een dossier dat net is verstrekt, plus de opties die een actie nodig heeft. */
function opstelling({ rapport_id = 'R-NAAD', geleverd = null } = {}) {
  const omgeving = maakGeisoleerdeOmgeving();
  return {
    omgeving,
    dossier: nieuwDossier({ rapport_id, nu: T0 }),
    basis: {
      contact: CONTACT,
      rapport: null,
      kwalificatie: KWAL,
      geleverd,
      nu: T0,
      adapters: omgeving.adapters,
      bestemming: omgeving.bestemming,
    },
  };
}

/* ============================================================================
   19 · `geregistreerd` DRAAGT ALLEEN BEVESTIGDE LEADS
   ========================================================================== */
describe('19 · een afgekeurde registratie is geen lead', () => {
  /* De twee faalgevallen uit de bevinding, en beide zijn een HTTP 200. */
  const GEVALLEN = [
    ['HTTP 200 met ok:true en zonder leadId', true, { ok: true }],
    ['HTTP 200 met ok:false en een leadId', true, { ok: false, leadId: 'abc' }],
    ['HTTP 200 met een lichaam dat geen object is', true, 'ok'],
  ];

  for (const [naam, httpOk, body] of GEVALLEN) {
    test(`${naam} levert nul rijen in geregistreerd`, async () => {
      const crm = maakCrmAdapter({ modus: 'live', verstuur: antwoordt(httpOk, body) });
      const uit = await crm.registreer(proeflead('R19'));

      assert.equal(uit.ok, false, 'de succesbepaling hoort dit af te keuren');
      assert.ok(uit.waarom, 'een afgekeurde registratie hoort een reden te dragen');
      assert.equal(uit.id, undefined, 'een afgekeurde registratie hoort geen id terug te geven');

      /* DIT IS DE UITDRUKKING DIE DE VIJF LEZERS GEBRUIKEN: zij tellen rijen.
         scripts/dev-server.mjs en api/rapport/beheer.js doen letterlijk
         `crm.geregistreerd.length`; scripts/start.mjs doet `crm?.length` op
         diezelfde projectie en de twee browsertests kiezen een rij uit de
         lijst. Eén getal hier repareert ze alle vijf. */
      assert.equal(crm.geregistreerd.length, 0,
        `geregistreerd draagt ${crm.geregistreerd.length} rij(en) terwijl er geen lead is. `
        + 'De push in registreer() hoort NA de ok-controle te staan.');
      assert.equal(crm.status('R19'), null,
        'een afgekeurde registratie hoort geen leadstatus achter te laten');
    });
  }

  test('de afgekeurde poging is wél terug te vinden, met de reden', async () => {
    /* Hem stil laten verdwijnen zou het omgekeerde gat zijn: dan is een
       mislukte koppeling onzichtbaar in plaats van verkeerd geteld. */
    const crm = maakCrmAdapter({ modus: 'live', verstuur: antwoordt(true, { ok: true }) });
    await crm.registreer(proeflead('R19B'));

    assert.ok(Array.isArray(crm.afgekeurd),
      'de adapter hoort de afgekeurde pogingen apart bij te houden (crm.afgekeurd)');
    assert.equal(crm.afgekeurd.length, 1);
    const a = crm.afgekeurd[0];
    assert.equal(a.rapport_id, 'R19B');
    assert.match(a.waarom, /leadId/, 'de reden hoort te zeggen wat er aan het antwoord ontbrak');
    assert.ok(a.idempotentie && a.tijd, 'een afgekeurde poging draagt haar sleutel en haar tijd');
  });

  test('de afgekeurde lijst draagt GEEN persoonsgegeven', async () => {
    /* Anders ontstaat er een bewaarplek die `verwijderAanvrager()` in
       scripts/qa/privacy/bewaarbeleid.mjs niet kent — die kent precies één
       CRM-plek, `crm.geregistreerd` — en dan is een verwijderingsverzoek stil
       onvolledig. */
    const crm = maakCrmAdapter({ modus: 'live', verstuur: antwoordt(true, { ok: true }) });
    await crm.registreer(proeflead('R19C'));
    const json = JSON.stringify(crm.afgekeurd);
    for (const naald of [CONTACT.naam, CONTACT.email, CONTACT.telefoon, CONTACT.organisatie]) {
      assert.ok(!json.includes(naald),
        `de lijst met afgekeurde pogingen draagt '${naald}'. Zij hoort alleen rapport_id, `
        + 'sleutel, tijd en reden te dragen.');
    }
  });

  test('en een BEVESTIGDE registratie levert wél een rij en fase 0', async () => {
    /* Zonder dit geval meet de toets hierboven niets: een adapter die NOOIT
       iets boekt, haalt hem ook. */
    const crm = maakCrmAdapter({ modus: 'live', verstuur: antwoordt(true, { ok: true, leadId: 'L-1' }) });
    const uit = await crm.registreer(proeflead('R19D'));
    assert.equal(uit.ok, true, uit.waarom);
    assert.equal(uit.id, 'L-1');
    assert.equal(crm.geregistreerd.length, 1);
    assert.equal(crm.afgekeurd.length, 0);
    assert.equal(crm.status('R19D'), LEADSTATUS[0]);
  });
});

/* ============================================================================
   20 · EEN AFWEZIGE STAND IS GEEN FASE 0
   ========================================================================== */
describe('20 · een lead die het CRM niet kent, gaat niet vooruit', () => {
  test('zetStatus() op een onbekend rapport_id wordt geweigerd', () => {
    const crm = maakCrmAdapter({ modus: 'test' });
    assert.equal(crm.status('ONBEKEND'), null);

    const u = crm.zetStatus('ONBEKEND', LEADSTATUS[1]);
    assert.equal(u.ok, false,
      `zetStatus() zette een onbekende lead naar ${LEADSTATUS[1]} (van '${u.van}'). `
      + 'Een afwezige stand hoort niet als LEADSTATUS[0] te lezen.');
    assert.equal(u.onbekend, true, 'de weigering hoort te zeggen DAT de lead onbekend is');
    assert.match(u.waarom, /geen bevestigde lead/);
    assert.equal(crm.status('ONBEKEND'), null,
      'een geweigerde overgang hoort geen stand achter te laten');
  });

  test('zetStatus() na een AFGEKEURDE registratie wordt geweigerd, met die reden', async () => {
    const crm = maakCrmAdapter({ modus: 'live', verstuur: antwoordt(true, { ok: true }) });
    const reg = await crm.registreer(proeflead('R20B'));
    assert.equal(reg.ok, false);

    const u = crm.zetStatus('R20B', LEADSTATUS[1]);
    assert.equal(u.ok, false, 'een lead wiens registratie is afgekeurd, hoort niet vooruit te gaan');
    assert.equal(u.onbekend, true);
    assert.match(u.waarom, /afgekeurd/,
      'de reden hoort te zeggen dat de registratie is afgekeurd en niet alleen dat de lead onbekend is');
  });

  test('status() en zetStatus() lezen dezelfde kaart op dezelfde manier', async () => {
    /* Twee lezers van één kaart die elkaar tegenspreken, is hoe dit defect
       ontstond: `status()` antwoordde eerlijk null en `zetStatus()` verzon
       fase 0. */
    const crm = maakCrmAdapter({ modus: 'test' });
    assert.equal(crm.status('X'), null);
    assert.equal(crm.zetStatus('X', LEADSTATUS[1]).van, undefined,
      "zetStatus() geeft een 'van' terug voor een lead die status() niet kent");

    await crm.registreer(proeflead('X'));
    assert.equal(crm.status('X'), LEADSTATUS[0]);
    assert.equal(crm.zetStatus('X', LEADSTATUS[1]).van, LEADSTATUS[0],
      'na een bevestigde registratie horen beide lezers dezelfde stand te geven');
  });

  test('de AFWEZIGE waarden gaan niet vooruit, en 0 en false ook niet', () => {
    /* Valkuil: een afwezige waarde die als waarde leest. Dit is dezelfde soort
       fout als `|| LEADSTATUS[0]`, nu op de SLEUTEL: `undefined`, `null`, `0`,
       de lege tekst, `false`, `NaN` en een sleutel uit Object.prototype zijn
       alle zeven GEEN rapport_id van een bestaande lead. */
    const crm = maakCrmAdapter({ modus: 'test' });
    for (const sleutel of [undefined, null, 0, '', false, NaN, 'constructor', '__proto__']) {
      assert.equal(crm.status(sleutel), null, `status(${String(sleutel)}) gaf een stand`);
      const u = crm.zetStatus(sleutel, LEADSTATUS[1]);
      assert.equal(u.ok, false,
        `zetStatus(${String(sleutel)}) ging vooruit naar ${LEADSTATUS[1]}; dat is een lead uit niets`);
      assert.equal(crm.status(sleutel), null,
        `na de weigering staat er alsnog een stand voor ${String(sleutel)}`);
    }
  });

  test('een bevestigde lead gaat WEL vooruit, één fase per stap', async () => {
    const crm = maakCrmAdapter({ modus: 'test' });
    await crm.registreer(proeflead('R20OK'));
    assert.equal(crm.zetStatus('R20OK', LEADSTATUS[3]).ok, false,
      'twee fasen in één stap hoort magOvergaan() te weigeren');
    assert.equal(crm.zetStatus('R20OK', LEADSTATUS[1]).ok, true);
    assert.equal(crm.zetStatus('R20OK', LEADSTATUS[2]).ok, true);
    assert.equal(crm.status('R20OK'), LEADSTATUS[2]);
  });
});

/* ============================================================================
   20 · EN DE OPVOLGING BOEKT DAT ZICHTBAAR IN PLAATS VAN GROEN
   ========================================================================== */
describe('20 · voerUit() meldt geen succes op een lead die niet bestaat', () => {
  test('zonder registratie faalt de CRM-poot zichtbaar en blijft de kaart leeg', async () => {
    const { omgeving, dossier, basis } = opstelling({ rapport_id: 'R20C' });
    const regel = plan(dossier, basis).open.find((r) => r.actie === 'RAPPORTAGE_VERSTREKKING');
    assert.ok(regel, 'de rapportageverstrekking hoort open te staan voor een vers dossier');

    const u = await voerUit(regel, { ...basis, dossier });
    assert.equal(u.ok, false,
      'de actie meldde succes terwijl het CRM geen lead voor dit dossier kent');
    assert.ok(Array.isArray(u.uitkomst.crm) && u.uitkomst.crm.length,
      'de uitkomst hoort te zeggen wat de CRM-poot deed');
    assert.equal(u.uitkomst.crm[0].ok, false);
    assert.equal(u.uitkomst.crm[0].onbekend, true,
      'de stap hoort te zeggen DAT de lead onbekend is; dat is een andere fout dan een geweigerde overgang');
    assert.equal(u.uitkomst.crm.length, 1,
      'een geweigerde stap hoort de reeks te stoppen en niet de volgende fase te proberen');

    assert.equal(omgeving.crm.status('R20C'), null,
      'er staat een leadstand voor een lead die nooit is geregistreerd');
    assert.equal(omgeving.crm.geregistreerd.length, 0);
    assert.equal(openstaandeFouten(u.dossier).length, 1,
      'een mislukte poot hoort via openstaandeFouten() zichtbaar te zijn voor een mens');
    assert.equal(omgeving.naarBuiten(), 0);
  });

  test('met registratie gaat dezelfde actie wél door, tot en met fase 2', async () => {
    /* De tegenproef. Zonder dit geval zou een adapter die ALTIJD weigert deze
       toets ook halen, en dan meet zij niets. */
    const { omgeving, dossier, basis } = opstelling({ rapport_id: 'R20D' });
    await omgeving.crm.registreer(proeflead('R20D'));

    const regel = plan(dossier, basis).open.find((r) => r.actie === 'RAPPORTAGE_VERSTREKKING');
    const u = await voerUit(regel, { ...basis, dossier });
    assert.equal(u.ok, true, u.waarom || JSON.stringify(u.uitkomst));
    assert.deepEqual(u.uitkomst.crm.map((s) => [s.naar, s.ok]),
      [[LEADSTATUS[1], true], [LEADSTATUS[2], true]]);
    assert.equal(omgeving.crm.status('R20D'), LEADSTATUS[2]);
    assert.deepEqual(openstaandeFouten(u.dossier), []);
    assert.equal(omgeving.naarBuiten(), 0);
  });
});

/* ============================================================================
   B-03 · 'AL GELEVERD' BLOKKEERT DE MAIL EN NIET DE LEADFASEN
   ========================================================================== */
describe('B-03 · een geleverde rapportage laat de lead niet op fase 0 staan', () => {
  const GELEVERD = '2026-12-03T09:59:00.000Z';

  test('de actie staat OPEN, met de overgeslagen poot en de reden erbij', () => {
    const { dossier, basis } = opstelling({ rapport_id: 'B03', geleverd: GELEVERD });
    const p = plan(dossier, basis);
    const regel = p.open.find((r) => r.actie === 'RAPPORTAGE_VERSTREKKING');
    assert.ok(regel,
      'RAPPORTAGE_VERSTREKKING staat niet open terwijl zij de enige actie is die de leadfasen 1 en 2 '
      + `schrijft. Geblokkeerd met: ${JSON.stringify(p.geblokkeerd)}`);
    assert.ok(opvmod.POOT, 'api/rapport/opvolging.js exporteert geen POOT; een bezwaar kan dan geen poot noemen');
    assert.ok(regel.overgeslagen, 'de planregel hoort te zeggen welke poot wordt overgeslagen');
    assert.match(regel.overgeslagen[opvmod.POOT.MAIL], /al geleverd/,
      'de overgeslagen mailpoot hoort de reden te dragen');
  });

  test('voerUit() legt de twee leadfasen vast en stuurt GEEN tweede mail', async () => {
    const { omgeving, dossier, basis } = opstelling({ rapport_id: 'B03B', geleverd: GELEVERD });
    await omgeving.crm.registreer(proeflead('B03B'));

    const u = await voerUit('RAPPORTAGE_VERSTREKKING', { ...basis, dossier });
    assert.equal(u.ok, true, u.waarom || JSON.stringify(u.uitkomst));
    assert.equal(u.uitkomst.mail, undefined,
      'er is een tweede rapportagemail gestuurd voor een rapportage die al geleverd was');
    assert.equal(omgeving.mail.verzonden.length, 0,
      `er staan ${omgeving.mail.verzonden.length} berichten in de mailadapter; dat hoort nul te zijn`);
    assert.deepEqual(u.uitkomst.crm.map((s) => s.naar), [LEADSTATUS[1], LEADSTATUS[2]]);
    assert.ok(u.uitkomst.crm.every((s) => s.ok), JSON.stringify(u.uitkomst.crm));
    assert.equal(omgeving.crm.status('B03B'), LEADSTATUS[2]);
    assert.equal(omgeving.naarBuiten(), 0);
  });

  test('de boeking verzwijgt niet dat de mail is overgeslagen', async () => {
    const { omgeving, dossier, basis } = opstelling({ rapport_id: 'B03C', geleverd: GELEVERD });
    await omgeving.crm.registreer(proeflead('B03C'));
    const u = await voerUit('RAPPORTAGE_VERSTREKKING', { ...basis, dossier });

    const boeking = grootboek(u.dossier)[0];
    assert.ok(boeking, 'de actie hoort geboekt te worden');
    assert.equal(boeking.ok, true);
    assert.ok(boeking.overgeslagen,
      "de boeking draagt alleen 'ok: true' en verzwijgt dat er niets is verstuurd");
    assert.match(boeking.overgeslagen[opvmod.POOT.MAIL], /al geleverd/);
    assert.equal(boeking.mail, null, 'er is geen mailuitkomst, dus hoort er geen te staan');

    /* HET GROOTBOEK BLIJFT ZONDER PERSOONSGEGEVEN — ook de nieuwe sleutel. */
    const json = JSON.stringify(grootboek(u.dossier));
    for (const naald of [CONTACT.naam, CONTACT.email, CONTACT.telefoon, CONTACT.organisatie]) {
      assert.ok(!json.includes(naald), `het grootboek draagt '${naald}'`);
    }
  });

  test('en dáárna zijn de fasen 3, 4 en 5 bereikbaar in plaats van geweigerd', async () => {
    /* DIT IS DE SCHADE VAN B-03, en zij zit niet in actie 1 zelf: vanaf fase 0
       weigert magOvergaan() de drie fasen die de acties 2, 6 en 8 willen. */
    const { omgeving, dossier, basis } = opstelling({ rapport_id: 'B03D', geleverd: GELEVERD });
    await omgeving.crm.registreer(proeflead('B03D'));

    for (const fase of [LEADSTATUS[3], LEADSTATUS[4], LEADSTATUS[5]]) {
      assert.equal(magOvergaan(LEADSTATUS[0], fase), false,
        `vanaf fase 0 hoort ${fase} geweigerd te worden; anders meet deze toets niets`);
    }

    await voerUit('RAPPORTAGE_VERSTREKKING', { ...basis, dossier });
    assert.equal(omgeving.crm.status('B03D'), LEADSTATUS[2]);
    assert.equal(omgeving.crm.zetStatus('B03D', LEADSTATUS[3]).ok, true,
      `${LEADSTATUS[3]} is nog steeds niet bereikbaar; de lead staat op ${omgeving.crm.status('B03D')}`);
    assert.equal(omgeving.crm.zetStatus('B03D', LEADSTATUS[4]).ok, true);
    assert.equal(omgeving.crm.zetStatus('B03D', LEADSTATUS[5]).ok, true);
  });

  /* ==========================================================================
     ZONDER ONTVANGER — EN DE TWEE STANDEN DIE DIT GEVAL HEEFT
     --------------------------------------------------------------------------
     DEZE TOETS MAT ÉÉN STAND EN LAS ALS TWEE. Hij zette `geleverd: GELEVERD`
     EN haalde de ontvanger weg, en eiste dat de HELE actie geblokkeerd bleef —
     met als grond: "zonder adres is er geen levering, en dan beschrijft
     RAPPORTAGE_GELEVERD niets". Die grond geldt niet op deze opstelling: er
     WAS een levering, `geleverd` is het bewijs ervan, en
     `api/rapport/index.js` regel 129 zet dat veld uitsluitend bij
     `mailUitkomst.ok`.

     EN HET IS PRECIES DE PRODUCTIESTAND. In GET/POST /niveaus/:id/opvolging is
     er geen contact, want `opslag.schoonAanvraag()` haalt het e-mailadres er
     bij het aanmaken uit. Deze toets pinde dus de toestand vast waarin de hele
     commerciële staart stilstond: de leadstand bleef op
     RAPPORTAGE_AANGEVRAAGD en de fasen van actie 2, 6 en 8 waren onbereikbaar.
     Zie de toelichting bij `nietAls` van RAPPORTAGE_VERSTREKKING.

     DE TWEE STANDEN STAAN NU APART, en elk met de grond die er werkelijk bij
     hoort.
     ======================================================================== */
  test('zonder ontvanger EN zonder levering blijft de HELE actie geblokkeerd', () => {
    /* HIER geldt de oorspronkelijke grond wél: er is niets geleverd, dus
       beschrijft RAPPORTAGE_GELEVERD niets. Het bezwaar is een TEKST en dus
       tegen de hele actie — het pootbezwaar mag dit niet stil opsplitsen. */
    const { dossier, basis } = opstelling({ rapport_id: 'B03E', geleverd: null });
    /* `bestemming` OVERRULET het adres van de aanvrager — gemeten in
       maakContext(): `ontvanger: bestemming || email`. Een toets die alleen
       het contact weglaat, meet dus niets zolang de geïsoleerde bestemming er
       nog staat. Daarom gaan ze hier beide weg. */
    const p = plan(dossier, { ...basis, contact: { naam: 'B. Zonderadres' }, bestemming: null });
    assert.ok(!p.open.some((r) => r.actie === 'RAPPORTAGE_VERSTREKKING'));
    const g = p.geblokkeerd.find((r) => r.actie === 'RAPPORTAGE_VERSTREKKING');
    assert.ok(g, 'de actie hoort geblokkeerd te staan mét reden');
    assert.match(g.waarom, /geen e-mailadres/);
    assert.equal(typeof g.waarom, 'string', 'een bezwaar tegen de hele actie hoort een tekst te zijn');
  });

  test('NAAD · zonder ontvanger MAAR MET levering blokkeert alleen de mail, niet de leadfasen', () => {
    /* DE PRODUCTIESTAND. Zonder deze regel staat de hele keten van §29 vanaf
       'kwalificatie' stil zodra het proces het adres niet meer kan zien — en
       dat is in productie altijd. */
    const { dossier, basis } = opstelling({ rapport_id: 'B03F', geleverd: GELEVERD });
    const p = plan(dossier, { ...basis, contact: { naam: 'B. Zonderadres' }, bestemming: null });
    const g = p.geblokkeerd.find((r) => r.actie === 'RAPPORTAGE_VERSTREKKING');
    assert.ok(!g || typeof g.waarom !== 'string',
      'de actie staat nog als geheel geblokkeerd op een tekstbezwaar; dan blijven haar '
      + `leadfasen onbereikbaar (${g && g.waarom})`);
    /* ZIJ STAAT OPEN, want haar twee leadfasen zijn nog te boeken. Welke poot
       eruit ligt, zegt de regel zelf. */
    const open = p.open.find((r) => r.actie === 'RAPPORTAGE_VERSTREKKING');
    assert.ok(open,
      'RAPPORTAGE_VERSTREKKING staat niet open; de twee leadfasen van een GELEVERDE rapportage '
      + 'zijn dan niet te boeken');
  });

  /* ==========================================================================
     §20 · DE PRODUCTIESTAND — GELEVERD, EN GEEN ADRES MEER IN DE OPSLAG
     --------------------------------------------------------------------------
     Dit is de stand van GET/POST /niveaus/:id/opvolging zoals zij werkelijk
     draait: `opslag.schoonAanvraag()` haalt het e-mailadres eruit bij het
     aanmaken, dus draagt het dossier geen contact meer — terwijl `geleverd`
     gevuld is omdat `maakEnBewaar()` de mail wél heeft verstuurd.

     Vóór de reparatie blokkeerde 'geen e-mailadres' hier de HELE actie en bleef
     elke geleverde lead op fase 0 staan; de fasen van de acties 2, 6 en 8 waren
     daarna onbereikbaar omdat `volgendeStatussen()` één fase vooruit toestaat.
     ======================================================================== */
  test('§20 · geleverd zonder adres legt de twee leadfasen WEL vast', async () => {
    const { omgeving, dossier, basis } = opstelling({ rapport_id: 'B03F', geleverd: GELEVERD });
    await omgeving.crm.registreer(proeflead('B03F'));
    const zonderAdres = { ...basis, contact: { naam: 'B. Zonderadres' }, bestemming: null };

    const p = plan(dossier, zonderAdres);
    const regel = p.open.find((r) => r.actie === 'RAPPORTAGE_VERSTREKKING');
    assert.ok(regel,
      'RAPPORTAGE_VERSTREKKING staat niet open in de productiestand (geleverd, geen adres); dan legt '
      + `niets de fasen 1 en 2 vast. Geblokkeerd met: ${JSON.stringify(p.geblokkeerd)}`);
    assert.match(regel.overgeslagen[opvmod.POOT.MAIL], /al geleverd/,
      'de mailpoot hoort overgeslagen te zijn met de levering als reden');

    const u = await voerUit(regel, { ...zonderAdres, dossier });
    assert.equal(u.ok, true, u.waarom || JSON.stringify(u.uitkomst));
    assert.equal(u.uitkomst.mail, undefined, 'er is een mail uitgegaan zonder ontvanger');
    assert.equal(omgeving.crm.status('B03F'), LEADSTATUS[2],
      `de lead staat op ${omgeving.crm.status('B03F')} en niet op ${LEADSTATUS[2]}`);
    assert.equal(omgeving.naarBuiten(), 0, 'de isolatie is doorbroken');
  });

  test('§20 · en de CRM-poot wordt niet verbrand op een lead die niet bestaat', async () => {
    /* ZONDER DEZE WEIGERING zou de reparatie hierboven de aanleiding opgebruiken
       met een `onbekend`-mislukking, en dan staat de lead ná zijn registratie
       alsnog voor altijd op fase 0 — regel B. */
    const { omgeving, dossier, basis } = opstelling({ rapport_id: 'B03G', geleverd: GELEVERD });
    const zonderAdres = { ...basis, contact: { naam: 'B. Zonderadres' }, bestemming: null };

    const een = await voerUit('RAPPORTAGE_VERSTREKKING', { ...zonderAdres, dossier });
    assert.equal(een.ok, false, 'een actie op een onbekende lead hoort te weigeren');
    assert.equal(een.geweigerdDoor, 'onbekende lead', `geweigerdDoor was ${een.geweigerdDoor}`);
    assert.equal(een.boeking, undefined,
      'de weigering is GEBOEKT; dan is de aanleiding opgebruikt en gaat de actie nooit meer af');

    /* En na de registratie gaat zij wél af — op hetzelfde dossier. */
    await omgeving.crm.registreer(proeflead('B03G'));
    const twee = await voerUit('RAPPORTAGE_VERSTREKKING', { ...zonderAdres, dossier });
    assert.equal(twee.ok, true, twee.waarom || JSON.stringify(twee.uitkomst));
    assert.equal(omgeving.crm.status('B03G'), LEADSTATUS[2]);
  });

  test('weegBezwaar() weigert een bezwaar tegen een poot die de actie niet heeft', () => {
    /* Anders blokkeert zo'n typefout stil niets, en dat valt pas op bij een
       klant die geen bericht krijgt. */
    assert.ok(opvmod.weegBezwaar, 'api/rapport/opvolging.js exporteert geen weegBezwaar()');
    const taak = opvmod.ACTIE.TECHNISCHE_REVIEW;
    assert.deepEqual(opvmod.poten(taak), [opvmod.POOT.TAAK],
      'de technische review is een taak zonder mail en zonder leadfase');
    assert.throws(
      () => opvmod.weegBezwaar({ ...taak, nietAls: () => ({ poot: opvmod.POOT.CRM, waarom: 'verzonnen' }) }, {}),
      /bezwaar tegen poot/,
    );
    assert.throws(
      () => opvmod.weegBezwaar({ ...taak, nietAls: () => ({ poot: 'VERZONNEN', waarom: 'x' }) }, {}),
      /POOT/,
    );
  });

  test('een pootbezwaar dat de LAATSTE poot wegneemt, blokkeert de hele actie', () => {
    /* Een actie die 'open' heet en daarna nul dingen doet, is een lege
       boeking. Deze som staat op één plek, en dit is dat geval. */
    const taak = opvmod.ACTIE.TECHNISCHE_REVIEW;
    const uit = opvmod.weegBezwaar(
      { ...taak, nietAls: () => ({ poot: opvmod.POOT.TAAK, waarom: 'de enige poot valt weg' }) },
      {},
    );
    assert.equal(uit.heleActie, 'de enige poot valt weg');
    assert.deepEqual(uit.overgeslagen, {});
  });
});

/* ============================================================================
   B-07 · ELK VELD REIST MEE MET ZIJN WAARDE, EN PRECIES ÉÉN KEER
   ========================================================================== */
describe('B-07 · een veld reist niet als klasse zonder feit', () => {
  const lead = proeflead('B07');
  const verzoek = naarVerzoek(lead);

  /** Leest een pad als 'verzoek.metadata.propositie' in het verzoek. */
  function langsPad(pad) {
    const delen = String(pad).split('.');
    assert.equal(delen.shift(), 'verzoek', `'${pad}' hoort met 'verzoek.' te beginnen`);
    return delen.reduce((x, d) => (x == null ? x : x[d]), verzoek);
  }

  test('de fixture draagt werkelijk veel velden; anders meet dit niets', () => {
    assert.ok(Object.keys(lead.velden).length >= 20,
      `de lead draagt maar ${Object.keys(lead.velden).length} velden; deze toets hoort over een `
      + 'volle lead te gaan');
  });

  /** Draagt het verzoek deze waarde ergens, op welke diepte dan ook? */
  function draagtWaarde(knoop, waarde) {
    if (knoop === waarde) return true;
    if (knoop === null || typeof knoop !== 'object') return false;
    return Object.values(knoop).some((x) => draagtWaarde(x, waarde));
  }

  test('geen enkel veld reist mee als KLASSE zonder FEIT', () => {
    /* DEZE TOETS KENT DE REPARATIE NIET, en dat is met opzet: zij zoekt de
       WAARDE ergens in het verzoek en weet niet waar hij hoort te staan. Zo
       meet zij het gat zelf — achttien velden met een klasse in
       `metadata.herkomst` en nergens een waarde — en niet de vorm die wij
       eromheen hebben gekozen. */
    const zonderFeit = [];
    for (const [naam, veld] of Object.entries(lead.velden)) {
      if (veld.waarde === null || veld.waarde === undefined) continue;
      assert.ok(Object.hasOwn(verzoek.metadata.herkomst, naam),
        `'${naam}' staat niet eens in metadata.herkomst`);
      if (!draagtWaarde(verzoek, veld.waarde)) zonderFeit.push(naam);
    }
    assert.deepEqual(zonderFeit, [],
      `${zonderFeit.length} van de ${Object.keys(lead.velden).length} velden reizen mee als KLASSE `
      + `zonder FEIT: ${zonderFeit.join(', ')}. Een verkoper ziet dan DAT er een campagne was en `
      + 'niet WELKE.');
  });

  test('elk leadveld draagt zijn WAARDE in het verzoek', () => {
    assert.ok(crmmod.VELDEN_MET_EIGEN_PLEK,
      'api/adapters/crm.js exporteert geen VELDEN_MET_EIGEN_PLEK; dan is niet te zien welke velden '
      + 'elders al hun waarde dragen');
    const zonderFeit = [];
    for (const [naam, veld] of Object.entries(lead.velden)) {
      const pad = crmmod.VELDEN_MET_EIGEN_PLEK[naam];
      if (pad) {
        /* De vijf met een eigen plek: daar hoort de waarde te staan. */
        assert.deepEqual(langsPad(pad), veld.waarde,
          `veld '${naam}' hoort zijn waarde op ${pad} te dragen`);
        continue;
      }
      const mee = verzoek.metadata.velden?.[naam];
      if (!mee || mee.waarde === undefined) { zonderFeit.push(naam); continue; }
      assert.deepEqual(mee.waarde, veld.waarde, `veld '${naam}' draagt een andere waarde in het verzoek`);
      assert.equal(mee.herkomst, veld.herkomst, `veld '${naam}' draagt een andere herkomstklasse`);
      assert.equal(mee.bron ?? null, veld.bron ?? null, `veld '${naam}' draagt een andere bron`);
    }
    assert.deepEqual(zonderFeit, [],
      `${zonderFeit.length} veld(en) reizen mee als KLASSE zonder FEIT: ${zonderFeit.join(', ')}. `
      + 'Een verkoper ziet dan DAT er een campagne was en niet WELKE.');
  });

  test('de velden die hierboven genoemd worden, dragen hun echte waarde', () => {
    /* De bevinding noemt deze vijf bij naam. Als literal, zodat een projectie
       die ze stil laat vallen hier omvalt. */
    for (const naam of ['campagne', 'herkomst_url', 'adres', 'bouwjaar', 'netbeheerder']) {
      assert.ok(Object.hasOwn(lead.velden, naam), `de fixture draagt geen '${naam}'`);
      assert.deepEqual(verzoek.metadata.velden[naam].waarde, lead.velden[naam].waarde,
        `'${naam}' reist niet met zijn waarde mee naar het CRM`);
    }
    assert.equal(verzoek.metadata.velden.campagne.waarde, 'naadtoets');
    assert.equal(verzoek.metadata.velden.bouwjaar.waarde, 1978);
  });

  test('geen veld draagt zijn waarde TWEE keer', () => {
    /* Een veld twee keer meesturen levert twee waarheden op die uiteen kunnen
       lopen. Daarom staan de vijf met een eigen plek niet ook in
       `metadata.velden`. */
    for (const naam of Object.keys(crmmod.VELDEN_MET_EIGEN_PLEK)) {
      if (!Object.hasOwn(lead.velden, naam)) continue;
      assert.ok(!Object.hasOwn(verzoek.metadata.velden, naam),
        `'${naam}' staat zowel op ${crmmod.VELDEN_MET_EIGEN_PLEK[naam]} als in metadata.velden`);
    }
  });

  test('metadata.herkomst BLIJFT bestaan en draagt ALLE velden', () => {
    /* api/test/lead-assen.test.mjs eist dit veld, en voor de vijf met een
       eigen plek is het de enige plek waar hun klasse staat. */
    assert.ok(verzoek.metadata.herkomst, 'de herkomst per veld staat niet in het verzoek');
    assert.deepEqual(Object.keys(verzoek.metadata.herkomst).sort(), Object.keys(lead.velden).sort());
    for (const [naam, veld] of Object.entries(lead.velden)) {
      assert.equal(verzoek.metadata.herkomst[naam], veld.herkomst,
        `de klasse van '${naam}' in metadata.herkomst wijkt af van de lead`);
    }
  });

  test('de assen blijven zoals ze waren, zonder contactgegeven', () => {
    assert.equal(Object.keys(verzoek.metadata.assen).length, 6);
    const tekst = JSON.stringify(verzoek.metadata.assen);
    for (const naald of [CONTACT.email, CONTACT.telefoon, CONTACT.naam]) {
      assert.ok(!tekst.includes(naald), `de assen dragen een contactgegeven: ${naald}`);
    }
  });
});

/* ============================================================================
   B-09 · DE IDEMPOTENTIESLEUTEL WORDT GEBRUIKT EN NIET ALLEEN MEEGESTUURD
   ========================================================================== */
describe('B-09 · twee registraties van één rapport_id zijn één lead', () => {
  test('de tweede registratie geeft de eerste uitkomst en voegt geen rij toe', async () => {
    const crm = maakCrmAdapter({ modus: 'test' });
    const eerste = await crm.registreer(proeflead('B09'));
    const tweede = await crm.registreer(proeflead('B09'));

    assert.equal(eerste.ok, true);
    assert.equal(tweede.ok, true);
    assert.equal(tweede.id, eerste.id,
      `twee registraties van hetzelfde rapport_id gaven twee leadId's (${eerste.id} en ${tweede.id})`);
    assert.equal(tweede.herhaling, true, 'de tweede uitkomst hoort te zeggen dat zij een herhaling is');
    assert.equal(crm.geregistreerd.length, 1,
      `er staan ${crm.geregistreerd.length} rijen voor één rapport_id`);
    const sleutels = new Set(crm.geregistreerd.map((g) => g.idempotentie));
    assert.equal(sleutels.size, 1);
  });

  test('twee VERSCHILLENDE rapport_ids blijven twee leads', () => {
    /* Anders is 'ontdubbeld' niets anders dan 'alles weggegooid'. */
    const crm = maakCrmAdapter({ modus: 'test' });
    return Promise.all([crm.registreer(proeflead('B09A')), crm.registreer(proeflead('B09B'))])
      .then(() => {
        assert.equal(crm.geregistreerd.length, 2);
        assert.equal(new Set(crm.geregistreerd.map((g) => g.idempotentie)).size, 2);
      });
  });

  test('een AFGEKEURDE poging blokkeert een herkansing niet', async () => {
    /* Anders is een storing voorgoed; dat is geen ontdubbeling maar verlies. */
    let antwoord = { ok: true };
    const crm = maakCrmAdapter({
      modus: 'live',
      verstuur: async () => beoordeelAntwoord(true, antwoord),
    });
    assert.equal((await crm.registreer(proeflead('B09C'))).ok, false);
    antwoord = { ok: true, leadId: 'L-herkansing' };
    const tweede = await crm.registreer(proeflead('B09C'));
    assert.equal(tweede.ok, true, 'na een afgekeurde poging hoort een herkansing te mogen');
    assert.equal(tweede.id, 'L-herkansing');
    assert.equal(crm.geregistreerd.length, 1);
    assert.equal(crm.afgekeurd.length, 1);
    assert.equal(crm.status('B09C'), LEADSTATUS[0]);
  });
});

/* ============================================================================
   B-10 · leadId IS EEN VORM EN GEEN WAARHEIDSWAARDE
   ========================================================================== */
describe('B-10 · wat de succesbepaling als leadId aanneemt', () => {
  /* De drie vormen uit de bevinding, plus wat de bestaande toets in
     api/test/rapportketen.test.mjs al dekte. */
  const GEWEIGERD = [
    [[], 'een lege lijst — String() maakt daar de LEGE TEKST van'],
    [[1, 2], "een lijst met twee waarden — String() maakt daar '1,2' van"],
    [{}, "een object — String() maakt daar '[object Object]' van"],
    [{ id: 'L-1' }, 'een object met een id erin'],
    [true, "de booleaanse waarde true — String() maakt daar 'true' van"],
    [false, 'de booleaanse waarde false'],
    ['', 'de lege tekst'],
    ['   ', 'alleen witruimte'],
    [null, 'null'],
    [undefined, 'niets'],
    [NaN, 'NaN'],
    [Infinity, 'Infinity'],
  ];

  for (const [waarde, waarom] of GEWEIGERD) {
    test(`${waarom} is geen leadId`, () => {
      const u = beoordeelAntwoord(true, { ok: true, leadId: waarde });
      assert.equal(u.ok, false,
        `${waarom} passeerde als leadId '${u.leadId}'. De poort hoort een VORMtoets te zijn `
        + 'en geen waarheidstoets.');
      assert.ok(u.waarom, 'een weigering hoort een reden te dragen');
      assert.equal(u.leadId, undefined, 'een geweigerd antwoord hoort geen leadId terug te geven');
    });
  }

  test('een tekst en een getal zijn wél een leadId, en de tekst wordt getrimd', () => {
    assert.deepEqual(beoordeelAntwoord(true, { ok: true, leadId: 'L-1' }), { ok: true, leadId: 'L-1' });
    assert.deepEqual(beoordeelAntwoord(true, { ok: true, leadId: '  L-2  ' }), { ok: true, leadId: 'L-2' });
    assert.deepEqual(beoordeelAntwoord(true, { ok: true, leadId: 7 }), { ok: true, leadId: '7' });
  });

  test('0 is een waarde en geen afwezigheid', () => {
    /* Dit is met opzet veranderd. 0 werd geweigerd omdat hij FALSY is en niet
       omdat hij misvormd is — precies de verwarring tussen 'afwezig' en 'de
       waarde nul' die deze repository al eerder heeft gekost. Een eindpunt dat
       een numerieke sleutel teruggeeft, mag bij 0 beginnen. De ECHTE vorm van
       dit veld is in deze sessie NIET gemeten; daarom weigert de poort wat
       aantoonbaar geen identificatie is en schrijft zij geen formaat voor. */
    assert.deepEqual(beoordeelAntwoord(true, { ok: true, leadId: 0 }), { ok: true, leadId: '0' });
    assert.deepEqual(beoordeelAntwoord(true, { ok: true, leadId: -1 }), { ok: true, leadId: '-1' });
  });

  test('de reden noemt de gemeten SOORT en niet alleen dat er iets mis is', () => {
    assert.ok(crmmod.leesLeadId,
      'api/adapters/crm.js exporteert geen leesLeadId(); de vormtoets van B-10 bestaat niet');
    assert.equal(crmmod.leesLeadId([]).soort, 'een lijst');
    assert.equal(crmmod.leesLeadId({}).soort, 'een waarde van het soort object');
    assert.equal(crmmod.leesLeadId(true).soort, 'een waarde van het soort boolean');
    assert.equal(crmmod.leesLeadId('').soort, 'een lege tekst');
    assert.equal(crmmod.leesLeadId(null).soort, 'null');
    assert.equal(crmmod.leesLeadId(undefined).soort, 'niets');
    assert.match(beoordeelAntwoord(true, { ok: true, leadId: {} }).waarom, /soort object/);
  });

  test('de drie andere helften van het contract blijven staan', () => {
    /* De succesbepaling is het hele contract; een vormtoets op leadId mag de
       rest er niet uit duwen. */
    assert.match(beoordeelAntwoord(false, { ok: true, leadId: 'L-1' }).waarom, /2xx/);
    assert.match(beoordeelAntwoord(true, { ok: false, leadId: 'L-1' }).waarom, /ok !== true/);
    assert.match(beoordeelAntwoord(true, { ok: 'true', leadId: 'L-1' }).waarom, /ok !== true/);
    assert.match(beoordeelAntwoord(true, null).waarom, /leesbaar/);
    assert.match(beoordeelAntwoord(true, 'ok').waarom, /leesbaar/);
  });
});

/* ============================================================================
   DE OPSTELLING ZELF — WAT ER NIET MAG GEBEUREN
   ========================================================================== */
describe('deze toets benadert niemand en zet geen modus om', () => {
  test('CRM_MODUS staat niet op live, en dit bestand zet hem ook niet', () => {
    assert.notEqual(process.env.CRM_MODUS, 'live',
      'CRM_MODUS staat op live. Deze toets hoort nooit op een echt eindpunt uit te komen.');
  });

  test('het dossier van deze toets komt op de bestaande gespreksstand', () => {
    /* Valkuil: een toets die een fictie meet. `nieuwDossier()` hoort op een
       stand te komen die `niveaus.js` werkelijk kent. */
    const d = nieuwDossier({ rapport_id: 'controle', nu: T0 });
    assert.ok(Object.hasOwn(GESPREK, d.gesprek), `'${d.gesprek}' is geen GESPREK-stand`);
    assert.equal(d.gesprek, GESPREK.RAPPORTAGE_VERSTREKT);
  });

  test('elke leadfase in deze toets komt uit LEADSTATUS', () => {
    assert.equal(LEADSTATUS.length, 8);
    for (const i of [0, 1, 2, 3, 4, 5]) {
      assert.ok(LEADSTATUS[i], `LEADSTATUS[${i}] bestaat niet; deze toets gebruikt hem wel`);
    }
  });
});
