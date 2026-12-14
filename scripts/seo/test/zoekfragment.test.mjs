import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  OMSCHRIJVINGSGRENS, pas, omschrijvingGemeente, omschrijvingProvincie, omschrijvingTerrein,
} from '../lib/zoekfragment.mjs';

const getal = (n) => n.toLocaleString('nl-NL');

test('pas() neemt de eerste kandidaat die binnen de grens valt', () => {
  assert.equal(pas(['x'.repeat(200), 'kort', 'korter'], 160), 'kort');
  assert.equal(pas([null, 'a'.repeat(170), 'b'.repeat(165)], 160), 'b'.repeat(165));
});

test('gemeente: probleem, oplossing en netbeheerder; binnen de grens', () => {
  const s = omschrijvingGemeente({ naam: 'Ommen', netbeheerder: 'Enexis' });
  assert.match(s, /^Uitbreiden in Ommen zonder zwaardere aansluiting\?/);
  assert.match(s, /batterij, zonnepanelen/);
  assert.match(s, /Enexis/);
  assert.ok(s.length <= OMSCHRIJVINGSGRENS);
});

test('gemeente: een lange naam kost de bijzin, niet de zin', () => {
  const s = omschrijvingGemeente({ naam: 'Nuenen, Gerwen en Nederwetten', netbeheerder: 'Enexis' });
  assert.ok(s.length <= OMSCHRIJVINGSGRENS, `${s.length}: ${s}`);
  assert.match(s, /\.$/);
});

test('gemeente zonder eenduidige netbeheerder noemt er geen', () => {
  const s = omschrijvingGemeente({ naam: 'Utrecht', netbeheerder: null });
  assert.doesNotMatch(s, /net van/);
});

test('gemeente met opgeleverd werk noemt dat werk', () => {
  assert.match(omschrijvingGemeente({ naam: 'Arnhem', heeftWerk: true }), /opleverde/);
});

test('geen belofte die de pagina niet waarmaakt', () => {
  const alle = [
    omschrijvingGemeente({ naam: 'Ommen', netbeheerder: 'Enexis' }),
    omschrijvingGemeente({ naam: 'Arnhem', heeftWerk: true }),
    omschrijvingProvincie({ naam: 'Overijssel', gemeenten: 25, terreinen: 600, getal }),
    omschrijvingProvincie({ naam: 'Gelderland', heeftWerk: true, gemeenten: 51, terreinen: 900, getal }),
    omschrijvingTerrein({ naam: 'Isidorushoeve I', gemeente: 'Haaksbergen', jaar: 2024 }),
  ];
  for (const s of alle) {
    assert.doesNotMatch(s, /gratis|kosteloos|werkdag|garantie|altijd|congestiegebied/i, s);
    assert.ok(s.length >= 70 && s.length <= OMSCHRIJVINGSGRENS, `${s.length}: ${s}`);
  }
});

test('terrein: de terreinnaam en de gemeente staan erin, de registertaal niet', () => {
  const s = omschrijvingTerrein({ naam: 'Isidorushoeve I', gemeente: 'Haaksbergen', jaar: 2024 });
  assert.match(s, /Isidorushoeve I in Haaksbergen/);
  assert.doesNotMatch(s, /milieucategorie|ha netto/);
});
