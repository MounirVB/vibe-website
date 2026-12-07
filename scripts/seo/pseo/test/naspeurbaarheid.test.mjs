/* ============================================================================
   TOETSEN — EEN REDEN DIE EEN LEZER KAN NAMETEN
   ----------------------------------------------------------------------------
   Deze toetsen bestaan omdat er op 2026-11-30 een reden in productie stond die
   letterlijk '(p05 undefined)' afdrukte: `besluit.mjs` las
   `PILOTDREMPEL.band_onder`, en die sleutel bestaat niet. In de pilotuitvoer
   kwam 'p05 undefined' 68 keer voor in besluiten.json en 29 keer in index.html.
   De toets die er toen stond keek alleen naar `reden.length > 20` en slaagde
   dus.

   DRIE GRENDELS, en met opzet niet één:

   1 · STATISCH. Elke `<CONSTANTE>.<sleutel>` die de pseo-modules in een tekst
       interpoleren, moet werkelijk op die bevroren constante staan. Dit vangt
       de fout VOORDAT een kandidaat is doorgerekend, en ook op een poort die in
       de huidige pilot nooit vuurt.

   2 · DYNAMISCH. Geen enkele reden van geen enkele poort over alle werkelijke
       kandidaten mag 'undefined', 'null' of 'NaN' bevatten. Dit vangt ook de
       gevallen die stap 1 niet ziet, zoals een veld dat uit data komt.

   3 · DE MEETWIJZE STAAT ERBIJ. Een weigering op een drempel hoort te zeggen
       waar die drempel vandaan komt, en de herkomst van de pilotdrempel is het
       midden van de lege band tussen twee gemeten populaties — niet 'de helft
       van' iets, want die factor twee was een voorkeur en geen meting.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PILOTDREMPEL, POORT11, KERNSIGNAAL_BAND } from '../overlap.mjs';
import { CONVERSIEBLOK } from '../pagina.mjs';
import { beslisAlles } from '../besluit.mjs';
import { alleKandidaten } from '../kandidaten.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const PSEO = join(HIER, '..');

/** De bevroren constanten waarvan een ontbrekende sleutel stil `undefined` wordt. */
const CONSTANTEN = {
  PILOTDREMPEL, POORT11, KERNSIGNAAL_BAND, CONVERSIEBLOK,
};

/** Elke .mjs van deze laag, zonder de toetsen zelf. */
function modulebestanden() {
  return readdirSync(PSEO, { withFileTypes: true })
    .filter((d) => d.isFile() && d.name.endsWith('.mjs'))
    .map((d) => d.name)
    .sort();
}

test('elke gebruikte sleutel van een drempelconstante bestaat werkelijk', () => {
  /* Dit is precies de meting waarmee de fout is gevonden: alle verwijzingen
     `<CONSTANTE>.<sleutel>` in de bron, naast `Object.keys()` van die
     constante. */
  const onbekend = [];
  let gecontroleerd = 0;
  for (const bestand of modulebestanden()) {
    const bron = readFileSync(join(PSEO, bestand), 'utf8');
    for (const [naam, obj] of Object.entries(CONSTANTEN)) {
      const re = new RegExp(`\\b${naam}\\.([A-Za-z_$][A-Za-z0-9_$]*)`, 'g');
      for (const m of bron.matchAll(re)) {
        gecontroleerd += 1;
        if (!Object.prototype.hasOwnProperty.call(obj, m[1])) {
          onbekend.push(`${bestand}: ${naam}.${m[1]}`);
        }
      }
    }
  }
  assert.ok(gecontroleerd > 20, `maar ${gecontroleerd} verwijzingen gevonden — leest deze toets nog iets?`);
  assert.deepEqual(onbekend, [], 'deze verwijzingen leveren undefined op');
});

test('geen enkele poortreden van geen enkele kandidaat bevat undefined of NaN', () => {
  /* ALLEEN `undefined` en `NaN`. Het woord `null` komt WEL legitiem in een reden
     voor — P5 meldt bijvoorbeeld dat de bron `ibis` op NIET_GECONFIGUREERD staat
     "met adapter null", en dat is een gemeten configuratiewaarde en geen
     ontbrekende interpolatie. `undefined` en `NaN` kunnen dat nooit zijn. */
  const kapot = [];
  for (const b of beslisAlles(alleKandidaten())) {
    const teksten = [['reden', b.besluit.reden], ...b.besluit.poorten.map((p) => [p.poort, p.waarom])];
    for (const [waar, tekst] of teksten) {
      if (/\bundefined\b|\bNaN\b/.test(String(tekst))) {
        kapot.push(`${b.kandidaat.url} · ${waar}: ${tekst}`);
      }
    }
  }
  assert.deepEqual(kapot, [], 'een reden met undefined of NaN is voor een lezer geen reden');
});

test('de weigering van P6 noemt de LEGE BAND en niet meer de factor twee', () => {
  /* De drempel is het midden van de lege band tussen twee gemeten populaties.
     Een reden die zegt "de helft van" een ondergrens beschrijft een eerdere,
     niet-gemeten afleiding en hoort niet terug te komen. */
  const bron = readFileSync(join(PSEO, 'besluit.mjs'), 'utf8');
  assert.doesNotMatch(
    bron, /de helft van de ondergrens/,
    'de factor-twee-afleiding staat weer in een reden; die was een voorkeur, geen meting'
  );

  /* En op een ECHTE weigering uit de volle pilotrun. Niet met een losse
     `p6Uniciteit(k)`: de jaccarddrempel wordt in deze pilot alleen gehaald
     tegen EERDER GOEDGEKEURDE kandidaten, en die verzameling geeft `beslisAlles`
     via `extra` mee. Een losse poortaanroep meet alleen tegen de 448 bestaande
     pagina's en weigert dan niemand op deze maat. */
  const treffers = beslisAlles(alleKandidaten())
    .map((b) => b.besluit.poorten.find((p) => p.poort === 'P6_UNICITEIT'))
    .filter((p) => p && !p.ok && p.meting && p.meting.jaccard > PILOTDREMPEL.jaccard);
  assert.ok(treffers.length, 'geen enkele kandidaat wordt op de jaccarddrempel geweigerd — dan meet dit niets');
  const w = treffers[0].waarom;
  assert.match(w, /LEGE BAND/);
  assert.ok(w.includes(String(PILOTDREMPEL.jaccard)), 'de drempel zelf staat niet in de reden');
  assert.ok(
    w.includes(String(PILOTDREMPEL.eigen_onderwerp_max_jaccard)),
    'de bovengrens van de eigen-onderwerppopulatie staat niet in de reden'
  );
  assert.ok(
    w.includes(String(PILOTDREMPEL.sjabloonfamilie_min_jaccard)),
    'de ondergrens van de sjabloonfamilie staat niet in de reden'
  );
  assert.match(w, /kalibratie\.mjs/, 'de reden zegt niet waarmee het na te rekenen is');
});

test('alle zes bandwaarden van PILOTDREMPEL worden door kalibratie.mjs nagerekend', () => {
  /* Vijf van de zes werden nagerekend; `weerlegde_as_min_dekking` niet, en die
     was dus vrij te verzinnen. Deze toets eist dat ELKE bandwaarde in de
     vergelijkingslijst van kalibratie.mjs voorkomt. */
  const bron = readFileSync(join(PSEO, 'kalibratie.mjs'), 'utf8');
  const bandwaarden = Object.keys(PILOTDREMPEL).filter(
    (k) => /^(eigen_onderwerp|sjabloonfamilie|weerlegde_as)_/.test(k)
  );
  assert.equal(bandwaarden.length, 6, 'het aantal bandwaarden is veranderd');
  for (const k of bandwaarden) {
    assert.match(
      bron, new RegExp(`\\['${k}', PILOTDREMPEL\\.${k},`),
      `${k} staat niet in de vergelijkingslijst van kalibratie.mjs en is dus ongegrendeld`
    );
  }
});

test('de dekkingsdrempel blijft onder de dekkingsband van de weerlegde as', () => {
  /* De tweede helft van de grendel op weerlegde_as_min_dekking: kalibratie.mjs
     vangt een waarde die van de meting afwijkt, deze toets vangt een waarde die
     de drempel zinloos maakt. */
  assert.ok(
    PILOTDREMPEL.dekking < PILOTDREMPEL.weerlegde_as_min_dekking,
    'een nieuwe pagina mag op de dekkingsmaat niet in de band van de weerlegde as komen'
  );
  assert.ok(
    PILOTDREMPEL.weerlegde_as_min_dekking > PILOTDREMPEL.sjabloonfamilie_min_dekking,
    'de weerlegde as hoort boven de sjabloonfamilie te liggen; anders is de ordening van de '
    + 'drie populaties niet meer wat overlap.mjs beschrijft'
  );
});
