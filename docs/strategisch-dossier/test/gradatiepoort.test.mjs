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
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GRADATIE_A, GRADATIE_A_WAARDIG, EINDRAPPORT, meet } from '../gradatiepoort.mjs';
import { REQUIREMENTS, STATUS } from '../requirements.mjs';
import { zonderCommentaar, zonderTekenreeksen } from '../../../scripts/qa/statisch.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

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

describe('de poort verandert niets', () => {
  test('zij schrijft niet, en zij ZET geen status — zij vergelijkt er twee', () => {
    /* Het verschil doet hier het werk. Deze module LEEST `STATUS` om een
       vergelijking te kunnen maken; zij mag geen status toekennen, want §5
       verbiedt een gunstiger status zonder bewijs en een poort is geen bewijs.
       Gemeten op de code, met commentaar en tekenreeksen eruit: twee
       voorkomens van `STATUS.`, beide als waarde in de lijst
       GRADATIE_A_WAARDIG, en nul toekenningen. */
    const bron = readFileSync(resolve(WORTEL, 'docs/strategisch-dossier/gradatiepoort.mjs'), 'utf8');
    const code = zonderTekenreeksen(zonderCommentaar(bron));
    for (const verboden of ['writeFileSync(', 'appendFileSync(', 'rmSync(', 'mkdirSync(']) {
      assert.ok(!code.includes(verboden), `gradatiepoort.mjs gebruikt ${verboden}`);
    }
    assert.ok(!/\.status\s*=[^=]/.test(code), 'gradatiepoort.mjs kent een status toe');
    assert.equal((code.match(/STATUS\./g) || []).length, 2,
      'het aantal verwijzingen naar STATUS is veranderd; ga na of er niet een wordt GEZET');
  });

  test('en die controle ziet een ECHTE toekenning wel', () => {
    const nep = "const tekst = 'r.status = iets';\nr.status = 'LOKAAL_OPERATIONEEL';\n";
    const code = zonderTekenreeksen(zonderCommentaar(nep));
    assert.ok(/\.status\s*=[^=]/.test(code), 'de controle ziet een echte toekenning niet');
  });
});

describe('de poort wordt rood zonder de reparatie', () => {
  const bestand = readFileSync(EINDRAPPORT, 'utf8');

  /* DE ANKERS HIERONDER PINDEN EEN TELWOORD, en dat kostte op 5 december 2026
     twee rode toetsen. Zij zochten letterlijk `#### De vier uitzonderingen op
     gradatie A`. Toen AUT-05 als vijfde uitzondering bijkwam, veranderde die
     kop in `#### De uitzonderingen op gradatie A` — de spiegel haalde niets
     meer weg en de proef mat niets. Het anker is nu de EIGENSCHAP van de kop
     (een vierde-niveaukop over uitzonderingen op gradatie A) en niet het
     aantal van vandaag. */
  const KOPANKER = /#### De .*uitzonderingen op gradatie A[\s\S]*?\n### /;

  test('de claim zonder benoemde uitzonderingen is CLAIM BOVEN HET REGISTER', () => {
    /* De stand van vóór de reparatie, nagebouwd uit het echte bestand: de
       alinea met de namen eruit. */
    const zonder = bestand.replace(KOPANKER, '### ');
    assert.notEqual(zonder, bestand,
      'de vervanging haalde niets weg; dan meet deze spiegel het ONGEWIJZIGDE bestand en bewijst '
      + 'zij niets. Controleer het kopanker tegen de echte kop in het eindrapport.');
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
       dossier al een keer heeft laten passeren.

       DE NAMEN KOMEN UIT DE METING en staan hier niet als lijst. Een vaste
       lijst zou precies de uitzondering kunnen missen die vandaag bestaat, en
       dan slaagt deze proef terwijl zij niets aanwijst. */
    const zonder = bestand.replace(KOPANKER, '### ');
    assert.notEqual(zonder, bestand, 'de vervanging haalde niets weg; zie het kopanker');
    const namen = ECHT.lagen.flatMap((l) => l.uitzonderingen.map((u) => u.id));
    assert.ok(namen.length >= 1, 'er is geen uitzondering om buiten het venster te zetten');
    const elders = `${zonder}\n\n## 99 · losse noot\n\n${namen.join(', ')} bestaan.\n`;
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
       dan hoort haar uitzondering geen STILLE uitzondering meer te zijn. De
       poort mag geen claim handhaven die niet wordt gedaan.

       ─────────── DEZE TOETS PINDE EEN AANTAL EN MEET NU DE EIGENSCHAP ────────
       Hij eiste `uitzonderingen.length >= 2` — SEO-03 en SEO-04 — en viel op 5
       december om toen SEO-03 werd gesloten. Dat is de bekende vorm: een toets
       die een getal vastpint, houdt de reparatie tegen die hij moest bewaken.

       Wat hij WIL weten is dat de uitzonderingen uit het REGISTER komen en niet
       uit de claimtekst. Dat is hier nu rechtstreeks gemeten: dezelfde laag met
       en zonder claim draagt dezelfde uitzonderingen. Die eigenschap blijft waar
       bij één uitzondering, bij vijf, en bij nul — en zij vuurt zodra de poort
       de uitzonderingen uit de tekst zou gaan afleiden. */
    const smaller = bestand.replace('de SEO- en GEO-laag, ', '');
    const metClaim = meet().lagen.find((l) => l.laag === 'de SEO- en GEO-laag');
    const u = meet({ bron: smaller });
    const laag = u.lagen.find((l) => l.laag === 'de SEO- en GEO-laag');

    assert.equal(laag.geclaimd_in_gradatie_a, false, 'de claim is niet weggehaald');
    assert.equal(metClaim.geclaimd_in_gradatie_a, true, 'de claim stond er niet in het echte document');
    assert.deepEqual(
      laag.uitzonderingen.map((x) => x.id).sort(),
      metClaim.uitzonderingen.map((x) => x.id).sort(),
      'de uitzonderingen van deze laag veranderen met de claimtekst; dan komen zij uit het '
      + 'document in plaats van uit het register',
    );
    /* En zij zijn er werkelijk — anders bewijst de vergelijking hierboven
       alleen dat twee lege lijsten gelijk zijn. Is dit getal nul, dan is de
       laag volledig af en hoort dat met het bewijs in het eindrapport. */
    assert.ok(laag.uitzonderingen.length >= 1,
      `de laag draagt geen enkele uitzondering meer. Dat kan — SEO-03 is op 5 december gesloten. `
      + 'Staat SEO-04 ook op LOKAAL_OPERATIONEEL, dan is deze laag af; werk dan deze toets bij MET '
      + 'het bewijs.');
    assert.ok(!u.stille_uitzonderingen.includes('SEO-03'));
  });
});
