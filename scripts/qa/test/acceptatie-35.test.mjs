/* ============================================================================
   TOETS — ER IS EEN ACCEPTATIESTAND VOOR §35, EN ZIJ MEET WERKELIJK
   ----------------------------------------------------------------------------
     node --test scripts/qa/test/acceptatie-35.test.mjs

   HET GAT DAT DEZE TOETS DICHT. §34 heeft een acceptatiestand en §36 heeft er
   een; §35 — de paragraaf met tien afzonderlijk te ondersteunen eigenschappen
   plus drie eisen — had er geen. De gevolgtrekking in het dossier was dat het
   onderdeel "DRAAIT", en die stand rustte op één getal: zes taken over vijf
   bronnen. Een stand per punt bestond niet, dus een eigenschap die ontbrak,
   kon ook niet worden gemist.

   WAT DEZE TOETS BEWAAKT, en dat is iets anders dan de uitkomst zelf.

   1. DAT DE STAND BESTAAT en alle dertien regels van de paragraaf aflopen, met
      de namen die de paragraaf zelf gebruikt. Verandert iemand een naam, dan
      verandert hij de eis en valt deze toets om.
   2. DAT ZIJ DISCRIMINEERT. Een stand waarin alles DRAAIT of alles DRAAIT_NIET
      meet niets. Beide uitkomsten moeten voorkomen, en de specifieke gemeten
      feiten waarop zij rusten, worden hier nagerekend.
   3. DAT ZIJ OMKEERT ALS DE REPARATIE KOMT. Elk punt op DRAAIT_NIET rust op
      een meting met een getal, en dat getal hoort DRAAIT te geven zodra het
      anders uitvalt. Dat wordt hieronder op de meetfunctie zelf getoetst, niet
      op de uitkomst — anders zou deze toets het defect vastpinnen.
   4. DAT DE CODEMETING CODE LEEST EN GEEN TOELICHTING.

   DE STAND WORDT ÉÉN KEER GEDRAAID. Vier cycli plus vier afgeleide lagen in
   een geïsoleerde wegwerpwerkmap; `.sync/` wordt nooit aangeraakt en er gaat
   geen verzoek naar buiten (dat laatste is punt 13 en wordt hier nagerekend).
   ========================================================================== */
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';

import {
  PUNT, EIGENSCHAPPEN, punt, zonderCommentaar, treffersInScheduler, draaiAcceptatie35,
} from '../acceptatie-35.mjs';

let stand;

before(async () => {
  stand = await draaiAcceptatie35();
}, { timeout: 600000 });

/* ========================================================================== */
describe('de stand bestaat en loopt de paragraaf af', () => {
  test('er is een punt voor elk van de dertien regels van §35', () => {
    /* DE NAMEN STAAN LITERAAL in `EIGENSCHAPPEN` en worden hier met de
       uitkomst vergeleken. Zou deze toets de lijst uit de uitkomst halen, dan
       keurt hij elke stand goed — ook een stand die een eigenschap overslaat. */
    assert.equal(EIGENSCHAPPEN.length, 13);
    assert.equal(stand.punten.length, 13, `${stand.punten.length} punten in plaats van 13`);
    assert.deepEqual(stand.punten.map((p) => p.naam), EIGENSCHAPPEN);
    assert.deepEqual(stand.punten.map((p) => p.nr), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  });

  test('de tien eigenschappen van de opsomming staan er in de volgorde van de paragraaf', () => {
    assert.deepEqual(stand.punten.slice(0, 10).map((p) => p.naam), [
      'Incremental updates', 'Volledige herverwerking', 'Versiebeheer', 'Wijzigingsdetectie',
      'Cache-invalidatie', 'Geografische herberekening', 'Licentiewijzigingen', 'Bronuitval',
      'Verouderde gegevens', 'Herstelprocedures',
    ]);
  });

  test('elk punt draagt een plek en een bewijs met ten minste één gemeten waarde', () => {
    for (const p of stand.punten) {
      assert.ok(p.waar && p.waar.length > 10, `punt ${p.nr} zegt niet waar het is gemeten`);
      assert.equal(typeof p.bewijs, 'object', `punt ${p.nr} draagt geen bewijsobject`);
      assert.ok(Object.keys(p.bewijs).length >= 1, `punt ${p.nr} draagt een leeg bewijs`);
    }
  });

  test('elk punt op DRAAIT_NIET zegt WAAROM, en elk punt op DRAAIT zegt dat niet', () => {
    for (const p of stand.punten) {
      if (p.uitkomst === PUNT.DRAAIT_NIET) {
        assert.ok(p.waarom && p.waarom.length > 40,
          `punt ${p.nr} staat op DRAAIT_NIET zonder reden; dan is het een mening`);
      } else if (p.uitkomst === PUNT.DRAAIT) {
        assert.equal(p.waarom, null, `punt ${p.nr} draait en draagt toch een reden`);
      }
    }
  });

  test('geen enkel punt staat stil op NIET_GEMETEN', () => {
    const niet = stand.punten.filter((p) => p.uitkomst === PUNT.NIET_GEMETEN);
    assert.deepEqual(niet.map((p) => p.naam), [],
      'een punt zonder meting hoort met reden in het eindrapport en niet stil in de stand');
  });

  test('een punt met een onbekende uitkomst kan niet bestaan', () => {
    assert.throws(() => punt(1, 'x', 'PASS', 'ergens', {}), /geen van de drie/);
    assert.throws(() => punt(1, 'x', 'GROEN', 'ergens', {}), /geen van de drie/);
  });
});

/* ========================================================================== */
describe('de stand discrimineert', () => {
  test('de stand kan beide uitkomsten geven, en elk punt draagt er één', () => {
    /* ====================================================================
       DEZE TOETS EISTE TOT 5 DECEMBER 2026 DAT ER MINSTENS ÉÉN PUNT ROOD
       STOND, en dat was de val die zij zelf in haar kop beschrijft: "anders
       zou deze toets het defect vastpinnen". Precies dat gebeurde. Regel 11
       is op 5 december herlegd op §10 van de opdracht van die dag en kwam
       daarmee op DRAAIT; toen hield deze toets de reparatie tegen met de
       melding "alle dertien punten draaien. Dat kan, maar dan hoort elk van
       de zeven eerder gemeten ontbrekende koppelingen te zijn gerepareerd —
       werk deze toets dan bij met het bewijs."

       HET BEWIJS, en het staat op drie plaatsen:
         · scripts/sync/scheduler/test/naleving.test.mjs — 'AUTOMATISCH valt om
           tot AAN_TE_SLUITEN zodra de taak weg is' haalt per aangesloten bron
           zijn taken weg en eist dat `eis_gehaald` dan false is. Dat is de
           negatieve proef van regel 11, op de meetfunctie zelf.
         · dezelfde bundel, 'PER_AANVRAAG vuurt op een GEMETEN adapter' en
           'VIA_AFGELEIDE eist dat ELKE dataset ... ververst wordt': zonder
           adapter of met één ongedekte dataset komt een bron op NIET_GEMETEN
           en valt regel 11 om.
         · het punt hieronder in deze bundel ('een punt met een onbekende
           uitkomst kan niet bestaan') plus de proef in deze toets dat
           `punt()` een DRAAIT_NIET werkelijk doorlaat.

       WAT ER BLIJFT: dat de stand kan DISCRIMINEREN. Dat wordt gemeten op de
       meetfunctie en niet op de werkelijkheid van vandaag — een eis die rust
       op "er is nog iets stuk" verbiedt de laatste reparatie.
       ==================================================================== */
    const draait = stand.punten.filter((p) => p.uitkomst === PUNT.DRAAIT).length;
    const niet = stand.punten.filter((p) => p.uitkomst === PUNT.DRAAIT_NIET).length;
    assert.ok(draait > 0, 'geen enkel punt draait; dan meet de stand de opstelling niet');
    assert.equal(draait + niet, EIGENSCHAPPEN.length,
      'elk punt hoort DRAAIT of DRAAIT_NIET te zijn; een punt zonder uitkomst is er een die niet is gemeten');
    /* DE DISCRIMINATIE ZELF, op de bouwer: een rood punt komt er ook werkelijk
       rood uit en houdt zijn reden. Zou `punt()` alles naar DRAAIT trekken, dan
       valt dit om terwijl de stand groen blijft. */
    const rood = punt(99, 'proefpunt van deze toets', PUNT.DRAAIT_NIET, 'nergens', { n: 0 }, 'een reden van meer dan veertig tekens lang, zodat zij de eis hierboven haalt');
    assert.equal(rood.uitkomst, PUNT.DRAAIT_NIET);
    assert.ok(rood.waarom.length > 40);
    const groen = punt(99, 'proefpunt van deze toets', PUNT.DRAAIT, 'nergens', { n: 1 });
    assert.equal(groen.uitkomst, PUNT.DRAAIT);
    assert.equal(groen.waarom, null);
  });

  test('de incrementele weg is gemeten aan wat er NIET opnieuw gebeurt', () => {
    const p = stand.punten[0];
    assert.equal(p.uitkomst, PUNT.DRAAIT);
    assert.ok(p.bewijs.cyclus_1_herberekend > 0,
      'cyclus 1 herberekende niets; dan is er niets om de tweede ronde tegen af te zetten');
    assert.equal(p.bewijs.cyclus_2_herberekend, 0,
      'de onveranderde tweede ronde herberekende toch profielen; dan is de weg niet incrementeel');
    assert.ok(p.bewijs.cyclus_3_na_mutatie_herberekend > 0,
      'na een echte bronmutatie werd niets herberekend; dan is de incrementele weg een blokkade');
  });

  test('de vier cycli deden nul verzoeken naar buiten, en dat is gemeten', () => {
    const p = stand.punten.find((x) => x.naam === 'Voorkom onnodige API-aanroepen');
    assert.equal(p.uitkomst, PUNT.DRAAIT);
    for (const [cyclus, n] of Object.entries(p.bewijs.verzoeken_naar_buiten_per_cyclus)) {
      assert.equal(n, 0, `${cyclus} deed ${n} verzoek(en) naar buiten`);
    }
    for (const c of stand.cycli) {
      assert.equal(c.verzoeken_naar_buiten, 0, `${c.cyclus} deed verzoeken naar buiten`);
    }
  });

  test('de herstelstap vindt de weesstage terug die met opzet is achtergelaten', () => {
    /* ZONDER DEZE VOORWAARDE BEWIJST HERSTEL NIETS. Een herstelstap op een
       nette staat geeft vier lege lijsten terug, en die lazen eerder als
       "herstel werkt". */
    const p = stand.punten.find((x) => x.naam === 'Herstelprocedures');
    assert.equal(p.uitkomst, PUNT.DRAAIT);
    assert.equal(p.bewijs.die_weesstage_is_teruggevonden, true);
    assert.ok(p.bewijs.weesstages_gevonden >= 1);
    assert.ok(p.bewijs.journaal_per_soort.HERSTEL_WEESSTAGE >= 1,
      'de herstelstap liet geen journaalregel achter; dan is zij niet na te meten');
    assert.equal(typeof p.bewijs.alles_wat_de_stap_vond, 'number',
      'de telling is geen getal; een optelling van arrays geeft een tekenreeks');
  });

  test('bronuitval is gemeten met een bron die werkelijk faalde', () => {
    const p = stand.punten.find((x) => x.naam === 'Bronuitval');
    assert.equal(p.uitkomst, PUNT.DRAAIT);
    assert.ok(p.bewijs.ophaalpogingen_op_de_kapotte_bron >= 2,
      'de kapotte bron is minder dan twee keer aangeroepen; dan is er geen herkansing gemeten');
    assert.ok(p.bewijs.journaal_TAAK_HERKANSING >= 1);
    assert.ok(p.bewijs.dode_letters >= 1, 'een definitief mislukte taak liet geen dode letter achter');
  });

  test('de ontbrekende koppelingen zijn met een getal gemeten en niet met een mening', () => {
    const verwacht = {
      'Volledige herverwerking': 'treffers_op_een_herverwerkvlag',
      Licentiewijzigingen: 'treffers_op_een_eigen_geval_voor_een_gewijzigde_licentie',
      'Verouderde gegevens': 'treffers_in_de_scheduler_op_de_houdbaarheid',
      'Passende bronafhankelijke actualisatiefrequenties': 'treffers_in_de_scheduler_op_de_houdbaarheid',
      'Alle operationele databronnen aangesloten': 'bronnen_zonder_taak',
      'Cache-invalidatie': 'treffers_op_een_uitvoering_in_de_scheduler',
    };
    for (const [naam, veld] of Object.entries(verwacht)) {
      const p = stand.punten.find((x) => x.naam === naam);
      assert.ok(p, `${naam} staat niet in de stand`);
      if (p.uitkomst !== PUNT.DRAAIT_NIET) continue;
      assert.equal(typeof p.bewijs[veld], 'number',
        `${naam} staat op DRAAIT_NIET zonder het getal '${veld}'`);
    }
  });

  test('een gewijzigde licentie is een EIGEN geval en geen envelopveld meer', () => {
    /* ─────────────── DEZE TOETS IS OP 4 DECEMBER 2026 OMGEDRAAID ────────────
       Hij eiste letterlijk dat een gewijzigde licentie er "alleen als
       envelopveld [\"licentie\"]" uitkwam — en dat was de beschrijving van het
       GEBREK: de scheduler zag wel dát het veld anders was, maar behandelde
       een licentiewijziging niet als een eigen geval met een publicatiepoort.

       Die reparatie is er gekomen (`detectie.mjs::licentieoordeel()`,
       `opslag.mjs::licentiewachtstand()` en een journaalregel
       `LICENTIE_GEWIJZIGD` in de scheduler). Daarmee werd deze toets van
       vangnet een ANKER: hij hield de reparatie tegen die hij had moeten
       bewaken. Dat is in deze repository vaker gebeurd, en de regel is steeds
       dezelfde — een toets die een defect als "gemeten gedrag" vastlegt, hoort
       om te gaan op het moment dat het defect verdwijnt, niet de reparatie
       tegen te houden.

       Wat hij nu meet is de WERKING, en in drie standen, zodat hij niet groen
       kan staan op een detector die altijd hetzelfde zegt. */
    const p = stand.punten.find((x) => x.naam === 'Licentiewijzigingen');
    assert.ok(p, 'het punt Licentiewijzigingen staat niet in de stand');

    assert.equal(p.bewijs.een_gewijzigde_licentie_komt_eruit_als, 'GEWIJZIGD',
      'een gewijzigde licentie komt niet als eigen geval uit de detectie');
    assert.equal(p.bewijs.een_verdwenen_licentie_komt_eruit_als, 'VERDWENEN',
      'een VERDWENEN licentie wordt niet van een gewijzigde onderscheiden; dan is het een vlag en geen oordeel');
    assert.equal(p.bewijs.een_ongewijzigde_licentie_komt_eruit_als, 'ONGEWIJZIGD',
      'een ONGEWIJZIGDE licentie komt er ook als wijziging uit; dan meldt de detector altijd iets');

    /* En de poort erachter: detecteren zonder gevolg is geen poort. */
    assert.equal(p.bewijs.cyclus_met_gewijzigde_licentie_oordeel, 'FAIL',
      'een cyclus met een gewijzigde licentie komt niet op FAIL; dan detecteert hij zonder te blokkeren');
    assert.ok(p.bewijs.openstaande_wachtstanden >= 1,
      'er blijft geen wachtstand open; dan is de publicatie niet werkelijk opgehouden');
    assert.ok(p.bewijs.journaal_LICENTIE_GEWIJZIGD >= 1,
      'het journaal legt de licentiewijziging niet vast; dan is er later geen spoor van');

    assert.equal(p.bewijs.afwezige_licentie_wordt_afgekeurd, true,
      'ook het ONTBREKEN van een licentie wordt niet meer afgekeurd; dat is een regressie');
    assert.equal(p.uitkomst, PUNT.DRAAIT,
      `het punt staat op ${p.uitkomst}; de reparatie is er, dus hoort hij te DRAAIEN`);
  });
});

/* ==========================================================================
   DE STAND KEERT OM ALS DE REPARATIE KOMT
   --------------------------------------------------------------------------
   Niet op de uitkomst getoetst maar op de MEETFUNCTIE. Een toets die
   `uitkomst === DRAAIT_NIET` vastlegt, wordt van vangnet een anker: hij houdt
   de reparatie tegen. Wat hier wordt getoetst, is dat de meting bij een ander
   getal een ander antwoord geeft.
   ======================================================================== */
describe('de codemeting keert om bij een ander getal', () => {
  test('treffersInScheduler vindt niets in een bestandenlijst zonder de naald', () => {
    const r = treffersInScheduler(['isVer', 'ouderd'], {
      bestanden: ['scripts/qa/test/geen-bestand-met-deze-naam.mjs'],
    });
    assert.equal(r.totaal, 0);
    assert.equal(r.per_bestand['scripts/qa/test/geen-bestand-met-deze-naam.mjs'], null,
      'een ontbrekend bestand leest als nul treffers; dan is een verplaatsing een stille groene meting');
  });

  test('treffersInScheduler vindt wel iets waar de naald echt staat', () => {
    /* `draaiCyclus` staat werkelijk in scheduler.mjs. Een meetfunctie die daar
       nul treffers geeft, treft nergens iets — en dan meet elk punt dat op haar
       rust, niets (valkuil 8). */
    const r = treffersInScheduler(['draai', 'Cyclus'], {
      bestanden: ['scripts/sync/scheduler/scheduler.mjs'],
    });
    assert.ok(r.totaal > 0, 'de meetfunctie treft nul keer in een bestand waar de naald in staat');
  });

  test('de codemeting leest code en geen toelichting', () => {
    const met = '/* hier staat isVerouderd in een toelichting */\nconst x = 1;';
    assert.equal(zonderCommentaar(met).includes('isVerouderd'), false,
      'het commentaar blijft staan; dan kan een poort op haar eigen beschrijving vallen');
    assert.equal(zonderCommentaar('const isVerouderd = 1;').includes('isVerouderd'), true,
      'de code wordt mee weggestript; dan meet de poort niets');
    assert.equal(zonderCommentaar('// isVerouderd\nconst y = 2;').includes('isVerouderd'), false);
  });
});

/* ========================================================================== */
describe('de meting blijft binnen haar grenzen', () => {
  test('de werkmap is een wegwerpmap en niet de werkkopie van de scheduler', () => {
    assert.ok(!stand.werkmap.endsWith('.sync'),
      'de acceptatie draaide in de werkkopie van de scheduler; dat is de staat van een andere sessie');
    assert.match(stand.werkmap, /acceptatie-35-/,
      'de werkmap draagt niet de naam van deze acceptatie');
  });

  test('alle vier de cycli hebben gedraaid', () => {
    assert.equal(stand.cycli.length, 4);
    for (const c of stand.cycli) {
      assert.ok(c.aangeboden > 0, `${c.cyclus} bood nul taken aan`);
    }
  });

  test('de samenvatting telt op tot dertien', () => {
    const s = stand.samenvatting;
    assert.equal(s.totaal, 13);
    assert.equal(s.eigenschappen_in_de_paragraaf, 13);
    assert.equal(s.draait + s.draait_niet + s.niet_gemeten, 13);
  });
});
