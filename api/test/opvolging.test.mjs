/* ============================================================================
   TOETS — DE COMMERCIËLE OPVOLGING: NEGEN ACTIES, ÉÉN KEER, EN NIETS NAAR BUITEN
   ----------------------------------------------------------------------------
   §12 van de Final Completion-opdracht noemt negen opvolgacties bij naam en
   sluit af met vier eisen: gebruik de BESTAANDE adapters, toets alles LOKAAL,
   gebruik een GEÏSOLEERDE mailomgeving, benader GEEN echte klanten.

   Deze toets bestaat omdat elk van die vier eisen op een andere manier stuk
   gaat, en geen van de vier zich laat zien door de code te lezen:

   1. EEN LIJST VAN NEGEN VERLIEST STIL EEN REGEL. Daarom komen de negen
      termen niet uit `ACTIES` maar uit §12 ZELF: deze toets leest
      `docs/strategisch-dossier/01-opdracht-final-completion.md` en vergelijkt.
      Zou de lijst uit de tabel komen die hij keurt, dan keurt hij elke tabel
      goed — ook een tabel met acht acties.

   2. EEN TRIGGER KAN NAAR EEN STAND WIJZEN DIE NIET BESTAAT. Dan gaat de
      actie nooit af en meldt niets dat er iets mis is. Daarom worden de
      standen en de overgangen uit `niveaus.js` GELEZEN en hier niet
      opgeschreven.

   3. EEN OPVOLGMOTOR DIE TWEE KEER AFGAAT, STUURT DEZELFDE KLANT TWEE KEER
      HETZELFDE BERICHT. Dat is het soort fout dat pas bij een klant opvalt.
      De idempotentie wordt daarom op twee plekken gemeten: via het plan en
      via een rechtstreekse tweede `voerUit()` die het plan omzeilt.

   4. "GEÏSOLEERD" IS EEN BEWERING TOTDAT IEMAND HET NUL MEET. De geïsoleerde
      omgeving krijgt een verzendweg die GOOIT en die zijn aanroepen optelt;
      `naarBuiten()` hoort na een volledige keten nul te zijn. Nul is het
      bewijs; 'testmodus' is de verwachting.

   WAT DEZE TOETS NIET MEET, en dat hoort erbij: of een echte maildienst het
   bericht zou aannemen. Daar gaat geen regel van deze laag over — en dat is
   precies de bedoeling, want §12 verbiedt het benaderen van echte klanten.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  ACTIES, ACTIE, KANAAL, BESTEMMINGSOORT, TRIGGERSOORT, SJABLONEN,
  EINDSTANDEN, GERESERVEERDE_DOMEINEN, TESTBESTEMMING, TOEWIJZING_BESTEMMING,
  plan, voerUit, werkAf, bouwSjabloon, maakContext, grootboek, alAfgegaan,
  openstaandeFouten, maakGeisoleerdeOmgeving, maakOpvolgwachtrij,
  toetsBestemmingen, eisen, aanleidingenVoor,
} from '../rapport/opvolging.js';

import {
  GESPREK, OVERGANGEN, nieuwDossier, verzet, leverAan, legReviewVast,
} from '../rapport/niveaus.js';
import { LEADSTATUS } from '../../scripts/rapport/contracten.mjs';
import { Wachtrij } from '../rapport/wachtrij.js';
import { maakMailadapter } from '../adapters/mail.js';

/* ---------------------------------------------------------------- fixtures
   HET E-MAILADRES STAAT ONDER `.invalid`, door RFC 2606 gereserveerd. Een
   fixture met een adres dat zou kunnen bestaan, is een fixture die op een dag
   iemand bereikt. 'de lijst draagt geen adres dat kan bestaan' meet dit terug
   over dit bestand ZELF, dus een nieuw adres hier valt daar om. */
const CONTACT = { naam: 'A. Aanvrager', email: 'aanvrager@voorbeeld.invalid' };
const KWAL = { heeft_zonnepanelen: false };
const T0 = Date.parse('2026-12-03T10:00:00.000Z');
const DAG = 86_400_000;

/* De vijf gegevens die niveau 2 haalbaar maken, zoals in niveauketen.test.mjs. */
const KERN = [
  ['aansluiting', '3x80A'],
  ['transportvermogen_kw', 250],
  ['jaarverbruik_kwh', 480000],
  ['energiefacturen', { naam: 'jaarnota.pdf', bytes: 220000 }],
  ['kwartierdata', { naam: 'kwartier.csv', bytes: 1800000, regels: 35040 }],
];

function metKern(dossier, nu = T0) {
  let d = dossier;
  for (const [k, v] of KERN) {
    const r = leverAan(d, k, v, { door: 'de aanvrager', nu });
    assert.ok(r.ok, `${k} werd geweigerd: ${r.waarom}`);
    d = r.dossier;
  }
  return d;
}

function stap(dossier, naar, nu = T0) {
  const r = verzet(dossier, naar, { door: 'A. Verkoper', nu, kwalificatie: KWAL });
  assert.ok(r.ok, `de overgang naar ${naar} werd geweigerd: ${r.waarom}`);
  return r.dossier;
}

/** Een geïsoleerde omgeving plus de basisopties die elke actie nodig heeft. */
function opstelling({ nu = T0, rapport = null, contact = CONTACT } = {}) {
  const omgeving = maakGeisoleerdeOmgeving();
  return {
    omgeving,
    basis: {
      contact, rapport, kwalificatie: KWAL, nu,
      adapters: omgeving.adapters,
      bestemming: omgeving.bestemming,
    },
  };
}

/* ============================================================================
   EEN DOSSIER MET EEN LEAD ERACHTER — en waarom dat moet
   ----------------------------------------------------------------------------
   Deze toetsen maakten een dossier met `nieuwDossier({rapport_id})` en lieten
   daarna de opvolgacties lopen. Dat werkte, omdat `zetStatus()` in de
   CRM-adapter bij een ONBEKEND `rapport_id` stil `|| LEADSTATUS[0]` las en dus
   een beginstand aannam: de lead werd vooruitgezet terwijl hij niet bestond.

   Dat was bevinding 20 van de onafhankelijke CRM-review, en zij is op
   3 december 2026 gerepareerd. De adapter weigert nu met zoveel woorden: *"dit
   CRM kent voor rapport_id 'X' geen bevestigde lead; een beginstand aannemen
   zou een lead vooruit zetten die hier niet bestaat."*

   DAARMEE VIEL DE PREMISSE VAN DRIE TOETSEN WEG. Zij leunden op het defect:
   zonder lead toch een geslaagde CRM-stap. In de ECHTE keten bestaat die lead
   altijd — `api/rapport/index.js · maakEnBewaar()` registreert hem vóór er één
   opvolgactie loopt. De toetsen waren dus onrealistisch, niet de reparatie.

   DEZE HELPER MAAKT DE TOETS REALISTISCH en niet milder: hij registreert een
   echte lead in de geïsoleerde testadapter, precies zoals de keten doet. Wat
   NIET is gedaan: de testadapter laten auto-registreren bij een onbekende id.
   Dat zou het defect in het meetinstrument terugzetten en de toets blind maken
   voor precies de fout die net is gerepareerd.
   ========================================================================== */
async function dossierMetLead(omgeving, rapport_id, nu = T0) {
  const r = await omgeving.crm.registreer({
    rapport_id, naam: CONTACT.naam, email: CONTACT.email, metadata: {},
  });
  assert.equal(r.ok, true, `de lead voor ${rapport_id} is niet geregistreerd: ${r.waarom || '(geen reden)'}`);
  return nieuwDossier({ rapport_id, nu });
}

/* ============================================================================
   1 · DE NEGEN ACTIES KOMEN UIT §12 ZELF
   ========================================================================== */
describe('de negen acties van §12', () => {
  /** De negen opsommingsregels uit §12 van de opdracht, uit het document. */
  function eisenUitDeOpdracht() {
    const pad = new URL('../../docs/strategisch-dossier/01-opdracht-final-completion.md', import.meta.url);
    const tekst = readFileSync(pad, 'utf8');
    const begin = tekst.indexOf('\n## 12. Automatische opvolging');
    assert.notEqual(begin, -1,
      '§12 is niet in docs/strategisch-dossier/01-opdracht-final-completion.md gevonden. '
      + 'Is de kop herschreven, pas dan de zoekterm in deze toets aan — niet de actietabel.');
    const rest = tekst.slice(begin + 1);
    const eind = rest.indexOf('\n## ');
    const blok = eind === -1 ? rest : rest.slice(0, eind);
    return blok.split('\n')
      .filter((r) => r.startsWith('- '))
      .map((r) => r.slice(2).trim().replace(/\.$/, ''));
  }

  test('het zijn er negen, en precies die negen', () => {
    const uitDeOpdracht = eisenUitDeOpdracht();
    assert.equal(uitDeOpdracht.length, 9,
      `§12 noemt ${uitDeOpdracht.length} opsommingsregels en niet 9. Is de opdracht veranderd, `
      + 'breid dan ACTIES in api/rapport/opvolging.js uit; verander deze toets niet.');
    assert.deepEqual(ACTIES.map((a) => a.eis), uitDeOpdracht,
      'de eisen in ACTIES wijken af van de opsomming in §12. Zet de tabel in de volgorde van '
      + 'de opdracht en neem de termen letterlijk over.');
  });

  test('elke actie heeft een trigger, een sjabloon, een kanaal en een wachttijd', () => {
    for (const a of ACTIES) {
      assert.ok(a.trigger && a.trigger.soort, `${a.sleutel} heeft geen trigger; voeg er een toe aan ACTIES`);
      assert.ok(Object.values(TRIGGERSOORT).includes(a.trigger.soort),
        `${a.sleutel} heeft triggersoort '${a.trigger.soort}'; bekend zijn ${Object.values(TRIGGERSOORT).join(' en ')}`);
      assert.ok(Object.hasOwn(SJABLONEN, a.sjabloon),
        `${a.sleutel} verwijst naar sjabloon '${a.sjabloon}', en dat staat niet in SJABLONEN`);
      assert.ok(Object.values(KANAAL).includes(a.kanaal),
        `${a.sleutel} heeft kanaal '${a.kanaal}'; bekend zijn ${Object.values(KANAAL).join(', ')}`);
      assert.equal(typeof a.wachttijdMs, 'number', `${a.sleutel} heeft geen numerieke wachttijd`);
      assert.ok(a.wachttijdMs >= 0, `${a.sleutel} heeft een negatieve wachttijd`);
      assert.equal(typeof a.nietAls, 'function',
        `${a.sleutel} heeft geen nietAls; elke actie hoort te zeggen wanneer hij NIET afgaat`);
      assert.ok(Object.values(BESTEMMINGSOORT).includes(a.bestemming),
        `${a.sleutel} heeft bestemming '${a.bestemming}', en die soort bestaat niet`);
    }
  });

  test('de drie kanalen worden alle drie gebruikt', () => {
    /* Zou een kanaal leeg blijven, dan is het een begrip zonder uitvoering —
       en dan staat er code die nooit draait. */
    const gebruikt = new Set(ACTIES.map((a) => a.kanaal));
    for (const k of Object.values(KANAAL)) {
      assert.ok(gebruikt.has(k), `kanaal ${k} wordt door geen enkele actie gebruikt`);
    }
  });

  test('precies één actie verzet de stand zelf, en dat is de uitnodiging', () => {
    /* §10 houdt menselijke goedkeuring voor een offerte. Een motor die standen
       verzet waar hij maar kan, komt daar onvermijdelijk een keer aan. */
    const metGevolg = ACTIES.filter((a) => a.gevolg);
    assert.deepEqual(metGevolg.map((a) => a.sleutel), ['UITNODIGING_GEGEVENS'],
      'alleen de uitnodiging voor aanvullende gegevens hoort de stand te verzetten. '
      + 'Wil een andere actie dat ook, leg dan eerst vast wie dat besluit neemt.');
    assert.equal(metGevolg[0].gevolg.naar, GESPREK.UITGENODIGD_VOOR_GEGEVENS);
  });

  test('`eisen()` geeft de negen in de volgorde van §12 terug', () => {
    const e = eisen();
    assert.equal(e.length, 9);
    assert.deepEqual(e.map((x) => x.nummer), [1, 2, 3, 4, 5, 6, 7, 8, 9],
      'de nummering hoort die van §12 te volgen; een gat of een dubbel nummer maakt de matrix onleesbaar');
  });
});

/* ============================================================================
   2 · ELKE TRIGGER WIJST NAAR IETS DAT IN NIVEAUS.JS BESTAAT
   ========================================================================== */
describe('de triggers hangen aan de bestaande toestandsmachine', () => {
  test('elke TOESTAND-trigger is een bestaande GESPREK-stand', () => {
    const standen = Object.keys(GESPREK);
    for (const a of ACTIES) {
      if (a.trigger.soort !== TRIGGERSOORT.TOESTAND) continue;
      assert.ok(standen.includes(a.trigger.toestand),
        `${a.sleutel} hangt aan stand '${a.trigger.toestand}', en die staat niet in GESPREK van `
        + `api/rapport/niveaus.js. Bekend zijn: ${standen.join(', ')}.`);
    }
  });

  test('elke OVERGANG-trigger staat werkelijk in OVERGANGEN', () => {
    for (const a of ACTIES) {
      if (a.trigger.soort !== TRIGGERSOORT.OVERGANG) continue;
      const uit = OVERGANGEN[a.trigger.van];
      assert.ok(Array.isArray(uit),
        `${a.sleutel} hangt aan een overgang vanaf '${a.trigger.van}', en die stand heeft geen regel in OVERGANGEN`);
      assert.ok(uit.some((o) => o.naar === a.trigger.naar),
        `${a.sleutel} hangt aan ${a.trigger.van} → ${a.trigger.naar}, en die overgang staat niet in `
        + `OVERGANGEN. Vanaf '${a.trigger.van}' kan het gesprek naar: ${uit.map((o) => o.naar).join(', ')}.`);
    }
  });

  test('geen enkele actie hangt aan een eindstand', () => {
    /* Een actie op een eindstand gaat nooit af, want `plan()` geeft bij een
       eindstand niets terug. Zo'n actie is dode code die groen meet. */
    /* VIER EINDSTANDEN SINDS G-231c2ac1. GEWONNEN en VERLOREN zijn erbij
       gekomen omdat §54 de keten bij een GEWONNEN OPDRACHT laat eindigen en
       AFGEROND iets anders meet: een gesprek dat netjes is dichtgezet zonder
       dat er iets is verkocht, is óók afgerond. De literal blijft een literal
       — zou hij uit OVERGANGEN worden gelezen, dan keurt deze toets elke
       tabel goed. */
    assert.deepEqual([...EINDSTANDEN].sort(), [
      GESPREK.AFGEROND, GESPREK.AFGEWEZEN, GESPREK.GEWONNEN, GESPREK.VERLOREN,
    ].sort(), 'EINDSTANDEN wordt uit OVERGANGEN afgeleid; wijkt dit af, dan is de tabel veranderd');
    for (const a of ACTIES) {
      const raakt = a.trigger.soort === TRIGGERSOORT.TOESTAND ? a.trigger.toestand : a.trigger.naar;
      assert.ok(!EINDSTANDEN.includes(raakt),
        `${a.sleutel} hangt aan eindstand '${raakt}' en gaat dus nooit af`);
    }
  });

  test('elke CRM-fase die een actie zet, staat in LEADSTATUS', () => {
    for (const a of ACTIES) {
      for (const s of a.crmstatussen) {
        assert.ok(LEADSTATUS.includes(s),
          `${a.sleutel} zet leadfase '${s}', en die staat niet in LEADSTATUS van `
          + `scripts/rapport/contracten.mjs. Bekend zijn: ${LEADSTATUS.join(', ')}.`);
      }
    }
  });

  test('de CRM-fasen lopen op en springen niet', () => {
    /* `magOvergaan()` staat maximaal één fase vooruit toe. Een tabel die twee
       fasen in één actie zet, krijgt een weigering die pas in productie
       opvalt — tenzij de stappen afzonderlijk worden gezet, en dat is wat de
       tabel doet. Hier wordt de ORDE van de reeks gemeten.

       DE REEKS BEGINT BIJ FASE 0 EN NIET BIJ -1, want fase 0 is al gezet
       voordat de opvolging begint: `crm.registreer()` in
       api/rapport/index.js:113 zet LEADSTATUS[0] bij het aanmaken van de lead.
       Zou deze toets bij -1 beginnen, dan zou hij eisen dat een opvolgactie
       die fase nóg een keer zet — en dat is precies de dubbele registratie die
       de adapter met zijn idempotentiesleutel voorkomt. */
    assert.equal(LEADSTATUS[0], 'RAPPORTAGE_AANGEVRAAGD',
      'de eerste leadfase is veranderd; dan verschuift ook waar de opvolging begint');
    let vorige = 0;
    for (const a of ACTIES) {
      for (const s of a.crmstatussen) {
        const i = LEADSTATUS.indexOf(s);
        assert.equal(i, vorige + 1,
          `${a.sleutel} zet '${s}' (fase ${i}) terwijl de vorige vastgelegde fase ${vorige} was. `
          + 'Elke fase hoort precies één stap na de vorige te komen; anders weigert magOvergaan().');
        vorige = i;
      }
    }
  });
});

/* ============================================================================
   3 · HET PLAN — WAT STAAT OPEN, WAT WACHT, WAT IS GEBLOKKEERD
   ========================================================================== */
describe('het plan', () => {
  test('een vers dossier opent drie acties en wacht op de herinnering', () => {
    const d = nieuwDossier({ rapport_id: 'plan-1', nu: T0 });
    const p = plan(d, { contact: CONTACT, kwalificatie: KWAL, nu: T0 });
    assert.deepEqual(p.open.map((r) => r.actie),
      ['RAPPORTAGE_VERSTREKKING', 'UITNODIGING_GEGEVENS', 'INTERNE_LEADTOEWIJZING'],
      'een verstrekt rapport hoort de levering, de uitnodiging en de toewijzing te openen');
    assert.deepEqual(p.wacht.map((r) => r.actie), [],
      'de herinnering hangt aan UITGENODIGD_VOOR_GEGEVENS en kan nog niet wachten');
  });

  test('de herinnering wacht en gaat pas na de wachttijd af', async () => {
    const { omgeving, basis } = opstelling();
    let d = nieuwDossier({ rapport_id: 'plan-2', nu: T0 });
    d = (await werkAf(d, basis)).dossier;
    assert.equal(d.gesprek, GESPREK.UITGENODIGD_VOOR_GEGEVENS,
      'de uitnodiging hoort de stand te hebben verzet');

    const vroeg = plan(d, { ...basis, nu: T0 + DAG });
    assert.deepEqual(vroeg.open.map((r) => r.actie), [],
      'één dag na de uitnodiging hoort er niets open te staan');
    assert.deepEqual(vroeg.wacht.map((r) => r.actie), ['HERINNERING_GEGEVENS']);
    assert.ok(vroeg.wacht[0].nogMs > 0, 'een wachtende actie hoort te zeggen hoe lang nog');

    const laat = plan(d, { ...basis, nu: T0 + 6 * DAG });
    assert.deepEqual(laat.open.map((r) => r.actie), ['HERINNERING_GEGEVENS'],
      'zes dagen na de uitnodiging hoort de herinnering open te staan');
    assert.equal(omgeving.naarBuiten(), 0);
  });

  test('een eindstand krijgt geen opvolging, en het plan zegt waarom', () => {
    const d = { ...nieuwDossier({ rapport_id: 'plan-3', nu: T0 }), gesprek: GESPREK.AFGEWEZEN };
    const p = plan(d, { contact: CONTACT, nu: T0 });
    assert.deepEqual(p.open, []);
    assert.equal(p.eindstand, GESPREK.AFGEWEZEN);
    assert.equal(p.geblokkeerd.length, ACTIES.length,
      'bij een eindstand horen alle negen acties met een reden geblokkeerd te staan');
    assert.match(p.geblokkeerd[0].waarom, /eindstand/);
  });

  test('zonder e-mailadres gaat geen enkel bericht naar de aanvrager', () => {
    const d = nieuwDossier({ rapport_id: 'plan-4', nu: T0 });
    const p = plan(d, { contact: { naam: 'B. Zonderadres' }, kwalificatie: KWAL, nu: T0 });
    const naarAanvrager = p.open.filter((r) => r.bestemming === BESTEMMINGSOORT.AANVRAGER);
    assert.deepEqual(naarAanvrager, [],
      'zonder ontvanger hoort een bericht naar de aanvrager niet open te staan');
    assert.ok(p.geblokkeerd.some((g) => /geen e-mailadres/.test(g.waarom)),
      'de weigering hoort te zeggen dat er geen e-mailadres is');
    assert.deepEqual(p.open.map((r) => r.actie), ['INTERNE_LEADTOEWIJZING'],
      'de interne toewijzing hoort wél door te gaan: die heeft de aanvrager niet nodig');
  });

  test('een toestandsactie die niet meer geldt, komt in `gemist` en niet in `open`', async () => {
    /* Regel C: een herinnering voor gegevens die binnen zijn, gaat niet af.
       Maar hem stil laten verdwijnen zou verbergen dat er iets is overgeslagen. */
    const { basis } = opstelling();
    let d = nieuwDossier({ rapport_id: 'plan-5', nu: T0 });
    d = (await werkAf(d, basis)).dossier;
    d = metKern(d, T0);
    d = stap(d, GESPREK.GEGEVENS_ONTVANGEN, T0 + DAG);

    const p = plan(d, { ...basis, nu: T0 + 9 * DAG });
    assert.ok(!p.open.some((r) => r.actie === 'HERINNERING_GEGEVENS'),
      'de herinnering hoort niet meer open te staan nu de gegevens binnen zijn');
    assert.ok(p.gemist.some((g) => g.actie === 'HERINNERING_GEGEVENS'),
      'een overgeslagen herinnering hoort in `gemist` te staan, zodat een beheerder hem kan zien');
  });
});

/* ============================================================================
   4 · IDEMPOTENTIE — ÉÉN KEER PER DOSSIER PER AANLEIDING
   ========================================================================== */
describe('een actie gaat per dossier per aanleiding één keer af', () => {
  test('tweemaal werkAf levert niet twee berichten op', async () => {
    const { omgeving, basis } = opstelling();
    let d = nieuwDossier({ rapport_id: 'idem-1', nu: T0 });
    const een = await werkAf(d, basis);
    d = een.dossier;
    const naEen = omgeving.mail.verzonden.length;
    assert.equal(een.uitgevoerd.length, 3);
    assert.equal(naEen, 3, 'drie acties, drie berichten (levering, uitnodiging, toewijzing)');

    const twee = await werkAf(d, basis);
    assert.deepEqual(twee.uitgevoerd, [],
      'de tweede ronde hoort niets uit te voeren; dat zou dezelfde klant hetzelfde bericht twee keer geven');
    assert.equal(omgeving.mail.verzonden.length, naEen,
      `er zijn ${omgeving.mail.verzonden.length} berichten in plaats van ${naEen}. `
      + 'Kijk naar aanleidingSleutel(): de aanleiding hoort de historie-index te dragen.');
  });

  test('een rechtstreekse tweede voerUit() wordt geweigerd, ook met dezelfde planregel', async () => {
    /* Het plan is niet de grendel; `voerUit()` is de laatste plek voor de
       adapter en heeft daarom zijn eigen grendel. */
    const { omgeving, basis } = opstelling();
    const d = await dossierMetLead(omgeving, 'idem-2');
    const p = plan(d, basis);
    const regel = p.open.find((r) => r.actie === 'RAPPORTAGE_VERSTREKKING');

    const eerst = await voerUit(regel, { ...basis, dossier: d });
    assert.equal(eerst.ok, true, `de eerste uitvoering faalde: ${eerst.waarom}`);
    assert.equal(omgeving.mail.verzonden.length, 1);

    const nogmaals = await voerUit(regel, { ...basis, dossier: eerst.dossier });
    assert.equal(nogmaals.ok, false);
    assert.match(nogmaals.waarom, /al afgegaan/,
      'de weigering hoort te zeggen dat de aanleiding al is afgegaan');
    assert.equal(omgeving.mail.verzonden.length, 1,
      'er is een tweede bericht uitgegaan; de grendel in voerUit() doet het niet');
  });

  test('een TWEEDE uitnodiging is een NIEUWE aanleiding en opent een nieuwe herinnering', async () => {
    /* Dit is de keerzijde van de grendel en met opzet zo: wie na een correctie
       opnieuw wordt uitgenodigd, hoort daar ook opnieuw een herinnering bij te
       krijgen. Zou de aanleiding alleen de ACTIE zijn, dan bleef die tweede
       ronde stil. */
    const { basis } = opstelling();
    let d = nieuwDossier({ rapport_id: 'idem-3', nu: T0 });
    d = (await werkAf(d, basis)).dossier;
    d = metKern(d, T0);
    d = stap(d, GESPREK.GEGEVENS_ONTVANGEN, T0 + DAG);
    /* Terug naar de uitnodiging — de correctieronde die OVERGANGEN toestaat. */
    d = stap(d, GESPREK.UITGENODIGD_VOOR_GEGEVENS, T0 + 2 * DAG);

    const aanleidingen = aanleidingenVoor(d, ACTIE.HERINNERING_GEGEVENS);
    assert.equal(aanleidingen.length, 2,
      'twee keer uitgenodigd hoort twee aanleidingen voor de herinnering te geven');
    assert.notEqual(aanleidingen[0].aanleiding, aanleidingen[1].aanleiding,
      'twee aanleidingen met dezelfde sleutel zijn voor de grendel één gebeurtenis');

    const p = plan(d, { ...basis, nu: T0 + 8 * DAG });
    assert.ok(p.open.some((r) => r.actie === 'HERINNERING_GEGEVENS'),
      'de tweede uitnodiging hoort een tweede herinnering te openen. '
      + `Open stond: ${p.open.map((r) => r.actie).join(', ') || 'niets'}.`);
    /* De ontvangstbevestiging staat hier óók open, en dat hoort zo: de
       overgang naar GEGEVENS_ONTVANGEN heeft plaatsgevonden en er is nog geen
       ronde over dit dossier gelopen. Regel C — een overgangsactie verjaart
       niet met de volgende stap. */
    assert.ok(p.open.some((r) => r.actie === 'ONTVANGSTBEVESTIGING'),
      'de ontvangstbevestiging hoort open te blijven staan: haar aanleiding is een overgang die heeft plaatsgevonden');
  });

  test('het grootboek draagt elke afgegane actie met uitkomst', async () => {
    const { omgeving, basis } = opstelling();
    let d = await dossierMetLead(omgeving, 'idem-4');
    d = (await werkAf(d, basis)).dossier;
    const gb = grootboek(d);
    assert.equal(gb.length, 3);
    for (const b of gb) {
      assert.ok(b.actie && b.aanleiding && b.op, 'elke boeking draagt actie, aanleiding en tijd');
      assert.equal(typeof b.ok, 'boolean');
      assert.ok(alAfgegaan(d, b.aanleiding));
    }
    assert.deepEqual(openstaandeFouten(d), [],
      'in een geïsoleerde omgeving horen alle drie de acties te lukken');
  });
});

/* ============================================================================
   5 · DE VOLGORDE — GEEN OFFERTE VOOR DE TWEE REVIEWS
   ========================================================================== */
describe('de volgorde van de keten', () => {
  test('de offertevoorbereiding gaat niet af voordat BEIDE reviews er zijn', async () => {
    const { basis } = opstelling();
    let d = metKern(nieuwDossier({ rapport_id: 'orde-1', nu: T0 }), T0);
    d = stap(d, GESPREK.UITGENODIGD_VOOR_GEGEVENS, T0);
    d = stap(d, GESPREK.GEGEVENS_ONTVANGEN, T0);
    d = stap(d, GESPREK.ANALYSE_GEREED, T0);
    d.businesscase = { gemaakt: true };
    d = stap(d, GESPREK.BUSINESSCASE_GEREED, T0);

    const zonder = plan(d, basis);
    assert.ok(!zonder.open.some((r) => r.actie === 'OFFERTEVOORBEREIDING'),
      'zonder reviews hoort de offertevoorbereiding niet open te staan');
    const g0 = zonder.geblokkeerd.find((x) => x.actie === 'OFFERTEVOORBEREIDING');
    assert.ok(g0, 'de offertevoorbereiding hoort geblokkeerd te staan mét reden');
    assert.match(g0.waarom, /technische EN een financiële review/,
      'de reden hoort uit de voorwaarde van OVERGANGEN te komen en niet hier te zijn herschreven');

    d = legReviewVast(d, 'technisch', { door: 'B. Techniek', nu: T0 }).dossier;
    const metEen = plan(d, basis);
    assert.ok(!metEen.open.some((r) => r.actie === 'OFFERTEVOORBEREIDING'),
      'één review is niet twee');

    d = legReviewVast(d, 'financieel', { door: 'C. Financieel', nu: T0 }).dossier;
    const metBeide = plan(d, basis);
    assert.ok(metBeide.open.some((r) => r.actie === 'OFFERTEVOORBEREIDING'),
      `met beide reviews hoort de offertevoorbereiding open te staan. Geblokkeerd met: `
      + `${JSON.stringify(metBeide.geblokkeerd)}`);
  });

  test('de businesscasevoorbereiding wacht op de technische review', async () => {
    const { basis } = opstelling();
    let d = metKern(nieuwDossier({ rapport_id: 'orde-2', nu: T0 }), T0);
    d = stap(d, GESPREK.UITGENODIGD_VOOR_GEGEVENS, T0);
    d = stap(d, GESPREK.GEGEVENS_ONTVANGEN, T0);
    d = stap(d, GESPREK.ANALYSE_GEREED, T0);

    const zonder = plan(d, basis);
    assert.ok(zonder.open.some((r) => r.actie === 'TECHNISCHE_REVIEW'));
    const g = zonder.geblokkeerd.find((x) => x.actie === 'BUSINESSCASEVOORBEREIDING');
    assert.ok(g, 'de businesscasevoorbereiding hoort geblokkeerd te staan');
    assert.match(g.waarom, /technische review is nog niet vastgelegd/);

    d = legReviewVast(d, 'technisch', { door: 'B. Techniek', nu: T0 }).dossier;
    assert.ok(plan(d, basis).open.some((r) => r.actie === 'BUSINESSCASEVOORBEREIDING'),
      'na de technische review hoort de businesscasevoorbereiding open te staan');
  });

  test('de offertevoorbereiding verzet de stand NIET — §10 houdt de goedkeuring menselijk', async () => {
    const { basis } = opstelling();
    let d = metKern(nieuwDossier({ rapport_id: 'orde-3', nu: T0 }), T0);
    d = stap(d, GESPREK.UITGENODIGD_VOOR_GEGEVENS, T0);
    d = stap(d, GESPREK.GEGEVENS_ONTVANGEN, T0);
    d = stap(d, GESPREK.ANALYSE_GEREED, T0);
    d.businesscase = { gemaakt: true };
    d = stap(d, GESPREK.BUSINESSCASE_GEREED, T0);
    d = legReviewVast(d, 'technisch', { door: 'B. Techniek', nu: T0 }).dossier;
    d = legReviewVast(d, 'financieel', { door: 'C. Financieel', nu: T0 }).dossier;

    const r = await werkAf(d, basis);
    assert.ok(r.uitgevoerd.some((u) => u.actie === 'OFFERTEVOORBEREIDING' && u.ok));
    assert.equal(r.dossier.gesprek, GESPREK.BUSINESSCASE_GEREED,
      'de opvolging hoort het gesprek NIET naar OFFERTE_IN_VOORBEREIDING te zetten; '
      + 'die overgang hoort de naam van een mens te dragen');
  });

  test('de volledige keten doorloopt alle negen acties, elk één keer', async () => {
    const { omgeving, basis } = opstelling();
    let d = await dossierMetLead(omgeving, 'orde-4');
    const ronde = async (nu) => {
      const r = await werkAf(d, { ...basis, nu });
      d = r.dossier;
      return r;
    };

    await ronde(T0);                                  // 1, 3, 4
    await ronde(T0 + 6 * DAG);                        // 5
    d = metKern(d, T0 + 6 * DAG);
    d = stap(d, GESPREK.GEGEVENS_ONTVANGEN, T0 + 6 * DAG);
    await ronde(T0 + 6 * DAG);                        // 2
    d = stap(d, GESPREK.ANALYSE_GEREED, T0 + 7 * DAG);
    await ronde(T0 + 7 * DAG);                        // 6, 7
    d = legReviewVast(d, 'technisch', { door: 'B. Techniek', nu: T0 + 7 * DAG }).dossier;
    await ronde(T0 + 7 * DAG);                        // 8
    d.businesscase = { gemaakt: true };
    d = stap(d, GESPREK.BUSINESSCASE_GEREED, T0 + 8 * DAG);
    d = legReviewVast(d, 'financieel', { door: 'C. Financieel', nu: T0 + 8 * DAG }).dossier;
    await ronde(T0 + 8 * DAG);                        // 9

    const afgegaan = grootboek(d).map((b) => b.actie);
    assert.equal(afgegaan.length, 9,
      `er gingen ${afgegaan.length} acties af en niet 9: ${afgegaan.join(', ')}`);
    assert.deepEqual([...afgegaan].sort(), ACTIES.map((a) => a.sleutel).sort(),
      'alle negen acties uit §12 horen in deze keten precies één keer af te gaan');
    assert.deepEqual(openstaandeFouten(d), []);
    assert.equal(omgeving.naarBuiten(), 0,
      'er is in de hele keten iets aan een weg naar buiten aangeboden');
  });
});

/* ============================================================================
   6 · DE SJABLONEN EN DE LEKPOORT
   ========================================================================== */
describe('de sjablonen', () => {
  function ctxVoor(dossier, extra = {}) {
    return maakContext({
      dossier, contact: CONTACT, kwalificatie: KWAL, nu: T0,
      bestemming: TESTBESTEMMING, ...extra,
    });
  }

  /** Een dossier per actie, in de stand waarin die actie hoort af te gaan. */
  function dossierVoor(actie) {
    let d = metKern(nieuwDossier({ rapport_id: `sjab-${actie.nummer}`, nu: T0 }), T0);
    const doel = actie.trigger.soort === TRIGGERSOORT.TOESTAND ? actie.trigger.toestand : actie.trigger.naar;
    const weg = [
      GESPREK.UITGENODIGD_VOOR_GEGEVENS, GESPREK.GEGEVENS_ONTVANGEN,
      GESPREK.ANALYSE_GEREED, GESPREK.BUSINESSCASE_GEREED,
    ];
    for (const naar of weg) {
      if (d.gesprek === doel) break;
      if (naar === GESPREK.BUSINESSCASE_GEREED) d.businesscase = { gemaakt: true };
      d = stap(d, naar, T0);
    }
    d = legReviewVast(d, 'technisch', { door: 'B. Techniek', nu: T0 }).dossier;
    d = legReviewVast(d, 'financieel', { door: 'C. Financieel', nu: T0 }).dossier;
    return d;
  }

  test('elk van de negen sjablonen levert een onderwerpregel én een tekst', () => {
    for (const a of ACTIES) {
      const b = bouwSjabloon(a, ctxVoor(dossierVoor(a)));
      assert.ok(b.onderwerp.length > 8,
        `het sjabloon van ${a.sleutel} heeft geen bruikbare onderwerpregel`);
      assert.ok(b.tekst.length > 80,
        `het sjabloon van ${a.sleutel} heeft een tekst van ${b.tekst.length} tekens; dat is geen bericht`);
      assert.ok(!/undefined|null|NaN|\[object/.test(b.onderwerp + b.tekst),
        `het sjabloon van ${a.sleutel} drukt een lege waarde af. Kijk naar maakContext(): een veld `
        + 'dat ontbreekt hoort een leesbare terugval te hebben, niet "undefined".');
    }
  });

  test('elk sjabloon is in het Nederlands', () => {
    /* Niet met een taalmodel maar met een eenvoudige vaststelling: een
       Nederlands bericht draagt Nederlandse functiewoorden. Dit vangt de
       vergeten Engelse zin die een opvolgmotor in de praktijk oploopt. */
    for (const a of ACTIES) {
      const b = bouwSjabloon(a, ctxVoor(dossierVoor(a)));
      const tekst = `${b.onderwerp} ${b.tekst}`.toLowerCase();
      assert.ok(/\b(?:de|het|een|van|niet|wij|uw)\b/.test(tekst),
        `het sjabloon van ${a.sleutel} draagt geen Nederlandse functiewoorden`);
      assert.ok(!/\b(?:the|your|please|regards|dear)\b/.test(tekst),
        `het sjabloon van ${a.sleutel} draagt Engelse woorden; deze repository is Nederlands`);
    }
  });

  test('elk sjabloon komt door de lekpoort — geen prijs, geen intern bedrag', () => {
    /* `bouwSjabloon()` roept `eisGeenLek()` aan, en die GOOIT. Dat deze toets
       negen keer niet gooit, IS de meting. */
    for (const a of ACTIES) {
      assert.doesNotThrow(() => bouwSjabloon(a, ctxVoor(dossierVoor(a))),
        `het sjabloon van ${a.sleutel} komt niet door de lekpoort. Draai `
        + 'toetsLek({ redactie: false }) lokaal om te zien welke zone de treffer draagt.');
    }
  });

  test('en de lekpoort laat een bedrag ook werkelijk niet door', async () => {
    /* Een poort die nooit vuurt, is niet te onderscheiden van geen poort.
       Hier draagt de INVOER een interne term, en dan hoort het bericht niet
       uit te gaan — en de actie niet als afgegaan te worden geboekt. */
    const { omgeving, basis } = opstelling({
      rapport: { titel: 'Pand met kostprijs 42000 euro', status: 'GEREED' },
    });
    const d = nieuwDossier({ rapport_id: 'lek-1', nu: T0 });
    const p = plan(d, basis);
    const regel = p.open.find((r) => r.actie === 'UITNODIGING_GEGEVENS');
    assert.ok(regel, 'de uitnodiging hoort open te staan');

    const u = await voerUit(regel, { ...basis, dossier: d });
    assert.equal(u.ok, false, 'een sjabloon met een interne prijsterm hoort niet uit te gaan');
    assert.equal(u.geweigerdDoor, 'lekpoort');
    assert.equal(omgeving.mail.verzonden.length, 0,
      'er is een bericht met een interne prijsterm verstuurd; de poort staat niet in het pad');
    assert.deepEqual(grootboek(u.dossier), [],
      'een geweigerd bericht hoort NIET als afgegaan te worden geboekt; anders is het nooit te herstellen');
  });

  test('het interne toewijzingsbericht draagt geen contactgegevens', () => {
    /* Zie `BEWAARPLEKKEN` in scripts/qa/privacy/bewaarbeleid.mjs: elke plek
       waar contactgegevens belanden, moet daar bekend zijn. Een intern bericht
       dat ze herhaalt, maakt een plek die daar niet staat. */
    const a = ACTIE.INTERNE_LEADTOEWIJZING;
    const b = bouwSjabloon(a, ctxVoor(dossierVoor(a)));
    const samen = `${b.onderwerp}\n${b.tekst}`;
    assert.ok(!samen.includes(CONTACT.email),
      'het interne bericht draagt het e-mailadres van de aanvrager');
    assert.ok(!samen.includes('Aanvrager'),
      'het interne bericht draagt de naam van de aanvrager');
    assert.ok(samen.includes(TOEWIJZING_BESTEMMING),
      'het interne bericht hoort te zeggen aan wie het dossier is toegewezen');
  });

  test('het eerste sjabloon is het bestaande en geen tweede kopie', () => {
    /* §7: geen parallelle componenten. De rapportagemail bestaat al in
       api/adapters/mail.js; hier wordt hij AANGEROEPEN. */
    assert.match(SJABLONEN.RAPPORTAGE_VERSTREKKING.bron, /api\/adapters\/mail\.js/,
      'het sjabloon voor de rapportageverstrekking hoort naar rapportageBericht() in de '
      + 'mailadapter te verwijzen en die tekst niet na te maken');
  });
});

/* ============================================================================
   7 · GEEN ECHT E-MAILADRES, NERGENS
   ========================================================================== */
describe('geen echt e-mailadres in de sjablonen of de fixtures', () => {
  const ADRES = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;

  function bereikbaar(adressen) {
    return [...new Set(adressen)].filter(
      (a) => !GERESERVEERDE_DOMEINEN.some((d) => a.toLowerCase().endsWith(d)),
    );
  }

  test('de standaardbestemmingen staan onder een gereserveerd domein', () => {
    const u = toetsBestemmingen();
    assert.equal(u.ok, true,
      `een standaardbestemming kan bestaan: ${JSON.stringify(u.bevindingen)}. `
      + `Gebruik een adres onder ${GERESERVEERDE_DOMEINEN.join(', ')}.`);
    assert.equal(u.gemeten, 2, 'er horen twee standaardbestemmingen gemeten te worden');
  });

  test('geen gerenderd sjabloon draagt een adres dat kan bestaan', () => {
    const gevonden = [];
    for (const a of ACTIES) {
      let d = metKern(nieuwDossier({ rapport_id: `adr-${a.nummer}`, nu: T0 }), T0);
      d = legReviewVast(d, 'technisch', { door: 'B. Techniek', nu: T0 }).dossier;
      d = legReviewVast(d, 'financieel', { door: 'C. Financieel', nu: T0 }).dossier;
      const ctx = maakContext({ dossier: d, contact: CONTACT, kwalificatie: KWAL, nu: T0, bestemming: TESTBESTEMMING });
      const b = bouwSjabloon(a, ctx);
      gevonden.push(...(`${b.onderwerp}\n${b.tekst}`.match(ADRES) || []));
    }
    assert.deepEqual(bereikbaar(gevonden), [],
      `een sjabloon draagt een adres dat kan bestaan: ${bereikbaar(gevonden).join(', ')}. `
      + 'Zet er een adres onder een gereserveerd domein in, of haal het adres uit de tekst.');
  });

  test('de implementatie en dit toetsbestand dragen geen adres dat kan bestaan', () => {
    /* Een fixture is net zo gevaarlijk als een sjabloon: wie de modus een keer
       op live zet, verstuurt wat er in de fixture staat. */
    for (const rel of ['../rapport/opvolging.js', './opvolging.test.mjs']) {
      const bron = readFileSync(new URL(rel, import.meta.url), 'utf8');
      const over = bereikbaar(bron.match(ADRES) || []);
      assert.deepEqual(over, [],
        `${rel} draagt ${over.length} adres(sen) die kunnen bestaan: ${over.join(', ')}. `
        + `Gebruik een adres onder ${GERESERVEERDE_DOMEINEN.join(', ')}.`);
    }
  });
});

/* ============================================================================
   8 · DE GEÏSOLEERDE MAILOMGEVING VERSTUURT AANTOONBAAR NIETS
   ========================================================================== */
describe('de geïsoleerde mailomgeving', () => {
  test('beide adapters staan in testmodus en elke uitkomst draagt dat merk', async () => {
    const { omgeving, basis } = opstelling();
    assert.equal(omgeving.mail.modus, 'test');
    assert.equal(omgeving.crm.modus, 'test');

    let d = nieuwDossier({ rapport_id: 'iso-1', nu: T0 });
    d = (await werkAf(d, basis)).dossier;
    for (const b of grootboek(d)) {
      if (!b.mail) continue;
      assert.equal(b.mail.adapter, 'test',
        `de boeking van ${b.actie} draagt adapter '${b.mail.adapter}'. Alleen 'test' bewijst dat er `
        + 'niets is verstuurd; elke andere waarde betekent dat er een weg naar buiten open stond.');
    }
  });

  test('de verzendweg naar buiten wordt nul keer aangeboden', async () => {
    const { omgeving, basis } = opstelling();
    let d = nieuwDossier({ rapport_id: 'iso-2', nu: T0 });
    d = (await werkAf(d, basis)).dossier;
    d = (await werkAf(d, { ...basis, nu: T0 + 6 * DAG })).dossier;
    assert.equal(omgeving.naarBuiten(), 0,
      `er is ${omgeving.naarBuiten()} keer iets aan een weg naar buiten aangeboden. `
      + 'Kijk in api/adapters/mail.js naar doe(): in testmodus hoort hij vóór versturen terug te keren.');
    assert.ok(omgeving.mail.verzonden.length > 0,
      'de testmodus hoort de berichten wél vast te leggen; anders is er niets te controleren');
  });

  test('die verzendweg is een echte barrière en geen lege functie', async () => {
    /* Zonder deze meting zou `naarBuiten() === 0` ook kloppen als de
       weigerende weg stilletjes zou slagen — en dan meet de toets ernaast een
       verwachting en geen werkelijkheid. */
    const omgeving = maakGeisoleerdeOmgeving();
    await assert.rejects(
      () => omgeving.verzendweg({ aan: TESTBESTEMMING }),
      /geen verzendweg naar buiten/,
      'de verzendweg van een geïsoleerde omgeving hoort te GOOIEN als hij wordt aangeroepen',
    );
    assert.equal(omgeving.naarBuiten(), 1,
      'de barrière hoort zijn aanroepen te tellen; anders is een doorbraak niet te zien');
    omgeving.leeg();
    assert.equal(omgeving.naarBuiten(), 0);
  });

  test('en die barrière zit in het pad van de adapter, ook in live-modus', async () => {
    /* DE STERKSTE MEETBARE VORM. Niet de testmodus wordt hier gemeten maar de
       VERZENDWEG: een mailadapter in LIVE-modus met deze weg erin krijgt geen
       bericht naar buiten. Daarmee is bewezen dat de barrière in het pad zit
       en niet alleen naast een testmodus staat. Er gaat geen netwerkverkeer
       uit: de weg gooit voordat er iets kan worden verstuurd. */
    const pogingen = [];
    const barriere = async (verzoek) => {
      pogingen.push(verzoek?.aan ?? null);
      throw new Error('de geïsoleerde mailomgeving heeft geen verzendweg naar buiten');
    };
    const adapter = maakMailadapter({ modus: 'live', verstuur: barriere });
    const u = await adapter.stuurOpvolging({
      aan: TESTBESTEMMING, onderwerp: 'proef', tekst: 'proef', aanleiding: 'proef@0:PROEF',
    });
    assert.equal(u.ok, false,
      'met een weigerende verzendweg hoort ook een live adapter geen succes te melden');
    assert.equal(adapter.modus, 'live');
    assert.equal(pogingen.length, 1, 'de verzendweg hoort werkelijk te zijn aangeroepen');
    assert.match(u.fout, /geen verzendweg naar buiten/,
      'de uitkomst hoort de reden van de barrière te dragen en niet een vage fout');
  });

  test('elk bericht gaat naar de testbestemming en nooit naar het adres van de aanvrager', async () => {
    const { omgeving, basis } = opstelling();
    let d = nieuwDossier({ rapport_id: 'iso-3', nu: T0 });
    d = (await werkAf(d, basis)).dossier;
    for (const m of omgeving.mail.verzonden) {
      assert.equal(m.aan, omgeving.bestemming,
        `een bericht ging naar '${m.aan}' in plaats van naar de testbestemming. `
        + 'Geef `bestemming` mee aan voerUit(); dan wordt het adres van de aanvrager nooit aangeboden.');
    }
    assert.ok(!JSON.stringify(omgeving.mail.verzonden).includes(CONTACT.email),
      'het e-mailadres van de aanvrager staat in de vastgelegde berichten');
  });

  test('de omgeving weigert te bouwen als de omgevingsvariabelen naar live wijzen', () => {
    for (const naam of ['MAIL_MODUS', 'CRM_MODUS']) {
      assert.throws(
        () => maakGeisoleerdeOmgeving({ omgeving: { [naam]: 'live' } }),
        new RegExp(naam),
        `met ${naam}=live hoort maakGeisoleerdeOmgeving() te weigeren; een isolatie die zich door `
        + 'een omgevingsvariabele laat openzetten, is geen isolatie',
      );
    }
  });

  test('en weigert een bestemming die zou kunnen bestaan', () => {
    /* HET ADRES WORDT HIER SAMENGESTELD EN NIET UITGESCHREVEN. Gemeten in deze
       sessie: als literal viel dit adres op in de toets
       'de implementatie en dit toetsbestand dragen geen adres dat kan bestaan'
       — en terecht, want die toets hoort niet te weten welk adres een
       negatieve proef is. Samenstellen houdt beide toetsen eerlijk. */
    const kanBestaan = ['iemand', ['een-echt-domein', 'nl'].join('.')].join('@');
    assert.throws(
      () => maakGeisoleerdeOmgeving({ bestemming: kanBestaan }),
      /gereserveerd domein/,
      'een bestemming buiten een gereserveerd domein hoort geweigerd te worden',
    );
  });

  test('het grootboek draagt geen naam, geen e-mailadres en geen telefoonnummer', async () => {
    /* Anders ontstaat er een bewaarplek die verwijderAanvrager() in
       scripts/qa/privacy/bewaarbeleid.mjs niet kent, en dan is een
       verwijderingsverzoek stil onvolledig. */
    const { basis } = opstelling({
      contact: { ...CONTACT, telefoon: '0850600489', organisatie: 'Voorbeeld BV' },
    });
    let d = nieuwDossier({ rapport_id: 'iso-4', nu: T0 });
    d = (await werkAf(d, basis)).dossier;
    const json = JSON.stringify(grootboek(d));
    for (const naald of ['aanvrager@voorbeeld.invalid', 'Aanvrager', '0850600489', 'Voorbeeld BV']) {
      assert.ok(!json.includes(naald),
        `het grootboek draagt '${naald}'. Het hoort alleen de SOORT bestemming te dragen en nooit `
        + 'een contactgegeven; zie BEWAARPLEKKEN in scripts/qa/privacy/bewaarbeleid.mjs.');
    }
    assert.ok(json.includes(BESTEMMINGSOORT.AANVRAGER),
      'de boeking hoort wél te zeggen of het bericht naar de aanvrager of naar intern ging');
  });
});

/* ============================================================================
   9 · DE WACHTRIJ IS DE BESTAANDE
   ========================================================================== */
describe('de wachtrij', () => {
  test('het is de Wachtrij uit api/rapport/wachtrij.js en geen tweede', () => {
    const { omgeving } = opstelling();
    const w = maakOpvolgwachtrij({ adapters: omgeving.adapters });
    assert.ok(w instanceof Wachtrij,
      'maakOpvolgwachtrij() hoort de bestaande Wachtrij terug te geven; een tweede wachtrij is '
      + 'een parallelle component (§7)');
    assert.equal(typeof w.bied, 'function');
    assert.ok(w.grenzen.gelijktijdig >= 1, 'de gelijktijdigheidsgrens hoort uit GRENZEN te komen');
  });

  test('een aangeboden actie wordt uitgevoerd en het dossier komt terug via `bewaar`', async () => {
    const { omgeving, basis } = opstelling();
    const d = nieuwDossier({ rapport_id: 'rij-1', nu: T0 });
    const regel = plan(d, basis).open.find((r) => r.actie === 'RAPPORTAGE_VERSTREKKING');

    const bewaard = [];
    const w = maakOpvolgwachtrij({
      adapters: omgeving.adapters,
      basis,
      bewaar: (dossier) => { bewaard.push(dossier); },
    });
    const klaar = new Promise((r) => w.once('klaar', r));
    const aangeboden = w.bied({ rapport_id: 'rij-1', regel, dossier: d });
    assert.equal(aangeboden.ok, true);
    await klaar;

    assert.equal(bewaard.length, 1, 'de werker hoort het gewijzigde dossier door te geven');
    assert.equal(grootboek(bewaard[0]).length, 1);
    assert.equal(omgeving.mail.verzonden.length, 1);
    assert.equal(omgeving.naarBuiten(), 0);
  });

  test('een geweigerde actie belandt in de uitzonderingen en niet in de stilte', async () => {
    /* Regel B: wat al is uitgegaan, wordt niet herkanst. Wat NIET is uitgegaan
       — een geweigerd sjabloon, een ontbrekende adapter — hoort wel vindbaar
       te zijn. */
    const d = nieuwDossier({ rapport_id: 'rij-2', nu: T0 });
    const { basis } = opstelling();
    const regel = plan(d, basis).open.find((r) => r.actie === 'RAPPORTAGE_VERSTREKKING');
    const w = maakOpvolgwachtrij({ adapters: {}, basis: { ...basis, adapters: {} }, grenzen: { pogingen: 1 } });
    const mislukt = new Promise((r) => w.once('mislukt', r));
    w.bied({ rapport_id: 'rij-2', regel, dossier: d, adapters: {} });
    await mislukt;
    assert.equal(w.uitzonderingen.length, 1,
      'een actie die niet kon worden uitgevoerd, hoort in de uitzonderingenwachtrij te staan');
    assert.match(w.uitzonderingen[0].fout, /niet meegegeven: mail/,
      'de uitzondering hoort bij naam te zeggen welke adapter ontbrak');
  });

  test('en zo’n geweigerde actie staat daarna nog open', async () => {
    /* Het verschil dat `benodigdeAdapters()` maakt: een actie die NIET is
       uitgevoerd, hoort niet in het grootboek te staan — anders is zij voorgoed
       weg terwijl er niets is gebeurd. */
    const { basis } = opstelling();
    const d = nieuwDossier({ rapport_id: 'rij-3', nu: T0 });
    const regel = plan(d, basis).open.find((r) => r.actie === 'RAPPORTAGE_VERSTREKKING');
    const u = await voerUit(regel, { ...basis, dossier: d, adapters: {} });
    assert.equal(u.ok, false);
    assert.equal(u.geweigerdDoor, 'ontbrekende adapter');
    assert.deepEqual(grootboek(u.dossier), [],
      'een niet-uitgevoerde actie hoort niet geboekt te worden');
    assert.ok(plan(u.dossier, basis).open.some((r) => r.actie === 'RAPPORTAGE_VERSTREKKING'),
      'de actie hoort daarna nog open te staan, zodat zij met een adapter alsnog kan afgaan');
  });
});
