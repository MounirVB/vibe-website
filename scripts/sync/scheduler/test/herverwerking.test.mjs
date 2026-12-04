/* ============================================================================
   TOETS — §35 KENT TWEE GEVALLEN: INCREMENTEEL EN VOLLEDIGE HERVERWERKING,
   EN EEN CYCLUS MAG DE AUTHORITY-ACTUALISATIE NIET STIL OVERSLAAN
   ----------------------------------------------------------------------------
   TWEE GEMETEN GATEN, en zij staan in één bundel omdat zij beide over hetzelfde
   gaan: wat een cyclus WEL en NIET heeft gedaan, en of hij dat zegt.

   G-463a1770 · 'VOLLEDIGE HERVERWERKING' BESTOND NIET ALS MODUS.
   `verwerkBron()` koos uitsluitend incrementeel: `bronGewijzigd ? raak.ids :
   nooitBerekend`. Een bron die ONGEWIJZIGD terugkomt liet elk al eens berekend
   profiel staan, en er was geen functie, vlag of CLI-opdracht om dat te
   doorbreken. §35 noemt incremental updates en volledige herverwerking als twee
   afzonderlijk te ondersteunen gevallen; er was er één.

   WAT DEZE BUNDEL DAARVOOR METEN MOET, EN WAT NIET. Niet "hoeveel profielen":
   dat getal hangt van de proefopstelling af. De KOPPELING: dezelfde cyclus,
   dezelfde ongewijzigde bron, één keer zonder en één keer met de modus — en
   het verschil moet in de herberekening zitten (valkuil 10).

   G-d9c5bd42 · DE AUTHORITY-ACTUALISATIE KON WORDEN OVERGESLAGEN EN DE CYCLUS
   HEETTE TOCH PASS. Bevinding 23 ging over het DEELOBJECT dat alle vier de
   lagen uitzette; dat is gerepareerd (`lagenschakelaar()`) en wordt door
   `oordeel.test.mjs` vastgehouden. Wat daarna overbleef: een cyclus met
   `{ authority: false }` draait de drie andere lagen, heet PASS, en NIETS in
   het verslag zegt machineleesbaar dat de Authority-producten niet zijn
   ververst. Een lezer die `oordeel === 'PASS'` ziet, concludeert dat zij dat
   wél zijn.

   DE REPARATIE VERZWAKT GEEN BESTAANDE POORT. PASS blijft PASS — een aanroeper
   die een laag uitzet, maakt een keuze, en de storingstoetsen hebben die keuze
   nodig. Wat erbij komt is een MEETWAARDE: `volledig` en
   `authority_verversd`. Een deelcyclus is daarmee van een volle cyclus te
   onderscheiden zonder een tekstveld te hoeven ontleden.

   GEEN VERZOEKEN NAAR BUITEN. Elke bron komt uit een gecommit bestand; `--echt`
   komt hier niet voor. Elke werkmap is een verse `mkdtemp`, dus `.sync/` wordt
   niet aangeraakt.
   ========================================================================== */
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { draaiCyclus, grondleg } from '../scheduler.mjs';
import { opslag, journaal, REGEL } from '../opslag.mjs';
import { taakregister } from '../taken.mjs';
import { alleen, meldProefprofielenAan } from '../proefopstelling.mjs';
import { bouwGraaf } from '../../graaf.mjs';

let GRAAF;
before(() => { GRAAF = bouwGraaf(); });

const verseMap = () => mkdtempSync(join(tmpdir(), 'sync-herverwerk-'));
let teller = 0;
const cyclusnaam = () => `hv${process.pid}x${(teller += 1)}`;

/**
 * Eén bron uit het register, uit een gecommit bestand — nul netwerkverkeer.
 *
 * `bestuurlijke_gebieden` EN NIET `locatieserver_gemeenten`, en dat is gemeten
 * en geen voorkeur: drie van de vier proefprofielen in `proefopstelling.mjs`
 * dragen `bronnen: ['bestuurlijke_gebieden']`, dus alleen die bron raakt
 * profielen. Met de gemeentelijst raakt deze cyclus nul profielen en meet de
 * vergelijking hieronder niets (valkuil 9).
 */
const EEN_BRON = 'bestuurlijke_gebieden';

/**
 * Een werkmap met een grondlegging, proefprofielen en één cyclus erachter.
 *
 * Na deze opzet is elk geraakt profiel ÉÉN KEER berekend. Dat is precies de
 * toestand waarin de incrementele modus niets meer doet en de volledige
 * herverwerking wel.
 */
async function opgewarmd() {
  const werkmap = verseMap();
  await grondleg({ werkmap });
  meldProefprofielenAan(opslag({ werkmap }));
  const eerste = await draaiCyclus({
    werkmap,
    graaf: GRAAF,
    cyclusId: cyclusnaam(),
    register: alleen(taakregister(), EEN_BRON),
    afgeleideLagen: false,
  });
  return { werkmap, eerste };
}

/* ==========================================================================
   1 · DE MODUS BESTAAT
   ========================================================================== */
describe('§35 · volledige herverwerking is een eigen modus', () => {
  test('draaiCyclus kent de optie en zet haar in het verslag', async () => {
    const { werkmap } = await opgewarmd();
    const r = await draaiCyclus({
      werkmap,
      graaf: GRAAF,
      cyclusId: cyclusnaam(),
      register: alleen(taakregister(), EEN_BRON),
      afgeleideLagen: false,
      volledig: true,
    });
    assert.equal(r.volledige_herverwerking, true,
      'het verslag zegt niet dat dit een volledige herverwerking was. Zonder dat veld is een '
      + 'herverwerkingsronde achteraf niet van een gewone cyclus te onderscheiden.');
  });

  test('een gewone cyclus zegt dat hij INCREMENTEEL was', () => {
    /* VALKUIL 4: een afwezige waarde die als waarde leest. Stond het veld er
       alleen bij een herverwerking, dan zou `undefined` bij een gewone cyclus
       als "onbekend" lezen in plaats van als "incrementeel". */
    return opgewarmd().then(({ eerste }) => {
      assert.equal(eerste.volledige_herverwerking, false,
        'een gewone cyclus draagt geen expliciete `false`; dan is het veld niet te vertrouwen');
    });
  });
});

/* ==========================================================================
   2 · DE KOPPELING: ZONDER DE MODUS NIETS, MET DE MODUS ALLES
   ========================================================================== */
describe('§35 · de modus doorbreekt de wijzigingsdetectie', () => {
  test('ONGEWIJZIGDE bron: incrementeel herberekent nul, volledig herberekent alles', async () => {
    const { werkmap } = await opgewarmd();

    /* 1 · DE TWEEDE CYCLUS, INCREMENTEEL. Dezelfde bron, dezelfde inhoud, dus
       `bronGewijzigd` is onwaar en elk profiel is al eens berekend. */
    const incrementeel = await draaiCyclus({
      werkmap,
      graaf: GRAAF,
      cyclusId: cyclusnaam(),
      register: alleen(taakregister(), EEN_BRON),
      afgeleideLagen: false,
    });
    const geraakt = incrementeel.uitkomsten.reduce((n, u) => n + (u.profielen?.geraakt || 0), 0);
    assert.ok(geraakt > 0,
      `deze bron raakt ${geraakt} profielen; zonder geraakt profiel meet deze toets niets. `
      + 'Is de proefopstelling niet aangemeld, dan is er niets te herberekenen.');
    assert.equal(incrementeel.profielen_herberekend, 0,
      'een ongewijzigde bron herberekende tóch profielen; dan meet de vergelijking hieronder niets '
      + `(gemeten: ${incrementeel.profielen_herberekend})`);

    /* 2 · DEZELFDE CYCLUS, MET DE MODUS AAN. */
    const volledig = await draaiCyclus({
      werkmap,
      graaf: GRAAF,
      cyclusId: cyclusnaam(),
      register: alleen(taakregister(), EEN_BRON),
      afgeleideLagen: false,
      volledig: true,
    });
    assert.equal(volledig.profielen_herberekend, geraakt,
      `een volledige herverwerking herberekende ${volledig.profielen_herberekend} van de ${geraakt} `
      + 'geraakte profielen. §35 vraagt een herverwerking die ONAFHANKELIJK van de wijzigingsdetectie '
      + 'alle afhankelijke profielen opnieuw doet.');
  });

  test('het journaal noemt de grond van de herberekening', async () => {
    /* Zonder een journaalregel is een herverwerking achteraf niet te
       verantwoorden: de uitkomst is gelijk aan die van een bronwijziging die
       er niet was. */
    const { werkmap } = await opgewarmd();
    await draaiCyclus({
      werkmap,
      graaf: GRAAF,
      cyclusId: cyclusnaam(),
      register: alleen(taakregister(), EEN_BRON),
      afgeleideLagen: false,
      volledig: true,
    });
    const o = opslag({ werkmap });
    const regels = journaal(o, { soort: REGEL.ONGEWIJZIGD }).regels;
    assert.ok(regels.length > 0, 'er is geen ONGEWIJZIGD-regel; dan was de bron wel gewijzigd');
    const laatste = regels[regels.length - 1];
    assert.equal(laatste.volledige_herverwerking, true,
      'de ONGEWIJZIGD-regel van een herverwerkingsronde zegt niet dat er volledig is herverwerkt; '
      + `gemeten: ${JSON.stringify(laatste)}`);
  });
});

/* ==========================================================================
   3 · DE AUTHORITY-ACTUALISATIE IS MEETBAAR, OOK BIJ PASS
   ========================================================================== */
describe('G-d9c5bd42 · een PASS zegt niet dat de Authority-producten zijn ververst', () => {
  test('met de laag uit: PASS, maar authority_verversd is false en volledig is false', async () => {
    const werkmap = verseMap();
    await grondleg({ werkmap });
    const r = await draaiCyclus({
      werkmap,
      graaf: GRAAF,
      cyclusId: cyclusnaam(),
      register: alleen(taakregister(), 'bestuurlijke_gebieden'),
      afgeleideLagen: { authority: false },
      herberekenProfielen: false,
    });
    /* DE KEUZE BLIJFT EEN KEUZE. PASS wordt hier niet omgezet in FAIL: de
       storingstoetsen zetten met opzet een laag uit, en §5 verbiedt het
       verwijderen van bestaande functionaliteit. */
    assert.equal(r.oordeel, 'PASS', `reden: ${JSON.stringify(r.oordeel_waarom)}`);
    assert.equal(r.authority_verversd, false,
      'het verslag zegt niet dat de Authority-actualisatie NIET heeft gedraaid. Een lezer die alleen '
      + 'het oordeel leest, concludeert dat de Authority-producten zijn ververst.');
    assert.equal(r.volledig, false,
      'het verslag noemt deze deelcyclus volledig. Dan is een cyclus zonder Authority-actualisatie '
      + 'niet te onderscheiden van een volle cyclus.');
    assert.match(String(r.volledig_waarom), /authority/,
      `de grond noemt de uitgezette laag niet: ${r.volledig_waarom}`);
  });

  test('met alle lagen aan: volledig is true en authority_verversd volgt de laag', async () => {
    /* VALKUIL 10: de KOPPELING. Zonder deze kant zou het veld ook groen staan
       als het altijd `false` was. */
    const werkmap = verseMap();
    await grondleg({ werkmap });
    const r = await draaiCyclus({
      werkmap,
      graaf: GRAAF,
      cyclusId: cyclusnaam(),
      register: alleen(taakregister(), 'locatieserver_gemeenten'),
      herberekenProfielen: false,
    });
    assert.deepEqual(r.lagen_uitgezet, [],
      `er staat een laag uit terwijl er niets is uitgezet: ${JSON.stringify(r.lagen_uitgezet)}`);
    assert.ok(r.lagen_gedraaid.includes('authority'),
      `de authority-laag heeft niet gedraaid: ${JSON.stringify(r.lagen_gedraaid)}`);
    assert.equal(r.authority_verversd, r.lagen.authority.ok,
      'authority_verversd volgt de uitkomst van de laag niet; dan is het een tweede administratie');
    assert.equal(r.volledig, r.laagfouten.length === 0,
      'een cyclus waarin alle gevraagde lagen hebben gedraaid en geen enkele is mislukt, hoort '
      + `volledig te heten; gemeten volledig=${r.volledig} met ${r.laagfouten.length} laagfout(en)`);
  });

  test('zonder afgeleide lagen is de cyclus NIET volledig', async () => {
    const werkmap = verseMap();
    await grondleg({ werkmap });
    const r = await draaiCyclus({
      werkmap,
      graaf: GRAAF,
      cyclusId: cyclusnaam(),
      register: alleen(taakregister(), 'bestuurlijke_gebieden'),
      afgeleideLagen: false,
      herberekenProfielen: false,
    });
    assert.equal(r.volledig, false,
      'een cyclus zonder afgeleide lagen heet volledig; dan betekent het veld niets');
    assert.equal(r.authority_verversd, false);
  });
});
