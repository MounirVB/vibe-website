/* ============================================================================
   BLADGRENZEN — TESTS
   ----------------------------------------------------------------------------
   `binnenBladgrens()` had repobreed NUL functionele aanroepers en NUL toetsen.
   Een contract zonder aanroeper meet niets, en een contract zonder toets kan
   ongemerkt het verkeerde antwoord geven. Drie dingen deed het verkeerd, en
   alle drie staan hieronder vast:

     1  `BLADGRENZEN` was een gewoon objectliteraal, dus
        `BLADGRENZEN['constructor']` gaf een FUNCTIE. Die is waarheidswaar, en
        de functie meldde dan `ok: true` MET `waarom: null` — zij deed alsof de
        band was getoetst en gehaald. Precies het gat dat `witteLijst()` in
        deze repo al dicht.
     2  `complex` ontbrak, terwijl §30 van de opdracht hem met getallen noemt
        ("Appartementencomplex: 6–9 pagina's").
     3  De meldingen noemden §49. §49 van de opdracht is "Algemene
        uitvoeringsregel" over ontbrekende API-sleutels; de rapportagelengtes
        zijn §30.

   WAT DEZE TOETSEN NIET DOEN: een bladlimiet afdwingen. §30 zegt "Streef naar"
   en in dezelfde paragraaf "Verwijder geen essentiële informatie om een
   paginalimiet te halen". Daarom draagt de uitkomst een STAND die een
   aanroeper kan rapporteren, en `blokkerend` is altijd false.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as contracten from '../contracten.mjs';
import { zonderCommentaar } from '../../qa/statisch.mjs';

const {
  BLADGRENZEN, binnenBladgrens, VASTGOEDTYPEN, BLADSOORT, BLADREGEL_ZONDER_GETAL,
} = contracten;

/* DE STANDEN STAAN HIER ALS LETTERLIJKE STRINGS, met opzet. Zou deze toets de
   naam uit het contract vergelijken met wat de functie teruggeeft, dan zou een
   ontbrekende standenlijst `undefined === undefined` opleveren en slaagde de
   toets op een fictie — de val die de §13-toetsen al één keer heeft gekost.
   Dat de standenlijst bestaat en precies deze vier namen draagt, is een eigen
   toets hieronder. */
const BINNEN = 'BINNEN';
const BOVEN_STREEF = 'BOVEN_STREEF';
const ONDER_STREEF = 'ONDER_STREEF';
const NIET_GETOETST = 'NIET_GETOETST';

const HIER = dirname(fileURLToPath(import.meta.url));
const CONTRACTEN = join(HIER, '..', 'contracten.mjs');

describe('de standenlijst bestaat en draagt precies vier namen', () => {
  test('BLADSTAND is geëxporteerd met de vier standen', () => {
    assert.ok(contracten.BLADSTAND, 'contracten.mjs exporteert geen BLADSTAND');
    assert.deepEqual(
      Object.keys(contracten.BLADSTAND).sort(),
      [BINNEN, BOVEN_STREEF, NIET_GETOETST, ONDER_STREEF].sort(),
    );
    for (const naam of [BINNEN, BOVEN_STREEF, ONDER_STREEF, NIET_GETOETST]) {
      assert.equal(contracten.BLADSTAND[naam], naam, `BLADSTAND.${naam}`);
    }
    assert.equal(contracten.BLADSTAND.constructor, undefined, 'BLADSTAND is geen witte lijst');
  });
});

describe('BLADGRENZEN is een witte lijst en geen objectliteraal', () => {
  test('een geërfde eigenschap is GEEN bladgrens', () => {
    for (const sleutel of ['constructor', '__proto__', 'toString', 'valueOf', 'hasOwnProperty']) {
      const r = binnenBladgrens(sleutel, 11);
      assert.equal(r.grens, null, `'${sleutel}' leverde een grens op: ${JSON.stringify(r.grens)}`);
      assert.equal(r.stand, NIET_GETOETST, `'${sleutel}' deed alsof er getoetst was`);
      assert.ok(r.waarom, `'${sleutel}' gaf geen reden`);
    }
  });

  test('BLADGRENZEN zelf levert niets op een geërfde sleutel', () => {
    assert.equal(BLADGRENZEN.constructor, undefined);
    assert.equal(BLADGRENZEN.toString, undefined);
    assert.deepEqual(Object.keys(BLADGRENZEN).sort(), ['appartement', 'bedrijfspand', 'complex', 'gebied']);
  });
});

describe('de band komt uit §30 en nergens anders vandaan', () => {
  test('appartementencomplex staat erin, met de getallen van §30', () => {
    assert.deepEqual({ ...BLADGRENZEN.complex }, { min: 6, max: 9 });
  });

  test('de vier banden zijn precies die van §30', () => {
    assert.deepEqual({ ...BLADGRENZEN.gebied }, { min: 5, max: 8 });
    assert.deepEqual({ ...BLADGRENZEN.bedrijfspand }, { min: 6, max: 9 });
    assert.deepEqual({ ...BLADGRENZEN.appartement }, { min: 4, max: 6 });
  });

  /* ==========================================================================
     DEZE TOETS IS OMGEDRAAID OP 5 DECEMBER 2026, EN DAT HOORT HIER TE STAAN
     --------------------------------------------------------------------------
     Hij eiste `grens: null` voor vijf typen, waaronder `kantoorpand`,
     `winkelcentrum` en `bedrijventerrein`. Daarmee legde hij het MEETGAT vast
     dat RPT-02 moest oplossen: zeven van de twaalf commerciële voorbeelden
     werden tegen geen enkele band gelegd, en deze toets hield die situatie
     groen.

     §30 noemt RAPPORTAGESOORTEN. Een kantoorpand, een industrieel pand, een
     logistiek centrum, een supermarkt en een winkelcentrum zijn alle vijf een
     bedrijfspand; een bedrijventerrein is een gebiedsrapportage. Zie de
     toelichting bij `BLADSOORT` in contracten.mjs — hetzelfde argument dat
     `corporatiebezit` al aan "dynamisch" verbond.

     WAT ER NIET IS VERANDERD: `vve` en `portefeuille` houden `grens: null`,
     want §30 noemt die twee zonder getal. Dat onderscheid is de helft van deze
     toets en staat hieronder apart.
     ====================================================================== */
  test('een type dat §30 onder een tweede naam noemt, krijgt de band van die soort', () => {
    const viaBedrijfspand = ['kantoorpand', 'industrie', 'logistiek', 'supermarkt', 'winkelcentrum'];
    for (const type of viaBedrijfspand) {
      assert.ok(VASTGOEDTYPEN[type], `'${type}' is geen vastgoedtype`);
      const r = binnenBladgrens(type, 11);
      assert.deepEqual({ ...r.grens }, { min: 6, max: 9 }, type);
      assert.equal(r.soort, 'bedrijfspand', type);
      assert.match(r.waarom, /bedrijfspand/, type);
    }
    const terrein = binnenBladgrens('bedrijventerrein', 11);
    assert.deepEqual({ ...terrein.grens }, { min: 5, max: 8 });
    assert.equal(terrein.soort, 'gebied');
  });

  test('voor een type dat §30 géén getal geeft, wordt er niets verzonnen', () => {
    for (const type of ['vve', 'portefeuille']) {
      assert.ok(VASTGOEDTYPEN[type], `'${type}' is geen vastgoedtype`);
      const r = binnenBladgrens(type, 11);
      assert.equal(r.grens, null);
      assert.equal(r.stand, NIET_GETOETST);
      assert.match(r.waarom, /§30/);
    }
  });

  test('er komt geen enkel bereik bij dat niet in §30 staat', () => {
    /* `BLADSOORT` mag uitsluitend VERWIJZEN. Zou er een eigen `{min, max}` in
       staan, dan was er een band bijgekomen die §30 niet geeft — precies wat
       deze hele laag niet mag doen. */
    for (const [type, soort] of Object.entries(BLADSOORT)) {
      assert.equal(typeof soort, 'string', `${type} verwijst niet naar een soort`);
      assert.ok(
        BLADGRENZEN[soort] || BLADREGEL_ZONDER_GETAL[soort],
        `${type} verwijst naar '${soort}', en dat is geen bandsleutel uit §30`,
      );
    }
    assert.deepEqual(
      Object.keys(BLADGRENZEN).sort(),
      ['appartement', 'bedrijfspand', 'complex', 'gebied'],
      'er is een vijfde bereik bijgekomen; §30 geeft er vier',
    );
  });

  test('geen enkele melding noemt §49', () => {
    /* §49 gaat over ontbrekende API-sleutels. Een poort die het verkeerde
       artikel aanhaalt, stuurt de lezer naar de verkeerde eis. Gemeten op de
       CODE en niet op de toelichting: een verwijzing in een commentaarblok
       hoort geen toets rood te maken. */
    const code = zonderCommentaar(readFileSync(CONTRACTEN, 'utf8'));
    assert.equal((code.match(/§49/g) || []).length, 0, 'contracten.mjs noemt §49 nog in de code');
    assert.ok((code.match(/§30/g) || []).length > 0, 'contracten.mjs noemt §30 nergens in de code');
    for (const type of ['gebied', 'bedrijfspand', 'appartement', 'complex', 'vve']) {
      for (const bladen of [2, 7, 14]) {
        const r = binnenBladgrens(type, bladen);
        if (r.waarom) assert.ok(!r.waarom.includes('§49'), `${type}/${bladen}: ${r.waarom}`);
      }
    }
  });
});

describe('de stand zegt wat er is vastgesteld, en de uitkomst dwingt niets af', () => {
  test('binnen de band', () => {
    const r = binnenBladgrens('gebied', 7); // 6 inhoudsbladen
    assert.equal(r.inhoud, 6);
    assert.equal(r.stand, BINNEN);
    assert.equal(r.ok, true);
    assert.ok(r.waarom, 'ook de goede uitkomst hoort een reden te dragen');
  });

  test('boven de streefwaarde', () => {
    const r = binnenBladgrens('gebied', 10); // 9 inhoudsbladen, band 5-8
    assert.equal(r.inhoud, 9);
    assert.equal(r.stand, BOVEN_STREEF);
    assert.equal(r.ok, false);
    assert.match(r.waarom, /9/);
  });

  test('onder de streefwaarde', () => {
    const r = binnenBladgrens('appartement', 3); // 2 inhoudsbladen, band 4-6
    assert.equal(r.stand, ONDER_STREEF);
    assert.equal(r.ok, false);
  });

  test('een overschrijding is NOOIT blokkerend', () => {
    /* §30: "Verwijder geen essentiële informatie om een paginalimiet te
       halen." Een poort die hierop blokkeert, dwingt precies dat af. */
    for (const [type, bladen] of [['gebied', 10], ['bedrijfspand', 12], ['appartement', 9], ['complex', 11], ['vve', 11]]) {
      assert.equal(binnenBladgrens(type, bladen).blokkerend, false, `${type}/${bladen}`);
    }
  });

  test('de omslag telt niet mee, en metOmslag: false laat hem staan', () => {
    assert.equal(binnenBladgrens('gebied', 9).inhoud, 8);
    assert.equal(binnenBladgrens('gebied', 9, { metOmslag: false }).inhoud, 9);
    assert.equal(binnenBladgrens('gebied', 9).stand, BINNEN);
    assert.equal(binnenBladgrens('gebied', 9, { metOmslag: false }).stand, BOVEN_STREEF);
  });
});

describe('een afwezig of onmogelijk bladaantal leest niet als een goede uitkomst', () => {
  test('geen getal, NaN of oneindig geeft NIET_GETOETST en geen stille PASS', () => {
    for (const bladen of [undefined, null, NaN, Infinity, '7', {}, -3]) {
      const r = binnenBladgrens('gebied', bladen);
      assert.equal(r.stand, NIET_GETOETST, `bladen=${JSON.stringify(bladen)} werd getoetst`);
      assert.ok(r.waarom, `bladen=${JSON.stringify(bladen)} gaf geen reden`);
    }
  });

  test('nul bladen is geen band-overtreding maar een onmogelijk document', () => {
    const r = binnenBladgrens('gebied', 0);
    assert.equal(r.stand, NIET_GETOETST);
  });

  test('een leeg of afwezig type geeft een eerlijke reden', () => {
    for (const type of ['', null, undefined, 42]) {
      const r = binnenBladgrens(type, 9);
      assert.equal(r.grens, null);
      assert.equal(r.stand, NIET_GETOETST);
      assert.ok(r.waarom);
    }
  });
});

describe('de vier documenten die §30 wél kan toetsen, met hun gemeten bladen', () => {
  test('de stand per gemeten document staat vast', () => {
    /* GEMETEN op de uitgeleverde set (pagina's uit de PDF's, inhoudsbladen =
       pagina's min de omslag). Deze vier zijn de enige documenten waarvoor §30
       een getal noemt. Zij staan hier zodat een wijziging aan de band of aan
       de bladvuller zichtbaar wordt in plaats van stil. */
    const gemeten = [
      ['gebied', 10, BOVEN_STREEF],
      ['appartement', 9, BOVEN_STREEF],
      ['appartement', 10, BOVEN_STREEF],
      ['bedrijfspand', 12, BOVEN_STREEF],
      ['complex', 11, BOVEN_STREEF],
    ];
    for (const [type, bladen, stand] of gemeten) {
      const r = binnenBladgrens(type, bladen);
      assert.equal(r.stand, stand, `${type} met ${bladen} bladen`);
      assert.equal(r.blokkerend, false);
    }
  });
});
