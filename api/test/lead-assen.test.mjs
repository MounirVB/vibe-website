/* ============================================================================
   TOETS — DE ZES ASSEN VAN §11 STAAN APART IN DE LEAD
   ----------------------------------------------------------------------------
   §11 eist zes GESCHEIDEN assen in de commerciële kwalificatie — commerciële
   relevantie, technische haalbaarheid, financiële haalbaarheid, klantintentie,
   urgentie en datakwaliteit — en verbiedt uitdrukkelijk een willekeurige
   leadscore: *"geen willekeurige leadscore; elke classificatie uitlegbaar"*.

   WAT ER WAS, EN WAT ERAAN ONTBRAK. De assen bestonden per KANS —
   `kans()` valideert ze alle zeven en weigert een urgentie zonder reden — maar
   `tel()` in de kansenmatrix telde er maar TWEE: `perKlasse` en
   `perCommercieel`. Buiten de matrix waren de andere vier dus onzichtbaar, en
   de lead kon ze niet dragen. Klantintentie en datakwaliteit stonden er in het
   geheel niet.

   DRIE DINGEN DIE DEZE TOETS BEWAAKT, en het middelste is het strengste:

   1. ALLE ZES ASSEN BESTAAN, en elk draagt een eigen waarde én een uitleg.
   2. ER IS GEEN SAMENGESTELDE SCORE. Niet één getal, geen gemiddelde, geen
      gewogen som. Dat is wat §11 verbiedt, en het is met een toets te meten:
      geen enkel veld in de lead mag 'score' heten of een getal tussen 0 en 100
      zijn dat over de assen gaat.
   3. EEN AS DIE NIET IS VAST TE STELLEN, ZEGT DAT — met de reden. Niet een
      nul, niet een leeg veld. Nul is een getal en 'onbekend' is dat niet.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { naarLead } from '../rapport/leadmapping.js';
import { naarVerzoek } from '../adapters/crm.js';
import { tel } from '../../scripts/rapport/kansen/matrix.mjs';
import { kans, KLASSE, COMMERCIEEL, TECHNISCH, FINANCIEEL, BEWIJS, URGENTIE, COLLECTIEF } from '../../scripts/rapport/kansen/assen.mjs';
import { INTENTIES } from '../../scripts/rapport/intentie.mjs';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/* De zes assen van §11, als LITERAL. Zou er een verdwijnen of van naam
   veranderen, dan hoort dat op te vallen. */
const ZES = [
  'commerciele_relevantie',
  'technische_haalbaarheid',
  'financiele_haalbaarheid',
  'klantintentie',
  'urgentie',
  'datakwaliteit',
];

/* Een rapportage met een kansenmodule die een echte telling draagt. De
   modulestanden zijn GEMETEN op de draaiende opstelling: twaalf modules bij
   een pandaanvraag, waarvan er één op LEEG kan staan. */
function proefrapport({ modules = null, telling = null } = {}) {
  return {
    titel: 'Utrechtseweg 310',
    modules: modules || [
      { sleutel: 'samenvatting', status: 'GEREED' },
      { sleutel: 'dak', status: 'GEREED' },
      { sleutel: 'initiatieven', status: 'LEEG', waarom: 'niets gepubliceerd in dit gebied' },
      { sleutel: 'kansen', status: 'GEREED', telling: telling || tel([proefkans()]) },
    ],
  };
}

function proefkans(over = {}) {
  return kans({
    sleutel: 'zon',
    naam: 'Zonnestroom',
    commercieel: COMMERCIEEL.PLAUSIBEL,
    technisch: TECHNISCH.WAARSCHIJNLIJK,
    financieel: FINANCIEEL.GEEN_PRIJS,
    bewijs: BEWIJS.GEMETEN,
    urgentie: URGENTIE.KNELPUNT,
    urgentieReden: 'de netbeheerder meldt een afnamebeperking in dit gebied',
    collectief: COLLECTIEF.ALLEEN,
    klasse: KLASSE.KANSRIJK,
    waarom: 'het dak is gemeten en draagt ruimte',
    ...over,
  });
}

/* ========================================================================== */
describe('de telling draagt alle zes assen', () => {
  test('tel() telt per as en niet alleen per klasse', () => {
    const t = tel([proefkans(), proefkans({ sleutel: 'batterij', naam: 'Batterij', urgentie: URGENTIE.GEEN, urgentieReden: null })]);
    for (const veld of ['perKlasse', 'perCommercieel', 'perTechnisch', 'perFinancieel', 'perUrgentie', 'perCollectief', 'perBewijs']) {
      assert.ok(t[veld] && typeof t[veld] === 'object',
        `tel() draagt geen '${veld}'; dan is die as buiten de kansenmatrix onzichtbaar`);
    }
    assert.equal(t.totaal, 2);
    assert.equal(t.perTechnisch.WAARSCHIJNLIJK, 2);
    assert.equal(t.perUrgentie.KNELPUNT, 1);
    assert.equal(t.perUrgentie.GEEN, 1);
  });

  test('de REDEN bij urgentie reist mee in de telling', () => {
    /* Een urgentieniveau zonder reden is een verkooptruc — dat staat zo bij de
       as zelf — en een telling per niveau zou die reden kwijtraken. */
    const t = tel([proefkans()]);
    assert.ok(Array.isArray(t.urgentieredenen));
    assert.ok(t.urgentieredenen.some((r) => /afnamebeperking/.test(r)),
      `de urgentiereden staat niet in de telling: ${JSON.stringify(t.urgentieredenen)}`);
  });

  test('tel() maakt GEEN samengestelde waarde', () => {
    const t = tel([proefkans(), proefkans({ sleutel: 'ems', naam: 'EMS' })]);
    for (const sleutel of Object.keys(t)) {
      assert.ok(!/score|gewogen|gemiddeld|totaalscore|punten/i.test(sleutel),
        `tel() draagt '${sleutel}'; §11 verbiedt een willekeurige leadscore`);
    }
  });
});

/* ========================================================================== */
describe('de lead draagt de zes assen, elk uitlegbaar', () => {
  const lead = naarLead({
    rapport_id: 'proef',
    aanvraag: { vastgoedtype: 'kantoorpand', rol: 'eigenaar', intentie: 'netcongestieanalyse' },
    contact: {},
    rapport: proefrapport(),
  });

  test('alle zes assen staan erin, met precies deze namen', () => {
    assert.deepEqual(Object.keys(lead.assen).sort(), [...ZES].sort(),
      'de assen wijken af van de zes die §11 noemt');
  });

  test('elke as draagt een waarde, een herkomst en een UITLEG', () => {
    for (const as of ZES) {
      const a = lead.assen[as];
      assert.ok(a.waarde !== undefined && a.waarde !== null, `as '${as}' draagt geen waarde`);
      assert.ok(a.herkomst, `as '${as}' draagt geen herkomstklasse`);
      assert.ok(a.uitleg && a.uitleg.length > 20,
        `as '${as}' draagt geen uitleg van betekenis: "${a.uitleg}". §11 eist dat elke `
        + 'classificatie uitlegbaar is.');
    }
  });

  test('de klantintentie komt UIT DE AANVRAAG en niet uit de uitkomst', () => {
    /* Een intentie afleiden uit de uitkomst van de rapportage zou de vraag door
       het antwoord vervangen. */
    assert.equal(lead.assen.klantintentie.waarde, 'netcongestieanalyse');
    assert.equal(lead.assen.klantintentie.bron, 'de aanvraag');
    assert.match(lead.assen.klantintentie.uitleg, /de aanvrager vroeg/);
    assert.ok(Array.isArray(lead.assen.klantintentie.kern));
  });

  test('een ONBEKENDE intentiesleutel wordt als zodanig gedragen, met de reden', () => {
    const l = naarLead({
      rapport_id: 'x',
      aanvraag: { vastgoedtype: 'kantoorpand', rol: 'eigenaar', intentie: 'verzonnen-intentie' },
      contact: {},
      rapport: proefrapport(),
    });
    assert.equal(l.assen.klantintentie.waarde, 'ONBEKEND');
    assert.match(l.assen.klantintentie.uitleg, new RegExp(`${Object.keys(INTENTIES).length} bekende intenties`));
  });

  test('GEEN intentie is iets anders dan een onbekende intentie', () => {
    /* Een directe aanvraag zonder landingspagina heeft geen intentiesleutel.
       Dat is geen fout en het mag niet als ONBEKEND lezen, want dan zoekt
       iemand naar een sleutel die nooit is meegegeven. */
    const l = naarLead({
      rapport_id: 'x',
      aanvraag: { vastgoedtype: 'kantoorpand', rol: 'eigenaar' },
      contact: {},
      rapport: proefrapport(),
    });
    assert.equal(l.assen.klantintentie.waarde, 'NIET_OPGEGEVEN');
    assert.match(l.assen.klantintentie.uitleg, /zonder intentiesleutel/);
  });

  test('de datakwaliteit telt een LEGE module niet als gat', () => {
    /* Een module op LEEG heeft gekeken en niets gevonden. Dat is informatie,
       en als zij als gat telt, lijkt elke rapportage over een rustig gebied
       slechter dan zij is. */
    const d = lead.assen.datakwaliteit;
    assert.match(d.uitleg, /keek en vond niets/);
    assert.ok(Array.isArray(d.leeg_met_reden) && d.leeg_met_reden.length === 1);
    assert.equal(d.leeg_met_reden[0].sleutel, 'initiatieven');
    assert.ok(d.leeg_met_reden[0].waarom, 'de lege module draagt geen reden');
  });

  test('de datakwaliteit draagt een VOORBEHOUD tegen sorteren', () => {
    /* Een gebiedsrapportage kent minder modules dan een pandrapportage; twee
       leads hierop sorteren vergelijkt twee verschillende producten. */
    assert.match(lead.assen.datakwaliteit.voorbehoud, /verschillende producten/);
  });

  test('een as die niet is vast te stellen, zegt dat MET de reden', () => {
    const l = naarLead({
      rapport_id: 'x',
      aanvraag: { vastgoedtype: 'gebied', rol: 'gemeente' },
      contact: {},
      /* Geen kansenmodule: dan kunnen vier assen niet worden bepaald. */
      rapport: proefrapport({ modules: [{ sleutel: 'locatieprofiel', status: 'GEREED' }] }),
    });
    for (const as of ['commerciele_relevantie', 'technische_haalbaarheid', 'financiele_haalbaarheid', 'urgentie']) {
      assert.equal(l.assen[as].waarde, 'ONBEKEND', `as '${as}' claimt een waarde zonder kansenmodule`);
      assert.match(l.assen[as].uitleg, /niet vast te stellen/,
        `as '${as}' zegt niet waarom hij onbekend is`);
    }
    /* En nul is geen antwoord: de as zegt ONBEKEND en niet 0. */
    for (const as of ['commerciele_relevantie', 'urgentie']) {
      assert.notEqual(l.assen[as].waarde, 0);
    }
  });
});

/* ========================================================================== */
describe('de assen reizen mee naar het CRM', () => {
  /* DEZELFDE SOORT NAAD als eerder bij de signalen: de lead draagt de assen en
     een PROJECTIE liet ze vallen. Een verkoper die de lead in het CRM
     openslaat, zag dan de signalen wel en de kwalificatie van §11 niet. */
  test('het CRM-verzoek draagt alle zes assen met hun uitleg', () => {
    const lead = naarLead({
      rapport_id: 'proef',
      aanvraag: { vastgoedtype: 'kantoorpand', rol: 'eigenaar', intentie: 'zonpotentieel' },
      contact: { naam: 'X', email: 'x@voorbeeld.invalid' },
      rapport: proefrapport(),
    });
    const v = naarVerzoek(lead);
    assert.ok(v.metadata.assen, 'het CRM-verzoek draagt geen assen');
    assert.deepEqual(Object.keys(v.metadata.assen).sort(), [...ZES].sort());
    for (const [naam, a] of Object.entries(v.metadata.assen)) {
      assert.ok(a.waarde !== undefined, `as '${naam}' draagt geen waarde in het CRM-verzoek`);
      assert.ok(a.uitleg && a.uitleg.length > 20, `as '${naam}' draagt geen uitleg in het CRM-verzoek`);
    }
  });

  test('de herkomstklasse staat NIET twee keer in het verzoek', () => {
    /* Een veld twee keer meesturen levert twee waarheden op die uiteen kunnen
       lopen. De herkomst per VELD staat in `metadata.herkomst`; de assen dragen
       daarom alleen hun waarde en hun uitleg. */
    const lead = naarLead({
      rapport_id: 'proef',
      aanvraag: { vastgoedtype: 'kantoorpand', rol: 'eigenaar' },
      contact: {},
      rapport: proefrapport(),
    });
    const v = naarVerzoek(lead);
    for (const a of Object.values(v.metadata.assen)) {
      assert.ok(!('herkomst' in a), 'een as draagt zijn herkomst OOK in het CRM-verzoek');
    }
    assert.ok(v.metadata.herkomst, 'de herkomst per veld staat niet in het verzoek');
  });

  test('de honeypot blijft leeg en het e-mailadres gaat niet in de assen', () => {
    /* De assen mogen geen contactgegeven dragen: zij gaan naar een CRM-veld dat
       voor kwalificatie is bedoeld. */
    const lead = naarLead({
      rapport_id: 'proef',
      aanvraag: { vastgoedtype: 'kantoorpand', rol: 'eigenaar' },
      contact: { naam: 'Jan de Vries', email: 'jan@voorbeeld.invalid', telefoon: '0612345678' },
      rapport: proefrapport(),
    });
    const v = naarVerzoek(lead);
    assert.equal(v.metadata.company, '');
    const tekst = JSON.stringify(v.metadata.assen);
    for (const geheim of ['jan@voorbeeld.invalid', '0612345678', 'Jan de Vries']) {
      assert.ok(!tekst.includes(geheim), `de assen dragen een contactgegeven: ${geheim}`);
    }
  });
});

/* ========================================================================== */
describe('er is GEEN leadscore, en dat is te meten', () => {
  const lead = naarLead({
    rapport_id: 'proef',
    aanvraag: { vastgoedtype: 'kantoorpand', rol: 'eigenaar', intentie: 'zonpotentieel' },
    contact: {},
    rapport: proefrapport(),
  });

  test('geen enkel veld in de lead heet score of iets wat ernaar ruikt', () => {
    const loop = (x, pad = '') => {
      if (!x || typeof x !== 'object') return;
      for (const [k, v] of Object.entries(x)) {
        assert.ok(!/^(score|leadscore|punten|gewicht|ranking|prioriteitsscore)$/i.test(k),
          `de lead draagt '${pad}${k}'; §11 verbiedt een willekeurige leadscore`);
        loop(v, `${pad}${k}.`);
      }
    };
    loop(lead);
  });

  test('de bron van de lead belooft ook geen score', () => {
    /* Een haak op de BRON naast de haak op de uitkomst: een toekomstige
       toevoeging die wél een score maakt, valt hiermee op ook als zij het veld
       anders noemt. */
    const bron = readFileSync(join(WORTEL, 'api', 'rapport', 'leadmapping.js'), 'utf8');
    const code = bron.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    for (const verboden of ['score', 'gewogen', 'reduce((a, b) => a + b']) {
      assert.ok(!code.includes(verboden),
        `de leadmapping draagt '${verboden}' in de code; dat is de vorm van een samengestelde score`);
    }
  });

  test('de assen staan NAAST de signalen en niet erin', () => {
    /* Een signaal is een vlag om op te filteren; een as is een beoordeling met
       een grond. Ze door elkaar halen levert een signaallijst op waarin
       'datakwaliteit: 7 van de 12' als filter verschijnt. */
    assert.ok(Array.isArray(lead.signalen));
    for (const s of lead.signalen) {
      assert.equal(typeof s, 'string');
      assert.ok(!/ van de /.test(s), `signaal '${s}' draagt een verhouding; dat is een as en geen vlag`);
    }
  });
});
