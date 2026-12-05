/*
  DE TOETS OP DE GRADATIEPOORT — gat G-88b54e9d

  Het gat: het eindrapport zette de SEO- en GEO-laag in gradatie A, "technisch
  lokaal gereed", en niets legde die claim tegen het register. De reparatie is
  deze poort plus de vier uitzonderingen die nu bij de claim staan.

  DEZE TOETS FAALT ZONDER DIE REPARATIE, en dat is hier niet te beloven maar te
  laten zien: `meet()` neemt een eigen bron aan, dus de toets draait de poort
  TWEE keer — één keer op de claim zoals zij WAS (zonder de uitzonderingen) en
  één keer op het bestand zoals het nu is. De eerste moet rood zijn.

  Gemeten voor de reparatie, op het echte bestand:
    4 uitzonderingen, 4 daarvan STIL · EINDOORDEEL = CLAIM BOVEN HET REGISTER
  Gemeten erna:
    4 uitzonderingen, 0 daarvan STIL · EINDOORDEEL = PASS
*/

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GRADATIE_A, GRADATIE_A_WAARDIG, EINDRAPPORT, meet } from '../gradatiepoort.mjs';
import { REQUIREMENTS, STATUS } from '../requirements.mjs';

const ECHT = meet();

describe('de poort meet de claim tegen het register', () => {
  test('de claimregel van gradatie A staat in het eindrapport', () => {
    assert.ok(ECHT.regel_gevonden,
      'de regel "A · technisch lokaal gereed" is niet gevonden. Dan is er geen claim om te meten en '
      + 'is de uitkomst NIET GEMETEN — niet PASS.');
    assert.equal(ECHT.oordeel === 'NIET GEMETEN', false);
  });

  test('elke laag in gradatie A wordt in die regel genoemd', () => {
    for (const l of ECHT.lagen) {
      assert.equal(l.geclaimd_in_gradatie_a, true,
        `${l.laag} staat in de poort en wordt niet in de claimregel genoemd; dan meet de poort een `
        + 'laag die niemand claimt');
    }
  });

  test('gradatie A betekent LOKAAL_OPERATIONEEL of hoger, en niets anders', () => {
    assert.deepEqual([...GRADATIE_A_WAARDIG].sort(),
      [STATUS.LOKAAL_OPERATIONEEL, STATUS.VOLLEDIG_OPERATIONEEL].sort());
    /* MET_TESTADAPTER en WACHT_OP_ACTIVERING zijn in het eindrapport zelf
       gradatie B; zouden zij hier meetellen, dan zou de poort de eigen tabel
       tegenspreken. */
    assert.ok(!GRADATIE_A_WAARDIG.includes(STATUS.MET_TESTADAPTER));
    assert.ok(!GRADATIE_A_WAARDIG.includes(STATUS.WACHT_OP_ACTIVERING));
    assert.ok(!GRADATIE_A_WAARDIG.includes(STATUS.GEDEELTELIJK));
  });

  test('elke laag noemt de requirements die haar dekken, en die bestaan', () => {
    for (const def of GRADATIE_A) {
      assert.ok(def.families.length, `${def.laag} noemt geen requirementfamilie`);
      assert.ok(def.waarom && def.waarom.length > 10, `${def.laag} zegt niet waarom die families`);
      for (const f of def.families) {
        assert.ok(REQUIREMENTS.some((r) => r.id.startsWith(`${f}-`)),
          `${def.laag} verwijst naar familie ${f} en die bestaat niet in de matrix`);
      }
    }
  });

  test('er ZIJN uitzonderingen — anders meet de poort niets', () => {
    /* De spiegel. Stonden alle requirements van alle drie de lagen op
       LOKAAL_OPERATIONEEL, dan was de claim gedekt en bewees een groene poort
       niets over haar werking. */
    assert.ok(ECHT.uitzonderingen >= 1,
      'er is geen enkele uitzondering meer; controleer of de poort nog iets vergelijkt');
  });

  test('en elke uitzondering staat BIJ de claim', () => {
    assert.deepEqual(ECHT.stille_uitzonderingen, [],
      'deze requirements staan onder LOKAAL_OPERATIONEEL in een laag die gradatie A claimt, en worden '
      + 'bij die claim niet genoemd.');
    assert.equal(ECHT.oordeel, 'PASS');
  });
});

describe('de poort wordt rood zonder de reparatie', () => {
  const bestand = readFileSync(EINDRAPPORT, 'utf8');

  test('de claim zonder benoemde uitzonderingen is CLAIM BOVEN HET REGISTER', () => {
    /* De stand van vóór de reparatie, nagebouwd uit het echte bestand: de
       alinea met de vier namen eruit. */
    const zonder = bestand.replace(/#### De vier uitzonderingen op gradatie A[\s\S]*?\n### /, '### ');
    const u = meet({ bron: zonder });
    assert.ok(u.regel_gevonden, 'de nagebouwde bron draagt de claimregel niet meer');
    assert.equal(u.uitzonderingen, ECHT.uitzonderingen,
      'de nagebouwde bron verandert het aantal uitzonderingen; dan meet deze spiegel iets anders');
    assert.equal(u.stille_uitzonderingen.length, u.uitzonderingen,
      'na het weghalen van de alinea zijn niet alle uitzonderingen stil; dan haalde de vervanging '
      + 'de verkeerde tekst weg');
    assert.equal(u.oordeel, 'CLAIM BOVEN HET REGISTER');
  });

  test('een naam dertig paragrafen verderop dekt de claim NIET', () => {
    /* Zonder het venster zou een toevallige vermelding elders in een rapport
       van duizend regels de claim dekken. Dat is de stille dekking die dit
       dossier al een keer heeft laten passeren. */
    const zonder = bestand.replace(/#### De vier uitzonderingen op gradatie A[\s\S]*?\n### /, '### ');
    const elders = `${zonder}\n\n## 99 · losse noot\n\nAUT-02, SEO-03, SEO-04 en AUTH-03 bestaan.\n`;
    const u = meet({ bron: elders });
    assert.equal(u.oordeel, 'CLAIM BOVEN HET REGISTER',
      'een vermelding buiten het claimvenster dekt de claim; dan meet de poort het hele bestand');
  });

  test('en een bron zonder claimregel geeft NIET GEMETEN, niet PASS', () => {
    /* Drietallig: een ontbrekende claim is een onbekende stand en geen goede. */
    const u = meet({ bron: '# een rapport zonder gradatietabel\n' });
    assert.equal(u.regel_gevonden, false);
    assert.equal(u.oordeel, 'NIET GEMETEN');
    for (const l of u.lagen) assert.equal(l.geclaimd_in_gradatie_a, null);
  });

  test('een laag die de claim NIET noemt, levert geen stille uitzondering', () => {
    /* De omgekeerde beweging: haalt iemand de SEO- en GEO-laag uit gradatie A,
       dan horen SEO-03 en SEO-04 geen stille uitzondering meer te zijn. De
       poort mag geen claim handhaven die niet wordt gedaan. */
    const smaller = bestand.replace('de SEO- en GEO-laag, ', '');
    const u = meet({ bron: smaller });
    const laag = u.lagen.find((l) => l.laag === 'de SEO- en GEO-laag');
    assert.equal(laag.geclaimd_in_gradatie_a, false);
    assert.ok(laag.uitzonderingen.length >= 2, 'de laag draagt zijn uitzonderingen niet meer');
    assert.ok(!u.stille_uitzonderingen.includes('SEO-03'));
  });
});
