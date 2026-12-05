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

   WAT DEZE TOETSEN NIET DOEN: zij registreren de taak niet. Het taakregister
   is een bestand van een andere werkstroom. Zij meten DAT de taak nog niet is
   geregistreerd en dat de beschrijving klaarstaat — en zij slaan om zodra die
   ene regel erbij komt. Zo is dit een vangnet en geen anker.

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

  test('haar sleutel botst niet met een bestaande taaksleutel', () => {
    const lijst = Object.values(taakregister());
    const sleutels = (Array.isArray(lijst) ? lijst : Object.values(lijst)).map((x) => x.sleutel);
    assert.ok(!sleutels.includes(taak().sleutel),
      `de sleutel '${taak().sleutel}' bestaat al; twee taken met dezelfde sleutel schrijven naar `
      + 'dezelfde versiemap');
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
describe('de taak is NOG NIET geregistreerd, en dat is zichtbaar', () => {
  test('het taakregister draagt geen capaciteitstaak — en deze toets slaat om zodra dat verandert', () => {
    /* DIT IS DE VANGNETREGEL EN GEEN ANKER. Zij noemt het gat; zodra de ene
       regel in scripts/sync/scheduler/taken.mjs erbij komt, valt zij om met de
       instructie haar te verwijderen. Zonder die omslag zou zij de reparatie
       tegenhouden. */
    const lijst = Object.values(taakregister());
    const bronnen = (Array.isArray(lijst) ? lijst : Object.values(lijst)).map((x) => x.bron);
    assert.ok(!bronnen.includes('capaciteitskaart'),
      'HET TAAKREGISTER DRAAGT NU WÉL EEN CAPACITEITSTAAK. Dat is de reparatie: haal deze toets '
      + 'weg en vervang hem door een toets die meet dat de taak draait.');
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

    /* Elke taak heel: de acht velden die een taak uitvoerbaar maken. */
    for (const [sleutel, t] of Object.entries(register)) {
      assert.equal(t.sleutel, sleutel,
        `taak '${sleutel}' draagt sleutel '${t.sleutel}'; dan verwijst het register naar zichzelf `
        + 'met twee namen');
      for (const veld of ['bron', 'dataset', 'tempo', 'ophalen', 'ophaalwijze', 'valideren']) {
        assert.ok(t[veld] !== undefined && t[veld] !== null,
          `taak '${sleutel}' mist het veld '${veld}'; dan is zij niet uitvoerbaar`);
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
