/* ============================================================================
   TOETS — HET OORDEEL VAN DE DASHBOARDREIS (§64, ACC-04)
   ----------------------------------------------------------------------------
   `keurDashboardhelft()` is de regel waarop de dashboardreis groen of rood
   wordt. Zij staat apart van de opstelling zodat zij hier te meten is zonder
   een server en zonder een browser: een toets die daarvoor Chrome moet starten,
   meet de machine mee en valt om onder last.

   WAT HIER HET DUURSTE GEVAL IS, en daarom met twee toetsen staat: een helft
   die een stap NIET HEEFT KUNNEN DOEN mag niet als geslaagd lezen. Daarom is
   elk veld drietallig — true, false, null — waar `null` NIET GEMETEN betekent,
   en daarom is `null` hier net zo rood als `false`.

   DE TWEEDE: een scherm dat nooit opengaat, weigert ook een verkeerde sleutel.
   Zonder de eis dat de JUISTE sleutel het scherm wél opent, is de weigering
   geen meting maar een bijproduct van een kapotte pagina.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { keurDashboardhelft, PANELEN, FOUTZIN } from '../dashboardreis.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** Een helft waarin alles goed ging; elke toets verzet er één veld in. */
const GOED = Object.freeze({
  profiel: 'proef',
  poortDicht: true,
  verkeerdeSleutelGeweigerd: true,
  weigeringstekst: 'geen geldige beheersleutel',
  schermOpen: true,
  tellingVoor: 0,
  tellingNa: 1,
  rapport: { rapport_id: 'x', status: 'GEREED' },
  gevuld: ['kpi', 'wachtrij'],
  leeg: [],
  foutpanelen: [],
  dossierGeopend: true,
  verzetGelukt: true,
  verzetmelding: 'gelukt: /niveaus/x/verzet',
  weigeringMetVoorwaarde: true,
  weigeringNiveau: 'er is nog geen enkel gegeven aangeleverd',
  gegevenVastgelegd: true,
  gegevenmelding: 'gelukt: /niveaus/x/gegeven (jaarverbruik_kwh)',
  tweedeVerzetGelukt: true,
  gesprekNa: 'GEGEVENS_ONTVANGEN',
  fout: null,
});

describe('een volledige helft is goed', () => {
  test('alles goed geeft ok zonder bevindingen', () => {
    const k = keurDashboardhelft(GOED);
    assert.equal(k.ok, true, k.bevindingen.join(' | '));
    assert.deepEqual(k.bevindingen, []);
  });
});

/* ============================================================================
   EEN PANEEL DAT ZIJN EIGEN FOUT TOONT, IS GEEN GEVULD PANEEL
   ----------------------------------------------------------------------------
   DIT DICHT EEN VALSE GROENE IN DIT HARNAS ZELF. `paneel()` in beheer/beheer.js
   vangt per vak zijn eigen fout en zet de reden IN het vak. Dat is goed gedrag
   — een struikelende route mag de andere vijftien panelen niet meenemen — maar
   daarmee is `textContent` niet leeg, en stap 7 telde zo'n paneel als GEVULD.
   Een dashboard waarvan vier routes omvielen, meldde "16 van 16 panelen met
   inhoud".
   ========================================================================== */
describe('een paneel met zijn eigen foutmelding telt niet als inhoud', () => {
  test('de foutzin staat LETTERLIJK zo in beheer/beheer.js', () => {
    /* GEEN TWEE LOSSE ZINNEN. Zou iemand de melding in het scherm
       herformuleren, dan vindt de reis niets meer en wordt deze bak stil leeg
       — precies de vorm die hier wordt gedicht. Deze toets valt dan om. */
    const scherm = readFileSync(join(WORTEL, 'beheer', 'beheer.js'), 'utf8');
    assert.ok(scherm.includes(FOUTZIN),
      `beheer/beheer.js draagt de zin '${FOUTZIN}' niet meer; dan herkent de reis een fout paneel niet`);
  });

  test('een fout paneel levert een bevinding, ook met gevulde panelen ernaast', () => {
    const k = keurDashboardhelft({
      ...GOED,
      foutpanelen: ['beveiliging: dit paneel is niet op te halen: de server antwoordde met 500'],
    });
    assert.equal(k.ok, false);
    assert.ok(k.bevindingen.some((b) => /eigen foutmelding/.test(b)), k.bevindingen.join(' | '));
    assert.ok(k.bevindingen.some((b) => /beveiliging/.test(b)), 'de bevinding noemt het paneel niet');
  });

  test('geen fout panelen is geen bevinding, en `null` evenmin', () => {
    assert.equal(keurDashboardhelft({ ...GOED, foutpanelen: [] }).ok, true);
    /* `null` is NIET GEMETEN — een oudere uitvoer zonder dit veld hoort geen
       bevinding op te leveren, want zij heeft er geen uitspraak over gedaan. */
    assert.equal(keurDashboardhelft({ ...GOED, foutpanelen: null }).ok, true);
  });
});

describe('elke stap kan de helft laten falen', () => {
  test('een scherm dat openstaat zonder sleutel is niet goed', () => {
    const k = keurDashboardhelft({ ...GOED, poortDicht: false });
    assert.equal(k.ok, false);
    assert.ok(k.bevindingen.some((b) => /zonder sleutel/.test(b)), k.bevindingen.join(' | '));
  });

  test('een VERKEERDE sleutel die opent, is niet goed', () => {
    const k = keurDashboardhelft({ ...GOED, verkeerdeSleutelGeweigerd: false });
    assert.equal(k.ok, false);
    assert.ok(k.bevindingen.some((b) => /VERKEERDE sleutel/.test(b)), k.bevindingen.join(' | '));
  });

  test('de juiste sleutel MOET het scherm openen, anders meet de weigering niets', () => {
    const k = keurDashboardhelft({ ...GOED, schermOpen: false });
    assert.equal(k.ok, false);
    assert.ok(k.bevindingen.some((b) => /meet de weigering hierboven niets/.test(b)),
      k.bevindingen.join(' | '));
  });

  test('een telling die niet meebeweegt, betekent dat het scherm de lege staat toont', () => {
    const k = keurDashboardhelft({ ...GOED, tellingVoor: 1, tellingNa: 1 });
    assert.equal(k.ok, false);
    assert.ok(k.bevindingen.some((b) => /lege staat/.test(b)), k.bevindingen.join(' | '));
  });

  test('een telling die DAALT is ook niet goed', () => {
    const k = keurDashboardhelft({ ...GOED, tellingVoor: 2, tellingNa: 1 });
    assert.equal(k.ok, false);
  });

  test('nul gevulde panelen is niet goed', () => {
    const k = keurDashboardhelft({ ...GOED, gevuld: [] });
    assert.equal(k.ok, false);
    assert.ok(k.bevindingen.some((b) => /geen enkel paneel/.test(b)), k.bevindingen.join(' | '));
  });

  test('een omgevallen helft meldt haar fout en niets anders', () => {
    const k = keurDashboardhelft({ ...GOED, fout: 'Chrome opende geen debugpoort' });
    assert.equal(k.ok, false);
    assert.equal(k.bevindingen.length, 1);
    assert.match(k.bevindingen[0], /Chrome opende geen debugpoort/);
  });
});

describe('de niveauovergang vanaf het scherm', () => {
  test('een dossier van een ANDERE rapportage is niet goed', () => {
    const k = keurDashboardhelft({ ...GOED, dossierGeopend: false });
    assert.equal(k.ok, false);
    assert.ok(k.bevindingen.some((b) => /niet dat van deze rapportage/.test(b)),
      k.bevindingen.join(' | '));
  });

  test('een overgang die niet lukt terwijl zij MAG, is niet goed', () => {
    const k = keurDashboardhelft({ ...GOED, verzetGelukt: false });
    assert.equal(k.ok, false);
  });

  test('een overgang die zonder gegeven TOCH doorgaat, is niet goed', () => {
    const k = keurDashboardhelft({ ...GOED, weigeringMetVoorwaarde: false });
    assert.equal(k.ok, false);
    assert.ok(k.bevindingen.some((b) => /NIET geweigerd/.test(b)), k.bevindingen.join(' | '));
  });

  test('een weigering ZONDER de voorwaarde erin is net zo rood', () => {
    /* Dezelfde vorm als hierboven: de reis zet `weigeringMetVoorwaarde` op
       false zowel bij een doorgelaten overgang als bij een weigering die de
       voorwaarde niet noemt. Beide zijn een bevinding, en de melding staat
       erbij zodat zichtbaar is welke van de twee het was. */
    const k = keurDashboardhelft({
      ...GOED, weigeringMetVoorwaarde: false, weigeringNiveau: 'de server antwoordde met 409',
    });
    assert.equal(k.ok, false);
    assert.ok(k.bevindingen.some((b) => /409/.test(b)), k.bevindingen.join(' | '));
  });

  test('een gegeven dat niet vast te leggen is, is niet goed', () => {
    const k = keurDashboardhelft({ ...GOED, gegevenVastgelegd: false });
    assert.equal(k.ok, false);
  });

  test('zonder de tegenproef meet de weigering niets', () => {
    const k = keurDashboardhelft({ ...GOED, tweedeVerzetGelukt: false });
    assert.equal(k.ok, false);
    assert.ok(k.bevindingen.some((b) => /meet de weigering/.test(b)), k.bevindingen.join(' | '));
  });

  test('een stand die het scherm toont maar niet de verwachte is, is een bevinding', () => {
    const k = keurDashboardhelft({ ...GOED, gesprekNa: 'RAPPORTAGE_VERSTREKT' });
    assert.equal(k.ok, false);
    assert.ok(k.bevindingen.some((b) => /RAPPORTAGE_VERSTREKT/.test(b)), k.bevindingen.join(' | '));
  });
});

describe('NIET GEMETEN is net zo rood als fout', () => {
  for (const veld of ['poortDicht', 'verkeerdeSleutelGeweigerd', 'schermOpen',
    'dossierGeopend', 'verzetGelukt', 'weigeringMetVoorwaarde',
    'gegevenVastgelegd', 'tweedeVerzetGelukt']) {
    test(`${veld} op null geeft 'niet gemeten' en geen stille PASS`, () => {
      const k = keurDashboardhelft({ ...GOED, [veld]: null });
      assert.equal(k.ok, false);
      assert.ok(k.bevindingen.some((b) => /niet gemeten/.test(b)), k.bevindingen.join(' | '));
    });
  }

  test('een telling die maar aan één zijde is gemeten, is geen meting', () => {
    for (const half of [{ tellingVoor: null }, { tellingNa: null }]) {
      const k = keurDashboardhelft({ ...GOED, ...half });
      assert.equal(k.ok, false);
      assert.ok(k.bevindingen.some((b) => /niet aan beide zijden gemeten/.test(b)));
    }
  });

  test('gevuld dat helemaal niet is gemeten, leest niet als leeg maar is wel rood', () => {
    const k = keurDashboardhelft({ ...GOED, gevuld: null });
    assert.equal(k.ok, false);
  });
});

describe('de panelenlijst is een eigen lijst', () => {
  test('zij is bevroren en niet leeg', () => {
    assert.ok(Object.isFrozen(PANELEN));
    assert.ok(PANELEN.length > 0);
  });

  test('zij draagt geen dubbele id en geen lege id', () => {
    /* Geen AANTAL: een paneel erbij hoort te mogen. Wat niet mag is een
       dubbele of lege id — dan telt de reis één paneel twee keer. */
    assert.equal(new Set(PANELEN).size, PANELEN.length);
    for (const id of PANELEN) assert.ok(id && id.trim() === id && !/\s/.test(id), `'${id}'`);
  });
});
