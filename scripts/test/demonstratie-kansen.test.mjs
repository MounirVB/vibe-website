/* ============================================================================
   TOETS — DE DEMONSTRATIE TOONT DE COMMERCIËLE UITKOMST EN NIET EEN MODULESTAND
   ----------------------------------------------------------------------------
     node --test scripts/test/demonstratie-kansen.test.mjs

   HET GAT DAT DEZE TOETS DICHT. §76 vraagt te tonen hoe Capacity, Area,
   Property en Opportunity Intelligence GEZAMENLIJK aan de commerciële uitkomst
   bijdragen. De demonstratie drukte voor de vierde laag één regel af —
   `kansen=GEREED` — en dat is een modulestand: een module die gereed is kan
   twaalf oplossingen hebben beoordeeld waarvan er nul een gesprek dragen. De
   klassenverdeling stond wél in de uitvoer, maar pas bij stap 4 als één van de
   zes assen van de LEAD, en de REDEN per concrete kans stond er helemaal niet.

   WAAROM DEZE TOETS NAAST `demonstratie.test.mjs` STAAT EN NIET ERIN. Dat
   bestand DRAAIT de hele demonstratie: een server, een rapportage en een PDF
   uit een browser, met een geduld van tien minuten. Dat is de juiste plek voor
   "loopt de keten rond" en de verkeerde plek voor een grensgeval van een
   uitvoerfunctie. Deze toets roept die functies RECHTSTREEKS aan.

   DE FIXTURE IS GEEN VERZINSEL. Hij wordt gebouwd door `kansenmatrix()` uit
   `scripts/rapport/kansen/matrix.mjs` werkelijk te draaien — dezelfde functie
   die de kansenmodule gebruikt. Elke klasse, elke as en elke reden in deze
   toets is dus een waarde die de bron ook echt kan geven. Een fixture met de
   klasse `GROEN` erin heeft deze repository al een ronde gekost.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  LAGEN, DRAAGT_EEN_GESPREK, kansenuitkomst, kansenregels, leesRapportUitOpslag,
} from '../demonstratie.mjs';
import { kansenmatrix } from '../rapport/kansen/matrix.mjs';
import { KLASSE, FINANCIEEL } from '../rapport/kansen/assen.mjs';
import { STATUS } from '../rapport/bronnen.mjs';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BRON = readFileSync(join(WORTEL, 'scripts', 'demonstratie.mjs'), 'utf8');
const CODE = BRON.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/* ----------------------------------------------------------------------------
   EEN ECHTE KANSENMATRIX, uit de echte functie
-------------------------------------------------------------------------- */
const feit = (waarde) => ({ status: STATUS.GEMETEN, waarde, bron: 'toets' });

function echteMatrix({ dak = 800, vbo = 1, vestigingen = 2400 } = {}) {
  return kansenmatrix({
    _aanvraag: { vastgoedtype: 'kantoorpand', rol: 'eigenaar' },
    _kwalificatie: null,
    verblijfsobject: feit({ identificatie: 'x', gebruiksdoel: 'kantoorfunctie', oppervlakte_m2: 1741, bouwjaar: 1996 }),
    pand: feit({ identificatie: 'p', bouwjaar: 1996, gebruiksdoel: 'kantoorfunctie', aantal_verblijfsobjecten: vbo }),
    dak: dak ? feit({ opp_dak_totaal_m2: dak, opp_dak_plat_m2: dak * 0.8, opp_dak_schuin_m2: dak * 0.2, hoogte_boven_maaiveld_m: 12 }) : null,
    netbeheerder: feit({ netbeheerder: 'Liander', zekerheid: 'EENDUIDIG', aandeel_grootste: 100 }),
    vestigingen: vestigingen ? feit({ vestigingen }) : null,
    congestie: { status: STATUS.GEWEIGERD, waarde: null },
    toerekening: { dak: { magToerekenen: true } },
  }, { vastgoedtype: 'kantoorpand' });
}

/** Een rapportdocument met de vier lagen erin, zoals de engine het wegschrijft. */
function rapportMet(matrix, { bronnenPerModule = {} } = {}) {
  const b = {
    locatieprofiel: ['PDOK BAG WFS (bag:verblijfsobject)'],
    gebouwkenmerken: ['PDOK BAG WFS (bag:pand)', '3DBAG'],
    dak: ['3DBAG', 'PVGIS (JRC, Europese Commissie)'],
    infrastructuur: ['Netbeheerderregister'],
    netbeheerder: ['Netbeheerderregister'],
    kansen: ['3DBAG', 'CBS'],
    ...bronnenPerModule,
  };
  return {
    status: 'GEREED',
    modules: [
      { sleutel: 'locatieprofiel', status: 'GEREED', bronnen: b.locatieprofiel },
      { sleutel: 'initiatieven', status: 'LEEG', bronnen: [] },
      { sleutel: 'gebouwkenmerken', status: 'GEREED', bronnen: b.gebouwkenmerken },
      { sleutel: 'dak', status: 'GEREED', bronnen: b.dak },
      { sleutel: 'infrastructuur', status: 'GEREED', bronnen: b.infrastructuur },
      { sleutel: 'netbeheerder', status: 'GEREED', bronnen: b.netbeheerder },
      {
        sleutel: 'kansen', status: 'GEREED', bronnen: b.kansen,
        kansen: matrix.kansen, telling: matrix.telling,
      },
    ],
  };
}

/* ========================================================================== */
describe('de uitkomst is meer dan een modulestand', () => {
  const matrix = echteMatrix();

  test('de echte kansenmatrix levert kansen met een klasse die de bron kent', () => {
    /* VALKUIL: een fixture met een waarde die de bron niet kan geven, meet een
       fictie. Daarom wordt hier eerst nagerekend dat elke klasse in de matrix
       in de enumeratie van de bron staat. */
    assert.ok(matrix.kansen.length >= 10, `${matrix.kansen.length} kansen`);
    const bekend = new Set(Object.values(KLASSE));
    for (const k of matrix.kansen) {
      assert.ok(bekend.has(k.klasse), `klasse '${k.klasse}' bestaat niet in de bron`);
    }
  });

  test('de uitkomst draagt de klassenverdeling over ALLE kansen', () => {
    const u = kansenuitkomst(rapportMet(matrix));
    assert.equal(u.beschikbaar, true, u.waarom);
    assert.equal(u.totaal, matrix.kansen.length);
    const som = Object.values(u.telling.perKlasse).reduce((a, b) => a + b, 0);
    assert.equal(som, u.totaal,
      'de klassenverdeling telt niet op tot het aantal beoordeelde oplossingen');
  });

  test('elke kans die een gesprek draagt, draagt een REDEN', () => {
    const u = kansenuitkomst(rapportMet(matrix));
    assert.ok(u.dragende_kansen.length >= 1,
      'geen enkele kans draagt een gesprek in deze fixture; dan toetst dit niets');
    for (const k of u.dragende_kansen) {
      assert.ok(DRAAGT_EEN_GESPREK.includes(k.klasse));
      assert.ok(k.waarom && k.waarom.length > 20,
        `'${k.naam}' draagt geen reden; dan is zijn klasse een bewering`);
      assert.ok(k.bewijs, `'${k.naam}' draagt geen bewijskracht`);
      assert.ok(k.financieel, `'${k.naam}' draagt geen financiële as`);
    }
  });

  test('per dragende kans staat uit WELKE laag het beslissende gegeven komt', () => {
    const u = kansenuitkomst(rapportMet(matrix));
    const zon = u.dragende_kansen.find((k) => /zonnepanelen/i.test(k.naam));
    assert.ok(zon, 'de zonnepanelenkans draagt geen gesprek in deze fixture');
    assert.ok(zon.lagen.includes('Property Intelligence'),
      `het dakoppervlak komt uit 3DBAG en dat is Property Intelligence; gemeten: ${JSON.stringify(zon.lagen)}`);
  });

  test('de kansen die GEEN gesprek dragen, staan er ook', () => {
    /* Een demonstratie die alleen de winnaars toont, is een verkooppraatje. */
    const u = kansenuitkomst(rapportMet(matrix));
    assert.equal(u.dragende_kansen.length + u.niet_dragend.length, u.totaal);
    assert.ok(u.niet_dragend.length >= 1);
    for (const k of u.niet_dragend) {
      assert.ok(!DRAAGT_EEN_GESPREK.includes(k.klasse));
    }
  });

  test('de vier lagen staan er met de bronnen die zij in DEZE rapportage leveren', () => {
    const u = kansenuitkomst(rapportMet(matrix));
    assert.deepEqual(Object.keys(u.bronnen_per_laag), LAGEN.map(([n]) => n));
    assert.ok(u.bronnen_per_laag['Property Intelligence'].includes('3DBAG'));
    assert.ok(u.bronnen_per_laag['Area Intelligence'].length >= 1);
  });

  test('een bron die bij geen enkele laag hoort, wordt zo benoemd', () => {
    /* VALKUIL: een onbekende bron die stil bij de eerste laag belandt, maakt
       van een gat een toerekening. */
    const u = kansenuitkomst(rapportMet(matrix, {
      bronnenPerModule: {
        gebouwkenmerken: ['PDOK BAG WFS (bag:pand)'],
        dak: ['PVGIS (JRC, Europese Commissie)'],
        kansen: ['CBS'],
      },
    }));
    const zon = u.dragende_kansen.find((k) => /zonnepanelen/i.test(k.naam));
    assert.ok(zon.lagen.includes('buiten de vier lagen'),
      `3DBAG staat nu in geen enkele module; gemeten: ${JSON.stringify(zon.lagen)}`);
    assert.ok(!zon.lagen.includes('Property Intelligence'),
      'een bron die nergens staat, wordt stil aan een laag toegerekend');
  });

  test('een signaal zonder bron is een eigen hypothese en geen onbekende laag', () => {
    /* VALKUIL 3: `bron: null` is een afwezige waarde. Zou hij als onbekende
       laag lezen, dan promoveert een sectorhypothese tot een gemeten bron. */
    const u = kansenuitkomst(rapportMet(matrix));
    const metHypothese = [...u.dragende_kansen, ...u.niet_dragend]
      .concat(u.dragende_kansen)
      .filter((k) => (k.lagen || []).includes('eigen hypothese'));
    assert.ok(metHypothese.length >= 1,
      'geen enkele kans rust op een eigen hypothese; dan toetst dit onderscheid niets');
  });
});

/* ========================================================================== */
describe('de regels die de demonstratie afdrukt', () => {
  const matrix = echteMatrix();

  test('de klassenverdeling en de reden per concrete kans staan in de uitvoer', () => {
    const regels = kansenregels(kansenuitkomst(rapportMet(matrix))).join('\n');
    assert.match(regels, /klasse\s+\w+ \d/, 'de klassenverdeling staat niet in de uitvoer');
    assert.match(regels, /waarom:/, 'de reden per concrete kans staat niet in de uitvoer');
    assert.match(regels, /beslissend gegeven uit:/,
      'er staat niet uit welke laag het beslissende gegeven komt; dat is wat §76 vraagt');
    assert.match(regels, /financieel\s+GEEN_VERBRUIK \d+/,
      'de financiële as staat niet in de uitvoer; die stand hoort erbij ook als zij leeg is');
  });

  test('alle zes assen van de telling worden afgedrukt', () => {
    const regels = kansenregels(kansenuitkomst(rapportMet(matrix))).join('\n');
    for (const as of ['klasse', 'bewijskracht', 'technisch', 'financieel', 'urgentie', 'collectief']) {
      assert.match(regels, new RegExp(`${as}\\s`), `de as '${as}' staat niet in de uitvoer`);
    }
  });

  test('zonder kansenmodule zegt de uitvoer DAT er niets is gelezen', () => {
    /* EEN LEGE REGEL IS GEEN UITKOMST. Zonder dit geval zou een rapportage
       zonder kansenmodule een stille lege plek in de demonstratie geven. */
    const u = kansenuitkomst({ modules: [{ sleutel: 'dak', status: 'GEREED' }] });
    assert.equal(u.beschikbaar, false);
    const regels = kansenregels(u).join('\n');
    assert.match(regels, /GEEN UITKOMST GELEZEN/);
    assert.match(regels, /modulestand alleen zegt niet/);
  });

  test('een kansenmodule met nul kansen leest niet als een geslaagde uitkomst', () => {
    const u = kansenuitkomst({ modules: [{ sleutel: 'kansen', status: 'LEEG', kansen: [] }] });
    assert.equal(u.beschikbaar, false);
    assert.equal(u.modulestand, 'LEEG');
    assert.match(u.waarom, /geen enkele kans/);
  });

  test('de modulestand wordt NIET verwijderd; hij staat er naast de uitkomst', () => {
    /* §5: geen oorspronkelijke functionaliteit weghalen om een eis eenvoudiger
       af te ronden. De laagregel met `kansen=GEREED` blijft bestaan. */
    assert.match(CODE, /\$\{m\.sleutel\}=\$\{m\.status\}/,
      'de modulestand per laag is uit de demonstratie verdwenen');
  });
});

/* ========================================================================== */
describe('het rapportdocument wordt uit de eigen opslag gelezen', () => {
  test('een bestaand document wordt gelezen', () => {
    const map = mkdtempSync(join(tmpdir(), 'demo-kansen-'));
    const id = 'AAAAAAAAAAAAAAAAAAAAAA';
    mkdirSync(join(map, id), { recursive: true });
    writeFileSync(join(map, id, 'rapport.json'), JSON.stringify({ status: 'GEREED', modules: [] }));
    const r = leesRapportUitOpslag(map, id);
    assert.equal(r.status, 'GEREED');
  });

  test('een ontbrekend document geeft null en geen uitzondering', () => {
    const map = mkdtempSync(join(tmpdir(), 'demo-kansen-'));
    assert.equal(leesRapportUitOpslag(map, 'BBBBBBBBBBBBBBBBBBBBBB'), null);
    assert.equal(leesRapportUitOpslag(null, 'x'), null);
    assert.equal(leesRapportUitOpslag(map, null), null);
  });

  test('een onleesbaar document geeft null en geen halve lezing', () => {
    const map = mkdtempSync(join(tmpdir(), 'demo-kansen-'));
    const id = 'CCCCCCCCCCCCCCCCCCCCCC';
    mkdirSync(join(map, id), { recursive: true });
    writeFileSync(join(map, id, 'rapport.json'), '{ dit is geen json');
    assert.equal(leesRapportUitOpslag(map, id), null);
  });
});

/* ==========================================================================
   DE OPSTELLING MOET DE ONZE ZIJN
   --------------------------------------------------------------------------
   GEMETEN EN ÉÉN KEER ECHT GEBEURD: op poort 4311 draaide een server van een
   andere sessie op deze machine. De demonstratie liep door tegen dat vreemde
   proces — stap 1 HTTP 404, stap 2 HTTP 404, "beheersleutel ONTBREEKT" — en
   sloot af met exitcode 0 en een samenvatting die meldde dat de keten tot stap
   2 kwam. Deze toets bewaakt dat zo'n ronde nu STOPT met een reden.
   ======================================================================== */
describe('de demonstratie demonstreert geen vreemd proces', () => {
  test('de sleutel wordt afgewacht en een ontbrekende sleutel stopt de ronde', () => {
    assert.match(CODE, /while \(!existsSync\(sleutelbestand\)/,
      'er wordt niet op het sleutelbestand gewacht; een trage server leest dan als een vreemde');
    assert.match(CODE, /IS NIET DE ONZE/,
      'een opstelling die niet de onze is, wordt niet als zodanig gemeld');
    assert.match(CODE, /process\.exitCode = 1/,
      'de demonstratie sluit af met 0 terwijl zij niets heeft gedemonstreerd');
  });

  test('de uitvoer van de eigen server wordt bewaard in plaats van weggegooid', () => {
    assert.match(CODE, /server\.stderr\?\.on\('data'/,
      'de stderr van de server wordt niet uitgelezen; dan is EADDRINUSE onzichtbaar');
  });

  test('de demonstratie doodt nog steeds geen processen op patroon', () => {
    for (const verboden of ['pkill', 'killall', 'kill -9']) {
      assert.ok(!CODE.includes(verboden), `de demonstratie gebruikt '${verboden}'`);
    }
    assert.match(CODE, /server\.kill\('SIGTERM'\)/);
  });

  test('een ontbrekende congestiestand wordt genoemd en niet weggelaten', () => {
    /* GEMETEN OP UTRECHTSEWEG 310 IN ARNHEM: `meta.congestie` is er niet. De
       congestieregels stonden achter `if (meta?.congestie)`, dus over
       netcongestie stond er NIETS — op een rapportage die via de
       landingspagina /netcongestie was aangevraagd. Een lezer leest dat als
       "geen beperking". Dat is valkuil 3: een afwezige waarde die als waarde
       leest. */
    assert.equal(CODE.includes('if (meta?.congestie)'), false,
      'de congestiestand staat weer achter een voorwaarde op haar eigen aanwezigheid; '
      + 'dan verdwijnt "NIET VASTGESTELD" stil uit de uitvoer');
    assert.match(CODE, /NIET VASTGESTELD is geen uitspraak dat er ruimte is/,
      'een ontbrekende gebiedsstand draagt niet het voorbehoud dat zij geen ruimte belooft');
    assert.match(CODE, /NIET GEMETEN — zonder beheersleutel/,
      'zonder beheersleutel wordt "niet gemeten" niet onderscheiden van "niet vastgesteld"');
  });

  test('de financiële as van de bron kent de waarde die de uitvoer afdrukt', () => {
    /* VALKUIL 2: een uitvoer die een waarde afdrukt die de bron niet kan geven.
       `GEEN_VERBRUIK` moet in de enumeratie staan. */
    assert.ok(Object.values(FINANCIEEL).includes('GEEN_VERBRUIK'),
      'de financiële as van de bron kent GEEN_VERBRUIK niet meer');
  });
});
