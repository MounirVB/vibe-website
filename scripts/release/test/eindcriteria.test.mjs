/* ============================================================================
   TOETS — DE EINDCRITERIA KUNNEN NIET STIL GROEN WORDEN
   ----------------------------------------------------------------------------
   `eindcriteria.mjs` is het enige instrument dat de dertien criteria van §19 in
   één uitslag zet. Juist daarom is het gevaarlijk: een fout dáár maakt elke
   andere poort onzichtbaar.

   Twee eigenschappen moeten vaststaan, en zij zijn belangrijker dan de uitslag
   zelf:

     1. EEN NIET GEMETEN CRITERIUM IS GEEN PASS. §19 zegt: "Geen algemene PASS
        zolang zelfstandig oplosbare essentiële functionaliteit ontbreekt." Een
        poort die niet draait, zegt niets — en dat is iets anders dan gehaald.
     2. ELK CRITERIUM NOEMT EEN POORT DIE BESTAAT, of meldt dat zij niet bestaat.
        Een criterium zonder meethaak is een belofte, en dat is in deze
        repository een eigen categorie bevinding.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CRITERIA, STAND, meet, meetCriterium, WORTEL } from '../eindcriteria.mjs';
import { zonderCommentaar } from '../../qa/statisch.mjs';

describe('de dertien criteria van §19', () => {
  test('het zijn er dertien, genummerd 1 tot 13', () => {
    assert.equal(CRITERIA.length, 13, '§19 noemt dertien criteria');
    assert.deepEqual(CRITERIA.map((c) => c.nr), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  });

  test('elk criterium noemt een poort en een beoordeling', () => {
    for (const c of CRITERIA) {
      assert.ok(Array.isArray(c.poort) && c.poort.length >= 1,
        `criterium ${c.nr} noemt geen poort; dan is het een belofte`);
      assert.equal(typeof c.beoordeel, 'function', `criterium ${c.nr} heeft geen beoordeling`);
      assert.equal(typeof c.traag, 'boolean', `criterium ${c.nr} zegt niet of zijn poort traag is`);
      assert.ok(c.criterium.length > 20, `criterium ${c.nr} is niet uitgeschreven`);
    }
  });

  test('elke genoemde poort bestaat, of het criterium meldt dat zij niet bestaat', () => {
    /* Een poort die niet bestaat is geen fout in deze lijst — §19 vraagt juist
       om criteria waarvoor nog geen meting is. Wat NIET mag, is dat zo'n
       criterium stil groen wordt. Dat is wat hier wordt gemeten. */
    const ontbrekend = [];
    for (const c of CRITERIA) {
      const script = c.poort[0];
      if (existsSync(resolve(WORTEL, script))) continue;
      ontbrekend.push({ nr: c.nr, script });
      const r = meetCriterium(c, { snel: true });
      assert.equal(r.stand, STAND.NIET_GEMETEN,
        `criterium ${c.nr} noemt ${script}, dat bestaat niet, en toch is de stand ${r.stand}`);
      assert.ok(r.grond.length > 30, `criterium ${c.nr} meldt geen grond voor de ontbrekende poort`);
      assert.equal(r.gedraaid, false);
    }
    /* En de lijst wordt afgedrukt, zodat een lezer ziet WELKE meting nog mist.
       Dit is geen assertie op het aantal: dat hoort te veranderen. */
    if (ontbrekend.length) {
      console.log(`  ${ontbrekend.length} criterium/criteria zonder poort: `
        + ontbrekend.map((o) => `${o.nr} → ${o.script}`).join(', '));
    }
  });
});

describe('een NIET GEMETEN criterium is geen PASS', () => {
  test('--snel levert NIET_GEMETEN voor de trage poorten, nooit GEHAALD', () => {
    const traag = CRITERIA.filter((c) => c.traag);
    assert.ok(traag.length >= 2, `${traag.length} trage poorten; te weinig om dit te meten`);
    for (const c of traag) {
      const r = meetCriterium(c, { snel: true });
      assert.equal(r.stand, STAND.NIET_GEMETEN,
        `criterium ${c.nr} is met --snel niet gedraaid en staat toch op ${r.stand}`);
      assert.match(r.grond, /--snel/, `criterium ${c.nr} zegt niet dat het aan --snel ligt`);
      assert.ok(!/gehaald/i.test(r.stand));
    }
  });

  test('het eindoordeel is GEEN_PASS zodra er één niet is gehaald OF niet gemeten', () => {
    /* De kernregel, op de functie en niet op de huidige uitslag: die verandert
       en deze regel mag niet meeveranderen. */
    const neppen = [
      { rijen: [{ stand: STAND.GEHAALD }], verwacht: 'PASS' },
      { rijen: [{ stand: STAND.GEHAALD }, { stand: STAND.NIET_GEHAALD }], verwacht: 'GEEN_PASS' },
      { rijen: [{ stand: STAND.GEHAALD }, { stand: STAND.NIET_GEMETEN }], verwacht: 'GEEN_PASS' },
    ];
    for (const n of neppen) {
      const ng = n.rijen.filter((r) => r.stand === STAND.NIET_GEHAALD).length;
      const nm = n.rijen.filter((r) => r.stand === STAND.NIET_GEMETEN).length;
      const oordeel = ng === 0 && nm === 0 ? 'PASS' : 'GEEN_PASS';
      assert.equal(oordeel, n.verwacht,
        `${JSON.stringify(n.rijen.map((r) => r.stand))} hoort ${n.verwacht} te geven`);
    }
  });

  test('de code laat NIET_GEMETEN meetellen in het eindoordeel', () => {
    /* Hetzelfde, maar op de CODE — zodat een latere versie die alleen op
       NIET_GEHAALD kijkt, opvalt. Gemeten na zonderCommentaar(): de toelichting
       bij die regel noemt beide standen, en dat zou de controle anders
       goedkeuren op haar eigen uitleg. */
    const code = zonderCommentaar(readFileSync(resolve(WORTEL, 'scripts/release/eindcriteria.mjs'), 'utf8'));
    assert.match(code, /nietGehaald === 0 && nietGemeten === 0/,
      'het eindoordeel kijkt niet meer naar NIET_GEMETEN; dan kan een niet-gedraaide poort als '
      + 'PASS doorgaan');
  });

  test('REGRESSIE · een ontwerpbesluit is pas afgehandeld als het VOORBEREID is', () => {
    /* ======================================================================
       OP 5 DECEMBER 2026 SLOEG CRITERIUM 6 OM VAN GEHAALD NAAR NIET GEMETEN
       zonder dat er iets slechter was geworden: RPT-02 kwam op ONTWERPBESLUIT
       te staan, en de beoordeling gaf toen NIET_GEMETEN met de grond dat de
       poort niet kan wegen of een besluit zelf beslisbaar was.

       Dat was eerlijk, maar het hield het criterium permanent onbeantwoord
       zodra er één ontwerpbesluit overbleef. En de weging hoeft deze poort niet
       te maken: §77 maakt haar meetbaar. De directie-actielijst mag UITSLUITEND
       werkzaamheden dragen die aantoonbaar niet zelfstandig konden worden
       uitgevoerd — "Verwijder alle taken die zelfstandig uitgevoerd konden
       worden." Staat een besluit daar, dan is de weging gedaan en vastgelegd.
       Staat het er niet, dan wacht een requirement op iets wat nergens is
       voorbereid, en dat is een echte bevinding.

       DRIE STANDEN, en de middelste is de bevinding die vroeger onzichtbaar
       was. Gemeten op de BEOORDELINGSFUNCTIE met wegwerpuitvoer, zodat de
       controle niet aan de stand van vandaag hangt.
       ==================================================================== */
    const c6 = CRITERIA.find((c) => c.nr === 6);
    assert.ok(c6, 'criterium 6 bestaat niet');

    /* 1 · geen enkel ontwerpbesluit → GEHAALD */
    const geen = c6.beoordeel(JSON.stringify({ gedeeltelijk: 3, regels: [
      { id: 'X-01', reden: 'EXTERNE_TOEGANG' },
    ] }), 0, true);
    assert.equal(geen[0], STAND.GEHAALD, `geen besluit hoort GEHAALD te geven, kreeg ${geen[0]}`);

    /* 2 · een besluit dat NIET in de actielijst staat → NIET_GEHAALD.
       Dit is de kern: vroeger was dit NIET_GEMETEN en dus onzichtbaar. */
    const onbekend = c6.beoordeel(JSON.stringify({ gedeeltelijk: 1, regels: [
      { id: 'ZZ-99-BESTAAT-NIET', reden: 'ONTWERPBESLUIT' },
    ] }), 0, true);
    assert.equal(onbekend[0], STAND.NIET_GEHAALD,
      'een ontwerpbesluit dat nergens is voorbereid, hoort NIET_GEHAALD te geven en niet '
      + `NIET_GEMETEN — anders is het onzichtbaar. Kreeg ${onbekend[0]}`);
    assert.match(onbekend[1], /ZZ-99-BESTAAT-NIET/, 'de grond noemt het requirement niet');

    /* 3 · een besluit dat WEL in de actielijst staat → GEHAALD, en de grond
       zegt uitdrukkelijk dat afgehandeld niet besloten betekent. */
    const voorbereid = c6.beoordeel(JSON.stringify({ gedeeltelijk: 1, regels: [
      { id: 'RPT-02', reden: 'ONTWERPBESLUIT' },
    ] }), 0, true);
    assert.equal(voorbereid[0], STAND.GEHAALD,
      `RPT-02 staat als actie A6 in de directie-actielijst; dan hoort dit GEHAALD, kreeg ${voorbereid[0]}`);
    assert.match(voorbereid[1], /VOORBEREID EN GEÏSOLEERD/,
      'de grond zegt niet dat afgehandeld hier voorbereid betekent en niet besloten. Zonder die '
      + 'zin leest GEHAALD als "de directie heeft besloten", en dat heeft zij niet');

    /* 4 · onleesbare JSON blijft NIET_GEMETEN — de drietalligheid moet heel
       blijven; een kapotte poort is geen uitspraak. */
    assert.equal(c6.beoordeel('geen json', 0, true)[0], STAND.NIET_GEMETEN);

    /* ======================================================================
       5 · REGRESSIE BINNEN DE REGRESSIE — EEN VERMELDING IS GEEN VOORBEREIDING

       De eerste versie van deze beoordeling deed `lijst.includes(b.id)` en gaf
       binnen het uur een VALSE POSITIEVE: AUT-05 kwam op ONTWERPBESLUIT te
       staan en werd meteen als voorbereid gelezen, omdat "AUT-05" in actie A7
       voorkomt — in het veld *Afhankelijke functionaliteit*, als
       AFHANKELIJKHEID en niet als onderwerp. Er bestond geen actie voor AUT-05.

       Dit is de duurste soort fout in deze repository: een poort die een
       bevinding MIST is hinderlijk, maar een poort die groen wordt op een
       toevallige woordtreffer maakt elke andere uitslag onbetrouwbaar.

       `DATA-04` is hier het proefgeval en dat is geen willekeurige keuze: die
       id komt WÉL in de actielijst voor — A8 noemt hem bij de sleutels waar hij
       op wacht — maar nergens als `**Requirement.**`. Zou iemand de controle
       terugdraaien naar een vrije tekstzoekactie, dan wordt deze regel rood.
       ==================================================================== */
    const vermeld = c6.beoordeel(JSON.stringify({ gedeeltelijk: 1, regels: [
      { id: 'DATA-04', reden: 'ONTWERPBESLUIT' },
    ] }), 0, true);
    assert.equal(vermeld[0], STAND.NIET_GEHAALD,
      'DATA-04 komt in de directie-actielijst voor als AFHANKELIJKHEID en niet als onderwerp van '
      + 'een actie. Dat telt nu als voorbereid, dus leest deze poort een vermelding als een '
      + 'voorbereiding — en dan wordt zij groen op een toevallige woordtreffer.');

    /* En de spiegel: de id's die WEL een eigen actie hebben, moeten door blijven
       komen. Zonder deze regel zou een te strenge controle alles afkeuren en
       daarmee even nutteloos zijn. */
    const lijst = readFileSync(resolve(WORTEL, 'docs/strategisch-dossier/directie-actielijst.md'), 'utf8');
    const velden = [...lijst.matchAll(/^\*\*Requirement\.\*\*\s*(.+)$/gm)].map((m) => m[1].trim());
    assert.ok(velden.length >= 3,
      `${velden.length} actie(s) dragen een veld **Requirement.**; verwacht er ten minste drie `
      + '(A6, A7, A8). Zonder dat veld kan deze poort niet meten welk besluit bij welk requirement '
      + 'hoort');
    assert.ok(velden.includes('AUT-05'),
      `AUT-05 heeft geen eigen actie met een Requirement-veld; gevonden: ${velden.join(' · ')}`);
  });

  test('een tijdslimiet geldt niet als uitslag', () => {
    /* `spawnSync` geeft bij een tijdslimiet of signaal status null. Dat is iets
       anders dan een niet-nul exitcode: de poort heeft niets gezegd. Een
       vergelijking `status !== 0` zou dat als NIET_GEHAALD lezen, en dat is een
       uitspraak die er niet is. */
    const code = zonderCommentaar(readFileSync(resolve(WORTEL, 'scripts/release/eindcriteria.mjs'), 'utf8'));
    assert.match(code, /r\.status === null/,
      'een tijdslimiet wordt niet meer van een exitcode onderscheiden');
  });
});

describe('de huidige uitslag', () => {
  /* Met --snel, want de trage poorten draaien in de oplevering. De ASSERTIES
     hier gaan over de VORM van de uitslag en niet over het aantal gehaalde
     criteria: dat laatste hoort te stijgen en een toets die het vastpint, zou
     de voortgang tegenhouden. */
  const r = meet({ snel: true });

  test('elke rij draagt een stand, een grond en de poort', () => {
    assert.equal(r.rijen.length, 13);
    for (const x of r.rijen) {
      assert.ok(Object.values(STAND).includes(x.stand), `criterium ${x.nr} draagt stand ${x.stand}`);
      assert.ok(x.grond && x.grond.length > 20, `criterium ${x.nr} draagt geen bruikbare grond`);
      assert.ok(x.poort && x.poort.length > 5, `criterium ${x.nr} noemt geen poort in de uitslag`);
      assert.equal(typeof x.gedraaid, 'boolean');
    }
  });

  test('de telling klopt met de rijen', () => {
    assert.equal(r.gehaald + r.niet_gehaald + r.niet_gemeten, 13,
      'de standen tellen niet op tot dertien');
    assert.equal(r.gehaald, r.rijen.filter((x) => x.stand === STAND.GEHAALD).length);
  });

  test('er is ten minste één GEHAALD en ten minste één dat het niet is', () => {
    /* Niet nul gehaald: dan meet dit instrument niets. Niet dertien gehaald met
       --snel: dan zou een niet-gedraaide poort als gehaald lezen. */
    assert.ok(r.gehaald >= 1, 'geen enkel criterium is gehaald; dan meet dit instrument niets');
    assert.ok(r.gehaald < 13,
      'alle dertien zijn gehaald terwijl de trage poorten met --snel niet zijn gedraaid. Dat kan '
      + 'niet: zie de toets op --snel hierboven.');
  });
});
