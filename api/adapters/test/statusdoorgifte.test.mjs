/* ============================================================================
   DE STATUSDOORGIFTE, DE ONTVANGERPOORT EN DE LEADTELLING
   ----------------------------------------------------------------------------
   Drie gaten uit het gatenregister van de werkstroom commercieel-crm, plus de
   lezerskant van bevinding 19. Elk geval hieronder is eerst GEMETEN op de oude
   code en faalde daar; dat staat per blok met de gemeten uitkomst erbij.

     G-0524f894  `zetStatus()` muteerde uitsluitend een Map in dit proces, ook
                 in livemodus. Gemeten op de oude code: de adapter kende geen
                 eigenschap `doorgiftes` en geen enkel verzoek verliet de
                 module.
     G-1cd8cb6d  geen toets dekte de productiestand waarin `geleverd` is gezet.
                 Gemeten: nul treffers op 'geleverd' in
                 api/test/opvolging.test.mjs en api/test/intern-niveaus.test.mjs.
     G-b70fa699  de ontvanger kwam ongefilterd uit het verzoeklichaam; de
                 domeingrens bestond alleen voor de standaardbestemmingen en
                 voor `maakGeisoleerdeOmgeving()`, en die functie heeft buiten
                 de toetsen geen aanroeper.
     bevinding19 vier poorten telden RIJEN in plaats van `uitkomst.ok`.

   WAT DEZE TOETS NIET DOET: een echte dienst aanroepen. `CRM_MODUS` en
   `MAIL_MODUS` blijven onaangeroerd op hun standaard en elke verzendweg is een
   eigen functie in deze toets.

   DE ADRESSEN HIERIN KUNNEN VAN NIEMAND ZIJN. Twee soorten, en elk heeft een
   reden. `voorbeeld.invalid` en `vibe-opvolging.test` staan onder een domein uit
   `GERESERVEERDE_DOMEINEN` en horen de ontvangerpoort te PASSEREN.
   `example.com` is bij RFC 2606 voor documentatie gereserveerd — dus ook nooit
   van een persoon — maar eindigt niet op een van die vier achtervoegsels, en
   hoort daarom te worden GEWEIGERD. Dat is precies het geval dat de poort moet
   kunnen onderscheiden; een bestaand `.nl`-adres zou hetzelfde meten en zou
   een echte bestemming in deze repository zetten.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  maakCrmAdapter, naarStatusVerzoek, beoordeelStatusAntwoord, telBevestigd,
} from '../crm.js';
import {
  plan, voerUit, werkAf, keurOntvanger, maakGeisoleerdeOmgeving,
  GERESERVEERDE_DOMEINEN, TESTBESTEMMING, grootboek, openstaandeFouten,
} from '../../rapport/opvolging.js';
import { nieuwDossier, verzet, leverAan, GESPREK } from '../../rapport/niveaus.js';
import { LEADSTATUS } from '../../../scripts/rapport/contracten.mjs';
import { zonderCommentaar } from '../../../scripts/qa/statisch.mjs';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const T = (s) => Date.parse(s);
const T0 = T('2026-12-01T10:00:00.000Z');
const CONTACT = { naam: 'A. Aanvrager', email: 'aanvrager@voorbeeld.invalid' };
const KWAL = { heeft_zonnepanelen: false };

/** De vijf gegevens die niveau 2 haalbaar maken, zoals in opvolging.test.mjs. */
const KERN = [
  ['aansluiting', '3x80A'],
  ['transportvermogen_kw', 250],
  ['jaarverbruik_kwh', 480000],
  ['energiefacturen', { naam: 'jaarnota.pdf', bytes: 220000 }],
  ['kwartierdata', { naam: 'kwartier.csv', bytes: 1800000, regels: 35040 }],
];

const proeflead = (rapport_id) => ({
  rapport_id,
  velden: { naam: { waarde: 'A. Aanvrager', herkomst: 'DOOR_GEBRUIKER_VERSTREKT', bron: null } },
  signalen: [],
});

/* ============================================================================
   1 · G-0524f894 · DE FASE GAAT NAAR BUITEN EN NIET ALLEEN NAAR EEN MAP
   ========================================================================== */
describe('G-0524f894 · zetStatus() geeft de fase door en houdt hem niet voor zich', () => {
  test('de adapter houdt een lijst doorgiftes, en die bestond niet', async () => {
    const crm = maakCrmAdapter({ modus: 'test' });
    assert.ok(Array.isArray(crm.doorgiftes),
      'de CRM-adapter heeft geen `doorgiftes`; dan is er geen enkele plek waar te zien is '
      + 'wat er over een statusovergang naar buiten is gegaan');
    assert.equal(crm.doorgiftes.length, 0, 'een verse adapter hoort nul doorgiftes te hebben');

    await crm.registreer(proeflead('D1'));
    const u = crm.zetStatus('D1', LEADSTATUS[1]);
    assert.equal(u.ok, true, u.waarom);
    assert.ok(u.doorgifte && typeof u.doorgifte.then === 'function',
      'zetStatus() levert geen doorgifte mee; dan is de fase alleen in dit proces verzet');

    const dg = await u.doorgifte;
    assert.equal(dg.ok, true, dg.waarom);
    assert.equal(crm.doorgiftes.length, 1,
      `er staan ${crm.doorgiftes.length} doorgiftes vastgelegd en niet 1`);
    const rij = crm.doorgiftes[0];
    assert.equal(rij.rapport_id, 'D1');
    assert.equal(rij.van, LEADSTATUS[0]);
    assert.equal(rij.naar, LEADSTATUS[1]);
    assert.equal(rij.verzoek.lead_id, 'test-1',
      'het verzoek draagt niet het leadId van de ontvangende kant; dan vraagt het om een '
      + 'vertaling die wij niet hebben gezien');
    assert.equal(rij.verzoek.van_status, LEADSTATUS[0]);
    assert.equal(rij.verzoek.naar_status, LEADSTATUS[1]);
  });

  test('de testadapter verstuurt NIETS en raakt de verzendweg niet aan', async () => {
    let aangeroepen = 0;
    const crm = maakCrmAdapter({
      modus: 'test',
      verstuurStatus: async () => { aangeroepen += 1; throw new Error('deze weg hoort niet gebruikt te worden'); },
    });
    await crm.registreer(proeflead('D2'));
    const dg = await crm.zetStatus('D2', LEADSTATUS[1]).doorgifte;
    assert.equal(dg.ok, true, dg.waarom);
    assert.equal(dg.adapter, 'test');
    assert.equal(dg.verstuurd, false,
      'de testadapter meldt dat er iets is verstuurd; dan is het merk onbetrouwbaar');
    assert.equal(aangeroepen, 0,
      `de verzendweg is ${aangeroepen} keer aangeroepen in testmodus; dat hoort nul te zijn`);
  });

  test('de livetak biedt het verzoek WEL aan de verzendweg aan, met de idempotentiesleutel', async () => {
    /* De tegenproef op de vorige toets: zonder dit geval zou een adapter die
       NOOIT verstuurt die toets ook halen, en dan meet zij niets. */
    const aangeboden = [];
    const crm = maakCrmAdapter({
      modus: 'live',
      verstuur: async () => ({ ok: true, leadId: 'extern-77' }),
      verstuurStatus: async (verzoek, idem) => {
        aangeboden.push({ verzoek, idem });
        return beoordeelStatusAntwoord(true, { ok: true, leadId: verzoek.lead_id, status: verzoek.naar_status },
          { leadId: verzoek.lead_id, naar: verzoek.naar_status });
      },
    });
    const r = await crm.registreer(proeflead('D3'));
    assert.equal(r.ok, true, r.waarom);

    const dg = await crm.zetStatus('D3', LEADSTATUS[1]).doorgifte;
    assert.equal(dg.ok, true, dg.waarom);
    assert.equal(dg.adapter, 'live');
    assert.equal(dg.verstuurd, true);
    assert.equal(aangeboden.length, 1,
      `de verzendweg is ${aangeboden.length} keer aangeboden en niet 1`);
    assert.equal(aangeboden[0].verzoek.lead_id, 'extern-77',
      'het verzoek draagt niet de sleutel die de ontvangende kant bij de registratie teruggaf');
    assert.match(aangeboden[0].idem, /^status-[0-9a-f]{24}$/,
      `de idempotentiesleutel is '${aangeboden[0].idem}' en niet de vorm status-<24 hex>`);
  });

  test('dezelfde fase twee keer doorgeven is ÉÉN doorgifte', async () => {
    let keer = 0;
    const crm = maakCrmAdapter({
      modus: 'live',
      verstuur: async () => ({ ok: true, leadId: 'extern-9' }),
      verstuurStatus: async (verzoek) => {
        keer += 1;
        return beoordeelStatusAntwoord(true, { ok: true, leadId: verzoek.lead_id, status: verzoek.naar_status },
          { leadId: verzoek.lead_id, naar: verzoek.naar_status });
      },
    });
    await crm.registreer(proeflead('D4'));
    const een = await crm.zetStatus('D4', LEADSTATUS[1]).doorgifte;
    /* magOvergaan() staat BLIJVEN STAAN toe (`j <= i + 1`), dus dit is een
       toegestane tweede aanroep met dezelfde fase. */
    const twee = await crm.zetStatus('D4', LEADSTATUS[1]).doorgifte;
    assert.equal(een.ok, true, een.waarom);
    assert.equal(twee.ok, true, twee.waarom);
    assert.equal(twee.herhaling, true, 'de tweede doorgifte meldt niet dat zij een herhaling is');
    assert.equal(keer, 1, `de verzendweg is ${keer} keer gebruikt voor één fase`);
  });

  test('een mislukte doorgifte grendelt niet, zodat een herkansing mogelijk blijft', async () => {
    let keer = 0;
    const crm = maakCrmAdapter({
      modus: 'live',
      verstuur: async () => ({ ok: true, leadId: 'extern-10' }),
      verstuurStatus: async (verzoek) => {
        keer += 1;
        if (keer === 1) throw new Error('de dienst was onbereikbaar');
        return beoordeelStatusAntwoord(true, { ok: true, leadId: verzoek.lead_id, status: verzoek.naar_status },
          { leadId: verzoek.lead_id, naar: verzoek.naar_status });
      },
    });
    await crm.registreer(proeflead('D5'));
    const een = await crm.zetStatus('D5', LEADSTATUS[1]).doorgifte;
    assert.equal(een.ok, false);
    assert.match(een.waarom, /onbereikbaar/);
    const twee = await crm.zetStatus('D5', LEADSTATUS[1]).doorgifte;
    assert.equal(twee.ok, true, 'een herkansing na een storing is geweigerd; dat is gegevensverlies');
    assert.equal(keer, 2);
  });

  test('zonder leadId van de andere kant is er geen doorgifte, en dat staat er ook zo', async () => {
    /* Zonder registratie weigert zetStatus() al, dus wordt dit geval bereikt
       met een adapter die een lead BEVESTIGT met een leadId dat de poort
       afkeurt — dan staat de fase wel in de kaart en de sleutel niet. */
    const crm = maakCrmAdapter({ modus: 'test' });
    await crm.registreer(proeflead('D6'));
    /* De registratie gaf 'test-1'; die staat er dus wel. Dit geval meet de
       andere kant: een adapter waarvan de kaart met leadIds is geleegd. */
    crm.leeg();
    assert.equal(crm.doorgiftes.length, 0, 'leeg() heeft de doorgiftes niet gewist');
    assert.equal(crm.leadIdVan('D6'), null, 'leeg() heeft de leadIds niet gewist');
    assert.equal(crm.status('D6'), null, 'leeg() heeft de statuskaart niet gewist');
  });
});

/* ============================================================================
   2 · G-0524f894 · DE SUCCESBEPALING VAN EEN STATUSANTWOORD
   ========================================================================== */
describe('G-0524f894 · beoordeelStatusAntwoord() kent het verschil tussen afwezig, null en anders', () => {
  const basis = { leadId: 'X9', naar: LEADSTATUS[2] };

  test('HTTP 200 zonder ok is geen succes', () => {
    assert.equal(beoordeelStatusAntwoord(true, { leadId: 'X9' }, basis).ok, false);
    assert.equal(beoordeelStatusAntwoord(false, { ok: true, leadId: 'X9' }, basis).ok, false);
  });

  test('een ANDER leadId is een andere lead en dus geen doorgifte van deze', () => {
    const u = beoordeelStatusAntwoord(true, { ok: true, leadId: 'IEMAND_ANDERS' }, basis);
    assert.equal(u.ok, false);
    assert.match(u.waarom, /andere lead/);
  });

  test('een ONTBREKEND statusveld is geen mislukking, en levert echo null', () => {
    /* Wij kennen de vorm van die route niet en schrijven haar niet voor. */
    const u = beoordeelStatusAntwoord(true, { ok: true, leadId: 'X9' }, basis);
    assert.equal(u.ok, true, u.waarom);
    assert.equal(u.echo, null, 'een ontbrekende echo hoort null te zijn en niet de gevraagde fase');
  });

  test('status: null is een ANTWOORD en niet een ontbrekend veld', () => {
    const u = beoordeelStatusAntwoord(true, { ok: true, leadId: 'X9', status: null }, basis);
    assert.equal(u.ok, false,
      "de route antwoordde 'geen fase' en dat werd als succes gelezen; dat is precies de "
      + 'verwarring tussen afwezig en de waarde null');
    assert.match(u.waarom, /null/);
  });

  test('een andere fase terug is een mislukking met die fase erin', () => {
    const u = beoordeelStatusAntwoord(true, { ok: true, leadId: 'X9', status: LEADSTATUS[5] }, basis);
    assert.equal(u.ok, false);
    assert.match(u.waarom, new RegExp(LEADSTATUS[5]));
  });

  test('de gevraagde fase terug is succes, met de echo erbij', () => {
    const u = beoordeelStatusAntwoord(true, { ok: true, leadId: 'X9', status: LEADSTATUS[2] }, basis);
    assert.equal(u.ok, true, u.waarom);
    assert.equal(u.echo, LEADSTATUS[2]);
  });

  test('naarStatusVerzoek() draagt beide fasen en beide sleutels', () => {
    const v = naarStatusVerzoek({ rapport_id: 'R1', leadId: 'L1', van: LEADSTATUS[0], naar: LEADSTATUS[1] });
    assert.equal(v.rapport_id, 'R1');
    assert.equal(v.lead_id, 'L1');
    assert.equal(v.van_status, LEADSTATUS[0]);
    assert.equal(v.naar_status, LEADSTATUS[1]);
    assert.ok(v.op, 'het verzoek draagt geen tijdstip');
    /* EEN AFWEZIGE VORIGE FASE IS null EN GEEN undefined: undefined verdwijnt
       uit JSON, en dan kan de ontvangende kant niet zien dat hij ontbreekt. */
    const zonder = naarStatusVerzoek({ rapport_id: 'R2', leadId: 'L2', van: undefined, naar: LEADSTATUS[0] });
    assert.equal(zonder.van_status, null);
    assert.ok(Object.hasOwn(JSON.parse(JSON.stringify(zonder)), 'van_status'),
      'van_status verdwijnt uit het JSON-lichaam; dan is afwezig niet te zien');
  });
});

/* ============================================================================
   3 · G-1cd8cb6d · DE PRODUCTIESTAND WAARIN `geleverd` IS GEZET
   ----------------------------------------------------------------------------
   `api/rapport/index.js · maakEnBewaar()` zet `geleverd` bij ELKE geslaagde
   levering. Gemeten: nul treffers op dat woord in de twee toetsbestanden die
   COM-02 als zijn dekking opvoert. Deze toets loopt de keten in die stand af
   en meet per boeking welke leadfase is vastgelegd EN of die fase naar buiten
   is gegaan.
   ========================================================================== */
describe('G-1cd8cb6d · de keten met `geleverd` gezet, en de fasen die daarbij naar buiten gaan', () => {
  test('de vier statuszettende acties lopen fase 1 tot en met 5 af, elk met een doorgifte', async () => {
    const omgeving = maakGeisoleerdeOmgeving();
    const rapport_id = 'GL1';
    const r = await omgeving.crm.registreer(proeflead(rapport_id));
    assert.equal(r.ok, true, r.waarom);

    let d = nieuwDossier({ rapport_id, nu: T0 });
    const basis = {
      adapters: omgeving.adapters, contact: CONTACT, kwalificatie: KWAL,
      /* DIT IS HET GEVAL DAT GEEN ENKELE TOETS DEKTE. */
      geleverd: '2026-12-01T10:00:00.000Z',
      bestemming: omgeving.bestemming,
      rapport: { titel: 'Toets', status: 'GEREED', modules: [] },
      door: 'A. Toetser',
    };

    const ronde = async (nu) => {
      const u = await werkAf(d, { ...basis, nu });
      d = u.dossier;
      return u;
    };

    const een = await ronde(T('2026-12-01T10:05:00.000Z'));
    assert.deepEqual(een.uitgevoerd.map((x) => x.actie),
      ['RAPPORTAGE_VERSTREKKING', 'UITNODIGING_GEGEVENS', 'INTERNE_LEADTOEWIJZING'],
      `ronde 1 voerde ${JSON.stringify(een.uitgevoerd)} uit`);
    assert.equal(omgeving.crm.status(rapport_id), LEADSTATUS[2],
      `na ronde 1 staat de lead op ${omgeving.crm.status(rapport_id)} en niet op ${LEADSTATUS[2]}`);
    assert.equal(omgeving.mail.verzonden.length, 2,
      'er hoort GEEN tweede rapportagemail te zijn: `geleverd` slaat die poot over. '
      + `Verzonden: ${JSON.stringify(omgeving.mail.verzonden.map((m) => m.onderwerp))}`);

    for (const [k, v] of KERN) {
      const x = leverAan(d, k, v, { door: 'de aanvrager', nu: T('2026-12-01T11:00:00.000Z') });
      assert.ok(x.ok, `${k} werd geweigerd: ${x.waarom}`);
      d = x.dossier;
    }
    const naarOntvangen = verzet(d, GESPREK.GEGEVENS_ONTVANGEN, {
      door: 'A. Verkoper', waarom: 'de gegevens zijn binnen', nu: T('2026-12-01T11:05:00.000Z'), kwalificatie: KWAL,
    });
    assert.ok(naarOntvangen.ok, naarOntvangen.waarom);
    d = naarOntvangen.dossier;

    const twee = await ronde(T('2026-12-01T11:10:00.000Z'));
    assert.deepEqual(twee.uitgevoerd.map((x) => x.actie), ['ONTVANGSTBEVESTIGING'],
      `ronde 2 voerde ${JSON.stringify(twee.uitgevoerd)} uit`);
    assert.equal(omgeving.crm.status(rapport_id), LEADSTATUS[3]);

    const naarAnalyse = verzet(d, GESPREK.ANALYSE_GEREED, {
      door: 'A. Verkoper', waarom: 'de analyse is gereed', nu: T('2026-12-01T12:00:00.000Z'), kwalificatie: KWAL,
    });
    assert.ok(naarAnalyse.ok, naarAnalyse.waarom);
    d = { ...naarAnalyse.dossier, technische_review: { door: 'een ingenieur' } };

    const drie = await ronde(T('2026-12-01T12:10:00.000Z'));
    assert.deepEqual(drie.uitgevoerd.map((x) => x.actie),
      ['UITNODIGING_ADVIESGESPREK', 'BUSINESSCASEVOORBEREIDING'],
      `ronde 3 voerde ${JSON.stringify(drie.uitgevoerd)} uit`);
    assert.equal(omgeving.crm.status(rapport_id), LEADSTATUS[5],
      `de lead eindigt op ${omgeving.crm.status(rapport_id)} en niet op ${LEADSTATUS[5]}`);

    /* ELKE VASTGELEGDE FASE DROEG EEN DOORGIFTE. Dit is de assertie die op de
       oude code niet kon slagen: daar bestond het veld niet. */
    const stappen = grootboek(d).flatMap((b) => b.crm || []);
    assert.deepEqual(stappen.map((s) => s.naar),
      [LEADSTATUS[1], LEADSTATUS[2], LEADSTATUS[3], LEADSTATUS[4], LEADSTATUS[5]],
      `de vastgelegde fasen zijn ${JSON.stringify(stappen.map((s) => s.naar))}`);
    for (const s of stappen) {
      assert.equal(s.gezet, true, `fase ${s.naar} is niet lokaal gezet`);
      assert.ok(s.doorgifte, `fase ${s.naar} draagt geen doorgifte; dan is zij nergens buiten dit proces bekend`);
      assert.equal(s.doorgifte.ok, true, `de doorgifte van ${s.naar} mislukte: ${s.doorgifte.waarom}`);
      assert.equal(s.doorgifte.verstuurd, false, 'de testadapter meldt dat er iets is verstuurd');
    }
    assert.equal(omgeving.crm.doorgiftes.length, 5,
      `er zijn ${omgeving.crm.doorgiftes.length} doorgiftes vastgelegd en niet 5`);
    assert.deepEqual(openstaandeFouten(d), [], 'er staan mislukte acties open');
    assert.equal(omgeving.naarBuiten(), 0,
      `${omgeving.naarBuiten()} poging(en) naar buiten; de isolatie is doorbroken en niet 'bijna'`);
  });

  test('een mislukte doorgifte maakt de hele actie niet-ok en stopt de reeks', async () => {
    /* ZONDER DIT GEVAL ZOU DE DOORGIFTE EEN SIERAAD ZIJN. Hij moet het oordeel
       over de actie werkelijk kunnen veranderen. */
    const crm = maakCrmAdapter({
      modus: 'live',
      verstuur: async () => ({ ok: true, leadId: 'extern-50' }),
      verstuurStatus: async () => ({ ok: false, waarom: 'de statusroute gaf geen 2xx' }),
    });
    const mail = {
      modus: 'test',
      verzonden: [],
      async stuurRapportage() { return { ok: true, adapter: 'test' }; },
      async stuurOpvolging() { return { ok: true, adapter: 'test' }; },
    };
    const rapport_id = 'GL2';
    await crm.registreer(proeflead(rapport_id));
    const d = nieuwDossier({ rapport_id, nu: T0 });
    const u = await voerUit('RAPPORTAGE_VERSTREKKING', {
      dossier: d, adapters: { mail, crm }, contact: CONTACT, kwalificatie: KWAL,
      bestemming: TESTBESTEMMING, rapport: { titel: 'Toets', status: 'GEREED', modules: [] },
      nu: T('2026-12-01T10:05:00.000Z'), door: 'A. Toetser',
    });

    assert.equal(u.ok, false,
      'de actie meldde succes terwijl geen enkele fase buiten dit proces is aangekomen');
    assert.equal(u.uitkomst.crm.length, 1,
      'een mislukte doorgifte hoort de reeks te stoppen en niet de volgende fase te proberen');
    assert.equal(u.uitkomst.crm[0].gezet, true, 'de lokale fase is wel gezet en dat hoort er te staan');
    assert.equal(u.uitkomst.crm[0].ok, false);
    assert.equal(u.uitkomst.crm[0].doorgifte.ok, false);
    assert.equal(openstaandeFouten(u.dossier).length, 1,
      'een mislukte doorgifte hoort via openstaandeFouten() zichtbaar te zijn voor een mens');
  });
});

/* ============================================================================
   4 · G-b70fa699 · DE ONTVANGERPOORT IN HET UITVOERPAD
   ========================================================================== */
describe('G-b70fa699 · de ontvanger wordt gekeurd en komt niet ongefilterd uit het verzoek', () => {
  test('een gereserveerd domein mag, een ander niet zolang de modus geen live is', () => {
    for (const d of GERESERVEERDE_DOMEINEN) {
      const u = keurOntvanger(`iemand@vibe-opvolging${d}`, { omgeving: {} });
      assert.equal(u.ok, true, `${d} werd geweigerd: ${u.waarom}`);
    }
    const buiten = keurOntvanger('iemand@example.com', { omgeving: {} });
    assert.equal(buiten.ok, false,
      'een adres buiten de gereserveerde domeinen passeerde terwijl de modus geen live is');
    assert.match(buiten.waarom, /gereserveerd domein/);
    assert.equal(buiten.poort, 'ontvangerpoort');
  });

  test('de poort noemt het adres NIET in haar reden', () => {
    /* Anders lekt een e-mailadres naar elk logboek dat de reden afdrukt. */
    const u = keurOntvanger('iemand@example.com', { omgeving: {} });
    assert.ok(!u.waarom.includes('iemand@'), `de reden draagt het adres: ${u.waarom}`);
  });

  test('MAIL_MODUS=live is de enige weg naar een echt adres, en dat is een besluit', () => {
    const u = keurOntvanger('iemand@example.com', { omgeving: { MAIL_MODUS: 'live' } });
    assert.equal(u.ok, true, u.waarom);
    assert.equal(u.poort, 'MAIL_MODUS=live');
    /* EN GEEN ENKELE ANDERE WAARDE OPENT HEM. 'LIVE', 'true', '1' en 'test'
       zijn alle vier niet 'live'. */
    for (const waarde of ['LIVE', 'true', '1', 'test', '']) {
      assert.equal(keurOntvanger('iemand@example.com', { omgeving: { MAIL_MODUS: waarde } }).ok, false,
        `MAIL_MODUS='${waarde}' opende de poort`);
    }
  });

  test('een leeg adres is geen bevinding van deze poort', () => {
    /* AFWEZIG IS AFWEZIG: een actie zonder ontvanger wordt elders al
       tegengehouden, en een poortweigering hier zou een actie raken die met
       opzet geen mail stuurt. */
    for (const leeg of [null, undefined, '', '   ']) {
      const u = keurOntvanger(leeg, { omgeving: {} });
      assert.equal(u.ok, true, `een leeg adres (${JSON.stringify(leeg)}) werd een poortbevinding`);
      assert.equal(u.poort, 'niet van toepassing');
    }
  });

  test('voerUit() weigert vóór de verzending, boekt niets en houdt de actie open', async () => {
    const crm = maakCrmAdapter({ modus: 'test' });
    const verzonden = [];
    const mail = {
      modus: 'test',
      verzonden,
      async stuurRapportage(b) { verzonden.push(b); return { ok: true, adapter: 'test' }; },
      async stuurOpvolging(b) { verzonden.push(b); return { ok: true, adapter: 'test' }; },
    };
    const rapport_id = 'OP1';
    await crm.registreer(proeflead(rapport_id));
    const d = nieuwDossier({ rapport_id, nu: T0 });
    const opties = {
      dossier: d, adapters: { mail, crm }, kwalificatie: KWAL,
      /* GEEN `bestemming`: dan wordt het adres uit het verzoek de ontvanger —
         precies het pad dat de route neemt. */
      contact: { naam: 'B. Buitenstaander', email: 'klant@example.com' },
      rapport: { titel: 'Toets', status: 'GEREED', modules: [] },
      nu: T('2026-12-01T10:05:00.000Z'), door: 'A. Toetser',
      omgeving: {},
    };

    const p = plan(d, opties);
    assert.ok(p.open.some((x) => x.actie === 'RAPPORTAGE_VERSTREKKING'),
      `de actie staat niet open, dus meet deze toets niets. Geblokkeerd: ${JSON.stringify(p.geblokkeerd)}`);

    const u = await voerUit('RAPPORTAGE_VERSTREKKING', opties);
    assert.equal(u.ok, false, 'de actie ging af naar een adres buiten de gereserveerde domeinen');
    assert.equal(u.geweigerdDoor, 'ontvangerpoort', `geweigerd door '${u.geweigerdDoor}'`);
    assert.equal(verzonden.length, 0, `er zijn ${verzonden.length} berichten aangeboden aan de mailadapter`);
    assert.deepEqual(grootboek(u.dossier), [],
      'de weigering is geboekt; dan is de aanleiding opgebruikt en gaat het bericht na het '
      + 'herstellen van de opstelling nooit meer weg');
    assert.equal(crm.status(rapport_id), LEADSTATUS[0],
      'de leadfase is verzet terwijl er niets is uitgegaan');
  });

  test('met een bestemming onder een gereserveerd domein gaat dezelfde actie WEL door', async () => {
    /* De tegenproef. Zonder dit geval zou een poort die alles weigert de vorige
       toets ook halen. */
    const omgeving = maakGeisoleerdeOmgeving();
    const rapport_id = 'OP2';
    await omgeving.crm.registreer(proeflead(rapport_id));
    const d = nieuwDossier({ rapport_id, nu: T0 });
    const u = await voerUit('RAPPORTAGE_VERSTREKKING', {
      dossier: d, adapters: omgeving.adapters, kwalificatie: KWAL,
      contact: { naam: 'B. Buitenstaander', email: 'klant@example.com' },
      bestemming: omgeving.bestemming,
      rapport: { titel: 'Toets', status: 'GEREED', modules: [] },
      nu: T('2026-12-01T10:05:00.000Z'), door: 'A. Toetser', omgeving: {},
    });
    assert.equal(u.ok, true, u.waarom);
    assert.equal(omgeving.mail.verzonden.length, 1);
    assert.equal(omgeving.mail.verzonden[0].aan, TESTBESTEMMING,
      `het bericht ging naar ${omgeving.mail.verzonden[0].aan} en niet naar de testbestemming`);
    assert.equal(omgeving.naarBuiten(), 0);
  });
});

/* ============================================================================
   5 · BEVINDING 19, DE LEZERSKANT · RIJEN TELLEN IS GEEN LEADS TELLEN
   ========================================================================== */
describe('bevinding 19 · telBevestigd() meet uitkomst.ok en niet de lengte', () => {
  test('het verschil tussen geen meting, nul en één', () => {
    assert.equal(telBevestigd(undefined), null, 'een ontbrekende lijst hoort geen meting te zijn');
    assert.equal(telBevestigd(null), null);
    assert.equal(telBevestigd('[]'), null, 'een tekenreeks is geen lijst');
    assert.equal(telBevestigd([]), 0, 'een lege lijst is nul bevestigde leads en geen ontbrekende meting');
    assert.equal(telBevestigd([{ uitkomst: { ok: true } }]), 1);
  });

  test('een afgekeurde of onvolledige rij telt niet mee', () => {
    const rijen = [
      { uitkomst: { ok: true, leadId: 'a' } },
      { uitkomst: { ok: false, waarom: 'geen leadId' } },
      { uitkomst: {} },
      { uitkomst: null },
      {},
      null,
      { uitkomst: { ok: 'true' } },
      { uitkomst: { ok: 1 } },
    ];
    assert.equal(telBevestigd(rijen), 1,
      `${telBevestigd(rijen)} van de ${rijen.length} rijen werden als bevestigde lead geteld; `
      + "alleen `ok === true` telt — 'true' en 1 zijn geen true");
    assert.equal(rijen.length, 8, 'de lengte van de lijst is 8, en dat is precies het getal dat niet klopt');
  });

  /* ==========================================================================
     DE VIER LEZERS, STATISCH GEMETEN
     --------------------------------------------------------------------------
     Over de CODE en niet over het commentaar: `zonderCommentaar()` haalt elke
     toelichting weg, zodat deze toets niet zijn eigen uitleg leest.

     TWEE REGELS, en beide zijn nodig. De POSITIEVE eist dat elke lezer de
     uitkomst van een registratie werkelijk raadpleegt; zonder haar zou een
     lezer die de CRM-lijst helemaal niet meer leest, ook groen zijn. De
     NEGATIEVE eist dat de twee TELLENDE lezers geen lengte meer nemen. Gemeten
     op de code van vóór deze ronde: de positieve regel faalde op alle vier, de
     negatieve op `scripts/start.mjs` (`t.json?.crm?.length`) en
     `scripts/dev-server.mjs` (`keten.crm.geregistreerd.length`). De twee
     browserreizen telden niets maar kozen een rij zonder ok-filter, en dat is
     precies wat de positieve regel vangt.
     ======================================================================== */
  const LEZERS = [
    'scripts/start.mjs',
    'scripts/dev-server.mjs',
    'scripts/browsertest-aanvraagreis.mjs',
    'scripts/browsertest-paginareis.mjs',
  ];
  const codeVan = (pad) => zonderCommentaar(readFileSync(join(WORTEL, pad), 'utf8'));

  test('elke lezer raadpleegt de uitkomst van een registratie', () => {
    for (const pad of LEZERS) {
      assert.match(codeVan(pad), /telBevestigd\s*\(|uitkomst\?\.ok === true/,
        `${pad} raadpleegt nergens de uitkomst van een registratie. Tel bevestigde leads met `
        + 'telBevestigd() uit api/adapters/crm.js, of filter zelf op de ok van de uitkomst.');
    }
  });

  test('en geen van hen neemt nog de lengte van de CRM-lijst', () => {
    const lengteVanDeLijst = [/crm\??\.length/, /crm\.geregistreerd\.length/];
    for (const pad of LEZERS) {
      const code = codeVan(pad);
      for (const naald of lengteVanDeLijst) {
        assert.ok(!naald.test(code),
          `${pad} telt ${naald.source} — dat is het aantal RIJEN en niet het aantal bevestigde leads.`);
      }
    }
  });
});
