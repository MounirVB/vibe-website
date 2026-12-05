/* ============================================================================
   TOETS — §30: IS DE BAND HAALBAAR, OF IS HET RAPPORT TE LANG?
   ----------------------------------------------------------------------------
   HET BESLUIT DAT REVIEWBEVINDING 26 OPENLIET. Die bevinding sloot met: "de
   bladgrens aanzetten keurt vandaag 12 van de 12 voorbeelden af; eerst moet
   vaststaan of de BAND of het RAPPORT verkeerd is." Dat is geen reparatie maar
   een meting, en zonder inhoudsmaat was de meting niet te doen.

   WAT ER IS GEMETEN, 5 december 2026, met `node scripts/rapport/keur-bladen.mjs`
   over de voorbeeldenset van deze ronde (de inhoudsmaat komt uit de PDF zelf,
   zie `bezetteHoogte()` in bladkeuring.mjs):

     document                    type              band  bld  min  inhoud
     01-gebiedsrapportage        gebied            5-8    10    8  1814mm  VERSNIPPERING
     02-bedrijventerrein         bedrijventerrein  5-8    10    8  1893mm  VERSNIPPERING
     05-kantoorpand-utrechtseweg kantoorpand       6-9    11    8  2042mm  VERSNIPPERING
     06-kantoorpand-westblaak    kantoorpand       6-9    10    8  1858mm  VERSNIPPERING
     07-kantoorpand-vijzelstraat kantoorpand       6-9    11    9  2106mm  VERSNIPPERING
     08-appartement-nijmegen     appartement       4-6     9    7  1644mm  TE_VEEL_INHOUD
     09-appartementencomplex     complex           6-9    11    8  1949mm  VERSNIPPERING
     10-appartement-havenstraat  appartement       4-6    10    7  1799mm  TE_VEEL_INHOUD
     12-winkelcentrum            winkelcentrum     6-9    10    8  1866mm  VERSNIPPERING
     13-bedrijfspand-cuijk       bedrijfspand      6-9    11    9  2118mm  VERSNIPPERING

   DE KEUZE DIE DAARUIT VOLGT, en zij staat zo in de toelichting bij
   `bandhaalbaarheid()`: de BAND is niet verkeerd — §30 geeft die getallen zelf
   — en de RAPPORTEN zijn te lang. Acht van de tien zijn te lang door
   VERSNIPPERING: de inhoud past binnen de band en de bladvuller laat het wit
   achter. Twee zijn te lang door INHOUD: ook bij volmaakte bladvulling past de
   appartementsrapportage niet in 6 bladen, en dan vraagt §30 verplaatsen naar
   de technische bijlage — 96 respectievelijk 251 mm.

   WAAROM DIT ONDERSCHEID EEN EIGEN FUNCTIE IS. Zonder hem meldt de poort een
   getal; met hem meldt zij een opdracht, en aan de juiste partij. Een ronde
   waarin tien documenten BOVEN_STREEF staan, is iets volstrekt anders wanneer
   dat tien keer de bladvuller is dan wanneer het tien keer de redactie is.

   DRIETALLIG. `haalbaar` is true, false of **null**, en null betekent NIET
   GEMETEN. Een poort die "geen meting" als "onhaalbaar" leest, beschuldigt een
   document van te veel inhoud terwijl zij er niets van weet.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { zonderCommentaar, zonderTekenreeksen } from '../../qa/statisch.mjs';
import {
  bandhaalbaarheid, BANDOORDEEL, BLADGRENZEN, BLADSOORT, bladsoortVan, BLADSTAND,
  BLADREGEL_ZONDER_GETAL, VASTGOEDTYPEN, binnenBladgrens,
} from '../contracten.mjs';
import {
  bezetteHoogte, bladgrensBevinding, bladgrensVan, bandstandVan, ERNST,
} from '../bladkeuring.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const RAPPORT = join(HIER, '..');

/* Het bladbudget zoals render.mjs het laat: A4 minus de boven- en ondermarge.
   Het getal staat hier als gemeten waarde en de poort hieronder kruist het
   tegen bladkeuring.mjs, zodat de twee niet uiteen kunnen lopen. */
const BUDGET = (841.89 - (17 + 22) * (72 / 25.4)) / (72 / 25.4);

/* ==========================================================================
   1 · DE DRIE OORDELEN, EN DE NIET-METING
   ========================================================================== */
describe('bandhaalbaarheid zegt WELKE van de twee oorzaken het is', () => {
  test('inhoud die binnen de band past terwijl het document erbuiten valt: VERSNIPPERING', () => {
    /* De gemeten gebiedsrapportage: 1814 mm inhoud, 10 inhoudsbladen, band 5-8. */
    const r = bandhaalbaarheid('gebied', { inhoudMm: 1814, budgetMm: BUDGET, bladen: 10 });
    assert.equal(r.oordeel, BANDOORDEEL.VERSNIPPERING);
    assert.equal(r.haalbaar, true);
    assert.equal(r.minimum, 8);
    assert.equal(r.versnippering, 2);
    assert.equal(r.teVerplaatsenMm, 0, 'er hoeft geen millimeter te verhuizen');
    assert.match(r.waarom, /bladvuller/);
  });

  test('inhoud die ook bij volle bezetting niet past: TE_VEEL_INHOUD', () => {
    /* De gemeten appartementsrapportage van Hilversum: 1799 mm, band 4-6. */
    const r = bandhaalbaarheid('appartement', { inhoudMm: 1799, budgetMm: BUDGET, bladen: 10 });
    assert.equal(r.oordeel, BANDOORDEEL.TE_VEEL_INHOUD);
    assert.equal(r.haalbaar, false);
    assert.equal(r.minimum, 7, `1799 mm op een budget van ${BUDGET.toFixed(1)} mm`);
    assert.ok(r.teVerplaatsenMm > 0, 'er is niets te verplaatsen, en dat kan niet');
    /* 6 bladen × budget is de ruimte die §30 geeft; wat erboven komt moet weg
       naar de bijlage. */
    assert.equal(r.teVerplaatsenMm, Math.ceil(1799 - 6 * BUDGET));
    assert.match(r.waarom, /technische bijlage/);
    assert.match(r.waarom, /verbiedt/, 'de melding noemt het schrapverbod van §30 niet');
  });

  test('een document dat al in de band staat: BINNEN', () => {
    const r = bandhaalbaarheid('gebied', { inhoudMm: 1400, budgetMm: BUDGET, bladen: 7 });
    assert.equal(r.oordeel, BANDOORDEEL.BINNEN);
    assert.equal(r.haalbaar, true);
    assert.equal(r.teVerplaatsenMm, 0);
  });

  test('zonder gemeten inhoudshoogte is het NIET GEMETEN en niet onhaalbaar', () => {
    for (const inhoud of [null, undefined, 0, -1, NaN, Infinity, '1800']) {
      const r = bandhaalbaarheid('gebied', { inhoudMm: inhoud, budgetMm: BUDGET, bladen: 10 });
      assert.equal(r.oordeel, BANDOORDEEL.NIET_GEMETEN, `bij ${JSON.stringify(inhoud)}`);
      assert.equal(r.haalbaar, null, 'null is NIET GEMETEN; false zou een uitspraak zijn');
      assert.equal(r.minimum, null);
      assert.equal(r.teVerplaatsenMm, null);
      assert.match(r.waarom, /NIET GEMETEN/);
    }
  });

  test('zonder bladbudget is het NIET GEMETEN; een blad van nul mm bestaat niet', () => {
    for (const budget of [null, 0, -5, NaN]) {
      const r = bandhaalbaarheid('gebied', { inhoudMm: 1800, budgetMm: budget, bladen: 10 });
      assert.equal(r.oordeel, BANDOORDEEL.NIET_GEMETEN, `bij ${JSON.stringify(budget)}`);
    }
  });

  test('een type zonder band levert geen oordeel en verzint er geen', () => {
    for (const type of ['vve', 'portefeuille', 'corporatiebezit', '', null, 'constructor']) {
      const r = bandhaalbaarheid(type, { inhoudMm: 1800, budgetMm: BUDGET, bladen: 10 });
      assert.equal(r.oordeel, BANDOORDEEL.NIET_GEMETEN, `bij '${type}'`);
      assert.equal(r.grens, null, `'${type}' kreeg een band`);
    }
  });

  test('het oordeel dwingt niets af — §30 verbiedt schrappen voor een limiet', () => {
    for (const geval of [
      { inhoudMm: 1814, bladen: 10 }, { inhoudMm: 1799, bladen: 10 }, { inhoudMm: 900, bladen: 5 },
    ]) {
      const r = bandhaalbaarheid('appartement', { ...geval, budgetMm: BUDGET });
      assert.equal(r.blokkerend, false, JSON.stringify(geval));
    }
  });

  test('zonder bladaantal is het oordeel nog steeds te geven, zonder versnippering', () => {
    const r = bandhaalbaarheid('appartement', { inhoudMm: 1799, budgetMm: BUDGET });
    assert.equal(r.oordeel, BANDOORDEEL.TE_VEEL_INHOUD, 'de inhoud alleen is al genoeg voor dit oordeel');
    assert.equal(r.versnippering, null, 'zonder bladaantal is versnippering NIET GEMETEN');
  });

  test('de vijf oordelen zijn een contract en er is geen zesde', () => {
    /* BOVEN_VULBUDGET kwam er op 5 december 2026 bij. Hij is niet een vijfde
       naam voor versnippering: hij zegt dat de inhoud FYSIEK in de band past en
       niet in het budget waarmee de bladvuller rekent, en dat is het enige
       geval waarin er in de vuller niets te halen valt én de redactie aan zet
       is zonder dat de inhoud te veel is voor een A4. */
    assert.deepEqual(
      Object.keys(BANDOORDEEL).sort(),
      ['BINNEN', 'BOVEN_VULBUDGET', 'NIET_GEMETEN', 'TE_VEEL_INHOUD', 'VERSNIPPERING'],
    );
  });
});

/* ==========================================================================
   2 · DE GEMETEN SET, DOCUMENT VOOR DOCUMENT
   --------------------------------------------------------------------------
   Deze tabel IS de meting van RPT-02. Zij staat hier zodat een volgende ronde
   die de bladvuller verbetert of inhoud verplaatst, ziet welk oordeel
   verschuift — en zodat een verandering in de band of in de rekenwijze de
   getallen niet stil anders maakt.
   ========================================================================== */
const GEMETEN = [
  ['gebied', 1814, 10, BANDOORDEEL.VERSNIPPERING],
  ['bedrijventerrein', 1893, 10, BANDOORDEEL.VERSNIPPERING],
  ['kantoorpand', 2042, 11, BANDOORDEEL.VERSNIPPERING],
  ['kantoorpand', 1858, 10, BANDOORDEEL.VERSNIPPERING],
  ['kantoorpand', 2106, 11, BANDOORDEEL.VERSNIPPERING],
  ['appartement', 1644, 9, BANDOORDEEL.TE_VEEL_INHOUD],
  ['complex', 1949, 11, BANDOORDEEL.VERSNIPPERING],
  ['appartement', 1799, 10, BANDOORDEEL.TE_VEEL_INHOUD],
  ['winkelcentrum', 1866, 10, BANDOORDEEL.VERSNIPPERING],
  ['bedrijfspand', 2118, 11, BANDOORDEEL.VERSNIPPERING],
];

describe('de gemeten voorbeeldenset van 5 december 2026', () => {
  test('elk van de tien documenten krijgt het gemeten oordeel', () => {
    for (const [type, inhoudMm, bladen, verwacht] of GEMETEN) {
      const r = bandhaalbaarheid(type, { inhoudMm, budgetMm: BUDGET, bladen });
      assert.equal(r.oordeel, verwacht, `${type} ${inhoudMm}mm/${bladen} bladen → ${r.oordeel}`);
    }
  });

  test('alle tien staan BOVEN_STREEF — de band wordt nergens gehaald', () => {
    for (const [type, , bladen] of GEMETEN) {
      const u = binnenBladgrens(type, bladen + 1);
      assert.equal(u.stand, BLADSTAND.BOVEN_STREEF, `${type} bij ${bladen} inhoudsbladen`);
    }
  });

  test('acht van de tien zijn versnippering en twee te veel inhoud', () => {
    const per = new Map();
    for (const [type, inhoudMm, bladen] of GEMETEN) {
      const o = bandhaalbaarheid(type, { inhoudMm, budgetMm: BUDGET, bladen }).oordeel;
      per.set(o, (per.get(o) || 0) + 1);
    }
    assert.equal(per.get(BANDOORDEEL.VERSNIPPERING), 8);
    assert.equal(per.get(BANDOORDEEL.TE_VEEL_INHOUD), 2);
    assert.equal(per.get(BANDOORDEEL.BINNEN), undefined, 'er is er één binnen de band gekomen');
  });

  test('alleen de appartementsroute vraagt een redactionele ingreep', () => {
    const teVerplaatsen = GEMETEN
      .map(([type, inhoudMm, bladen]) => [type, bandhaalbaarheid(type, { inhoudMm, budgetMm: BUDGET, bladen })])
      .filter(([, r]) => r.teVerplaatsenMm > 0)
      .map(([type]) => type);
    assert.deepEqual([...new Set(teVerplaatsen)], ['appartement']);
  });
});

/* ==========================================================================
   3 · DE INHOUDSMAAT KOMT UIT HET DOCUMENT ZELF
   --------------------------------------------------------------------------
   Een poort die om een meting vraagt die haar aanroeper niet heeft, draait
   nooit. `keur-bladen.mjs` krijgt een map met PDF's en niets anders, dus de
   maat moet uit de PDF komen. De fixtures hieronder zijn de vorm die
   `pdftotext -bbox-layout` oplevert: per woord een rechthoek in punten.
   ========================================================================== */
const MM = 72 / 25.4;
const MARGE_BOVEN = 17 * MM;
const MARGE_ONDER = 22 * MM;
const BLADHOOGTE = 841.89;

/** Eén blad met een laagste inhoudswoord op `tot` mm van de bovenmarge. */
function bladMet(nummer, totMm, { metVoet = true } = {}) {
  const woorden = [
    { tekst: 'kop', x: 50, y: MARGE_BOVEN, x2: 100, y2: MARGE_BOVEN + 10 },
    { tekst: 'laatste', x: 50, y: MARGE_BOVEN + totMm * MM - 10, x2: 100, y2: MARGE_BOVEN + totMm * MM },
  ];
  if (metVoet) {
    /* De voetregel staat ÍN de ondermarge, op 11 mm van de onderrand. */
    woorden.push({
      tekst: 'blad 2 van 9', x: 50, y: BLADHOOGTE - 14 * MM, x2: 150, y2: BLADHOOGTE - 11 * MM,
    });
  }
  return { nummer, breedte: 595.276, hoogte: BLADHOOGTE, woorden };
}

describe('bezetteHoogte leest de inhoudshoogte uit de woordrechthoeken', () => {
  test('de omslag telt niet mee', () => {
    const u = bezetteHoogte([bladMet(1, 100), bladMet(2, 200)]);
    assert.equal(u.bladen, 1, 'blad 1 is de omslag en is geen inhoudsblad');
    assert.ok(Math.abs(u.inhoudMm - 200) < 1, `gemeten ${u.inhoudMm}`);
  });

  test('de voetregel telt niet als inhoud', () => {
    const metVoet = bezetteHoogte([bladMet(1, 50), bladMet(2, 150, { metVoet: true })]);
    const zonder = bezetteHoogte([bladMet(1, 50), bladMet(2, 150, { metVoet: false })]);
    assert.ok(Math.abs(metVoet.inhoudMm - zonder.inhoudMm) < 0.5,
      'de voetregel verandert de inhoudsmaat');
  });

  test('de hoogtes van meer bladen worden opgeteld', () => {
    const u = bezetteHoogte([bladMet(1, 40), bladMet(2, 200), bladMet(3, 180), bladMet(4, 120)]);
    assert.equal(u.bladen, 3);
    assert.ok(Math.abs(u.inhoudMm - 500) < 1.5, `gemeten ${u.inhoudMm}`);
    assert.equal(u.perBlad.length, 3);
  });

  test('een document zonder inhoudsbladen levert NIET GEMETEN en geen nul', () => {
    for (const bladen of [[], [bladMet(1, 40)], null, undefined]) {
      const u = bezetteHoogte(bladen);
      assert.equal(u.inhoudMm, null, JSON.stringify(bladen?.length ?? bladen));
    }
  });

  test('een blad met alleen een voetregel levert nul mm en geen negatief getal', () => {
    const leeg = { nummer: 2, breedte: 595.276, hoogte: BLADHOOGTE, woorden: [
      { tekst: 'blad 2 van 9', x: 50, y: BLADHOOGTE - 14 * MM, x2: 150, y2: BLADHOOGTE - 11 * MM },
    ] };
    const u = bezetteHoogte([bladMet(1, 40), leeg, bladMet(3, 200)]);
    assert.ok(u.perBlad.every((n) => n >= 0), `negatieve bezetting: ${u.perBlad}`);
    assert.ok(Math.abs(u.inhoudMm - 200) < 1, `gemeten ${u.inhoudMm}`);
  });

  test('de maat is een ONDERGRENS en nooit groter dan het bladbudget per blad', () => {
    /* Een blad kan niet meer dragen dan zijn tekstvlak. Zou de maat daarboven
       uitkomen, dan meet zij de marge mee en wordt elk document onterecht
       'te veel inhoud'. */
    const budget = (BLADHOOGTE - MARGE_BOVEN - MARGE_ONDER) / MM;
    const u = bezetteHoogte([bladMet(1, 40), bladMet(2, budget)]);
    assert.ok(u.perBlad[0] <= budget + 0.5, `${u.perBlad[0]} mm op een budget van ${budget}`);
  });

  test('het bladbudget van de keuring is dat van de renderer', () => {
    /* GEMETEN OP DE CODE en niet op de toelichting: `zonderCommentaar()` haalt
       de uitleg eruit, zodat een getal in een commentaarblok deze poort niet
       groen maakt. Twaalf keer is in deze repository een poort omgevallen
       doordat hij zijn eigen beschrijving las. */
    const keuring = zonderCommentaar(readFileSync(join(RAPPORT, 'bladkeuring.mjs'), 'utf8'));
    assert.match(keuring, /BLADBUDGET_MM/, 'de keuring kent geen bladbudget');
    const render = zonderCommentaar(readFileSync(join(RAPPORT, 'render.mjs'), 'utf8'));
    const padding = /padding:\s*(\d+(?:\.\d+)?)mm\s+(\d+(?:\.\d+)?)mm\s+(\d+(?:\.\d+)?)mm/.exec(render);
    assert.ok(padding, 'render.mjs heeft geen paddingregel meer');
    assert.equal(Number(padding[1]), 17, 'de bovenmarge van de renderer is veranderd');
    assert.equal(Number(padding[3]), 22, 'de ondermarge van de renderer is veranderd');
  });
});

/* ==========================================================================
   4 · DE KEURING DRAAGT HET OORDEEL, EN BLIJFT LET_OP
   ========================================================================== */
const OMSLAG_GEBIED = 'Vibe Energy\nGEBIEDSRAPPORTAGE\nEnergie-inzicht Arnhem\n'
  + 'Gebiedsrapportage · gemeente Arnhem, provincie Gelderland\nOPGEMAAKT\nGELDIG TOT\n';

describe('de bevinding van §30 noemt de oorzaak', () => {
  test('met een gemeten oordeel staat de oorzaak in de melding', () => {
    const grens = bladgrensVan(OMSLAG_GEBIED, 10);
    const h = bandhaalbaarheid('gebied', { inhoudMm: 1814, budgetMm: BUDGET, bladen: 10 });
    const b = bladgrensBevinding(grens, 10, h);
    assert.ok(b, 'een document boven zijn band hoort een bevinding op te leveren');
    assert.equal(b.ernst, ERNST.LET_OP, 'FOUT hierop dwingt af wat §30 verbiedt');
    assert.equal(b.oordeel, BANDOORDEEL.VERSNIPPERING);
    assert.match(b.wat, /VERSNIPPERING/);
    assert.match(b.wat, /bladvuller/);
  });

  test('zonder meting staat er GEEN oordeel in de melding', () => {
    const grens = bladgrensVan(OMSLAG_GEBIED, 10);
    const b = bladgrensBevinding(grens, 10, null);
    assert.ok(b);
    assert.equal(b.oordeel, BANDOORDEEL.NIET_GEMETEN);
    assert.equal(/VERSNIPPERING|TE_VEEL_INHOUD/.test(b.wat), false,
      `er staat een oordeel in een melding zonder meting: ${b.wat}`);
  });

  test('te veel inhoud blijft óók LET_OP en nooit FOUT', () => {
    const omslag = 'Vibe Energy\nINDIVIDUEEL APPARTEMENT\nHavenstraat 7B-1\n'
      + 'Individueel appartement · 1211KS Hilversum\nOPGEMAAKT\nGELDIG TOT\n';
    const grens = bladgrensVan(omslag, 10);
    const h = bandhaalbaarheid('appartement', { inhoudMm: 1799, budgetMm: BUDGET, bladen: 10 });
    const b = bladgrensBevinding(grens, 10, h);
    assert.equal(b.ernst, ERNST.LET_OP);
    assert.equal(b.oordeel, BANDOORDEEL.TE_VEEL_INHOUD);
  });

  /* ========================================================================
     DE AANSLUITING ZELF, OP DE UITKOMST EN NIET OP DE BRONTEKST
     ------------------------------------------------------------------------
     GEMETEN GAT. Een eerdere versie van dit bestand toetste de aansluiting
     alleen met een patroon op de bron van bladkeuring.mjs. De mutatieproef
     bewees dat dat niets meet: met `inhoudMm: null, budgetMm: 0` meegegeven
     bleven alle toetsen groen, want het patroon stond er nog. Daarom biedt
     deze toets synthetische bladen aan en vraagt zij het OORDEEL terug.
     ==================================================================== */
  test('de keuring bepaalt het oordeel uit de bladen die zij heeft gelezen', () => {
    /* Negen inhoudsbladen van elk 200 mm = 1800 mm, op een band van 4–6: dat
       is te veel inhoud, ook bij volle bezetting. */
    const bladen = [bladMet(1, 40), ...Array.from({ length: 9 }, (_, i) => bladMet(i + 2, 200))];
    const omslag = 'Vibe Energy\nINDIVIDUEEL APPARTEMENT\nHavenstraat 7B-1\n'
      + 'Individueel appartement · 1211KS Hilversum\nOPGEMAAKT\n';
    const u = bandstandVan(omslag, bladen);
    assert.equal(u.bladgrens.type, 'appartement');
    assert.equal(u.bladgrens.stand, BLADSTAND.BOVEN_STREEF);
    assert.ok(u.bezet.inhoudMm > 1700, `gemeten ${u.bezet.inhoudMm} mm`);
    assert.equal(u.haalbaarheid.oordeel, BANDOORDEEL.TE_VEEL_INHOUD);
    assert.ok(u.haalbaarheid.teVerplaatsenMm > 0);
  });

  test('dezelfde bladen onder een ruimere band zijn versnippering', () => {
    /* Tien inhoudsbladen van 200 mm = 2000 mm. Als bedrijfspand is de band
       6–9: 2000 mm past bij volle bezetting in 8 bladen, dus de twee bladen
       erboven zijn wit en geen inhoud. */
    const bladen = [bladMet(1, 40), ...Array.from({ length: 10 }, (_, i) => bladMet(i + 2, 200))];
    const omslag = 'Vibe Energy\nBEDRIJFSPAND\nKerkstraat 1\nBedrijfspand · 5431DS Cuijk\nOPGEMAAKT\n';
    const u = bandstandVan(omslag, bladen);
    assert.equal(u.haalbaarheid.oordeel, BANDOORDEEL.VERSNIPPERING);
    assert.equal(u.haalbaarheid.teVerplaatsenMm, 0);
  });

  test('een technische bijlage krijgt geen oordeel en geen band', () => {
    const bijlage = 'Vibe Energy\nTECHNISCHE BIJLAGE\nEnergie-inzicht Arnhem\nOPGEMAAKT\n';
    const u = bandstandVan(bijlage, [bladMet(1, 40), bladMet(2, 200), bladMet(3, 200)]);
    assert.equal(u.bladgrens.bijlage, true);
    assert.equal(u.haalbaarheid.oordeel, BANDOORDEEL.NIET_GEMETEN);
  });

  test('een document zonder leesbare bladen levert NIET GEMETEN', () => {
    const u = bandstandVan(OMSLAG_GEBIED, []);
    assert.equal(u.bezet.inhoudMm, null);
    assert.equal(u.haalbaarheid.oordeel, BANDOORDEEL.NIET_GEMETEN);
    assert.equal(u.haalbaarheid.haalbaar, null);
  });

  test('de keuring bouwt het oordeel niet een tweede keer zelf', () => {
    /* OP DE CODE, zonder tekenreeksen: een naam in een meldingstekst is geen
       aanroep. Deze meting heeft eerder het verschil gemaakt tussen "twee
       aanroepers" en "één aanroeper" van `binnenBladgrens()`. */
    const code = zonderTekenreeksen(zonderCommentaar(readFileSync(join(RAPPORT, 'bladkeuring.mjs'), 'utf8')));
    assert.match(code, /bandhaalbaarheid\s*\(/, 'de keuring roept bandhaalbaarheid() niet aan');
    assert.equal(
      /Math\.ceil\([^)]*inhoudMm/.test(code), false,
      'de keuring rekent het minimum zelf uit in plaats van het contract te vragen',
    );
  });

  test('bandhaalbaarheid heeft een functionele aanroeper in productiecode', () => {
    const code = zonderTekenreeksen(zonderCommentaar(readFileSync(join(RAPPORT, 'bladkeuring.mjs'), 'utf8')));
    assert.match(code, /bandhaalbaarheid/);
    const contracten = zonderCommentaar(readFileSync(join(RAPPORT, 'contracten.mjs'), 'utf8'));
    assert.match(contracten, /export function bandhaalbaarheid/);
  });
});

/* ==========================================================================
   5 · DE SOORTENTABEL IS EEN VERWIJZING EN GEEN TWEEDE BAND
   ========================================================================== */
describe('BLADSOORT verwijst en verzint niet', () => {
  test('elke waarde is een bestaande bandsleutel uit §30', () => {
    for (const [type, soort] of Object.entries(BLADSOORT)) {
      assert.ok(VASTGOEDTYPEN[type], `'${type}' is geen vastgoedtype`);
      assert.ok(
        BLADGRENZEN[soort] || BLADREGEL_ZONDER_GETAL[soort],
        `'${type}' verwijst naar '${soort}', en dat is geen bandsleutel van §30`,
      );
    }
  });

  test('een type dat §30 onder zijn eigen naam kent, wijst naar zichzelf', () => {
    for (const sleutel of Object.keys(BLADGRENZEN)) {
      assert.equal(bladsoortVan(sleutel), sleutel);
    }
    for (const sleutel of Object.keys(BLADREGEL_ZONDER_GETAL)) {
      assert.equal(bladsoortVan(sleutel), sleutel);
    }
  });

  test('een onbekend of geërfd type levert geen soort', () => {
    for (const ruw of ['bestaat_niet', '', null, undefined, 'constructor', '__proto__', 'toString']) {
      assert.equal(bladsoortVan(ruw), null, JSON.stringify(ruw));
    }
  });

  test('de tabel bevat geen eigen {min, max}', () => {
    for (const soort of Object.values(BLADSOORT)) {
      assert.equal(typeof soort, 'string', 'er staat een eigen band in BLADSOORT');
    }
  });

  test('tien van de twaalf gemeten vastgoedtypen worden nu tegen een band gelegd', () => {
    /* VÓÓR DEZE RONDE waren het vijf. Dat is de meting van RPT-02, en zij
       hoort hier te staan zodat een volgende wijziging die dekking niet stil
       kan verlagen. */
    const commercieel = [
      'gebied', 'bedrijventerrein', 'portefeuille', 'kantoorpand', 'appartement',
      'complex', 'vve', 'winkelcentrum', 'bedrijfspand',
    ];
    const metBand = commercieel.filter((t) => binnenBladgrens(t, 11).grens);
    assert.deepEqual(
      metBand.sort(),
      ['appartement', 'bedrijfspand', 'bedrijventerrein', 'complex', 'gebied', 'kantoorpand',
        'winkelcentrum'],
    );
    const zonder = commercieel.filter((t) => !binnenBladgrens(t, 11).grens);
    assert.deepEqual(zonder.sort(), ['portefeuille', 'vve'],
      'alleen de twee typen die §30 zonder getal noemt horen zonder band te blijven');
  });
});

/* ==========================================================================
   4 · HET VULLERBUDGET — "DE WINST HOORT UIT DE BLADVULLER TE KOMEN" IS
       GEMETEN, EN GOLD NIET OVERAL
   --------------------------------------------------------------------------
   De tabel hierboven oordeelt met `budgetMm` = het TEKSTVLAK van een A4
   (258 mm). Dat is juist voor de vraag "past dit fysiek in de band" — maar de
   bladvuller vult tot 239 mm, en die 18 mm speling is zelf gemeten: met 12 mm
   liep de technische bijlage van vier van de veertien voorbeelden over.

   Daardoor bestond er een geval dat het oordeel niet kende: de inhoud past
   fysiek in de band en niet in het budget waarmee deze vuller rekent. Dan valt
   er in de vuller niets te halen en geldt de TWEEDE regel van §30 —
   methodologie en detailtabellen naar de technische bijlage.

   GEMETEN op 5 december 2026 met `node scripts/rapport/keur-bladen.mjs` over de
   set van 21, nu met het vullerbudget erbij: VERSNIPPERING 12,
   BOVEN_VULBUDGET 2, TE_VEEL_INHOUD 2. De twee die omsloegen zijn
   02-bedrijventerrein (1918 mm, band 5-8) en 15-gebiedsrapportage-rozendaal
   (1983 mm, band 5-8).
   ========================================================================== */
const VULBUDGET = 239; // BLADVULLER_BUDGET_MM in render.mjs

describe('het budget van de bladvuller als tweede maat', () => {
  test('fysiek haalbaar en niet met het vullerbudget geeft BOVEN_VULBUDGET', () => {
    /* 02-bedrijventerrein: 1918 mm, band 5-8, 10 inhoudsbladen.
       1918/258 = 8 bladen (binnen de band), 1918/239 = 9 (erbuiten). */
    const r = bandhaalbaarheid('bedrijventerrein', {
      inhoudMm: 1918, budgetMm: BUDGET, bladen: 10, vullerBudgetMm: VULBUDGET,
    });
    assert.equal(r.oordeel, BANDOORDEEL.BOVEN_VULBUDGET);
    assert.equal(r.minimum, 8, 'fysiek past het in acht bladen');
    assert.equal(r.minimumVuller, 9, 'met 239 mm per blad zijn er negen nodig');
    assert.ok(r.teVerplaatsenMm > 0,
      'dit oordeel hoort te zeggen HOEVEEL er naar de bijlage moet, niet alleen dat er iets moet');
    assert.equal(r.blokkerend, false, '§30 verbiedt schrappen voor een limiet');
  });

  test('past het ook in het vullerbudget, dan blijft het VERSNIPPERING', () => {
    /* 01-gebiedsrapportage: 1862 mm, band 5-8. 1862/239 = 8, dus binnen de
       band — de extra bladen zijn dan werkelijk wit. Dit is de tegenproef:
       zonder haar zou het nieuwe oordeel alles overnemen. */
    const r = bandhaalbaarheid('gebied', {
      inhoudMm: 1862, budgetMm: BUDGET, bladen: 10, vullerBudgetMm: VULBUDGET,
    });
    assert.equal(r.oordeel, BANDOORDEEL.VERSNIPPERING);
    assert.equal(r.minimumVuller, 8);
  });

  test('zonder vullerbudget verandert geen enkel oordeel van de gemeten set', () => {
    /* DRIETALLIG: `vullerBudgetMm` weglaten is NIET GEMETEN en geen nul. Een
       aanroeper die het budget niet kent, hoort precies het oude oordeel te
       krijgen in plaats van een onhaalbaarheid die niemand heeft gemeten. */
    for (const [type, inhoudMm, bladen, verwacht] of GEMETEN) {
      const r = bandhaalbaarheid(type, { inhoudMm, budgetMm: BUDGET, bladen });
      assert.equal(r.oordeel, verwacht, `${type} ${inhoudMm}mm/${bladen}`);
      assert.equal(r.minimumVuller, null, `${type}: minimumVuller hoort NIET GEMETEN te zijn`);
      assert.equal(r.verspildMm, null, `${type}: verspildMm hoort NIET GEMETEN te zijn`);
    }
  });

  test('een bladbudget van nul of NaN is NIET GEMETEN en geen budget', () => {
    for (const ruw of [0, NaN, -239, null, undefined, '239']) {
      const r = bandhaalbaarheid('gebied', {
        inhoudMm: 1918, budgetMm: BUDGET, bladen: 10, vullerBudgetMm: ruw,
      });
      assert.equal(r.minimumVuller, null, `vullerBudgetMm=${JSON.stringify(ruw)}`);
      assert.equal(r.oordeel, BANDOORDEEL.VERSNIPPERING, `vullerBudgetMm=${JSON.stringify(ruw)}`);
    }
  });

  test('de verspilling staat er in millimeter, naast wat de band ervan toestaat', () => {
    /* Dit is wat "versnippering" vóór deze ronde NIET zei. De melding was een
       opdracht aan de bladvuller zonder getal, en daarmee niet te beoordelen. */
    const r = bandhaalbaarheid('kantoorpand', {
      inhoudMm: 1836, budgetMm: BUDGET, bladen: 10, vullerBudgetMm: VULBUDGET,
    });
    assert.equal(r.oordeel, BANDOORDEEL.VERSNIPPERING);
    assert.equal(r.verspildMm, 10 * VULBUDGET - 1836);
    assert.equal(r.verspildToegestaanMm, 9 * VULBUDGET - 1836);
    assert.ok(r.verspildMm > r.verspildToegestaanMm,
      'een document boven de band laat per definitie meer onbenut dan de band toestaat');
    assert.match(r.waarom, /onbenut/, 'het getal hoort in de melding te staan');
  });

  test('zonder bladaantal is de verspilling NIET GEMETEN en de toegestane wel', () => {
    const r = bandhaalbaarheid('kantoorpand', {
      inhoudMm: 1836, budgetMm: BUDGET, vullerBudgetMm: VULBUDGET,
    });
    assert.equal(r.verspildMm, null, 'zonder bladaantal is er niets onbenut gemeten');
    assert.equal(r.verspildToegestaanMm, 9 * VULBUDGET - 1836);
  });

  test('bandstandVan geeft het vullerbudget door en verzint er geen', () => {
    /* De naad: `keurPdf()` → `bandstandVan()` → `bandhaalbaarheid()`. Zonder
       deze toets kon de parameter stil wegvallen en bleef elk oordeel
       VERSNIPPERING, met alle toetsen groen. */
    const bladen = [
      { nummer: 1, hoogte: 841.89, woorden: [{ tekst: 'Bedrijventerrein', y2: 200 }] },
      ...Array.from({ length: 10 }, (_, i) => ({
        nummer: i + 2, hoogte: 841.89, woorden: [{ tekst: 'inhoud', y2: 600 }],
      })),
    ];
    /* De typevlag moet een HELE regel zijn — zie `typeUitOmslag()`. */
    const omslag = 'Vibe Energy\nBedrijventerrein\nBedrijventerrein · gemeente Arnhem';
    const met = bandstandVan(omslag, bladen, { vullerBudgetMm: VULBUDGET });
    const zonder = bandstandVan(omslag, bladen);
    assert.equal(met.bladgrens.type, 'bedrijventerrein', 'de omslag levert geen type op');
    assert.ok(met.bezet.inhoudMm > 0, 'de bezette hoogte is niet gemeten; dan meet deze toets niets');
    assert.equal(zonder.haalbaarheid.minimumVuller, null,
      'zonder parameter hoort het vullerminimum NIET GEMETEN te zijn');
    assert.equal(met.haalbaarheid.minimumVuller, Math.ceil(met.bezet.inhoudMm / VULBUDGET),
      'met parameter hoort het vullerminimum op die parameter te rusten');
  });
});
