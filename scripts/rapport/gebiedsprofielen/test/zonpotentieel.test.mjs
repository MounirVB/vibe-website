/* ============================================================================
   TOETSEN · DE ZONLADDER
   ----------------------------------------------------------------------------
   Eén regel staat hier centraal en hij is de reden dat deze laag bestaat: het
   theoretische dakoppervlak mag NOOIT als realiseerbaar vermogen worden
   gelezen. Daarom toetsen deze toetsen niet alleen de getallen maar ook de
   LEESBAARHEID van elke sport, en de twee invarianten die een onmogelijke
   uitkomst laten vervallen in plaats van afronden.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TRAP, TRAPORDE, LEESBAARHEID, zonladder, bovengrensKwp,
  sportTheoretisch, sportGeometrisch, sportTeOnderzoeken, sportGeinstalleerd, sportFinancieel,
} from '../zonpotentieel.mjs';
import { M2_PER_KWP } from '../velden.mjs';

const ARNHEM = { totaal_kwp: 122408, veld_kwp: 12898, installaties: 21847, periode: '2025JJ00' };

test('de ladder heeft vijf sporten in een vaste orde', () => {
  assert.equal(TRAPORDE.length, 5);
  assert.deepEqual(TRAPORDE, [
    TRAP.THEORETISCH_DAKOPPERVLAK, TRAP.GEOMETRISCH_BRUIKBAAR, TRAP.TECHNISCH_TE_ONDERZOEKEN,
    TRAP.DAADWERKELIJK_GEINSTALLEERD, TRAP.FINANCIEEL_HAALBAAR,
  ]);
  const ladder = zonladder({});
  assert.deepEqual(ladder.sporten.map((s) => s.trap), TRAPORDE);
});

test('sport 1 is een BOVENGRENS en nooit een meetwaarde', () => {
  const s = sportTheoretisch({ plat_m2: 1000, schuin_m2: 500, panden_met_dakmeting: 8, panden_totaal: 10 });
  assert.equal(s.leesbaarheid, LEESBAARHEID.BOVENGRENS);
  assert.equal(s.waarde, 1500);
  assert.equal(s.eenheid, 'm²');
  assert.match(s.dekking, /over 8 van de 10 panden/);
  assert.match(s.let_op, /noordzijden|dakranden/);
});

test('sport 1 vervalt zonder dakmeting, met de reden dat de BAG dit niet heeft', () => {
  const s = sportTheoretisch({});
  assert.equal(s.leesbaarheid, LEESBAARHEID.GEEN);
  assert.match(s.waarom, /de BAG draagt dit gegeven niet/i);
});

test('sport 1 vervalt zonder noemer, ook met een oppervlak', () => {
  const s = sportTheoretisch({ plat_m2: 1000, schuin_m2: 500, panden_met_dakmeting: 8, panden_totaal: null });
  assert.equal(s.leesbaarheid, LEESBAARHEID.GEEN);
});

test('de bovengrens in kWp noemt de aanname die eronder zit', () => {
  const s = sportTheoretisch({ plat_m2: 1000, schuin_m2: 0, panden_met_dakmeting: 10, panden_totaal: 10 });
  const g = bovengrensKwp(s);
  assert.equal(g.waarde, Math.round(1000 / M2_PER_KWP));
  assert.equal(g.leesbaarheid, LEESBAARHEID.BOVENGRENS);
  assert.match(g.aanname, /m² paneelvlak per kWp/);
  assert.match(g.let_op, /nooit als realiseerbaar vermogen/);
});

test('geen oppervlak, geen bovengrens', () => {
  assert.equal(bovengrensKwp(sportTheoretisch({})).waarde, null);
  assert.equal(bovengrensKwp(null).waarde, null);
});

test('sport 2 vervalt, en zegt dat een aftrekpercentage een aanname zou zijn', () => {
  const s = sportGeometrisch({});
  assert.equal(s.leesbaarheid, LEESBAARHEID.GEEN);
  assert.match(s.waarom, /aftrekpercentage zou hier een aanname als meting presenteren/);
});

test('sport 2 bestaat zodra er een eigen meting per dakvlak is', () => {
  const s = sportGeometrisch({
    bruikbaar_m2: 700, dakvlakken_beoordeeld: 30, dakvlakken_totaal: 40,
    route: 'drie_d_bag_tegels', methode: 'eigen dakvlakanalyse',
  });
  assert.equal(s.waarde, 700);
  assert.match(s.dekking, /over 30 van de 40 dakvlakken/);
});

test('sport 3 is een TELLING in panden en geen vermogen', () => {
  const s = sportTeOnderzoeken({ panden: 120, panden_met_dakmeting: 800, drempel_m2: 250 });
  assert.equal(s.leesbaarheid, LEESBAARHEID.TELLING);
  assert.equal(s.eenheid, 'panden');
  assert.match(s.methode, /250 m²/);
  assert.match(s.let_op, /geen vermogen/);
});

test('sport 3 vervalt zonder expliciete drempel', () => {
  assert.equal(sportTeOnderzoeken({ panden: 120, panden_met_dakmeting: 800 }).leesbaarheid, LEESBAARHEID.GEEN);
  assert.match(sportTeOnderzoeken({}).waarom, /geen telling maar een mening/);
});

test('sport 4 trekt het veldvermogen af en zegt dat', () => {
  const s = sportGeinstalleerd(ARNHEM);
  assert.equal(s.waarde, 122408 - 12898);
  assert.equal(s.leesbaarheid, LEESBAARHEID.MEETWAARDE);
  assert.match(s.titel, /op daken/);
  assert.match(s.methode, /minus post A050178/);
  assert.match(s.let_op, /INSTALLATIE en geen pand/);
});

test('sport 4 zonder veldpost waarschuwt in plaats van stil op te tellen', () => {
  const s = sportGeinstalleerd({ totaal_kwp: 122408, installaties: 21847 });
  assert.equal(s.waarde, 122408);
  assert.match(s.titel, /inclusief veldopstellingen/);
  assert.match(s.let_op, /12\.898 van de 122\.408/);
});

test('sport 4 vervalt wanneer het veldvermogen groter is dan het totaal', () => {
  const s = sportGeinstalleerd({ totaal_kwp: 100, veld_kwp: 200, installaties: 5 });
  assert.equal(s.leesbaarheid, LEESBAARHEID.GEEN);
  assert.match(s.waarom, /subtotaal tegen een vermogensklasse/);
});

test('sport 4 vervalt voor een gebied dat de tabel niet kent', () => {
  const s = sportGeinstalleerd({});
  assert.equal(s.leesbaarheid, LEESBAARHEID.GEEN);
  assert.match(s.waarom, /wijk, een buurt, een woonplaats/);
});

test('sport 5 vervalt en noemt waarom dat per object en niet per gebied is', () => {
  const s = sportFinancieel({});
  assert.equal(s.leesbaarheid, LEESBAARHEID.GEEN);
  assert.match(s.waarom, /per object en niet per gebied/);
});

test('invariant I: geïnstalleerd boven de bovengrens laat de vergelijking vervallen', () => {
  const ladder = zonladder({
    theoretisch: sportTheoretisch({ plat_m2: 100, schuin_m2: 0, panden_met_dakmeting: 1, panden_totaal: 1 }),
    geinstalleerd: sportGeinstalleerd({ totaal_kwp: 10000, installaties: 50 }),
  });
  assert.equal(ladder.benutting.waarde, null);
  assert.match(ladder.benutting.waarom, /ligt boven de bovengrens/);
});

test('invariant II: de benutting is geen percentage van de panden', () => {
  const ladder = zonladder({
    theoretisch: sportTheoretisch({ plat_m2: 3000000, schuin_m2: 0, panden_met_dakmeting: 90000, panden_totaal: 93276 }),
    geinstalleerd: sportGeinstalleerd(ARNHEM),
  });
  assert.ok(ladder.benutting.waarde > 0 && ladder.benutting.waarde < 1);
  assert.match(ladder.benutting.let_op, /GEEN PERCENTAGE VAN DE PANDEN/);
  assert.equal(ladder.benutting.teller.soort, 'INSTALLATIE');
  assert.equal(ladder.benutting.noemer.soort, 'PAND');
  assert.ok(ladder.benutting.teller.dekking && ladder.benutting.noemer.dekking, 'beide kanten dragen hun eigen dekking');
});

test('zonder bovengrens is er geen benutting', () => {
  const ladder = zonladder({ geinstalleerd: sportGeinstalleerd(ARNHEM) });
  assert.equal(ladder.benutting, null);
  assert.equal(ladder.gevuld, 1);
});

test('een lege ladder telt vijf lege sporten met elk een reden', () => {
  const ladder = zonladder({});
  assert.equal(ladder.gevuld, 0);
  assert.equal(ladder.van, 5);
  for (const s of ladder.sporten) {
    assert.equal(s.leesbaarheid, LEESBAARHEID.GEEN);
    assert.ok(s.waarom && s.waarom.length > 20, `${s.trap} draagt geen bruikbare reden`);
  }
  assert.match(ladder.voorbehoud, /geen zonpotentieel maar vijf verschillende getallen/);
});
