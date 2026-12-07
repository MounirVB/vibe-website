/* ============================================================================
   TOETS — DE GEWONNEN OPDRACHT IS EEN EIGEN UITKOMST, MET OPDRACHTWAARDE
   ----------------------------------------------------------------------------
   GEMETEN GAT (G-231c2ac1). §54 eindigt de commerciële keten bij GEWONNEN
   OPDRACHTEN. `GESPREK` in api/rapport/niveaus.js kende RAPPORTAGE_VERSTREKT
   t/m AFGEROND en AFGEWEZEN, maar geen gewonnen/verloren uitkomst met een
   opdrachtwaarde. `keten.mjs` noemde AFGEROND zelf "de dichtstbijzijnde stand
   bij gewonnen opdracht" en `samenvoeging.mjs` telde het als
   `afgeronde_gesprekken`. Eerlijk benoemd, maar het gevraagde feit ontbrak:
   een afgerond gesprek kan ook een gesprek zijn dat netjes is dichtgezet
   zonder dat er iets is verkocht.

   WAT DEZE TOETS VASTLEGT, en waarom elk punt:

   1. GEWONNEN EN VERLOREN BESTAAN ALS EIGEN STAND, naast AFGEROND. AFGEROND is
      NIET weggehaald — §5 verbiedt het verwijderen van bestaande
      functionaliteit, en bestaande dossiers staan erop.

   2. GEWONNEN VRAAGT EEN OPDRACHTWAARDE. Zonder bedrag is 'gewonnen' een
      vinkje en geen meting; §54 vraagt juist de waarde aan het eind van de
      trechter.

   3. NUL EURO IS GEEN AFWEZIGE WAARDE EN GEEN GELDIGE OPDRACHT. De dertien
      valkuilen noemen dit letterlijk (`aantal: 0` → `|| 1`): een nul die als
      'niet opgegeven' leest, levert een gewonnen opdracht zonder bedrag. Hij
      wordt daarom met een EIGEN reden geweigerd.

   4. DE UITKOMST GAAT NIET BUITEN DE OVERGANGSTABEL OM. Hij wordt vastgelegd
      met `legUitkomstVast()` en de overgang eist hem — net zoals de offerte
      twee reviews eist. Een route die de stand rechtstreeks zet, bestaat niet.

   5. DE KETENMETING TELT DE GEWONNEN OPDRACHT APART van AFGEROND, en telt de
      waarde op.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  GESPREK, OVERGANGEN, nieuwDossier, mag, verzet, leverAan,
  legReviewVast, legUitkomstVast, dossierstand,
} from '../rapport/niveaus.js';

const KERN = [
  ['aansluiting', '3x80A'],
  ['transportvermogen_kw', 250],
  ['jaarverbruik_kwh', 480000],
  ['energiefacturen', { naam: 'jaarnota.pdf', bytes: 220000 }],
  ['kwartierdata', { naam: 'kwartier.csv', bytes: 1800000, regels: 35040 }],
];
const KWAL = { heeft_zonnepanelen: false };

function metKern(dossier) {
  let d = dossier;
  for (const [k, v] of KERN) {
    const r = leverAan(d, k, v, { door: 'de aanvrager' });
    assert.ok(r.ok, `${k} werd geweigerd: ${r.waarom}`);
    d = r.dossier;
  }
  return d;
}

/** Een dossier dat tot OFFERTE_IN_VOORBEREIDING is gekomen langs de echte weg. */
function totOfferte(rapport_id) {
  let d = metKern(nieuwDossier({ rapport_id }));
  d = verzet(d, GESPREK.UITGENODIGD_VOOR_GEGEVENS, { door: 'A. Verkoper' }).dossier;
  d = verzet(d, GESPREK.GEGEVENS_ONTVANGEN, { door: 'A. Verkoper', kwalificatie: KWAL }).dossier;
  d = verzet(d, GESPREK.ANALYSE_GEREED, { door: 'A. Verkoper', kwalificatie: KWAL }).dossier;
  d = { ...d, businesscase: { gemaakt: true } };
  d = verzet(d, GESPREK.BUSINESSCASE_GEREED, { door: 'A. Verkoper', kwalificatie: KWAL }).dossier;
  d = legReviewVast(d, 'technisch', { door: 'B. Techniek', akkoord: true }).dossier;
  d = legReviewVast(d, 'financieel', { door: 'C. Financieel', akkoord: true }).dossier;
  d = verzet(d, GESPREK.OFFERTE_IN_VOORBEREIDING, { door: 'A. Verkoper', kwalificatie: KWAL }).dossier;
  assert.equal(d.gesprek, GESPREK.OFFERTE_IN_VOORBEREIDING);
  return d;
}

describe('de gewonnen opdracht bestaat als eigen uitkomst', () => {
  test('GEWONNEN en VERLOREN staan in GESPREK, en AFGEROND staat er nog', () => {
    assert.ok(Object.hasOwn(GESPREK, 'GEWONNEN'),
      'zonder een eigen stand GEWONNEN moet AFGEROND die rol spelen, en dat meet iets anders');
    assert.ok(Object.hasOwn(GESPREK, 'VERLOREN'),
      'een gewonnen opdracht zonder tegenhanger maakt de trechter onmeetbaar: '
      + 'alles wat niet is gewonnen valt dan samen met alles wat is afgewezen');
    assert.equal(GESPREK.AFGEROND, 'AFGEROND',
      '§5 verbiedt het weghalen van bestaande functionaliteit; bestaande dossiers staan op AFGEROND');
  });

  test('beide uitkomsten zijn vanuit de offertevoorbereiding bereikbaar en zijn eindstanden', () => {
    const uit = (OVERGANGEN[GESPREK.OFFERTE_IN_VOORBEREIDING] || []).map((t) => t.naar);
    assert.ok(uit.includes(GESPREK.GEWONNEN), 'GEWONNEN is niet bereikbaar vanuit de offertevoorbereiding');
    assert.ok(uit.includes(GESPREK.VERLOREN), 'VERLOREN is niet bereikbaar vanuit de offertevoorbereiding');
    assert.deepEqual(OVERGANGEN[GESPREK.GEWONNEN], [], 'een gewonnen opdracht gaat nergens meer naartoe');
    assert.deepEqual(OVERGANGEN[GESPREK.VERLOREN], [], 'een verloren opdracht gaat nergens meer naartoe');
  });
});

describe('GEWONNEN vraagt een opdrachtwaarde', () => {
  test('zonder vastgelegde uitkomst weigert de overgang, met de reden', () => {
    const d = totOfferte('g1');
    const p = mag(d, GESPREK.GEWONNEN, { kwalificatie: KWAL });
    assert.equal(p.ok, false, 'gewonnen zonder opdrachtwaarde is een vinkje en geen meting');
    assert.match(p.waarom, /opdrachtwaarde/,
      'de weigering hoort te zeggen WAT er ontbreekt, niet alleen dat het niet kan');
  });

  test('met een vastgelegde opdrachtwaarde mag de overgang wel', () => {
    let d = totOfferte('g2');
    const u = legUitkomstVast(d, 'GEWONNEN', {
      door: 'A. Verkoper', opdrachtwaarde_excl: 184500, valuta: 'EUR',
    });
    assert.ok(u.ok, u.waarom);
    d = u.dossier;
    assert.equal(mag(d, GESPREK.GEWONNEN, { kwalificatie: KWAL }).ok, true);

    const na = verzet(d, GESPREK.GEWONNEN, { door: 'A. Verkoper', kwalificatie: KWAL });
    assert.ok(na.ok, na.waarom);
    assert.equal(na.dossier.gesprek, GESPREK.GEWONNEN);
    assert.equal(na.dossier.uitkomst.opdrachtwaarde_excl, 184500);
    assert.ok(na.dossier.historie.some((h) => h.naar === GESPREK.GEWONNEN),
      'de historie gaat nooit weg — ook niet bij de laatste stap');
  });

  test('nul euro is geen afwezige waarde en wordt met een EIGEN reden geweigerd', () => {
    /* DE VALKUIL. `opdrachtwaarde_excl: 0` dat als 'niet opgegeven' leest,
       levert een gewonnen opdracht zonder bedrag — en een nul in een
       omzetkolom leest als een meting. */
    const d = totOfferte('g3');
    const u = legUitkomstVast(d, 'GEWONNEN', { door: 'A. Verkoper', opdrachtwaarde_excl: 0 });
    assert.equal(u.ok, false);
    assert.match(u.waarom, /nul/, 'nul hoort zijn eigen reden te krijgen en niet die van een ontbrekend veld');

    const leeg = legUitkomstVast(d, 'GEWONNEN', { door: 'A. Verkoper' });
    assert.equal(leeg.ok, false);
    assert.equal(/nul/.test(leeg.waarom), false, 'een ontbrekend veld is niet hetzelfde als een nul');
  });

  test('een uitkomst zonder naam bestaat niet', () => {
    const d = totOfferte('g4');
    const u = legUitkomstVast(d, 'GEWONNEN', { opdrachtwaarde_excl: 1000 });
    assert.equal(u.ok, false);
    assert.match(u.waarom, /naam/);
  });

  test('VERLOREN vraagt een reden en geen bedrag', () => {
    let d = totOfferte('g5');
    assert.equal(mag(d, GESPREK.VERLOREN, { kwalificatie: KWAL }).ok, false,
      'verloren zonder reden maakt de trechter onverklaarbaar');

    const u = legUitkomstVast(d, 'VERLOREN', { door: 'A. Verkoper', reden: 'de klant koos een andere aanbieder' });
    assert.ok(u.ok, u.waarom);
    d = u.dossier;
    assert.equal(d.uitkomst.opdrachtwaarde_excl, null,
      'een verloren opdracht heeft geen opdrachtwaarde; nul zou als omzet lezen');
    assert.equal(mag(d, GESPREK.VERLOREN, { kwalificatie: KWAL }).ok, true);
  });

  test('de uitkomst mag niet van soort wisselen zonder dat het in de historie staat', () => {
    let d = totOfferte('g6');
    d = legUitkomstVast(d, 'VERLOREN', { door: 'A. Verkoper', reden: 'te duur' }).dossier;
    const om = legUitkomstVast(d, 'GEWONNEN', { door: 'A. Verkoper', opdrachtwaarde_excl: 9000 });
    assert.ok(om.ok, om.waarom);
    assert.equal(om.dossier.uitkomsten.length, 2,
      'elke vastgelegde uitkomst komt NAAST de vorige, net als een gegevensversie');
    assert.equal(om.dossier.uitkomst.soort, 'GEWONNEN');
  });

  test('een vastgelegde GEWONNEN-uitkomst opent de VERLOREN-overgang niet', () => {
    const d = totOfferte('g7');
    const g = legUitkomstVast(d, 'GEWONNEN', { door: 'A. Verkoper', opdrachtwaarde_excl: 5000 }).dossier;
    assert.equal(mag(g, GESPREK.VERLOREN, { kwalificatie: KWAL }).ok, false,
      'de vastgelegde uitkomst hoort te bepalen WELKE eindstand mag');
  });
});

describe('de dossierstand draagt de uitkomst', () => {
  test('de stand noemt de uitkomst en de opdrachtwaarde', () => {
    let d = totOfferte('g8');
    d = legUitkomstVast(d, 'GEWONNEN', { door: 'A. Verkoper', opdrachtwaarde_excl: 184500 }).dossier;
    d = verzet(d, GESPREK.GEWONNEN, { door: 'A. Verkoper', kwalificatie: KWAL }).dossier;
    const s = dossierstand(d, { kwalificatie: KWAL });
    assert.equal(s.gesprek, GESPREK.GEWONNEN);
    assert.equal(s.uitkomst.soort, 'GEWONNEN');
    assert.equal(s.uitkomst.opdrachtwaarde_excl, 184500);
  });
});
