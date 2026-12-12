/*
  De toets op de herstelwachtrij.

  WAT HIER WERKELIJK OP HET SPEL STAAT. Deze module bepaalt welke LIVE URL haar
  goedgekeurde inhoud houdt in plaats van de nieuwe kandidaat. Zij kan drie
  dingen fout doen die alle drie ernstig zijn:

    1 een gemeentehub vasthouden — dan verliest elk NIEUW terrein in die
      gemeente zijn enige inkomende link en is het een weespagina (poort 8);
    2 een route vasthouden die helemaal niet live is — dan bevriest zij een
      kandidaat in plaats van een goedgekeurde pagina;
    3 ongelimiteerd vasthouden — dan staat de site maandenlang op oude inhoud
      zonder dat iets rood wordt.

  `besluit()` is met opzet een PURE functie: zij krijgt de overtredende paren en
  de live-verzameling als argument en raakt geen bestand aan. Daardoor is dit
  een echte toets en geen incident.

  DE GEMETEN AANLEIDING staat in de gevallen hieronder: de twee paren waarop
  ronde 48935594686 viel, met de jaccards die de poort zelf rapporteerde.
*/

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  besluit, isTerreinroute, bestandVan, MAX_VASTGEHOUDEN, maakBestand,
} from '../lib/herstelwachtrij.mjs';

/* De twee paren uit ronde 48935594686, met hun gemeten waarden. */
const PAAR_HAARLEMMERMEER = {
  a: 'bedrijventerreinen/haarlemmermeer/t-kabel',
  b: 'bedrijventerreinen/haarlemmermeer/vijfhuizen-bedrijven',
  jaccard: 0.609,
  dekking: 0.79,
};
const PAAR_HEERLEN = {
  a: 'bedrijventerreinen/heerlen/kantorenboulevard-heerlen-sd',
  b: 'bedrijventerreinen/roermond/buitenop-sd',
  jaccard: 0.6054,
  dekking: 0.77,
};
const LIVE = new Set([
  PAAR_HAARLEMMERMEER.a, PAAR_HAARLEMMERMEER.b, PAAR_HEERLEN.a, PAAR_HEERLEN.b,
]);

describe('wat een terreinroute is', () => {
  test('een terreinpagina wel', () => {
    assert.equal(isTerreinroute('bedrijventerreinen/haarlemmermeer/t-kabel'), true);
  });
  test('de familiehub niet', () => {
    assert.equal(isTerreinroute('bedrijventerreinen'), false);
  });
  test('een gemeentepagina niet', () => {
    assert.equal(isTerreinroute('regios/noord-holland/haarlemmermeer'), false);
  });
  test('en het bestandspad volgt de route', () => {
    assert.equal(bestandVan('bedrijventerreinen/a/b'), 'bedrijventerreinen/a/b.html');
    assert.equal(bestandVan(''), 'index.html');
  });
});

describe('beide helften van een live paar worden vastgehouden', () => {
  test('de twee gemeten paren leveren vier routes', () => {
    const { houden, onoplosbaar } = besluit([PAAR_HAARLEMMERMEER, PAAR_HEERLEN], LIVE);
    assert.deepEqual(houden, [
      'bedrijventerreinen/haarlemmermeer/t-kabel',
      'bedrijventerreinen/haarlemmermeer/vijfhuizen-bedrijven',
      'bedrijventerreinen/heerlen/kantorenboulevard-heerlen-sd',
      'bedrijventerreinen/roermond/buitenop-sd',
    ].sort());
    assert.deepEqual(onoplosbaar, []);
  });

  test('BEIDE helften, want één helft vasthouden voorspelt niets', () => {
    /* Houd je alleen a vast, dan staat b er met zijn NIEUWE tekst en is niet te
       zeggen of het paar onder de drempel komt. Beide vasthouden herstelt exact
       de stand die de vorige ronde groen noemde. */
    const { houden } = besluit([PAAR_HAARLEMMERMEER], LIVE);
    assert.equal(houden.length, 2);
  });
});

describe('wat de wachtrij WEIGERT vast te houden', () => {
  test('een gemeentehub niet — dat zou nieuwe terreinen tot weespagina maken', () => {
    const paar = { a: 'regios/noord-holland/haarlemmermeer', b: PAAR_HAARLEMMERMEER.a, jaccard: 0.62, dekking: 0.8 };
    const { houden, onoplosbaar } = besluit([paar], new Set([...LIVE, paar.a]));
    assert.deepEqual(houden, [], 'er mag niets worden vastgehouden');
    assert.equal(onoplosbaar.length, 1);
    assert.match(onoplosbaar[0].waarom, /weespagina/);
    assert.match(onoplosbaar[0].waarom, /poort 8/);
  });

  test('twee NIEUWE kandidaten niet — die hoort de selectie af te wijzen', () => {
    const { houden, onoplosbaar } = besluit([PAAR_HAARLEMMERMEER], new Set());
    assert.deepEqual(houden, []);
    assert.equal(onoplosbaar.length, 1);
    assert.match(onoplosbaar[0].waarom, /geen van beide staat live/);
  });

  test('bij één live en één nieuw houdt alleen de LIVE helft haar versie', () => {
    const { houden, onoplosbaar } = besluit(
      [PAAR_HAARLEMMERMEER],
      new Set([PAAR_HAARLEMMERMEER.a]),
    );
    assert.deepEqual(houden, [PAAR_HAARLEMMERMEER.a]);
    assert.deepEqual(onoplosbaar, [], 'de nieuwe kandidaat is simpelweg niet publiceerbaar');
  });
});

describe('de bovengrens', () => {
  test('staat op een getal dat een regressie zichtbaar maakt', () => {
    /* Dit getal is een KEUZE en geen meting, en staat daarom in de toets: de
       twee gemeten rondes droegen elk 2 paren. Boven deze grens is het geen
       incident meer maar een generatorregressie, en die hoort rood te worden
       in plaats van bevroren. */
    assert.equal(MAX_VASTGEHOUDEN, 25);
  });
});

describe('het bestand dat wordt weggeschreven', () => {
  test('noemt wie het schrijft en wie het leest', () => {
    const b = maakBestand({ routes: {}, gemeten: { paren: 1, overtredend: 0 } });
    assert.match(b._geschreven_door, /herstelwachtrij\.mjs/);
    assert.match(b._gelezen_door, /genereer\.mjs/);
    assert.deepEqual(b.routes, {});
  });

  test('draagt GEEN datum en GEEN teller — anders kan de poort nooit groen', () => {
    /* GEMETEN EIS. De poort "De bouw mag NIET aan de klok hangen"
       (poort.yml:110-127) draait de hele keten nog een keer met
       ROUTES_DATUM=2028-04-12 en eist BYTE-IDENTIEKE uitvoer. Een datum in dit
       bestand wordt dan 2028-04-12 en een oplopende teller verschuift elke
       ronde: gemeten gaf dat ` M data/seo/herstelwachtrij.json` met pogingen
       1 -> 2, waardoor de reproduceerbaarheidspoort nooit groen kon worden.
       De ouderdom van een regel staat daarom in de git-historie. */
    const rij = {
      kandidaat_vingerafdruk: 'abc123',
      tegen: 'bedrijventerreinen/x/y',
      gemeten_jaccard: 0.61,
      gemeten_dekking: 0.79,
      waarom: 'de reden',
      html: '<html></html>',
    };
    const b = maakBestand({ routes: { 'bedrijventerreinen/a/b': rij }, gemeten: { paren: 1, overtredend: 1 } });

    /* De VELDEN tellen, niet de toelichting: `_geen_klok` noemt 2028-04-12 als
       voorbeeld, en dat is documentatie en geen klokwaarde. Daarom wordt hier
       op de routes en de meting getoetst. */
    const velden = JSON.stringify({ routes: b.routes, _gemeten: b._gemeten });
    assert.ok(!/\d{4}-\d{2}-\d{2}/.test(velden), 'geen ISO-datum in de routes of de meting');
    assert.ok(!/"sinds"|"pogingen"|"laatst_beoordeeld"/.test(velden), 'geen datum- of tellerveld');
    assert.equal(b._gemeten_op, undefined, 'geen _gemeten_op in de kop');
    assert.match(b._geen_klok, /klok/);
    assert.equal(b.routes['bedrijventerreinen/a/b'].kandidaat_vingerafdruk, 'abc123',
      'de vingerafdruk van de kandidaat IS deterministisch en hoort er wel in');
  });
});
