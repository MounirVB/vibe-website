/* ============================================================================
   POORT — DE ACTUALISATIEFREQUENTIE UIT HET BRONREGISTER STUURT DE SCHEDULER
   ----------------------------------------------------------------------------
   GEMETEN GAT (G-53984a03). Geen enkel bestand onder `scripts/sync/scheduler`
   las `.actualisatie.dagen` of `isVerouderd()`. De cyclus sloeg alleen over op
   idempotentie, de opgegeven-lijst of de backoffladder; `tempo.mjs` is een
   tokenemmer (verzoeken per minuut) en geen FREQUENTIE. `kostenmodel.mjs`
   benoemde het gevolg zelf: 1.440 verzoeken per maand bij uurlijks draaien
   tegenover één keer per jaar volgens het register. De frequentiedata bestonden
   al in `integratiebeheer.mjs`; het gat was de KOPPELING.

   WAT DEZE POORT MEET, en dit is de belangrijkste regel erin:

   DE KOPPELING, NIET DE OMGEVING. Een verse werkboom heeft GEEN
   integratiestaat — `.sync/` is genegeerd — en dan draagt geen enkele bron een
   `laatste_ok`. Een poort die alleen 'er wordt overgeslagen' meet, is in die
   werkboom groen zonder dat er iets is gekoppeld. Daarom staan hier DRIE
   gevallen naast elkaar, elk met een staat die de toets zelf maakt:

     geen staat          → de taak DRAAIT (nooit gesynchroniseerd is
                           GECONFIGUREERD en niet ACTUEEL — zou dit overslaan,
                           dan wordt een bron die nog nooit is opgehaald
                           voor altijd overgeslagen)
     verse staat         → de taak wordt OVERGESLAGEN, met de frequentie,
                           de ouderdom en het aantal dagen tot de volgende keer
     verouderde staat    → de taak DRAAIT

   EN DE VIERDE: een bron zonder klok (`actualisatie.dagen: null`) draait
   altijd. Dat is geen tekort maar de betekenis van GEEN_KLOK in het register.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { nogActueel, OVERSLAG, draaiCyclus, grondleg } from '../scheduler.mjs';
import { BRONREGISTER, bron } from '../../../rapport/integratiebeheer.mjs';
import { zonderCommentaar } from '../../../qa/statisch.mjs';

const DAG = 86400000;
const NU = Date.parse('2026-12-04T12:00:00Z');

/* DE BRONNEN KOMEN UIT HET REGISTER EN ZIJN GEEN VERZINSEL. Een toets op een
   bronnaam die het register niet kent, meet een fictie — en `bron()` zou
   gooien, wat deze toets groen zou laten lijken op de verkeerde grond. */
function bronMetKlok() {
  const s = Object.keys(BRONREGISTER).find((k) => BRONREGISTER[k].actualisatie?.dagen > 0);
  assert.ok(s, 'geen enkele bron in BRONREGISTER draagt actualisatie.dagen > 0; dan meet deze bundel niets');
  return s;
}

function bronZonderKlok() {
  return Object.keys(BRONREGISTER).find((k) => !BRONREGISTER[k].actualisatie?.dagen) || null;
}

describe('de frequentiepoort bestaat en leest het bronregister', () => {
  test('`nogActueel()` is uit de scheduler te gebruiken', () => {
    assert.equal(typeof nogActueel, 'function',
      'zonder deze functie leest geen enkel bestand onder scripts/sync/scheduler de '
      + 'actualisatiefrequentie uit BRONREGISTER, en draait een jaarlijkse bron elk uur');
  });

  test('OVERSLAG kent een vierde soort voor een bron die nog actueel is', () => {
    assert.ok(Object.hasOwn(OVERSLAG, 'NOG_ACTUEEL'),
      'een overslag zonder eigen soort valt samen met OPGEGEVEN of LADDER, en dan leest een '
      + 'gezonde planning als een storing');
  });
});

describe('de koppeling: dezelfde bron, drie staten, drie uitkomsten', () => {
  const sleutel = bronMetKlok();
  const dagen = bron(sleutel).actualisatie.dagen;

  test('ZONDER staat draait de taak — nooit gesynchroniseerd is niet actueel', () => {
    /* VALKUIL 10 EN VALKUIL 4 IN ÉÉN. `.sync/` is genegeerd, dus een verse
       werkboom heeft geen staat; en `undefined <= dagen` zou een afwezige
       waarde als 'actueel' laten lezen. Dan wordt een bron die nog nooit is
       opgehaald voor altijd overgeslagen. */
    assert.equal(nogActueel(sleutel, {}, NU), null,
      'een bron zonder laatste_ok wordt overgeslagen; dan haalt de scheduler hem nooit op');
    assert.equal(nogActueel(sleutel, null, NU), null, 'een ontbrekende staat is geen verse staat');
    assert.equal(nogActueel(sleutel, { [sleutel]: {} }, NU), null,
      'een staat zonder laatste_ok is geen verse staat');
  });

  test('MET een verse staat wordt de taak overgeslagen, met de getallen erbij', () => {
    const staat = { [sleutel]: { laatste_ok: NU - 1 * DAG } };
    const uit = nogActueel(sleutel, staat, NU);
    assert.ok(uit, `bron ${sleutel} ververst elke ${dagen} dagen en is één dag oud; die hoort te wachten`);
    assert.equal(uit.dagen, dagen, 'de frequentie komt uit het register en niet uit deze toets');
    assert.ok(Math.abs(uit.ouderdom_dagen - 1) < 0.01, `ouderdom ${uit.ouderdom_dagen} dagen`);
    assert.ok(uit.volgende_na_dagen > 0, 'de overslag hoort te zeggen wanneer hij WEL aan de orde is');
    assert.ok(uit.grond, 'de overslag hoort de grond van de frequentie te noemen (beleid of meting)');
    assert.match(uit.waarom, /dag/, `de reden noemt geen dagen: ${uit.waarom}`);
  });

  test('MET een verouderde staat draait de taak', () => {
    const staat = { [sleutel]: { laatste_ok: NU - (dagen + 1) * DAG } };
    assert.equal(nogActueel(sleutel, staat, NU), null,
      `een bron die ${dagen + 1} dagen oud is bij een frequentie van ${dagen} dagen hoort te draaien`);
  });

  test('PRECIES OP DE GRENS draait de taak nog niet', () => {
    /* Dezelfde regel als `isVerouderd()`: een frequentie van 30 dagen betekent
       "ververs elke 30 dagen"; op dag 30 is dat op tijd en niet te laat. Twee
       lagen die de grens anders leggen, geven om de dag een ander antwoord. */
    const staat = { [sleutel]: { laatste_ok: NU - dagen * DAG } };
    assert.ok(nogActueel(sleutel, staat, NU),
      `op dag ${dagen} van een frequentie van ${dagen} dagen is de bron nog op tijd`);
  });
});

describe('een bron zonder klok draait altijd', () => {
  test('actualisatie.dagen null betekent GEEN_KLOK en geen overslag', () => {
    const s = bronZonderKlok();
    if (!s) {
      assert.fail('geen enkele bron draagt actualisatie.dagen null; dan meet deze toets niets — '
        + 'werk hem bij in plaats van hem te laten staan');
    }
    const staat = { [s]: { laatste_ok: NU - 1000 } };
    assert.equal(nogActueel(s, staat, NU), null,
      'een bron zonder actualisatiefrequentie heeft niets te verouderen en niets te wachten');
  });
});

describe('een onbekende bronsleutel stopt de cyclus niet', () => {
  test('een taak van een bron buiten BRONREGISTER draait, en de poort gooit niet', () => {
    /* `bron()` GOOIT op een onbekende sleutel, en dat is in het register
       terecht. Hier zou dat de hele cyclus omleggen voor een proefregister met
       een eigen bronnaam. De poort geeft dan `null` — draaien — en dat is de
       veilige kant: te vaak ophalen is een kostenpost, niet ophalen is een
       stille verouderde rapportage. */
    assert.equal(nogActueel('een_bron_die_niet_bestaat', { x: 1 }, NU), null);
  });
});

/* ============================================================================
   DE POORT IN EEN ECHTE CYCLUS — DEZELFDE OPSTELLING, TWEE VLAGSTANDEN
   ----------------------------------------------------------------------------
   DIT IS HET DEEL DAT NIET MAG ONTBREKEN. Een functie die alleen in zijn eigen
   toets wordt aangeroepen, is dode code die groen meet — valkuil 9. Deze groep
   draait `draaiCyclus()` twee keer op DEZELFDE grondgelegde werkmap: één keer
   met de vlag aan en één keer met de vlag uit. Het verschil tussen die twee is
   de koppeling, en hij hangt niet van de machine af.

   `grondleg()` ZET DE `laatste_ok`, en met de meetdatum van het BESTAND en niet
   met de klok. Dat is precies waarom deze opstelling werkt zonder dat de toets
   een staat hoeft te verzinnen: de gecommitte kopieën in deze repository zijn
   recent gemeten, dus na een grondlegging zijn de bronnen met een klok
   aantoonbaar nog actueel.
   ========================================================================== */
describe('de koppeling in een echte cyclus', () => {
  async function opstelling() {
    const werkmap = mkdtempSync(join(tmpdir(), 'sync-frequentie-'));
    await grondleg({ werkmap });
    return werkmap;
  }

  test('met de vlag AAN wordt een nog actuele bron overgeslagen, met vermelding van de frequentie', async () => {
    const werkmap = await opstelling();
    const r = await draaiCyclus({
      werkmap, cyclusId: `f${process.pid}a`, eerbiedigFrequentie: true, afgeleideLagen: false,
      herberekenProfielen: false,
    });
    const actueel = (r.overgeslagen || []).filter((s) => s.soort === 'NOG_ACTUEEL');
    assert.ok(actueel.length >= 1,
      'geen enkele taak is als NOG_ACTUEEL overgeslagen; dan loopt de frequentie uit BRONREGISTER '
      + 'niet door de cyclus en is er niets gekoppeld. '
      + `Overgeslagen soorten: ${JSON.stringify((r.overgeslagen || []).map((s) => s.soort))}`);
    for (const s of actueel) {
      assert.ok(Number.isFinite(s.frequentie_dagen), `${s.bron} draagt geen frequentie_dagen`);
      assert.ok(Number.isFinite(s.volgende_na_dagen), `${s.bron} zegt niet wanneer hij WEL aan de orde is`);
    }
    assert.equal(r.storingen.nog_actueel.length, actueel.length,
      'het verslag telt de nieuwe soort niet apart; dan valt hij samen met een storing');
    /* EEN GEZONDE PLANNING IS GEEN FAIL. `oordeelsredenen()` kijkt met opzet
       alleen naar `opgegeven` en `dode_letters`; zou NOG_ACTUEEL meewegen, dan
       keurt deze poort elke cyclus af die precies doet wat het register vraagt. */
    assert.equal(r.oordeel, 'PASS', `oordeel ${r.oordeel}: ${(r.oordeel_waarom || []).join(' · ')}`);
  });

  test('met de vlag UIT wordt dezelfde bron WEL aangeboden', async () => {
    const werkmap = await opstelling();
    const r = await draaiCyclus({
      werkmap, cyclusId: `f${process.pid}b`, eerbiedigFrequentie: false, afgeleideLagen: false,
      herberekenProfielen: false,
    });
    assert.equal((r.overgeslagen || []).filter((s) => s.soort === 'NOG_ACTUEEL').length, 0,
      'met de vlag uit hoort geen enkele taak op frequentie te worden overgeslagen');
    assert.ok(r.aangeboden.length >= 1,
      'met de vlag uit hoort de cyclus taken aan te bieden; anders meet de vergelijking hierboven niets');
  });
});

/* ============================================================================
   DE PRODUCTIE-INGANG ZET DE VLAG WERKELIJK AAN
   ----------------------------------------------------------------------------
   `draaiCyclus()` heeft de vlag standaard UIT staan — zie de toelichting daar:
   met de standaard aan vielen 30 van de 361 toetsen onder `scripts/sync/` om,
   allemaal over andere mechanismen. Dan moet er een toets zijn die vastlegt dat
   de PRODUCTIE-ingang hem aanzet, want anders is de koppeling er wel en draait
   zij nergens.

   DE SCHERMCODE WORDT ZONDER COMMENTAAR GELEZEN. Een poort die zijn eigen
   toelichting leest, is in deze boom negen keer fout gegaan.
   ========================================================================== */
describe('cli.mjs cyclus eerbiedigt de frequentie', () => {
  test('het commando `cyclus` geeft eerbiedigFrequentie mee aan draaiCyclus', () => {
    const code = zonderCommentaar(
      readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'cli.mjs'), 'utf8'),
    );
    assert.match(code, /eerbiedigFrequentie/,
      'cli.mjs noemt eerbiedigFrequentie niet; dan draait de frequentiepoort in productie nooit');
    assert.match(code, /negeer-frequentie/,
      'er is geen uitgang om een gewijzigde bron tóch opnieuw op te halen; dan is de poort een val');
  });
});
