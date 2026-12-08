/* ============================================================================
   LOCAL INITIATIVE INTELLIGENCE — TESTS
   ----------------------------------------------------------------------------
   OVERWEGEND NEGATIEF, en om de reden die in `licentiepoort.test.mjs` staat:
   een poort die alleen groen is op een goed document, bewijst niets.

   Elke poort uit `initiatieven.mjs` heeft hieronder minstens één test die
   bewijst dat hij AFKEURT, plus één die bewijst dat hij het goede geval
   DOORLAAT. Dat tweede is niet overbodig: een poort die alles afkeurt, is
   even waardeloos als een poort die alles doorlaat, en wordt dan uitgezet.

   GEEN NETWERK. De enige functie die het netwerk raakt, `zoekKandidaten()`,
   loopt via `zoekBesluiten()` in de adapter, en die gaat via
   `_zetHaalVoorTests()`. De vastgelegde antwoorden staan in `test/data/` met
   hun URL, datum en HTTP-status in het bestand zelf.
   ========================================================================== */
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  SOORTEN, INITIATIEFSTATUS, STATUSLABEL, STATUSWOORDEN, UITVOERINGSWOORDEN,
  DEKKINGSNIVEAUS, INITIATIEFVELDEN, OPLOSSINGEN_PER_SOORT, DOELGROEP_PER_SOORT,
  VERVOLGSTAP_PER_SOORT, INITIATIEFTERMEN, INITIATIEFMETING,
  statusLabel, treffers, leidStatusAf, leidSoortAf,
  extraVelden, voegExtraToe, uitSruRecord, bronteksUit,
  keurInitiatief, keurLijst, POORTEN,
  laadInitiatieven, valideerRegister, initiatievenVoor, mogelijkeDubbelingen,
  gemeenteVoorNaam, laadEigenProjecten, zoekKandidaten,
} from '../initiatieven.mjs';
import { OPLOSSINGEN } from '../contracten.mjs';
import { STATUS } from '../bronnen.mjs';
import { ontleed, _zetHaalVoorTests } from '../adapters/koop-sru.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const DATA = join(HIER, 'data');

const xmlEnergiehub = readFileSync(join(DATA, 'koop-sru-energiehub.xml'), 'utf8');
const xmlWarmte = readFileSync(join(DATA, 'koop-sru-warmteprogramma.xml'), 'utf8');

/** De twaalf vastgelegde records, met de zes extra velden erbij. */
function recordsUit(xml) {
  return voegExtraToe(ontleed(xml), xml).records;
}

const RECORDS_HUB = recordsUit(xmlEnergiehub);
const RECORDS_WARMTE = recordsUit(xmlWarmte);

const hub = (id) => RECORDS_HUB.find((r) => r.publicatie_id === id);
const warmte = (id) => RECORDS_WARMTE.find((r) => r.publicatie_id === id);

/* Een initiatief dat alle acht poorten haalt, opgebouwd uit een ECHT record.
   Geen handgemaakt voorbeeld: een voorbeeld dat ik zelf verzin, haalt de
   poorten omdat ik hem daarop heb geschreven. Dit haalt ze omdat de bron hem
   draagt. */
function goedInitiatief(overschrijf = {}) {
  const basis = uitSruRecord(hub('gmb-2024-3103'), { opgehaald: '2026-11-30', http_status: 200 });
  return { ...basis, ...overschrijf };
}

afterEach(() => { _zetHaalVoorTests(null); });

/* ======================================================= DE VASTLEGGING ZELF */

describe('de vastgelegde SRU-antwoorden', () => {
  test('beide bestanden dragen hun URL, datum en HTTP-status in het bestand', () => {
    for (const [naam, xml] of [['energiehub', xmlEnergiehub], ['warmteprogramma', xmlWarmte]]) {
      assert.match(xml, /https:\/\/repository\.overheid\.nl\/sru\?operation=searchRetrieve/, naam);
      assert.match(xml, /Opgehaald\s+2026-11-30/, naam);
      assert.match(xml, /HTTP-status\s+200/, naam);
      assert.match(xml, /numberOfRecords \d+/, naam);
    }
  });

  test('het toegevoegde commentaar verstoort de ontleding niet', () => {
    /* De vastlegging is het ONGEWIJZIGDE antwoord met één commentaarblok
       erboven. Als dat blok de ontleder zou raken, is de vastlegging geen
       vastlegging meer. */
    assert.equal(ontleed(xmlEnergiehub).totaal, 49);
    assert.equal(ontleed(xmlEnergiehub).records.length, 8);
    assert.equal(ontleed(xmlWarmte).totaal, 156);
    assert.equal(ontleed(xmlWarmte).records.length, 4);
    assert.equal(ontleed(xmlEnergiehub).diagnose, null);
  });

  test('de meting in INITIATIEFMETING komt overeen met de vastlegging', () => {
    assert.equal(INITIATIEFMETING.vastgelegde_records, RECORDS_HUB.length + RECORDS_WARMTE.length);
    assert.equal(
      INITIATIEFMETING.titel_energiehub + INITIATIEFMETING.titel_energiehubs + INITIATIEFMETING.titel_energyhub,
      INITIATIEFMETING.titel_drie_hubvormen_samen,
      'de drie losse tellingen horen op te tellen tot de gezamenlijke; anders telt de bron dubbel',
    );
  });
});

/* ====================================================== DE ZES EXTRA VELDEN */

describe('de velden die ontleed() niet leest', () => {
  test('het Gemeenteblad draagt wél een abstract — anders dan de ACM-set', () => {
    /* Het kopcommentaar van de adapter zegt dat de SRU-respons geen
       dcterms:abstract draagt. Dat is gemeten aan ACM-Staatscourantrecords.
       Deze test legt vast dat het voor het Gemeenteblad niet geldt, zodat die
       aanname niet stilletjes naar deze laag overwaait. */
    const metAbstract = RECORDS_HUB.filter((r) => r.abstract);
    assert.equal(metAbstract.length, INITIATIEFMETING.met_abstract);
    assert.equal(hub('gmb-2024-3103').abstract,
      'Gemeente - omgevingsvergunning - Energiehub fase 1 Veendam - Billitonweg');
  });

  test('organisatietype onderscheidt een gemeente van een provincie', () => {
    assert.equal(hub('gmb-2024-3103').organisatietype, 'gemeente');
    assert.equal(hub('prb-2025-11430').organisatietype, 'provincie');
    assert.equal(hub('prb-2025-11430').provincienaam, 'Noord-Holland');
  });

  test('een lengteverschil tussen basis en extra GOOIT in plaats van te mergen', () => {
    /* DE ERNSTIGSTE STILLE FOUT die deze code kan maken: twee lijsten per
       index aan elkaar rijgen die niet gelijk lang zijn. Dan schuift alles
       één op en staat er een gemeentenaam bij het verkeerde initiatief. */
    const basis = ontleed(xmlEnergiehub);
    const teKort = { ...basis, records: basis.records.slice(0, 3) };
    assert.throws(() => voegExtraToe(teKort, xmlEnergiehub), /uit de pas/);
  });

  test('extraVelden splitst op precies dezelfde records als ontleed', () => {
    assert.equal(extraVelden(xmlEnergiehub).length, ontleed(xmlEnergiehub).records.length);
    assert.equal(extraVelden(xmlWarmte).length, ontleed(xmlWarmte).records.length);
  });
});

/* ============================================= DE AFLEIDING UIT DE BRONTEKST */

describe('de statusafleiding leest woorden die er werkelijk staan', () => {
  test('een verleende vergunning is IN_VOORBEREIDING en niet OPERATIONEEL', () => {
    const i = uitSruRecord(hub('gmb-2025-468361'), { opgehaald: '2026-11-30', http_status: 200 });
    assert.equal(i.status, INITIATIEFSTATUS.IN_VOORBEREIDING);
    assert.ok(i.status_bewijs.woorden.includes('verleende'));
    /* EEN VERLEENDE VERGUNNING IS GEEN ENERGY HUB. Er staat een papier, geen
       installatie. Dit is de val waar een verkooptekst in trapt. */
    assert.notEqual(i.status, INITIATIEFSTATUS.OPERATIONEEL);
    assert.notEqual(i.status, INITIATIEFSTATUS.IN_UITVOERING);
  });

  test('zonder statuswoord is het ONBEKEND en niet het gunstigste geval', () => {
    const i = uitSruRecord(warmte('gmb-2026-70926'), { opgehaald: '2026-11-30', http_status: 200 });
    assert.equal(i.status, INITIATIEFSTATUS.ONBEKEND);
    assert.deepEqual(i.status_bewijs.woorden, []);
    assert.ok(i.redactie.some((r) => /geen statuswoord/.test(r)));
  });

  test('botsende statuswoorden geven ONBEKEND met de botsing erbij', () => {
    const u = leidStatusAf('Ontwerpbesluit tot intrekking van de vergunning; de aanvraag is ingetrokken');
    assert.equal(u.status, INITIATIEFSTATUS.BEEINDIGD, 'een intrekking gaat voor: die overdrijft nooit');
    const v = leidStatusAf('Haalbaarheidsstudie naar een energiehub die in bedrijf genomen is');
    assert.equal(v.status, INITIATIEFSTATUS.ONBEKEND);
    assert.deepEqual(v.botsing, ['IN_ONDERZOEK', 'OPERATIONEEL']);
  });

  test('"in werking" maakt van een regeling geen draaiende installatie', () => {
    /* `overheidwetgeving:inwerkingtredingsdatum` gaat over het BESLUIT. Als
       "in werking" een statuswoord was, zou elke in werking getreden
       subsidieregeling als operationele energy hub in een rapport staan. */
    const u = leidStatusAf('De regeling treedt in werking op 8 april 2026');
    assert.equal(u.status, INITIATIEFSTATUS.ONBEKEND);
    assert.ok(!Object.values(STATUSWOORDEN).flat().includes('in werking'));
  });

  test('een ontkenning telt niet als bewijs', () => {
    /* De gemeten les uit taalpoorten.mjs, hier omgekeerd toegepast: wie de
       ontkenning mist, leest OPERATIONEEL uit een zin die het tegendeel zegt. */
    assert.deepEqual(treffers('De hub is nog niet in gebruik genomen.', STATUSWOORDEN.OPERATIONEEL), []);
    assert.equal(leidStatusAf('De hub is nog niet in gebruik genomen.').status, INITIATIEFSTATUS.ONBEKEND);
    assert.equal(treffers('De hub is in gebruik genomen.', STATUSWOORDEN.OPERATIONEEL).length, 1);
  });

  test('een subsidieregeling voor energiehubs is geen energiehub', () => {
    const i = uitSruRecord(hub('prb-2025-11430'), { opgehaald: '2026-11-30', http_status: 200 });
    assert.equal(i.soort, 'regionaal-programma');
    assert.equal(i.geografische_dekking.niveau, 'PROVINCIE');
    /* EN HIJ KRIJGT GEEN PROJECTSTATUS. `openstellingsbesluit` zegt iets over
       de regeling, niet over een plan op een plek. */
    assert.equal(i.status, INITIATIEFSTATUS.ONBEKEND);
    assert.ok(i.redactie.some((r) => /regeling en geen plan op een plek/.test(r)));
  });

  test('het woord haalbaarheidsstudies in een regelingtitel wordt niet als projectfase gelezen', () => {
    const i = uitSruRecord(hub('prb-2026-5774'), { opgehaald: '2026-11-30', http_status: 200 });
    assert.equal(i.soort, 'regionaal-programma');
    assert.equal(i.status, INITIATIEFSTATUS.ONBEKEND,
      'de regeling GEEFT geld voor haalbaarheidsstudies; zij IS er geen');
  });

  test('botsende soortwoorden geven soort null, en dan weigert de vorm hem', () => {
    const i = uitSruRecord(hub('gmb-2026-511159'), { opgehaald: '2026-11-30', http_status: 200 });
    assert.equal(i.soort, null, 'de titel noemt zowel een energyhub als auto-laadstations');
    assert.deepEqual(i.soort_bewijs.botsing, ['energy-hub', 'laadinfrastructuur']);
    const u = keurInitiatief(i);
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((b) => b.code === 'I7'));
  });
});

describe('wat uitSruRecord met opzet NIET doet', () => {
  const i = uitSruRecord(hub('gmb-2025-468361'), { opgehaald: '2026-11-30', http_status: 200 });

  test('de naam is de ongewijzigde titel en geen bedachte projectnaam', () => {
    assert.equal(i.naam, hub('gmb-2025-468361').titel);
    assert.ok(i.redactie.some((r) => /kort de titel in/.test(r)));
  });

  test('plaats en terrein blijven leeg omdat het record ze niet draagt', () => {
    assert.equal(i.locatie.plaats, null);
    assert.equal(i.locatie.terrein, null);
    assert.ok(i.redactie.some((r) => /plaats en terrein/.test(r)));
  });

  test('vibe_betrokken is altijd false, en er is geen route om dat te veranderen', () => {
    for (const r of [...RECORDS_HUB, ...RECORDS_WARMTE]) {
      const x = uitSruRecord(r, { opgehaald: '2026-11-30', http_status: 200 });
      assert.equal(x.vibe_betrokken, false, x.sleutel);
      assert.equal(x.vibe_project_slug, null, x.sleutel);
    }
  });

  test('betrokken_organisaties bevat alleen de bekendmakende organisatie', () => {
    assert.deepEqual(i.betrokken_organisaties, ['Twenterand']);
    assert.ok(i.redactie.some((r) => /niet de initiatiefnemer/.test(r)));
  });
});

/* ========================================================= DE ACHT POORTEN */

describe('I1 · geen bron en geen URL', () => {
  test('een initiatief zonder bron-URL wordt geweigerd', () => {
    const i = goedInitiatief();
    i.bron = { ...i.bron, url: null };
    const u = keurInitiatief(i);
    assert.equal(u.ok, false);
    const b = u.bevindingen.find((x) => x.code === 'I1');
    assert.ok(b, 'I1 vuurde niet');
    assert.match(b.waarom, /geen URL/);
  });

  test('een lege string is ook geen URL', () => {
    const i = goedInitiatief();
    i.bron = { ...i.bron, url: '   ' };
    assert.ok(keurInitiatief(i).bevindingen.some((x) => x.code === 'I1' && /geen URL/.test(x.waarom)));
  });

  test('zonder bron valt de poort niet om maar keurt hij af', () => {
    const i = goedInitiatief({ bron: null });
    const u = keurInitiatief(i);
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((x) => x.code === 'I1' && /geen bron/.test(x.waarom)));
  });

  test('een URL buiten de CC0-keten wordt geweigerd — ook met dezelfde inhoud', () => {
    /* De gemeente publiceert hetzelfde op haar eigen site. Daar is geen
       hergebruiksverklaring gelezen, dus is het geen bron in deze keten. */
    for (const url of ['https://www.twenterand.nl/nieuws/energiehub', 'https://acm.nl/besluit']) {
      const i = goedInitiatief();
      i.bron = { ...i.bron, url };
      const u = keurInitiatief(i);
      assert.equal(u.ok, false, url);
      assert.ok(u.bevindingen.some((x) => x.code === 'I1' && /geen CC0-bronhost/.test(x.waarom)), url);
    }
  });

  test('zonder identificatie kan een lezer de publicatie niet opvragen', () => {
    const i = goedInitiatief();
    i.bron = { ...i.bron, identificatie: null };
    assert.ok(keurInitiatief(i).bevindingen.some((x) => x.code === 'I1' && /identificatie/.test(x.waarom)));
  });

  test('een publicatiedatum in de toekomst wordt geweigerd', () => {
    const i = goedInitiatief({ publicatiedatum: '2099-01-01' });
    assert.ok(keurInitiatief(i).bevindingen.some((x) => x.code === 'I1' && /toekomst/.test(x.waarom)));
  });

  test('een onvolledige datum is geen datum', () => {
    for (const d of ['2026-02-30', '2026-11', 'gisteren', null]) {
      const i = goedInitiatief({ publicatiedatum: d });
      assert.ok(keurInitiatief(i).bevindingen.some((x) => x.code === 'I1'), String(d));
    }
  });
});

describe('I2 · een status zonder bewijswoord in de brontekst', () => {
  test('status OPERATIONEEL zonder bewijswoord in de brontekst wordt geweigerd', () => {
    /* DE ERNSTIGSTE FOUT DIE DEZE LAAG KAN MAKEN. De brontekst van dit record
       gaat over een ONTVANGEN AANVRAAG. Wie de status met de hand op
       OPERATIONEEL zet, stuurt een lezer naar een leeg terrein. */
    const i = goedInitiatief({ status: INITIATIEFSTATUS.OPERATIONEEL });
    const u = keurInitiatief(i);
    assert.equal(u.ok, false);
    const b = u.bevindingen.find((x) => x.code === 'I2');
    assert.ok(b, 'I2 vuurde niet');
    assert.match(b.waarom, /OPERATIONEEL zonder bewijswoord in de brontekst/);
  });

  test('ook IN_UITVOERING en AFGEROND vragen hun eigen bewijswoord', () => {
    for (const s of ['IN_UITVOERING', 'AFGEROND', 'IN_ONDERZOEK', 'AANGEKONDIGD']) {
      const i = goedInitiatief({ status: INITIATIEFSTATUS[s] });
      const u = keurInitiatief(i);
      assert.equal(u.ok, false, s);
      assert.ok(u.bevindingen.some((x) => x.code === 'I2'), s);
    }
  });

  test('een bewijswoord dat niet in de brontekst staat, wordt geweigerd', () => {
    const i = goedInitiatief({
      status: INITIATIEFSTATUS.OPERATIONEEL,
      status_bewijs: { woorden: ['operationeel'], fragment: 'de hub is operationeel', botsing: null },
    });
    const u = keurInitiatief(i);
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((x) => x.code === 'I2'));
  });

  test('zonder brontekst keurt de poort af in plaats van door te laten', () => {
    const i = goedInitiatief({ brontekst: '' });
    const u = keurInitiatief(i);
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((x) => x.code === 'I2' && /zonder brontekst/.test(x.waarom)));
  });

  test('ONBEKEND is de enige status zonder bewijsplicht', () => {
    const i = goedInitiatief({ status: INITIATIEFSTATUS.ONBEKEND, status_bewijs: { woorden: [], fragment: null, botsing: null } });
    assert.equal(keurInitiatief(i).ok, true, JSON.stringify(keurInitiatief(i).bevindingen));
  });

  test('een status MÉT bewijswoord in de brontekst gaat door', () => {
    const u = keurInitiatief(goedInitiatief());
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
  });
});

describe('I3 · vibe_betrokken en het eigen projectregister', () => {
  const medemblik = () => uitSruRecord(warmte('gmb-2026-70926'), { opgehaald: '2026-11-30', http_status: 200 });

  test('vibe_betrokken kan niet op true zonder record in het eigen projectregister', () => {
    const i = medemblik();
    i.vibe_betrokken = true;
    const u = keurInitiatief(i);
    assert.equal(u.ok, false);
    const b = u.bevindingen.find((x) => x.code === 'I3');
    assert.ok(b, 'I3 vuurde niet');
    assert.match(b.waarom, /zonder vibe_project_slug/);
  });

  test('een slug die niet bestaat, haalt de poort niet', () => {
    const i = medemblik();
    i.vibe_betrokken = true;
    i.vibe_project_slug = 'project-dat-niet-bestaat';
    const u = keurInitiatief(i);
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((x) => x.code === 'I3' && /staat niet in het eigen projectregister/.test(x.waarom)));
  });

  test('een bestaande slug in een ANDERE gemeente haalt de poort ook niet', () => {
    /* De val waarvoor de tweede eis bestaat. `project-ratio-16` bestaat
       werkelijk en staat in Duiven (0226). Het Medemblikse warmteprogramma
       (0420) is daarmee niet verbonden; een poort die alleen het bestaan van
       de slug toetst, verklaart Vibe betrokken bij het programma van een
       gemeente waar zij niets mee te maken heeft. */
    const i = medemblik();
    i.vibe_betrokken = true;
    i.vibe_project_slug = 'project-ratio-16';
    const u = keurInitiatief(i);
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((x) => x.code === 'I3' && /staat in gemeente/.test(x.waarom)));
  });

  test('een slug terwijl vibe_betrokken false is, wordt geweigerd', () => {
    const i = medemblik();
    i.vibe_project_slug = 'project-dormio-medemblik';
    const u = keurInitiatief(i);
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((x) => x.code === 'I3' && /terwijl vibe_betrokken false is/.test(x.waarom)));
  });

  test('vibe_betrokken moet true of false zijn en niet iets dat erop lijkt', () => {
    for (const v of ['true', 1, null, undefined, 'ja']) {
      const i = medemblik();
      i.vibe_betrokken = v;
      assert.ok(keurInitiatief(i).bevindingen.some((x) => x.code === 'I3'), String(v));
    }
  });

  test('een bestaande slug in DEZELFDE gemeente gaat door', () => {
    /* Het enige geval waarin betrokkenheid vast te stellen is, en het bewijst
       dat de poort niet simpelweg alles weigert. */
    const i = medemblik();
    i.vibe_betrokken = true;
    i.vibe_project_slug = 'project-dormio-medemblik';
    const u = keurInitiatief(i);
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
  });

  test('het eigen projectregister koppelt elke slug aan minstens één gemeente', () => {
    const reg = laadEigenProjecten();
    assert.ok(reg.size >= 16, `verwacht minstens 16 projecten, gevonden ${reg.size}`);
    assert.deepEqual(reg.get('project-dormio-medemblik').gemeentecodes, ['0420']);
    assert.deepEqual(reg.get('project-ratio-16').gemeentecodes, ['0226']);
  });
});

describe('I4 · geen suggestie dat Vibe erbij hoort', () => {
  test('de naam Vibe in een tekstveld wordt geweigerd', () => {
    for (const veld of ['naam', 'potentiele_doelgroep', 'mogelijke_vervolgstap']) {
      const i = goedInitiatief({ [veld]: 'Energiehub Veendam, met Vibe Energy als partner' });
      const u = keurInitiatief(i);
      assert.equal(u.ok, false, veld);
      assert.ok(u.bevindingen.some((x) => x.code === 'I4' && /noemt Vibe/.test(x.waarom)), veld);
    }
  });

  test('Vibe mag ook bij ECHTE betrokkenheid niet in de tekst staan', () => {
    /* Betrokkenheid is data — het vlaggetje plus de slug — en geen proza.
       Zodra zij proza wordt, staat zij in een register van andermans plannen
       en is zij niet meer van een bewering over dat plan te onderscheiden. */
    const i = uitSruRecord(warmte('gmb-2026-70926'), { opgehaald: '2026-11-30', http_status: 200 });
    i.vibe_betrokken = true;
    i.vibe_project_slug = 'project-dormio-medemblik';
    i.mogelijke_vervolgstap = 'Vraag Vibe Energy om een toelichting.';
    const u = keurInitiatief(i);
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((x) => x.code === 'I4'));
  });

  test('Vibe in betrokken_organisaties wordt geweigerd', () => {
    const i = goedInitiatief({
      betrokken_organisaties: ['Veendam', 'Vibe Energy'],
      brontekst: `${goedInitiatief().brontekst} · Vibe Energy`,
    });
    const u = keurInitiatief(i);
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((x) => x.code === 'I4' && /hoort daar niet in/.test(x.waarom)));
  });

  test('de eerste persoon wordt geweigerd, ook zonder merknaam', () => {
    /* "Wij kunnen hier een batterij plaatsen" noemt geen merk en suggereert
       hetzelfde. In een register van initiatieven van derden heeft de eerste
       persoon geen plek. */
    for (const tekst of [
      'Wij kunnen hier een batterij plaatsen.',
      'Neem contact met ons op over dit initiatief.',
      'Onze ervaring op dit terrein is bruikbaar.',
    ]) {
      const i = goedInitiatief({ mogelijke_vervolgstap: tekst });
      const u = keurInitiatief(i);
      assert.equal(u.ok, false, tekst);
      assert.ok(u.bevindingen.some((x) => x.code === 'I4' && /eerste persoon/.test(x.waarom)), tekst);
    }
  });

  test('geen vaste doelgroep- of vervolgstaptekst noemt Vibe of staat in de eerste persoon', () => {
    /* De tabellen zelf moeten de poort halen, anders keurt elk initiatief van
       die soort af zodra iemand de teksten gebruikt. */
    for (const [soort, tekst] of [...Object.entries(DOELGROEP_PER_SOORT), ...Object.entries(VERVOLGSTAP_PER_SOORT)]) {
      const i = goedInitiatief({ potentiele_doelgroep: tekst, mogelijke_vervolgstap: tekst });
      const u = keurInitiatief(i);
      assert.ok(!u.bevindingen.some((x) => x.code === 'I4'), `${soort}: ${tekst}`);
    }
  });
});

describe('I5 · een organisatienaam die niet in de brontekst staat', () => {
  test('een organisatienaam die niet in de brontekst staat, wordt geweigerd', () => {
    const i = goedInitiatief({ betrokken_organisaties: ['Veendam', 'Alliander'] });
    const u = keurInitiatief(i);
    assert.equal(u.ok, false);
    const b = u.bevindingen.find((x) => x.code === 'I5');
    assert.ok(b, 'I5 vuurde niet');
    assert.match(b.waarom, /"Alliander" staat niet als eigen woord in de brontekst/);
  });

  test('een naam die bijna in de brontekst staat, is een andere rechtspersoon', () => {
    /* "Liander" tegen "Alliander": één letterverschil en twee verschillende
       organisaties. De poort vergelijkt letterlijk en niet ongeveer. */
    const i = goedInitiatief({
      betrokken_organisaties: ['Liander'],
      brontekst: 'Ontvangen aanvraag, Alliander verzwaart het net',
    });
    assert.ok(keurInitiatief(i).bevindingen.some((x) => x.code === 'I5'));
  });

  test('de bekendmakende organisatie staat er wél in en gaat door', () => {
    const u = keurInitiatief(goedInitiatief({ betrokken_organisaties: ['Veendam'] }));
    assert.ok(!u.bevindingen.some((x) => x.code === 'I5'), JSON.stringify(u.bevindingen));
  });

  test('een lege lijst is geen overtreding, een lege naam wel', () => {
    assert.ok(!keurInitiatief(goedInitiatief({ betrokken_organisaties: [] }))
      .bevindingen.some((x) => x.code === 'I5'));
    assert.ok(keurInitiatief(goedInitiatief({ betrokken_organisaties: ['  '] }))
      .bevindingen.some((x) => x.code === 'I5'));
  });

  test('organisaties zonder brontekst zijn niet te toetsen en worden geweigerd', () => {
    const i = goedInitiatief({ brontekst: '', betrokken_organisaties: ['Veendam'] });
    assert.ok(keurInitiatief(i).bevindingen.some((x) => x.code === 'I5' && /zonder brontekst/.test(x.waarom)));
  });
});

describe('I6 · een aangekondigd initiatief mag niet als uitvoering lezen', () => {
  test('uitvoeringstaal bij een niet-uitvoerende status wordt geweigerd', () => {
    const i = goedInitiatief({ naam: 'Gerealiseerde energy hub Veendam' });
    const u = keurInitiatief(i);
    assert.equal(u.ok, false);
    const b = u.bevindingen.find((x) => x.code === 'I6');
    assert.ok(b, 'I6 vuurde niet');
    assert.match(b.waarom, /suggereert uitvoering/);
  });

  test('de status IN_VOORBEREIDING met "in bedrijf" in de vervolgstap wordt geweigerd', () => {
    const i = goedInitiatief({ mogelijke_vervolgstap: 'De hub is in bedrijf; vraag om een aansluiting.' });
    assert.ok(keurInitiatief(i).bevindingen.some((x) => x.code === 'I6'));
  });

  test('een ONTKENDE uitvoeringsterm is een uitleg en geen bewering', () => {
    const i = goedInitiatief({ mogelijke_vervolgstap: 'De hub is nog niet in bedrijf; vraag de publicatie op.' });
    const u = keurInitiatief(i);
    assert.ok(!u.bevindingen.some((x) => x.code === 'I6'), JSON.stringify(u.bevindingen));
  });

  test('bij een uitvoerende status mag uitvoeringstaal wél', () => {
    const i = goedInitiatief({
      naam: 'Energiehub Veendam, opgeleverd',
      status: INITIATIEFSTATUS.AFGEROND,
      brontekst: 'Energiehub Veendam fase 1 opgeleverd',
      status_bewijs: { woorden: ['opgeleverd'], fragment: 'opgeleverd', botsing: null },
    });
    const u = keurInitiatief(i);
    assert.ok(!u.bevindingen.some((x) => x.code === 'I6'), JSON.stringify(u.bevindingen));
  });

  test('de brontekst mag uitvoeringstaal dragen zonder de poort te laten vuren', () => {
    /* De brontekst is van de bron en wordt niet door ons geschreven. Alleen
       ONZE velden vallen onder I6. */
    const i = goedInitiatief({ brontekst: `${goedInitiatief().brontekst} gerealiseerd aangelegd in bedrijf` });
    assert.ok(!keurInitiatief(i).bevindingen.some((x) => x.code === 'I6'));
  });
});

describe('I7 · vorm, soort, status en oplossingssleutels', () => {
  test('een onbekend veld wordt geweigerd en niet meegedragen', () => {
    /* Dit is de manier waarop een bewering zonder bron binnenkomt: iemand zet
       er `zekerheid: "hoog"` bij, geen poort kijkt ernaar, en een renderer
       drukt het af. */
    const i = goedInitiatief({ zekerheid: 'hoog' });
    const u = keurInitiatief(i);
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((x) => x.code === 'I7' && /onbekend veld: zekerheid/.test(x.waarom)));
  });

  test('een ontbrekend veld wordt gemeld', () => {
    const i = goedInitiatief();
    delete i.brontekst;
    assert.ok(keurInitiatief(i).bevindingen.some((x) => x.code === 'I7' && /veld ontbreekt: brontekst/.test(x.waarom)));
  });

  test('een bedachte soort of status wordt geweigerd', () => {
    assert.ok(keurInitiatief(goedInitiatief({ soort: 'waterstofhub' }))
      .bevindingen.some((x) => x.code === 'I7' && /geen soort uit SOORTEN/.test(x.waarom)));
    assert.ok(keurInitiatief(goedInitiatief({ status: 'BIJNA_KLAAR' }))
      .bevindingen.some((x) => x.code === 'I7' && /geen status uit INITIATIEFSTATUS/.test(x.waarom)));
  });

  test('een oplossingssleutel die niet in contracten.mjs staat, wordt geweigerd', () => {
    const i = goedInitiatief({ relevante_oplossingen: ['batterij', 'waterstof'] });
    const u = keurInitiatief(i);
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((x) => x.code === 'I7' && /geen sleutel uit OPLOSSINGEN/.test(x.waarom)));
  });

  test('elke sleutel in OPLOSSINGEN_PER_SOORT bestaat in OPLOSSINGEN', () => {
    const bekend = new Set(OPLOSSINGEN.map((o) => o.sleutel));
    for (const [soort, lijst] of Object.entries(OPLOSSINGEN_PER_SOORT)) {
      assert.ok(SOORTEN.includes(soort), `${soort} staat niet in SOORTEN`);
      for (const s of lijst) assert.ok(bekend.has(s), `${soort} verwijst naar onbekende oplossing '${s}'`);
    }
  });

  test('elke soort heeft een doelgroep, een vervolgstap en een oplossingenlijst', () => {
    for (const soort of SOORTEN) {
      assert.ok(DOELGROEP_PER_SOORT[soort], `geen doelgroep voor ${soort}`);
      assert.ok(VERVOLGSTAP_PER_SOORT[soort], `geen vervolgstap voor ${soort}`);
      assert.ok(Array.isArray(OPLOSSINGEN_PER_SOORT[soort]), `geen oplossingenlijst voor ${soort}`);
    }
  });

  test('een gemeentecode die geen viercijferige code is, wordt geweigerd', () => {
    for (const code of ['226', 'gm0226', 226]) {
      const i = goedInitiatief({ locatie: { ...goedInitiatief().locatie, gemeentecode: code } });
      assert.ok(keurInitiatief(i).bevindingen.some((x) => x.code === 'I7'), String(code));
    }
  });

  test('een onbekend veld in locatie of bron wordt geweigerd', () => {
    assert.ok(keurInitiatief(goedInitiatief({ locatie: { ...goedInitiatief().locatie, provincie: 'Groningen' } }))
      .bevindingen.some((x) => x.code === 'I7' && /locatie draagt een onbekend veld/.test(x.waarom)));
    assert.ok(keurInitiatief(goedInitiatief({ bron: { ...goedInitiatief().bron, vertrouwen: 'hoog' } }))
      .bevindingen.some((x) => x.code === 'I1' && /onbekend veld/.test(x.waarom)));
  });
});

describe('I8 · de dekking past bij de locatie', () => {
  test('een provinciale dekking met een gemeentecode wordt geweigerd', () => {
    /* De ernstigste dekkingsfout: dan hangt een provinciale subsidieregeling
       aan één gemeente, en elke selectie op die gemeente levert hem op als
       lokaal gegeven. */
    const i = uitSruRecord(hub('prb-2025-11430'), { opgehaald: '2026-11-30', http_status: 200 });
    i.locatie = { ...i.locatie, gemeentecode: '0420', gemeentenaam: 'Medemblik' };
    const u = keurInitiatief(i);
    assert.equal(u.ok, false);
    const b = u.bevindingen.find((x) => x.code === 'I8');
    assert.ok(b, 'I8 vuurde niet');
    assert.match(b.waarom, /leest iets dat breder geldt als een lokaal gegeven/);
  });

  test('dekking GEMEENTE zonder gemeentenaam zegt "hier" zonder te zeggen waar', () => {
    const i = goedInitiatief();
    i.locatie = { ...i.locatie, gemeentenaam: null };
    assert.ok(keurInitiatief(i).bevindingen.some((x) => x.code === 'I8' && /zonder locatie.gemeentenaam/.test(x.waarom)));
  });

  test('dekking TERREIN zonder terreinnaam wordt geweigerd', () => {
    const i = goedInitiatief();
    i.geografische_dekking = { niveau: 'TERREIN', gebied: 'Veendam' };
    assert.ok(keurInitiatief(i).bevindingen.some((x) => x.code === 'I8' && /zonder locatie.terrein/.test(x.waarom)));
  });

  test('een dekking zonder gebied wordt geweigerd', () => {
    const i = goedInitiatief();
    i.geografische_dekking = { niveau: 'PROVINCIE', gebied: null };
    i.locatie = { ...i.locatie, gemeentecode: null, gemeentenaam: null };
    assert.ok(keurInitiatief(i).bevindingen.some((x) => x.code === 'I8' && /zonder gebied/.test(x.waarom)));
  });
});

describe('de poortenlijst zelf', () => {
  test('elke poort heeft een code, een regel en een toets', () => {
    assert.equal(POORTEN.length, 8);
    for (const p of POORTEN) {
      assert.match(p.code, /^I[1-8]$/);
      assert.ok(p.regel.length > 20, p.code);
      assert.equal(typeof p.toets, 'function');
    }
  });

  test('een poort die omvalt, keurt af in plaats van de lijst mee te sleuren', () => {
    const u = keurInitiatief(null);
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.length > 0);
  });

  test('keurLijst noemt per initiatief welk initiatief faalde', () => {
    const u = keurLijst([goedInitiatief(), goedInitiatief({ status: INITIATIEFSTATUS.OPERATIONEEL })]);
    assert.equal(u.ok, false);
    assert.equal(u.getoetst, 2);
    assert.equal(u.afgekeurd, 1);
    assert.equal(u.per[1].sleutel, 'gmb-2024-3103');
  });
});

/* ============================================================= STATUSLABELS */

describe('statusLabel', () => {
  test('statusLabel(AANGEKONDIGD) bevat geen woord dat uitvoering suggereert', () => {
    const label = statusLabel(INITIATIEFSTATUS.AANGEKONDIGD);
    for (const w of UITVOERINGSWOORDEN) {
      assert.ok(!label.toLowerCase().includes(w),
        `het label "${label}" bevat "${w}" en suggereert daarmee uitvoering`);
    }
  });

  test('geen enkel niet-uitvoerend label bevat een uitvoeringswoord — ook niet ontkend', () => {
    /* ONTKEND OOK NIET, en dat is de val. "Aangekondigd — nog niet in gebruik"
       is waar en leest verkeerd: een lezer die snel kijkt, ziet "in gebruik".
       Dezelfde fout die in taalpoorten.mjs gemeten is. */
    for (const s of ['AANGEKONDIGD', 'IN_ONDERZOEK', 'IN_VOORBEREIDING', 'ONBEKEND']) {
      const label = statusLabel(INITIATIEFSTATUS[s]).toLowerCase();
      for (const w of UITVOERINGSWOORDEN) {
        assert.ok(!label.includes(w), `${s}: "${label}" bevat "${w}"`);
      }
    }
  });

  test('drie van de vier labels zeggen positief WAT de stand is', () => {
    /* GEPREEISEERDE EIS, want de ruimere versie hiervan sloeg door. Hij
       verbood elke ontkenning in elk label, en keurde daarmee ONBEKEND af:
       "niet vast te stellen uit deze bekendmaking". Die ontkenning ontkent
       `vast te stellen` en niet een uitvoeringswoord — zij IS de inhoud van
       die status. Bij de andere drie bestaat een positieve formulering, en
       daar is een ontkenning een teken dat het label zijn eigen betekenis uit
       een afwezigheid haalt. */
    for (const s of ['AANGEKONDIGD', 'IN_ONDERZOEK', 'IN_VOORBEREIDING']) {
      const label = statusLabel(INITIATIEFSTATUS[s]).toLowerCase();
      assert.ok(!/\bniet\b|\bgeen\b|\bnog\b/.test(label), `${s}: "${label}" leunt op een ontkenning`);
    }
    assert.match(statusLabel(INITIATIEFSTATUS.ONBEKEND), /niet vast te stellen/);
  });

  test('AANGEKONDIGD klinkt hoorbaar anders dan OPERATIONEEL', () => {
    const a = statusLabel(INITIATIEFSTATUS.AANGEKONDIGD);
    const o = statusLabel(INITIATIEFSTATUS.OPERATIONEEL);
    assert.notEqual(a, o);
    assert.match(a, /voornemen/);
    assert.match(o, /in bedrijf/);
    /* Niet alleen anders, maar anders in het EERSTE woord: een lezer die de
       kolom scant, leest niet verder dan dat. */
    assert.notEqual(a.split(' ')[0], o.split(' ')[0]);
  });

  test('elke status uit INITIATIEFSTATUS heeft een eigen label', () => {
    const labels = new Set();
    for (const s of Object.values(INITIATIEFSTATUS)) {
      assert.ok(STATUSLABEL[s], `geen label voor ${s}`);
      labels.add(STATUSLABEL[s]);
    }
    assert.equal(labels.size, Object.values(INITIATIEFSTATUS).length, 'twee statussen delen een label');
  });

  test('een onbekende status geeft het ONBEKEND-label en nooit de ruwe sleutel', () => {
    for (const s of ['BIJNA_KLAAR', null, undefined, 42]) {
      assert.equal(statusLabel(s), STATUSLABEL.ONBEKEND, String(s));
    }
  });

  test('geen label noemt Vibe', () => {
    for (const label of Object.values(STATUSLABEL)) {
      assert.ok(!/vibe/i.test(label), label);
    }
  });
});

/* ================================================================= REGISTER */

describe('het initiatievenregister', () => {
  const reg = laadInitiatieven();

  test('het register laadt en elk initiatief haalt de acht poorten', () => {
    assert.equal(reg.initiatieven.length, INITIATIEFMETING.door_de_poorten);
    const u = keurLijst(reg.initiatieven);
    assert.equal(u.ok, true, JSON.stringify(u.per.filter((x) => !x.ok), null, 1));
  });

  test('het register draagt per meting de URL, de datum en de HTTP-status', () => {
    assert.ok(Array.isArray(reg.metingen) && reg.metingen.length >= 2);
    for (const m of reg.metingen) {
      assert.match(m.url, /^https:\/\/repository\.overheid\.nl\/sru\?/);
      assert.match(m.opgehaald, /^\d{4}-\d{2}-\d{2}$/);
      assert.equal(m.http_status, 200);
      assert.ok(Number.isInteger(m.numberOfRecords));
    }
  });

  test('geen enkel initiatief in het register claimt Vibe-betrokkenheid', () => {
    for (const i of reg.initiatieven) {
      assert.equal(i.vibe_betrokken, false, i.sleutel);
      assert.equal(i.vibe_project_slug, null, i.sleutel);
    }
  });

  test('geen enkel initiatief staat op OPERATIONEEL — en dat is een bevinding', () => {
    /* Gemeten: van de twaalf bekendmakingen is er geen enkele die een
       werkende installatie meldt. Zeven zijn vergunningprocedures, drie
       dragen geen statuswoord. Een rapport dat hier "operationele energy hubs
       in uw regio" van maakt, verzint de hele categorie. */
    assert.equal(reg.initiatieven.filter((i) => i.status === 'OPERATIONEEL').length, 0);
    assert.equal(reg.initiatieven.filter((i) => i.status === 'IN_UITVOERING').length, 0);
  });

  test('een register zonder versie wordt geweigerd', () => {
    assert.throws(() => valideerRegister({ initiatieven: [] }), /versie/);
  });

  test('een dubbele sleutel wordt geweigerd', () => {
    const i = goedInitiatief();
    assert.throws(() => valideerRegister({ versie: '1', initiatieven: [i, { ...i }] }), /twee keer/);
  });

  test('een register met één afgekeurd initiatief laadt NIET', () => {
    /* Keuren bij het LADEN en niet bij het gebruiken: wie er een fout
       initiatief in zet, moet dat onmiddellijk horen. De andere plek — een
       weigering tijdens het opmaken van een rapport — ziet eruit als "er is
       hier geen initiatief" terwijl er een fout in het register staat. */
    assert.throws(
      () => valideerRegister({ versie: '1', initiatieven: [goedInitiatief({ status: 'OPERATIONEEL' })] }),
      /haalt de poorten niet/,
    );
  });

  test('het register scheidt zich expliciet van het eigen projectregister', () => {
    assert.match(reg._toelichting, /NIET het eigen projectregister/);
    assert.ok(reg._tier.includes('MACHINAAL AFGELEIDE KANDIDATEN'));
  });
});

/* ================================================================ SELECTIE */

describe('initiatievenVoor — de geografische selectie', () => {
  test('een gemeentevraag levert de bekendmakingen van die gemeente', () => {
    const u = initiatievenVoor({ gemeentecode: '0047' });
    assert.equal(u.status, STATUS.GEMETEN);
    assert.equal(u.waarde.aantal_publicaties, 2);
    for (const t of u.waarde.treffers) assert.match(t.waarom, /gemeente Veendam/);
  });

  test('een provinciale regeling verschijnt WEL maar nooit als lokaal gegeven', () => {
    /* Medemblik ligt in Noord-Holland, en er is een Noord-Hollandse
       energiehubregeling. Die hoort de lezer te zien — maar met de reden
       erbij, anders leest een provinciale subsidiepot als iets dat in deze
       straat gebeurt. */
    const u = initiatievenVoor({ gemeentecode: '0420' });
    assert.equal(u.status, STATUS.GEMETEN);
    const prov = u.waarde.treffers.find((t) => t.sleutel === 'prb-2025-11430');
    assert.ok(prov, 'de provinciale regeling kwam niet mee');
    assert.equal(prov.niveau, 'PROVINCIE');
    assert.match(prov.waarom, /hele provincie Noord-Holland en niet voor deze plek/);
  });

  test('een regeling van een ANDERE provincie komt niet mee', () => {
    /* Duiven ligt in Gelderland. De Noord-Hollandse en Noord-Brabantse
       regelingen gelden daar niet, en een landelijke regeling bestaat in dit
       register niet. */
    const u = initiatievenVoor({ gemeentecode: '0226' });
    assert.equal(u.status, STATUS.ONBEKEND);
    assert.match(u.waarom, /geen initiatief dat aan deze vraag voldoet/);
  });

  test('een lege uitkomst is geen uitspraak over het gebied', () => {
    const u = initiatievenVoor({ gemeentecode: '0226' });
    assert.match(u.waarom, /betekent niet dat er in dit gebied niets speelt/);
  });

  test('een provincievraag pakt zowel de provinciale regeling als de gemeenten erin', () => {
    const u = initiatievenVoor({ provincie: 'Noord-Holland' });
    assert.equal(u.status, STATUS.GEMETEN);
    const sleutels = u.waarde.treffers.map((t) => t.sleutel);
    assert.ok(sleutels.includes('prb-2025-11430'));
    assert.ok(sleutels.includes('gmb-2026-70926'), 'Medemblik ligt in Noord-Holland');
    assert.ok(!sleutels.includes('prb-2026-5774'), 'Noord-Brabant hoort er niet bij');
  });

  test('zonder gebied is er niets te selecteren, en dat is een FOUT en geen leegte', () => {
    const u = initiatievenVoor({});
    assert.equal(u.status, STATUS.FOUT);
    assert.match(u.waarom, /geen gemeentecode, provincie of terrein/);
  });

  test('een onbekende gemeentecode is een fout bij de aanroeper', () => {
    const u = initiatievenVoor({ gemeentecode: '9999' });
    assert.equal(u.status, STATUS.FOUT);
    assert.match(u.waarom, /staat niet in data\/geo\/gemeenten.json/);
  });

  test('een terreinvraag levert niets, want geen enkele bron draagt een terreinnaam', () => {
    /* NIET VASTGESTELD en geen nul: gemeten over twaalf records is het enige
       locatieveld `geometrielabel`, en dat bevat "Locatie" of een kadastrale
       aanduiding. Een terreinnaam zit er niet in. */
    const u = initiatievenVoor({ terrein: 'Bedrijvenpark Zuid' });
    assert.equal(u.status, STATUS.ONBEKEND);
  });

  test('elke treffer draagt zijn eigen reden', () => {
    const u = initiatievenVoor({ provincie: 'Noord-Holland' });
    for (const t of u.waarde.treffers) {
      assert.ok(t.waarom && t.waarom.length > 10, JSON.stringify(t));
      assert.ok(DEKKINGSNIVEAUS.includes(t.niveau));
    }
  });

  test('het voorbehoud waarschuwt tegen het tellen van publicaties', () => {
    const u = initiatievenVoor({ gemeentecode: '0047' });
    assert.match(u.voorbehoud, /mogelijke_dubbelingen/);
  });
});

describe('mogelijkeDubbelingen', () => {
  test('twee publicatiestappen over hetzelfde initiatief worden als verdenking gemeld', () => {
    /* Veendam publiceerde "Ontvangen aanvraag — Energiehub fase 1" en later
       "Ontvangen aanvraag — Energiehub Veendam fase 1". Dat is één hub en twee
       regels. "Twee energy hubs in uw gemeente" is dan een fout getal, en
       niemand merkt het omdat elke regel apart juist is. */
    const u = initiatievenVoor({ gemeentecode: '0047' });
    assert.equal(u.waarde.mogelijke_dubbelingen.length, 1);
    assert.deepEqual(u.waarde.mogelijke_dubbelingen[0].publicaties.sort(),
      ['gmb-2024-297593', 'gmb-2024-3103']);
  });

  test('het register draagt precies twee verdenkingen: Twenterand en Veendam', () => {
    const d = mogelijkeDubbelingen(laadInitiatieven().initiatieven);
    assert.equal(d.length, 2);
    for (const g of d) assert.equal(g.publicaties.length, 2);
  });

  test('één publicatie per gebied levert geen verdenking', () => {
    assert.deepEqual(mogelijkeDubbelingen([goedInitiatief()]), []);
  });
});

/* =========================================== DE LIVE STAP, ZONDER NETWERK */

describe('zoekKandidaten via _zetHaalVoorTests', () => {
  test('het vastgelegde antwoord levert kandidaten met een link en een identificatie', async () => {
    let gevraagd = null;
    _zetHaalVoorTests((url) => {
      gevraagd = url;
      return { ok: true, status: 200, body: xmlEnergiehub, ct: 'application/xml' };
    });
    const u = await zoekKandidaten({ organisatie: 'Veendam', maximum: 8 });
    assert.equal(u.status, STATUS.GEMETEN);
    assert.equal(u.waarde.totaal, 49);
    assert.equal(u.waarde.kandidaten.length, 8);
    for (const k of u.waarde.kandidaten) {
      assert.ok(k.sleutel, JSON.stringify(k));
      assert.match(k.url, /^https:\/\/zoek\.officielebekendmakingen\.nl\//);
      assert.ok(k.identificatie);
    }
    /* De vraag is wat er is gesteld, en die hoort in de uitkomst te staan. */
    assert.match(gevraagd, /repository\.overheid\.nl\/sru/);
    assert.match(decodeURIComponent(gevraagd), /dt\.creator=="Veendam"/);
    assert.match(decodeURIComponent(gevraagd), /dt\.title any "energiehub energiehubs energyhub/);
  });

  test('kandidaten zijn met opzet GEEN initiatieven', async () => {
    /* `ontleed()` in de adapter leest organisatietype en ligtInGemeente niet,
       en het XML-antwoord komt hier niet langs. Een initiatief met een lege
       locatie en dekking ONBEKEND zou er beter uitzien en minder waard zijn. */
    _zetHaalVoorTests(() => ({ ok: true, status: 200, body: xmlEnergiehub, ct: 'application/xml' }));
    const u = await zoekKandidaten({ organisatie: 'Veendam' });
    assert.match(u.voorbehoud, /KANDIDATEN en geen initiatieven/);
    for (const k of u.waarde.kandidaten) {
      assert.ok(!('status' in k), 'een kandidaat draagt geen status');
      assert.ok(!('soort' in k), 'een kandidaat draagt geen soort');
      assert.ok(!('vibe_betrokken' in k));
    }
  });

  test('een afgewezen vraag wordt FOUT en nooit een lege lijst', async () => {
    /* De val uit de adapter: een onbekende index geeft HTTP 200 met een
       diagnose en zonder numberOfRecords. Wie dat als nul leest, doet een
       POSITIEVE bewering over het register terwijl het register de vraag heeft
       afgewezen. */
    _zetHaalVoorTests(() => ({
      ok: true, status: 200, ct: 'application/xml',
      body: '<?xml version="1.0"?><sru:searchRetrieveResponse><sru:diagnostics>'
        + '<diag:diagnostic><diag:message>Unsupported index</diag:message>'
        + '<diag:details>dt.verzonnenindex</diag:details></diag:diagnostic>'
        + '</sru:diagnostics></sru:searchRetrieveResponse>',
    }));
    const u = await zoekKandidaten({ organisatie: 'Veendam' });
    assert.equal(u.status, STATUS.FOUT);
    assert.match(u.waarom, /wees de vraag af/);
    assert.equal(u.waarde, null);
  });

  test('een eerlijke nultelling is ONBEKEND met een reden, geen FOUT', async () => {
    _zetHaalVoorTests(() => ({
      ok: true, status: 200, ct: 'application/xml',
      body: '<?xml version="1.0"?><sru:searchRetrieveResponse>'
        + '<sru:numberOfRecords>0</sru:numberOfRecords></sru:searchRetrieveResponse>',
    }));
    const u = await zoekKandidaten({ organisatie: 'Veendam' });
    assert.equal(u.status, STATUS.ONBEKEND);
    assert.match(u.waarom, /geen publicaties die aan deze vraag voldoen/);
  });

  test('een storing bij de bron wordt FOUT en geen leegte', async () => {
    _zetHaalVoorTests(() => ({ ok: false, status: 503 }));
    const u = await zoekKandidaten({ organisatie: 'Veendam' });
    assert.equal(u.status, STATUS.FOUT);
    assert.match(u.waarom, /503/);
  });

  test('zonder organisatie wordt er niets gevraagd', async () => {
    let geraakt = false;
    _zetHaalVoorTests(() => { geraakt = true; return { ok: true, status: 200, body: '', ct: 'application/xml' }; });
    const u = await zoekKandidaten({ organisatie: '  ' });
    assert.equal(u.status, STATUS.FOUT);
    assert.equal(geraakt, false, 'er is een oproep gedaan zonder afbakening');
  });

  test('elke zoekterm is een enkelvoudig woord dat de adapter accepteert', () => {
    for (const t of INITIATIEFTERMEN) {
      assert.match(t, /^[a-z0-9][a-z0-9-]*$/, `'${t}' haalt TERM_OK in de adapter niet`);
    }
  });
});

/* ========================================================= GEBIEDSKENNIS */

describe('gemeenteVoorNaam', () => {
  test('een gemeentenaam wordt alleen opgezocht als de bron zegt dat het een gemeente is', () => {
    /* GEMETEN VAL. `Groningen` en `Utrecht` zijn allebei zowel gemeente als
       provincie. Zonder dit voorbehoud krijgt de provinciale regeling van
       Utrecht gemeentecode 0344, en leest een provinciale regeling als een
       plan in die ene stad. */
    assert.equal(gemeenteVoorNaam('Groningen', { organisatietype: 'gemeente' }).gemeentecode, '0014');
    assert.equal(gemeenteVoorNaam('Groningen', { organisatietype: 'provincie' }), null);
    assert.equal(gemeenteVoorNaam('Utrecht', { organisatietype: 'provincie' }), null);
  });

  test('de twaalf vastgelegde gemeentenamen resolveren allemaal', () => {
    const uit = [...RECORDS_HUB, ...RECORDS_WARMTE]
      .filter((r) => r.organisatietype === 'gemeente')
      .map((r) => uitSruRecord(r, { opgehaald: '2026-11-30', http_status: 200 }));
    for (const i of uit) {
      assert.match(String(i.locatie.gemeentecode), /^\d{4}$/, `${i.sleutel}: ${i.locatie.gemeentenaam}`);
    }
  });

  test('een naam die niet in het gemeenteregister staat, geeft null en een redactieregel', () => {
    assert.equal(gemeenteVoorNaam('Bovenonder', { organisatietype: 'gemeente' }), null);
    const i = uitSruRecord({
      publicatie_id: 'gmb-2026-1', titel: 'Ontvangen aanvraag energiehub', datum: '2026-01-01',
      creator: 'Bovenonder', organisatietype: 'gemeente', publicatienaam: 'Gemeenteblad',
      link: 'https://zoek.officielebekendmakingen.nl/gmb-2026-1.html',
    }, { opgehaald: '2026-11-30', http_status: 200 });
    assert.equal(i.locatie.gemeentecode, null);
    assert.ok(i.redactie.some((r) => /staat niet in data\/geo\/gemeenten.json/.test(r)));
  });
});

/* ============================================================= VELDENLIJST */

describe('de gesloten veldenlijst', () => {
  test('een uit de bron afgeleid initiatief draagt precies de velden uit INITIATIEFVELDEN', () => {
    const i = goedInitiatief();
    assert.deepEqual(Object.keys(i).sort(), [...INITIATIEFVELDEN].sort());
  });

  test('bronteksUit neemt alleen tekst van de bron en voegt niets toe', () => {
    const t = bronteksUit(hub('gmb-2024-3103'));
    assert.ok(t.includes('Energiehub fase 1 Veendam'));
    assert.ok(t.includes('Veendam'));
    assert.ok(!/vibe/i.test(t));
  });

  test('leidSoortAf laat een regeling op gemeenteniveau NIET regionaal worden', () => {
    /* Een gemeentelijke subsidieregeling is geen regionaal programma. Het
       voorrangsrecht van een regelingwoord geldt alleen bij een dekking die
       breder is dan één gemeente. */
    const u = leidSoortAf('Subsidieregeling laadinfrastructuur', { niveau: 'GEMEENTE' });
    assert.equal(u.soort, 'laadinfrastructuur');
    const v = leidSoortAf('Subsidieregeling laadinfrastructuur', { niveau: 'PROVINCIE' });
    assert.equal(v.soort, 'regionaal-programma');
  });
});
