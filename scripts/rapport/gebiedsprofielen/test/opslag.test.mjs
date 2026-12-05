/* ============================================================================
   TOETSEN · DE OPSLAG
   ----------------------------------------------------------------------------
   Deze toetsen schrijven in een eigen tijdelijke map en RAKEN `data/` NIET.
   Elke toets maakt zijn eigen map en ruimt niets op met rm: de map staat onder
   de tijdelijke map van het besturingssysteem en wordt daar opgeruimd.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { padVan, bewaar, lees, bouwIndex, bewaarIndex, WORTEL, INDEXBESTAND } from '../opslag.mjs';
import { maakGebiedsprofiel } from '../profiel.mjs';
import { maakGebied } from '../../gebieden/entiteiten.mjs';

const ARNHEM = maakGebied({ soort: 'gemeente', identificatie: 'GM0202', naam: 'Arnhem', jaargang: 2026 }).gebied;

function nieuweWortel() {
  return mkdtempSync(join(tmpdir(), 'vibe-gebiedsprofielen-'));
}

function profiel(panden = 93276) {
  return maakGebiedsprofiel({
    gebied: ARNHEM,
    metingen: { panden_totaal: { waarde: panden, route: 'bag_wfs_telling', methode: 'hits' } },
    peildatum: '2026-11-30',
  }).profiel;
}

test('het standaardpad is een literaal, zodat de codelezer hem ziet', () => {
  assert.equal(WORTEL, 'data/gebiedsprofielen');
});

test('het pad draagt de soort, de identificatie en de jaargang', () => {
  const p = padVan(ARNHEM, { wortel: 'x' });
  assert.equal(p.pad, join('x', 'gemeente', 'GM0202@2026.json'));
  const zonderJaar = padVan(maakGebied({ soort: 'provincie', identificatie: 'PV25', naam: 'Gelderland' }).gebied, { wortel: 'x' });
  assert.equal(zonderJaar.pad, join('x', 'provincie', 'PV25.json'));
});

test('een identificatie die een pad zou kunnen breken, wordt geweigerd', () => {
  for (const id of ['../../etc/passwd', 'GM0202/x', '', 'a'.repeat(40)]) {
    const uit = padVan({ soort: 'gemeente', identificatie: id }, { wortel: 'x' });
    assert.equal(uit.ok, false, `'${id}' hoort te worden geweigerd`);
  }
});

test('een onbekende gebiedssoort krijgt geen pad', () => {
  /* BIJGEWERKT OP 5 DECEMBER 2026. `postcodegebied` was hier het voorbeeld van
     een onbekende soort; sinds FC §14's tien soorten in SOORTEN staan, IS die
     soort bekend en krijgt hij een pad. Dat is precies de uitbreiding die deze
     ronde heeft gebouwd, dus mag deze toets hem niet tegenhouden.

     DE TOETS MEET DE REGEL EN NIET HET VOORBEELD: een soort die niet in
     SOORTEN staat, krijgt geen pad. En er staat een TWEEDE meting onder, want
     anders zou niemand zien dat het voorbeeld van richting is veranderd. */
  assert.equal(padVan({ soort: 'res_regio', identificatie: 'RES01' }).ok, false);
  assert.equal(padVan({ soort: null, identificatie: '6821' }).ok, false);

  const pc = padVan({ soort: 'postcodegebied', identificatie: '6821' }, { wortel: 'x' });
  assert.equal(pc.ok, true, 'een postcodegebied is sinds §14 een bekende soort');
  assert.match(pc.pad, /postcodegebied/);
});

test('bewaren en teruglezen levert hetzelfde profiel', () => {
  const wortel = nieuweWortel();
  const uit = bewaar(profiel(), { wortel, nu: '2026-11-30T12:00:00.000Z' });
  assert.equal(uit.ok, true);
  assert.equal(uit.ongewijzigd, false);
  const terug = lees(ARNHEM, { wortel });
  assert.equal(terug.ok, true);
  assert.equal(terug.profiel.velden.panden_totaal.waarde, 93276);
  assert.equal(terug.profiel.bewaard, '2026-11-30T12:00:00.000Z');
});

test('twee keer hetzelfde bewaren raakt het bestand niet aan', () => {
  const wortel = nieuweWortel();
  const een = bewaar(profiel(), { wortel });
  const inhoud = readFileSync(een.pad, 'utf8');
  const twee = bewaar(profiel(), { wortel });
  assert.equal(twee.ongewijzigd, true);
  assert.equal(readFileSync(een.pad, 'utf8'), inhoud);
  assert.equal(twee.dataversie, een.dataversie);
});

test('een gewijzigde meting schrijft wel', () => {
  const wortel = nieuweWortel();
  bewaar(profiel(93276), { wortel });
  const twee = bewaar(profiel(93277), { wortel });
  assert.equal(twee.ongewijzigd, false);
  assert.notEqual(twee.dataversie, null);
});

test('een profiel zonder gevuld veld wordt niet bewaard', () => {
  const wortel = nieuweWortel();
  const leeg = maakGebiedsprofiel({ gebied: ARNHEM, metingen: {} }).profiel;
  const uit = bewaar(leeg, { wortel });
  assert.equal(uit.ok, false);
  assert.match(uit.waarom, /leest als een meting/);
  assert.match(uit.waarom, /geen pandtelling/);
});

test('een bedrijventerrein zonder pandtelling wordt WEL bewaard', () => {
  /* Het IBIS-register draagt geen geometrie, dus een terreinprofiel heeft nooit
     een pandtelling. Het heeft wél hectares met de terreinen als noemer, en
     dat is een bruikbaar profiel. De grens is dus "geen gevuld veld" en niet
     "geen panden" — het meetharnas vond dat. */
  const wortel = nieuweWortel();
  const terrein = maakGebiedsprofiel({
    gebied: maakGebied({
      soort: 'bedrijventerrein', identificatie: '812', naam: 'Rijnpark',
      ouder: { soort: 'gemeente', identificatie: 'GM0202' },
    }).gebied,
    metingen: { terreinen: { aantal: 1, ha_bruto: 64.6, ha_netto: 59, ha_uitgeefbaar: 0 } },
  }).profiel;
  assert.equal(terrein.dekking.zonder_noemer, true);
  assert.ok(terrein.dekking.velden_gevuld >= 4);
  const uit = bewaar(terrein, { wortel });
  assert.equal(uit.ok, true, uit.waarom);
});

test('een onleesbaar bestand wordt overschreven en dat wordt gemeld', () => {
  const wortel = nieuweWortel();
  const p = padVan(ARNHEM, { wortel });
  mkdirSync(join(wortel, 'gemeente'), { recursive: true });
  writeFileSync(p.pad, 'dit is geen json', 'utf8');
  const uit = bewaar(profiel(), { wortel });
  assert.equal(uit.ok, true);
  assert.equal(uit.was_onleesbaar, true);
});

test('een ontbrekend profiel is geen leeg gebied', () => {
  const uit = lees(ARNHEM, { wortel: nieuweWortel() });
  assert.equal(uit.ok, false);
  assert.equal(uit.ontbreekt, true);
  assert.match(uit.waarom, /nog niet is gebouwd/);
});

test('een onleesbaar profiel levert een reden en geen leegte', () => {
  const wortel = nieuweWortel();
  const p = padVan(ARNHEM, { wortel });
  mkdirSync(join(wortel, 'gemeente'), { recursive: true });
  writeFileSync(p.pad, '{kapot', 'utf8');
  const uit = lees(ARNHEM, { wortel });
  assert.equal(uit.ok, false);
  assert.match(uit.waarom, /niet te lezen/);
});

test('de index vindt wat er ligt en noemt wat er onleesbaar is', () => {
  const wortel = nieuweWortel();
  bewaar(profiel(), { wortel });
  const tweede = maakGebiedsprofiel({
    gebied: maakGebied({ soort: 'gemeente', identificatie: 'GM0293', naam: 'Westervoort', jaargang: 2026 }).gebied,
    metingen: { panden_totaal: { waarde: 6000, route: 'bag_wfs_telling', methode: 'hits' } },
  }).profiel;
  bewaar(tweede, { wortel });
  writeFileSync(join(wortel, 'gemeente', 'GM9999@2026.json'), 'kapot', 'utf8');

  const index = bouwIndex({ wortel });
  assert.equal(index.aantal, 2);
  assert.equal(index.fouten.length, 1);
  assert.deepEqual(index.rijen.map((r) => r.identificatie), ['GM0202', 'GM0293']);
  assert.equal(index.rijen[0].noemer_panden, 93276);
});

test('de index wordt weggeschreven met een toelichting', () => {
  const wortel = nieuweWortel();
  bewaar(profiel(), { wortel });
  const uit = bewaarIndex({ wortel });
  assert.equal(uit.ok, true);
  const json = JSON.parse(readFileSync(join(wortel, INDEXBESTAND), 'utf8'));
  assert.equal(json.aantal, 1);
  assert.match(json._toelichting, /niet met de hand bijwerken/);
});

test('een lege wortel levert geen index', () => {
  assert.equal(bewaarIndex({ wortel: nieuweWortel() }).ok, false);
  assert.equal(bouwIndex({ wortel: join(nieuweWortel(), 'bestaat-niet') }).ok, false);
});
