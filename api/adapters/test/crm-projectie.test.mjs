/* ============================================================================
   DE CRM-PROJECTIE VAN HET DOSSIER, EN DE LEVENSLOOP VAN DE ADAPTER
   ----------------------------------------------------------------------------
   Vier gemeten gaten uit het gatenregister, en elk ervan is hier een toets die
   op de oude code ROOD staat:

     G-d6d382b9 (C40) · de zeventien soorten aanvullende klantgegevens van
       §8 niveau 2 bereiken het CRM niet. Gemeten op het verzoeklichaam: de
       sleutels van `metadata` waren form_id, propositie, herkomst_route,
       elapsed_ms, company, rapport_id, rapportnummer, signalen, assen, velden
       en herkomst — geen daarvan draagt een aangeleverd gegeven.

     G-2638d792 (C14) en G-11568eb7 (C31) · businesscase en offerte komen niet
       in de projectie. Gemeten: `grep -c -i offerte api/adapters/crm.js` = 0.

     G-0a547363/G-604638b8 (C30) · de toewijzing bereikt het CRM niet. Gemeten:
       `JSON.stringify(verzoek).includes('toegewezen')` = false.

     G-3f6ecb47 (C35) · er is geen leescontrole en geen opruiming. Gemeten
       adapteroppervlak vóór deze ronde: afgekeurd, doorgiftes, geregistreerd,
       leadIdVan, leeg, modus, registreer, status, zetStatus.

     G-d2420756 (C39) · de variabelen die de adapter werkelijk leest, staan
       nergens machineleesbaar; de activeringsprocedure keurt op andere.

   WAT DEZE TOETSEN NIET DOEN: een eindpunt aanroepen. Alles hieronder draait op
   de testadapter of op een meegegeven verzendweg.
   ========================================================================== */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  naarVerzoek, dossierProjectie, maakCrmAdapter, acceptatieproef,
  CONFIGURATIEVARIABELEN, GEGEVENSSOORTEN,
} from '../crm.js';
import { GEGEVENS, VORM } from '../../../scripts/rapport/niveaus.mjs';
import { zonderCommentaar } from '../../../scripts/qa/statisch.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const CRMPAD = join(HIER, '..', 'crm.js');

/** Een lead zonder contactgegeven: deze toetsen gaan over het dossier. */
function proeflead(rapport_id = 'PROJ-1') {
  return {
    rapport_id,
    status: 'RAPPORTAGE_AANGEVRAAGD',
    titel: 'Proefdossier',
    velden: {
      rapportagetype: { waarde: 'netcongestieanalyse', herkomst: 'DOOR_GEBRUIKER_VERSTREKT', bron: null },
      campagne: { waarde: 'projectietoets', herkomst: 'DOOR_GEBRUIKER_VERSTREKT', bron: null },
    },
    signalen: ['dak_toerekenbaar'],
    assen: {},
  };
}

/** Een dossier met gegevens, een toewijzing, een businesscase en een offerte. */
function proefdossier() {
  return {
    rapport_id: 'PROJ-1',
    gesprek: 'ANALYSE_GEREED',
    gegevens: {
      aansluiting: '3x80A',
      jaarverbruik_kwh: 480000,
      /* NUL IS EEN WAARDE EN GEEN AFWEZIGHEID. Zie valkuil 4: een projectie die
         `|| null` gebruikt, maakt van deze teruglevering 'niet aangeleverd'. */
      teruglevering_kwh: 0,
      /* ONWAAR IS OOK EEN WAARDE: er is gevraagd of er een EMS staat, en het
         antwoord was nee. Dat is iets anders dan 'niet gevraagd'. */
      ems_aanwezig: false,
      /* DE ECHTE VORM VAN EEN BESTAND-WAARDE, en niet een verzonnen sleutel.
         `scripts/rapport/niveaus.mjs:479` legt vast wat er wordt opgeslagen:
         `{ naam, bytes, formaat }`, voor kwartierdata met `regels` erbij. Een
         fixture met `bestandsnaam` zou een vorm meten die de bron niet kent —
         en dan bewijst de privacycontrole hieronder niets over echte data. */
      kwartierdata: {
        naam: 'kwartier.csv', bytes: 1048576, formaat: 'csv', regels: 35040,
      },
    },
    versies: {
      jaarverbruik_kwh: [{ nummer: 1 }, { nummer: 2 }],
    },
    toegewezen_aan: 'opvolgdesk-a',
    toewijzing: { aan: 'opvolgdesk-a', soort: 'MEDEWERKER', sleutel: 'a', op: '2026-12-01T10:00:00.000Z' },
    vervolgactie: {
      actie: 'TECHNISCHE_REVIEW', wat: 'Technische review — Proefdossier',
      toelichting: 'de volledige interne tekst van de taak, die hier niet hoort',
      voor: 'opvolgdesk-a', op: '2026-12-01T11:00:00.000Z',
    },
    businesscase: {
      op: '2026-12-02T09:00:00.000Z', door: 'de proef', niveau: 3,
      prijsbron: 'projectprijzen', markering: 'TESTCONFIGURATIE',
      investering: 123456, besparing_per_jaar: 23456, terugverdientijd_jaar: 5.3,
      netto_contante_waarde: 98765, subsidie: 4321,
      vermogensbesparing_per_jaar: 1111, financiering_per_jaar: 2222,
      prijsversie: 'pv-2026-11',
      voorbehouden: ['een voorbehoud', 'en nog een'],
      onderwerpen: { van: 20, telling: { met_bedrag: 11 }, zonder_waardering: ['flexibiliteit'] },
    },
    offerte_overdracht: {
      op: '2026-12-03T09:00:00.000Z', door: 'de proef', deal: 'proefdeal',
      regels: 7, controletotaal_excl: 654321, prijsbron: 'projectprijzen',
      goedkeuring: null, generatie: 2, nieuwe_generatie: true,
      offerte_regelhash: 'abc123', offerte_status: 'CONCEPT', offerte_referentie: 'REF-2',
      verstuurd: false, in_crm: false,
    },
    offerte_overdrachten: [{ generatie: 1 }, { generatie: 2 }],
    technische_review: { door: 'de technicus' },
    financiele_review: null,
    historie: [],
  };
}

/* ============================================================================
   C40 · DE ZEVENTIEN SOORTEN VAN §8 NIVEAU 2
   ========================================================================== */
describe('G-d6d382b9 · de aanvullende klantgegevens bereiken het verzoeklichaam', () => {
  test('de lijst komt uit niveaus.mjs en is geen tweede lijst in de adapter', () => {
    /* Valkuil 6: een tweede lijst naast een bestaande wordt de zwakste. */
    assert.deepEqual(
      GEGEVENSSOORTEN.map((g) => g.sleutel),
      GEGEVENS.map((g) => g.sleutel),
      'GEGEVENSSOORTEN wijkt af van GEGEVENS uit scripts/rapport/niveaus.mjs',
    );
    assert.equal(GEGEVENSSOORTEN.length, 17,
      `§8 niveau 2 noemt zeventien soorten; deze lijst draagt ${GEGEVENSSOORTEN.length}`);
  });

  test('elk van de zeventien soorten staat in het verzoek, aangeleverd of niet', () => {
    const v = naarVerzoek(proeflead(), { dossier: proefdossier() });
    const soorten = v.metadata?.dossier?.klantgegevens?.soorten;
    assert.ok(Array.isArray(soorten), 'het verzoek draagt geen metadata.dossier.klantgegevens.soorten');
    assert.deepEqual(soorten.map((s) => s.sleutel), GEGEVENS.map((g) => g.sleutel));
  });

  test('een aangeleverd gegeven draagt zijn WAARDE en niet alleen een vinkje', () => {
    const v = naarVerzoek(proeflead(), { dossier: proefdossier() });
    const per = Object.fromEntries(v.metadata.dossier.klantgegevens.soorten.map((s) => [s.sleutel, s]));
    assert.equal(per.aansluiting.aangeleverd, true);
    assert.equal(per.aansluiting.waarde, '3x80A');
    assert.equal(per.jaarverbruik_kwh.waarde, 480000);
  });

  test('NUL en ONWAAR zijn waarden en geen afwezigheid', () => {
    /* Valkuil 4. Een projectie met `|| null` maakt van 0 kWh teruglevering en
       van een afwezig EMS stil 'niet aangeleverd'. */
    const v = naarVerzoek(proeflead(), { dossier: proefdossier() });
    const per = Object.fromEntries(v.metadata.dossier.klantgegevens.soorten.map((s) => [s.sleutel, s]));
    assert.equal(per.teruglevering_kwh.aangeleverd, true, '0 kWh teruglevering leest als niet aangeleverd');
    assert.equal(per.teruglevering_kwh.waarde, 0, '0 is als waarde weggevallen');
    assert.equal(per.ems_aanwezig.aangeleverd, true, 'ems_aanwezig: false leest als niet aangeleverd');
    assert.equal(per.ems_aanwezig.waarde, false, 'false is als waarde weggevallen');
  });

  test('een NIET aangeleverd gegeven draagt zijn reden en geen verzonnen waarde', () => {
    const v = naarVerzoek(proeflead(), { dossier: proefdossier() });
    const per = Object.fromEntries(v.metadata.dossier.klantgegevens.soorten.map((s) => [s.sleutel, s]));
    assert.equal(per.wagenpark.aangeleverd, false);
    assert.equal(per.wagenpark.waarde, null);
    assert.ok(per.wagenpark.waarom && per.wagenpark.waarom.length > 10,
      'een openstaand gegeven hoort te zeggen waarom het nodig is');
  });

  test('de inhoud van een BESTAND gaat niet mee, alleen dat het er is', () => {
    const v = naarVerzoek(proeflead(), { dossier: proefdossier() });
    const per = Object.fromEntries(v.metadata.dossier.klantgegevens.soorten.map((s) => [s.sleutel, s]));
    const bestandsoorten = GEGEVENS.filter((g) => g.vorm === VORM.BESTAND).map((g) => g.sleutel);
    assert.ok(bestandsoorten.length >= 2, 'de fixture meet niets als er geen BESTAND-soort bestaat');
    assert.equal(per.kwartierdata.aangeleverd, true);
    assert.equal(per.kwartierdata.waarde, null, 'de inhoud van een bestand hoort geen CRM-veld te zijn');
    assert.ok(!JSON.stringify(v).includes('kwartier.csv'),
      'de bestandsnaam van een klantbestand reist mee naar het CRM');
  });

  test('het aantal versies reist mee; een correctie is commercieel nieuws', () => {
    const v = naarVerzoek(proeflead(), { dossier: proefdossier() });
    const per = Object.fromEntries(v.metadata.dossier.klantgegevens.soorten.map((s) => [s.sleutel, s]));
    assert.equal(per.jaarverbruik_kwh.versies, 2);
    assert.equal(per.aansluiting.versies, 0, 'een gegeven zonder versiehistorie hoort 0 te dragen');
  });

  test('de telling scheidt aangeleverd van open, en noemt de noemer', () => {
    const k = naarVerzoek(proeflead(), { dossier: proefdossier() }).metadata.dossier.klantgegevens;
    assert.equal(k.van, 17);
    assert.equal(k.aangeleverd, 5, `er zijn vijf gegevens aangeleverd; de telling zegt ${k.aangeleverd}`);
    assert.equal(k.open, 12);
  });
});

/* ============================================================================
   C14 EN C31 · BUSINESSCASE EN OFFERTE
   ========================================================================== */
describe('G-2638d792 en G-11568eb7 · businesscase en offerte in de projectie', () => {
  test('de adapter kent het woord offerte; §50 noemt haar als CRM-functie', () => {
    /* Gemeten gat: nul voorkomens. Deze toets leest de CODE en niet het
       commentaar — valkuil 1. */
    const code = zonderCommentaar(readFileSync(CRMPAD, 'utf8'));
    assert.ok(/offerte/i.test(code),
      'api/adapters/crm.js draagt nul voorkomens van "offerte" buiten commentaar');
  });

  test('een vastgelegde businesscase staat in het verzoek, met zijn prijsbron', () => {
    const b = naarVerzoek(proeflead(), { dossier: proefdossier() }).metadata.dossier.businesscase;
    assert.equal(b.aanwezig, true);
    assert.equal(b.op, '2026-12-02T09:00:00.000Z');
    assert.equal(b.door, 'de proef');
    assert.equal(b.prijsbron, 'projectprijzen');
    assert.equal(b.markering, 'TESTCONFIGURATIE');
    assert.equal(b.prijsversie, 'pv-2026-11');
    assert.equal(b.voorbehouden, 2, 'het aantal voorbehouden hoort mee te reizen');
    assert.deepEqual(b.onderwerpen, { van: 20, telling: { met_bedrag: 11 }, zonder_waardering: ['flexibiliteit'] });
  });

  test('GEEN BEDRAG gaat mee, en de projectie zegt dat zelf', () => {
    /* Een bedrag langs deze weg omzeilt `eisGeenLek()`, die alleen op de
       opvolgsjablonen staat. De projectie draagt daarom de IDENTITEIT van de
       businesscase en niet haar uitkomst. */
    const d = proefdossier();
    const v = naarVerzoek(proeflead(), { dossier: d });
    const tekst = JSON.stringify(v);
    for (const bedrag of [
      d.businesscase.investering, d.businesscase.besparing_per_jaar,
      d.businesscase.netto_contante_waarde, d.businesscase.subsidie,
      d.businesscase.vermogensbesparing_per_jaar, d.businesscase.financiering_per_jaar,
      d.offerte_overdracht.controletotaal_excl,
    ]) {
      assert.ok(!tekst.includes(String(bedrag)),
        `het bedrag ${bedrag} reist mee in het CRM-verzoek`);
    }
    assert.equal(v.metadata.dossier.businesscase.bedragen_meegestuurd, false);
    assert.ok(v.metadata.dossier.businesscase.waarom_geen_bedragen.length > 20);
  });

  test('de offerte reist mee als identiteit: generatie, status en referentie', () => {
    const o = naarVerzoek(proeflead(), { dossier: proefdossier() }).metadata.dossier.offerte;
    assert.equal(o.aanwezig, true);
    assert.equal(o.generatie, 2);
    assert.equal(o.generaties, 2);
    assert.equal(o.status, 'CONCEPT');
    assert.equal(o.referentie, 'REF-2');
    assert.equal(o.regelhash, 'abc123');
    assert.equal(o.regels, 7);
    assert.equal(o.deal, 'proefdeal');
    assert.equal(o.in_crm, false, 'de projectie hoort te melden dat hij zelf niets wegschrijft');
  });

  test('zonder businesscase en zonder offerte staat er AFWEZIG en geen null-gat', () => {
    /* Valkuil 4 andersom: 'niet gemeten' en 'er is er geen' horen te
       verschillen van een ontbrekend veld. */
    const v = naarVerzoek(proeflead(), { dossier: { rapport_id: 'PROJ-2', gegevens: {} } });
    assert.equal(v.metadata.dossier.businesscase.aanwezig, false);
    assert.equal(v.metadata.dossier.offerte.aanwezig, false);
    assert.ok(v.metadata.dossier.businesscase.waarom.length > 10);
  });
});

/* ============================================================================
   C30 · DE TOEWIJZING
   ========================================================================== */
describe('G-0a547363 · de toewijzing bereikt het CRM, met haar soort', () => {
  test('een toewijzing aan een medewerker reist mee als MEDEWERKER', () => {
    const t = naarVerzoek(proeflead(), { dossier: proefdossier() }).metadata.dossier.toewijzing;
    assert.equal(t.aan, 'opvolgdesk-a');
    assert.equal(t.soort, 'MEDEWERKER');
    assert.equal(t.op, '2026-12-01T10:00:00.000Z');
  });

  test('een dossier zonder toewijzing draagt GEEN en niet null', () => {
    const t = naarVerzoek(proeflead(), { dossier: { rapport_id: 'X', gegevens: {} } }).metadata.dossier.toewijzing;
    assert.equal(t.aan, null);
    assert.equal(t.soort, 'GEEN');
  });

  test('een oud dossier met alleen toegewezen_aan draagt ONBEKEND en liegt niet', () => {
    /* Valkuil 4: een afwezige soort mag geen 'MEDEWERKER' worden. */
    const t = naarVerzoek(proeflead(), {
      dossier: { rapport_id: 'X', gegevens: {}, toegewezen_aan: 'een bestemming' },
    }).metadata.dossier.toewijzing;
    assert.equal(t.aan, 'een bestemming');
    assert.equal(t.soort, 'ONBEKEND');
  });

  test('de vervolgactie reist mee zonder haar volledige interne tekst', () => {
    const d = proefdossier();
    const v = naarVerzoek(proeflead(), { dossier: d });
    const va = v.metadata.dossier.vervolgactie;
    assert.equal(va.actie, 'TECHNISCHE_REVIEW');
    assert.equal(va.wat, 'Technische review — Proefdossier');
    assert.ok(!JSON.stringify(v).includes(d.vervolgactie.toelichting),
      'de volledige toelichting van een interne taak reist mee naar het CRM');
  });

  test('de reviews reizen mee met de naam van wie ze vastlegde', () => {
    const r = naarVerzoek(proeflead(), { dossier: proefdossier() }).metadata.dossier.reviews;
    assert.equal(r.technisch, 'de technicus');
    assert.equal(r.financieel, null);
  });
});

/* ============================================================================
   DE PROJECTIE BREEKT NIETS DAT ER AL WAS
   ========================================================================== */
describe('zonder dossier blijft het verzoek precies wat het was', () => {
  test('er staat dan `dossier: null` en geen half gevuld blok', () => {
    const v = naarVerzoek(proeflead());
    assert.equal(v.metadata.dossier, null,
      'zonder dossier hoort er NIET GEMETEN te staan en geen lege projectie');
  });

  test('dossierProjectie(null) is null en dossierProjectie({}) is een projectie', () => {
    assert.equal(dossierProjectie(null), null);
    assert.equal(dossierProjectie(undefined), null);
    const leeg = dossierProjectie({});
    assert.ok(leeg, 'een leeg dossier hoort wel een projectie te geven');
    assert.equal(leeg.klantgegevens.aangeleverd, 0);
    assert.equal(leeg.klantgegevens.van, 17);
  });
});

/* ============================================================================
   C35 · LEESCONTROLE, OPRUIMING EN DE ACCEPTATIEPROEF
   ========================================================================== */
describe('G-3f6ecb47 · de adapter kan lezen en opruimen', () => {
  test('lees() geeft de bevestigde lead terug, zonder contactgegeven', async () => {
    const a = maakCrmAdapter({ modus: 'test' });
    const uit = await a.registreer({ rapport_id: 'L-1', velden: { naam: { waarde: 'Proefnaam' } } });
    assert.equal(uit.ok, true);
    const gelezen = a.lees('L-1');
    assert.equal(gelezen.ok, true);
    assert.equal(gelezen.rapport_id, 'L-1');
    assert.equal(gelezen.leadId, uit.leadId);
    assert.equal(gelezen.status, 'RAPPORTAGE_AANGEVRAAGD');
    assert.ok(!JSON.stringify(gelezen).includes('Proefnaam'),
      'de leescontrole geeft een contactgegeven terug; dan is zij een tweede bewaarplek');
    assert.ok(gelezen.velden.includes('naam'),
      'de leescontrole hoort te melden WELKE velden er staan, zonder hun waarde');
  });

  test('lees() van een onbekende lead is geen lege lead maar een weigering', () => {
    const a = maakCrmAdapter({ modus: 'test' });
    const uit = a.lees('BESTAAT-NIET');
    assert.equal(uit.ok, false);
    assert.ok(uit.waarom.includes('BESTAAT-NIET'));
  });

  test('lees() van een AFGEKEURDE registratie zegt dat hij is afgekeurd', async () => {
    const a = maakCrmAdapter({ modus: 'live', verstuur: async () => ({ ok: false, waarom: 'nagebootste storing' }) });
    await a.registreer({ rapport_id: 'L-2', velden: {} });
    const uit = a.lees('L-2');
    assert.equal(uit.ok, false);
    assert.equal(uit.afgekeurd, true);
    assert.ok(uit.waarom.includes('nagebootste storing'));
  });

  test('vergeet() ruimt alle plekken op en zegt wat hij heeft weggehaald', async () => {
    const a = maakCrmAdapter({ modus: 'test' });
    await a.registreer({ rapport_id: 'L-3', velden: {} });
    a.zetStatus('L-3', 'RAPPORTAGE_GEGENEREERD');
    const uit = a.vergeet('L-3');
    assert.equal(uit.ok, true);
    assert.equal(uit.geregistreerd, 1);
    assert.equal(a.geregistreerd.length, 0);
    assert.equal(a.status('L-3'), null);
    assert.equal(a.leadIdVan('L-3'), null);
    assert.equal(a.lees('L-3').ok, false);
  });

  test('vergeet() raakt een ANDERE lead niet aan', async () => {
    const a = maakCrmAdapter({ modus: 'test' });
    await a.registreer({ rapport_id: 'L-4', velden: {} });
    await a.registreer({ rapport_id: 'L-5', velden: {} });
    a.vergeet('L-4');
    assert.equal(a.geregistreerd.length, 1);
    assert.equal(a.lees('L-5').ok, true);
  });

  test('vergeet() van een onbekende lead ruimt niets op en liegt niet', () => {
    const a = maakCrmAdapter({ modus: 'test' });
    const uit = a.vergeet('BESTAAT-NIET');
    assert.equal(uit.ok, false);
    assert.equal(uit.geregistreerd, 0);
  });

  test('na vergeet() grendelt de idempotentie niet meer; een herkansing mag', async () => {
    /* Anders was opruimen alleen de helft: de sleutel bleef dan een lead
       bevestigen die niet meer bestaat. */
    const a = maakCrmAdapter({ modus: 'test' });
    const een = await a.registreer({ rapport_id: 'L-6', velden: {} });
    a.vergeet('L-6');
    const twee = await a.registreer({ rapport_id: 'L-6', velden: {} });
    assert.equal(twee.ok, true);
    assert.notEqual(twee.herhaling, true, 'de idempotentiesleutel grendelt een opgeruimde lead nog');
    assert.notEqual(twee.leadId, een.leadId, 'na opruimen hoort dit een nieuwe registratie te zijn');
  });

  test('de acceptatieproef loopt de vier controles van §50 langs', async () => {
    const a = maakCrmAdapter({ modus: 'test' });
    const uit = await acceptatieproef(a, { lead: proeflead('ACC-1'), dossier: proefdossier() });
    assert.equal(uit.ok, true, `de proef faalde: ${JSON.stringify(uit.stappen)}`);
    assert.deepEqual(uit.stappen.map((s) => s.stap),
      ['registreren', 'leescontrole', 'statusdoorgifte', 'opruimen']);
    for (const s of uit.stappen) assert.equal(s.ok, true, `stap ${s.stap} faalde: ${s.waarom}`);
    assert.equal(a.geregistreerd.length, 0, 'de proef heeft zijn eigen lead laten staan');
  });

  test('de proef vraagt om onderdrukking van echte notificaties', async () => {
    const a = maakCrmAdapter({ modus: 'test' });
    const uit = await acceptatieproef(a, { lead: proeflead('ACC-2') });
    assert.equal(uit.onderdruk_notificaties, true);
    const verzoek = uit.stappen[0].verzoek;
    assert.equal(verzoek.metadata.onderdruk_notificaties, true);
    /* ======================================================================
       DEZE TOETS PINDE EEN WOORD EN NIET EEN EIGENSCHAP, en hield daarmee
       precies de meting tegen die hij hoorde af te dekken. Hij eiste de tekst
       'ongemeten'. Op 7 december 2026 IS het gedrag van de ontvangende route
       gemeten — zij leest `onderdruk_notificaties` niet — en toen werd het
       voorbehoud schérper: van 'wij weten het niet' naar 'zij doet het niet,
       en isolatie loopt via een ondertekende kopregel'. Dat is een betere
       mededeling, en de toets ging erop rood.

       WAT HIER NU WORDT GETOETST is de EIGENSCHAP die waar moet blijven: het
       voorbehoud benoemt de ontvangende route en zegt wat deze proef NIET
       dekt. Hoe dat onder woorden komt, mag verbeteren.
       ==================================================================== */
    assert.match(uit.voorbehoud, /route/i,
      'het voorbehoud benoemt de ontvangende route niet');
    assert.match(uit.voorbehoud, /onderdruk_notificaties/,
      'het voorbehoud zegt niets over de onderdrukking die deze proef vraagt');
    assert.match(uit.voorbehoud, /niet wat de andere kant bewaart/i,
      'het voorbehoud zegt niet dat het opruimen alleen deze kant dekt');
  });

  test('de proef WEIGERT in livemodus zonder een benoemde opdracht', async () => {
    /* §50 sluit af met "Maak geen live records aan". Een proef die in
       livemodus zonder opdracht een record maakt, is precies dat. */
    const a = maakCrmAdapter({ modus: 'live', verstuur: async () => ({ ok: true, leadId: 'x' }) });
    const uit = await acceptatieproef(a, { lead: proeflead('ACC-3') });
    assert.equal(uit.ok, false);
    assert.equal(uit.stappen.length, 0, 'er is al een stap gezet voordat de weigering kwam');
    assert.ok(uit.waarom.includes('opdracht'));
  });

  test('met een benoemde opdracht loopt de proef ook in livemodus', async () => {
    const verzoeken = [];
    const a = maakCrmAdapter({
      modus: 'live',
      verstuur: async (verzoek) => { verzoeken.push(verzoek); return { ok: true, leadId: 'live-1' }; },
    });
    const uit = await acceptatieproef(a, { lead: proeflead('ACC-4'), opdracht: 'de directie, 4 december' });
    assert.equal(uit.ok, true, `de proef faalde: ${JSON.stringify(uit.stappen)}`);
    assert.equal(uit.opdracht, 'de directie, 4 december');
    assert.equal(verzoeken.length >= 1, true, 'er is in livemodus niets aangeboden aan de verzendweg');
    assert.equal(verzoeken[0].metadata.onderdruk_notificaties, true);
  });
});

/* ============================================================================
   C39 · DE VARIABELEN DIE DE ADAPTER WERKELIJK LEEST
   ========================================================================== */
describe('G-d2420756 · de configuratienaad heeft één machineleesbare bron', () => {
  test('CONFIGURATIEVARIABELEN noemt precies de variabelen die de CODE leest', () => {
    /* ÉÉN BRON EN GEEN TWEEDE LIJST. Deze toets leest de code met het
       commentaar eruit (valkuil 1) en vergelijkt de verzameling. Een variabele
       die erbij komt zonder in de tabel te staan, valt hier om. */
    const code = zonderCommentaar(readFileSync(CRMPAD, 'utf8'));
    const gevonden = new Set([...code.matchAll(/process\.env\.([A-Z0-9_]+)/g)].map((m) => m[1]));
    assert.ok(gevonden.size > 0, 'nul treffers op process.env; dan meet deze toets niets');
    const getafeld = new Set(CONFIGURATIEVARIABELEN.map((v) => v.naam));
    assert.deepEqual([...gevonden].sort(), [...getafeld].sort(),
      'CONFIGURATIEVARIABELEN wijkt af van wat api/adapters/crm.js werkelijk uit de omgeving leest');
  });

  test('elke variabele zegt waarvoor zij dient en of zij een terugval heeft', () => {
    for (const v of CONFIGURATIEVARIABELEN) {
      assert.ok(v.waarvoor && v.waarvoor.length > 10, `${v.naam} zegt niet waarvoor hij dient`);
      assert.equal(typeof v.verplicht, 'boolean', `${v.naam} zegt niet of hij verplicht is`);
      assert.ok(Object.hasOwn(v, 'terugval'), `${v.naam} zegt niet of er een terugval is`);
    }
  });

  test('de INTEL_CRM_*-variabelen van de activeringsprocedure staan er NIET bij', () => {
    /* Het gemeten gat: `scripts/activeer.mjs:100` keurt de CRM-dienst op
       INTEL_CRM_TOKEN en INTEL_CRM_SOORT, en deze adapter leest die niet.
       GEMETEN NUANCE: de derde variabele daar — `CRM_MODUS` op regel 102 —
       leest hij WEL. De naad is dus twee van de drie en niet drie van de drie.

       DEZE TOETS PINT GEEN DEFECT VAST MAAR EEN INVARIANT: de tabel mag geen
       naam dragen die de code niet leest. Zou de adapter ooit zelf
       INTEL_CRM_TOKEN gaan lezen, dan hoort die naam in de tabel en valt deze
       regel om — en dat is dan de juiste melding en geen vals alarm. */
    const namen = CONFIGURATIEVARIABELEN.map((v) => v.naam);
    assert.ok(!namen.includes('INTEL_CRM_TOKEN'));
    assert.ok(!namen.includes('INTEL_CRM_SOORT'));
    assert.ok(namen.includes('LEAD_EINDPUNT'));
    assert.ok(namen.includes('CRM_MODUS'));
  });
});
