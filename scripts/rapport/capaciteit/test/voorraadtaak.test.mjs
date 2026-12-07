/* ============================================================================
   TOETS — DE AUTOMATISCHE ACTUALISATIE VAN DE CAPACITEITSVOORRAAD
   ----------------------------------------------------------------------------
   HET GAT, GEMETEN OP 4 DECEMBER 2026 in deze werkboom:

     · `taakregister()` in scripts/sync/scheduler/taken.mjs levert ZES taken en
       geen capaciteitstaak. Gemeten door dat register aan te roepen en de
       sleutels te tellen;
     · `vernieuwVoorraad()` heeft buiten de toetsen ÉÉN aanroeper:
       scripts/sync/cli.mjs. De voorraad is dus handwerk;
     · het bronregister geeft de capaciteitskaart `actualisatie: {dagen: 1}` —
       de kortste houdbaarheid in dat register — en integratiebeheer.mjs claimt
       in de post zelf dat "de scheduler dagelijks ververst".

   DIE CLAIM KON GROEN BLIJVEN STAAN omdat er geen toets was die hem meet. Deze
   toetsen meten hem, en zij meten óók de GROND die het taakregister voor het
   ontbreken noemt: dat de capaciteitskaart "vast op UITGESCHAKELD" staat. Dat
   is onwaar en wordt hier aangetoond in plaats van beweerd.

   DE EERSTE MEETREGEL HIERBOVEN IS INMIDDELS ACHTERHAALD, en zij blijft staan
   als datum en niet als stand: op 5/6 december is de taak aangesloten.
   NAGEMETEN 2026-12-07: `taakregister()` levert VEERTIEN taken, waarvan precies
   één op bron 'capaciteitskaart'. Wat in dit bestand "nog niet geregistreerd"
   heette, is dus verjaard; de toetsen eronder meten sindsdien de AANSLUITING.

   WAT ER NA DIE AANSLUITING OVERBLEEF is iets anders dan een ontbrekende regel:
   er is geen DIENST die het register draait. Gemeten 2026-12-07 —
   `vibe-intel-planner` draait aantoonbaar elk uur (vijftien opeenvolgende
   vensters in `railway logs`), maar dat is `intelligence/src/cli/planner.ts`
   met negentien eigen taaksoorten en geen capaciteitsvoorraad.

   WAT DEZE TOETSEN NIET DOEN: zij registreren niets en zij zetten niets. Zij
   meten de VORM van de taak en de drie standen van de voorraad.

   EN ZIJ SCHRIJVEN NIET IN DE WERKBOOM: elke voorraadfixture gaat naar een
   eigen map onder `os.tmpdir()`, die na de toets wordt opgeruimd.
   ========================================================================== */
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import * as VOORRAAD from '../voorraad.mjs';
import { taakregister } from '../../../sync/scheduler/taken.mjs';
import { BRONREGISTER } from '../../integratiebeheer.mjs';
import { PER_GEBRUIKSVORM, GEBRUIKSVORM, TOESTEMMING } from '../bron.mjs';
import { BESTANDEN } from '../adapter.mjs';

const mappen = [];
afterEach(() => {
  VOORRAAD._vergeetVoorraad();
  while (mappen.length) {
    const m = mappen.pop();
    try { rmSync(m, { recursive: true, force: true }); } catch { /* al weg */ }
  }
});

/** Een eigen werkmap met een voorraad erin, buiten de werkboom. */
function werkmapMet(voorraad) {
  const map = mkdtempSync(join(tmpdir(), 'vibe-capvoorraad-'));
  mappen.push(map);
  if (voorraad !== null) {
    mkdirSync(join(map, 'capaciteit'), { recursive: true });
    writeFileSync(join(map, 'capaciteit', 'voorraad.json'), JSON.stringify(voorraad));
  }
  VOORRAAD._vergeetVoorraad();
  return map;
}

const taak = () => {
  assert.ok(VOORRAAD.CAPACITEITSTAAK,
    'voorraad.mjs draagt geen CAPACITEITSTAAK: er is geen beschrijving die een scheduler kan '
    + 'registreren, dus de voorraad blijft handwerk');
  return VOORRAAD.CAPACITEITSTAAK;
};
const stand = (...a) => {
  assert.equal(typeof VOORRAAD.voorraadstand, 'function',
    'voorraad.mjs kent geen voorraadstand(): er is niets dat meldt dat de dagelijkse verversing '
    + 'niet is gebeurd');
  return VOORRAAD.voorraadstand(...a);
};

/* ========================================================================== */
describe('de grond die het taakregister noemt, is meetbaar onjuist', () => {
  test('de capaciteitskaart draagt GEEN vaste_status; alleen TenneT doet dat', () => {
    const metVaste = Object.entries(BRONREGISTER)
      .filter(([, b]) => b.vaste_status)
      .map(([k]) => k);
    assert.deepEqual(metVaste, ['tennet'],
      `deze bronnen dragen een vaste status: ${metVaste.join(', ')}`);
    assert.equal(BRONREGISTER.capaciteitskaart.vaste_status, undefined);
    assert.equal(BRONREGISTER.tennet.vaste_status, 'UITGESCHAKELD');
  });

  test('en het register geeft haar de kortste houdbaarheid van allemaal: één dag', () => {
    assert.equal(BRONREGISTER.capaciteitskaart.actualisatie.dagen, 1);
    const korter = Object.entries(BRONREGISTER)
      .filter(([, b]) => Number.isFinite(b.actualisatie?.dagen) && b.actualisatie.dagen < 1)
      .map(([k]) => k);
    assert.deepEqual(korter, [], `deze bronnen hebben een kortere klok: ${korter.join(', ')}`);
  });

  test('ophalen en interne verwerking staan op TOEGESTAAN, dus niets houdt een taak tegen', () => {
    assert.equal(PER_GEBRUIKSVORM[GEBRUIKSVORM.OPVRAGING].uitkomst, TOESTEMMING.TOEGESTAAN);
    assert.equal(PER_GEBRUIKSVORM[GEBRUIKSVORM.INTERNE_VERWERKING].uitkomst, TOESTEMMING.TOEGESTAAN);
  });
});

/* ========================================================================== */
describe('de taak is beschreven in de vorm die het taakregister leest', () => {
  test('zij draagt dezelfde velden als de bestaande taken', () => {
    const bestaand = taakregister();
    const lijst = Array.isArray(bestaand) ? bestaand : Object.values(bestaand);
    assert.ok(lijst.length >= 1, 'het taakregister levert geen enkele taak');
    const t = taak();
    for (const veld of ['sleutel', 'bron', 'tempo', 'ophalen', 'valideren']) {
      assert.ok(t[veld] !== undefined, `de capaciteitstaak draagt geen '${veld}'`);
    }
    /* DE VORM VAN `tempo` IS DIE VAN DE BESTAANDE TAKEN. */
    const voorbeeld = lijst[0];
    assert.deepEqual(Object.keys(t.tempo).sort(), Object.keys(voorbeeld.tempo).sort());
    assert.ok(t.tempo.per_minuut >= 1 && t.tempo.capaciteit >= 1);
  });

  test('haar bronsleutel bestaat werkelijk in het bronregister', () => {
    assert.ok(BRONREGISTER[taak().bron], `'${taak().bron}' staat niet in BRONREGISTER`);
  });

  test('haar sleutel komt PRECIES ÉÉN keer in het taakregister voor', () => {
    /* ══════════ DEZE CONTROLE BEWAAKTE DE STAND VÓÓR REGISTRATIE ════════════
       Hier stond `assert.ok(!sleutels.includes(taak().sleutel))` — de sleutel
       mocht nog NIET bestaan, want twee taken met dezelfde sleutel schrijven
       naar dezelfde versiemap.

       Op 6 december 2026 is de taak geregistreerd, en toen botste haar sleutel
       met zichzelf. De controle werd rood op precies de registratie die zij
       voorbereidde.

       DE ZORG ERACHTER BLIJFT GELDIG en wordt nu gemeten zoals zij bedoeld was:
       precies ÉÉN. Nul betekent dat de taak niet is geregistreerd; twee
       betekent de botsing waar de oude regel voor waarschuwde. */
    const sleutels = Object.values(taakregister()).map((x) => x.sleutel);
    const n = sleutels.filter((s) => s === taak().sleutel).length;
    assert.equal(n, 1,
      `de sleutel '${taak().sleutel}' komt ${n} keer in het taakregister voor. Nul betekent dat de `
      + 'taak niet is aangesloten; twee of meer betekent dat twee taken naar dezelfde versiemap '
      + 'schrijven.');
  });

  test('zij verantwoordt haar externe verzoeken, en dat getal komt uit BESTANDEN', async () => {
    const map = werkmapMet(null);
    /* De ophaalfunctie wordt hier NIET gedraaid — zij zou zeven verzoeken naar
       de bron doen. Wat wel wordt gemeten: dat zij bestaat, dat zij de werkmap
       van de aanroeper aanneemt, en dat het verzoekenaantal overeenkomt met het
       aantal bestanden dat de adapter kent. */
    const maker = taak().ophalen;
    assert.equal(typeof maker, 'function');
    assert.equal(typeof maker({ werkmap: map }), 'function',
      'ophalen() hoort een functie terug te geven die de werkmap al kent');
    assert.equal(Object.keys(BESTANDEN).length, 7,
      'de adapter kent niet zeven bestanden meer; werk het verzoekenaantal van de taak bij');
  });

  test('de validatie weigert een lege ronde, een ontbrekende bronversie en een lege voorraad', () => {
    const v = taak().valideren;
    assert.equal(v(undefined).ok, false);
    assert.equal(v({ waarde: {} }).ok, false);
    assert.equal(v({ waarde: { pad: '/x', gemeten_op: '2026-12-04', bytes: 10 } }).ok, false,
      'zonder bronversie hoort de validatie te weigeren');
    assert.match(v({ waarde: { pad: '/x', gemeten_op: '2026-12-04', bytes: 10 } }).waarom, /bronversie/);
    assert.equal(v({ waarde: { pad: '/x', bronversie: 'a-b', gemeten_op: 'gisteren', bytes: 10 } }).ok, false);
    assert.equal(v({ waarde: { pad: '/x', bronversie: 'a-b', gemeten_op: '2026-12-04', bytes: 0 } }).ok, false,
      'een lege voorraad met een verse datum hoort te worden geweigerd');
    assert.equal(v({ waarde: { pad: '/x', bronversie: 'a-b', gemeten_op: '2026-12-04', bytes: 1 } }).ok, true);
  });
});

/* ========================================================================== */
/* DE TITEL VAN DIT BLOK ZEI "de taak is NOG NIET geregistreerd", terwijl de
   toets eronder sinds 6 december juist de AANSLUITING meet en groen staat. Een
   blokkop die het tegendeel beweert van wat hij uitvoert, is de vorm waarin in
   deze boom een verjaarde vaststelling overleeft. Gemeten 2026-12-07:
   `taakregister()` levert 14 taken en precies één op bron 'capaciteitskaart'. */
describe('de capaciteitstaak is aangesloten, en dat is meetbaar', () => {
  test('de capaciteitstaak IS aangesloten, en zij draagt wat een taak uitvoerbaar maakt', () => {
    /* ══════════ HET VANGNET IS AFGEGAAN EN HEEFT ZIJN WERK GEDAAN ═══════════
       Hier stond de vangnetregel: *"het taakregister draagt geen
       capaciteitstaak"*, met de instructie erbij — *"zodra de ene regel in
       scripts/sync/scheduler/taken.mjs erbij komt, valt zij om; haal deze toets
       weg en vervang hem door een toets die meet dat de taak draait."*

       Op 6 december 2026 is die regel erbij gekomen en viel het vangnet om,
       precies zoals het had aangekondigd. Dit is de vervanging die het vroeg:
       niet de AFWEZIGHEID meten maar de AANSLUITING.

       EN DE VORM VAN DE TAAK HOORT ERBIJ, want een aangesloten taak die niet
       kan ophalen of valideren is erger dan geen taak: zij draait elke cyclus
       mee en levert niets. */
    const cap = Object.values(taakregister()).filter((t) => t.bron === 'capaciteitskaart');
    assert.equal(cap.length, 1,
      `${cap.length} taak/taken op bron 'capaciteitskaart'; verwacht precies één`);
    const t = cap[0];
    for (const veld of ['sleutel', 'bron', 'tempo', 'ophaalwijze', 'ophalen', 'valideren']) {
      assert.ok(t[veld] !== undefined && t[veld] !== null,
        `de capaciteitstaak mist het veld '${veld}'; dan is zij niet uitvoerbaar`);
    }
    assert.equal(typeof t.ophalen, 'function');
    assert.equal(typeof t.valideren, 'function');
  });

  test('elke taak is heel en noemt een eigen sleutel — een stille wijziging valt op', () => {
    /* ======================================================================
       DEZE REGEL WAS `assert.equal(lijst.length, 6)`, EN DAT WAS EEN ANKER.

       De ironie staat één toets hierboven: die verklaart zichzelf uitdrukkelijk
       als vangnet en GEEN anker, met de zin *"Zonder die omslag zou zij de
       reparatie tegenhouden"* — en de toets er direct onder pinde een aantal.

       Op 5 december 2026 sloten drie databronnen aan op de scheduler (§35 regel
       11, van 5 naar 7 van de 25 bronnen) en groeide het register van 6 naar 9
       taken. Deze assertie werd daardoor rood op precies de uitbreiding die
       §35 vraagt. Achtste keer deze week dat een vastgepind aantal een
       reparatie tegenhield.

       WAT "EEN STILLE WIJZIGING VALT OP" WERKELIJK VRAAGT is niet een getal
       maar een invariant op elke taak. Een taak die erbij komt en niet heel is,
       valt hier om; een taak die erbij komt en wel heel is, hoort niemand tegen
       te houden. Het AANTAL wordt afgedrukt in plaats van geëist, zodat een
       lezer de groei ziet zonder dat de toets haar verbiedt.

       Deze toets gaat over het taakregister als geheel en niet over de
       capaciteitstaak; die staat hierboven. Hij hoort hier omdat dit bestand de
       enige plek is die het register van buiten de schedulermap leest, en
       daarmee de plek waar een vervuild register het eerst opvalt.
       ==================================================================== */
    const register = taakregister();
    const lijst = Object.values(register);
    assert.ok(lijst.length >= 1, 'het taakregister is leeg; dan meet dit bestand niets');

    /* ══════════ `dataset` IS NIET ONVOORWAARDELIJK, EN DAT HAD IK FOUT ══════
       Deze lus eiste zes velden voor ELKE taak, waaronder `dataset`. Op
       6 december 2026 werd de capaciteitstaak aangesloten en viel zij daarop
       om — en de code legt uit waarom dat veld daar juist NIET hoort:

         "GEEN `dataset` EN GEEN `entiteiten`. Er is geen gecommit bestand dat
          deze taak bijwerkt — de voorraad staat in een genegeerde werkmap —
          en `entiteitenUit()` zou op een envelop zonder entiteiten gooien."

       Dat is een gemeten keuze met een grond, geen vergeten veld. Mijn eis was
       te breed: `dataset` hoort bij een taak die een GECOMMIT bestand bijwerkt,
       en een taak die naar een genegeerde werkmap schrijft heeft er geen.

       De vijf andere velden blijven onvoorwaardelijk — zonder `ophalen` of
       `valideren` is een taak in geen geval uitvoerbaar. */
    for (const [sleutel, t] of Object.entries(register)) {
      assert.equal(t.sleutel, sleutel,
        `taak '${sleutel}' draagt sleutel '${t.sleutel}'; dan verwijst het register naar zichzelf `
        + 'met twee namen');
      for (const veld of ['bron', 'tempo', 'ophalen', 'ophaalwijze', 'valideren']) {
        assert.ok(t[veld] !== undefined && t[veld] !== null,
          `taak '${sleutel}' mist het veld '${veld}'; dan is zij niet uitvoerbaar`);
      }
      /* Draagt zij een dataset, dan moet die een niet-lege naam zijn; draagt
         zij er geen, dan hoort zij ook geen entiteiten te hebben — dat is de
         koppeling die de toelichting in taken.mjs beschrijft. */
      if (t.dataset !== undefined && t.dataset !== null) {
        assert.ok(String(t.dataset).length > 0, `taak '${sleutel}' draagt een lege dataset`);
      } else {
        assert.equal(t.entiteiten, undefined,
          `taak '${sleutel}' draagt entiteiten zonder dataset; entiteitenUit() gooit dan op een `
          + 'envelop zonder entiteiten');
      }
      assert.equal(typeof t.ophalen, 'function', `taak '${sleutel}' kan niet ophalen`);
      assert.equal(typeof t.valideren, 'function',
        `taak '${sleutel}' kan haar uitkomst niet valideren; dan landt ongekeurde data in de `
        + 'voorraad');
    }

    /* Geen dubbele sleutel, en geen twee taken op dezelfde bron ÉN dataset:
       dat zou dezelfde bron twee keer per cyclus bevragen. */
    const paren = lijst.map((t) => `${t.bron}::${t.dataset}`);
    assert.equal(new Set(paren).size, paren.length,
      `twee taken delen bron en dataset: ${paren.filter((p, i) => paren.indexOf(p) !== i).join(', ')}`);

    console.log(`  ${lijst.length} taken over ${new Set(lijst.map((t) => t.bron)).size} bronnen`);
  });
});

/* ========================================================================== */
describe('voorraadstand onderscheidt drie standen, en ONTBREEKT is er één', () => {
  test('geen voorraad: ONTBREEKT, met de opdracht erbij', () => {
    const s = stand({ werkmap: werkmapMet(null) });
    assert.equal(s.stand, VOORRAAD.VOORRAADSTAND.ONTBREEKT);
    assert.equal(s.ouderdom_dagen, null);
    assert.match(s.waarom, /GEEN uitspraak/);
    assert.match(s.opdracht, /capaciteit-vernieuwen/);
  });

  test('een voorraad zonder leesbare meetdatum is ONTBREEKT en niet VERS', () => {
    /* EEN AFWEZIGE WAARDE DIE ALS WAARDE LEEST is hier het gevaar: zou een
       onleesbare datum als 0 dagen oud lezen, dan was een stuk voorraad
       eeuwig vers. */
    const s = stand({ werkmap: werkmapMet({ bestanden: {}, gemeten_op: 'gisteren' }) });
    assert.equal(s.stand, VOORRAAD.VOORRAADSTAND.ONTBREEKT);
  });

  test('een voorraad van vandaag: VERS, zonder opdracht', () => {
    const vandaag = new Date().toISOString().slice(0, 10);
    const s = stand({ werkmap: werkmapMet({ bestanden: {}, gemeten_op: vandaag, bronversie: 'x' }) });
    assert.equal(s.stand, VOORRAAD.VOORRAADSTAND.VERS);
    assert.equal(s.ouderdom_dagen, 0);
    assert.equal(s.opdracht, null);
  });

  test('een voorraad van vier dagen oud: VEROUDERD tegen de klok van één dag', () => {
    const s = stand({
      werkmap: werkmapMet({ bestanden: {}, gemeten_op: '2026-11-30', bronversie: 'x' }),
      nu: Date.parse('2026-12-04T12:00:00Z'),
    });
    assert.equal(s.stand, VOORRAAD.VOORRAADSTAND.VEROUDERD);
    assert.equal(s.ouderdom_dagen, 4);
    assert.equal(s.max_dagen, 1);
    assert.match(s.waarom, /houdbaarheid/);
  });

  test('precies één dag oud is nog VERS — de grens zelf is niet verouderd', () => {
    const s = stand({
      werkmap: werkmapMet({ bestanden: {}, gemeten_op: '2026-12-03', bronversie: 'x' }),
      nu: Date.parse('2026-12-04T12:00:00Z'),
    });
    assert.equal(s.ouderdom_dagen, 1);
    assert.equal(s.stand, VOORRAAD.VOORRAADSTAND.VERS);
  });

  test('de klok van de stand IS die van het bronregister en geen tweede getal', () => {
    assert.equal(VOORRAAD.ACTUALISATIE_DAGEN, BRONREGISTER.capaciteitskaart.actualisatie.dagen);
  });
});
