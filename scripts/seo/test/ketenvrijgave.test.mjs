/*
  De toets op `--synchroniseer`: de vrijgave zonder mensenhand.

  WAT HIER WERKELIJK OP HET SPEL STAAT. Deze functie bepaalt welke pagina's
  mogen publiceren ZONDER dat een mens per route een regel schrijft. Dat is de
  enige stap in de keten die dat besluit neemt, en zij kan twee dingen fout
  doen die beide ernstig zijn:

    1 vrijgeven terwijl het beleid dat niet toestaat — dan publiceert het
      platform op eigen gezag;
    2 een regel terugnemen van een route die LIVE staat — dan verdwijnt een
      gepubliceerde URL, en §10 van de elfde opdracht verbiedt dat.

  De poort in intelligence/ops/publicatiecontract.mjs is een BIJECTIE: elke
  INDEX-route moet verantwoord zijn, en elke vrijgaveregel moet naar een route
  wijzen die nu op INDEX staat. Alleen regels bijzetten breekt die tweede toets
  zodra een route terugvalt. Daarom werkt deze stap twee richtingen op, en
  daarom toetsen de gevallen hieronder beide richtingen.

  `synchroniseer()` is met opzet een PURE functie: zij krijgt de vier registers
  als argument en raakt geen bestand aan. Daardoor is dit een echte toets en
  geen incident.
*/

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { synchroniseer } from '../vrijgeven-terreinen.mjs';

const BELEID_AAN = { aan: true, versie: '1.0.0', vastgesteld: '2026-12-11' };

/* Een selectie met één terrein op INDEX, met de velden die `redenVoor()`
   gebruikt zodat de grond een echte gemeten tekst wordt. */
const selectieMet = (staten) => ({
  terreinen: Object.entries(staten).map(([route, staat]) => ({
    route,
    rin: route.split('/').pop(),
    staat,
    naam: route.split('/').pop(),
    gemeentecode: '0001',
    peiljaar: 2024,
    eigen_feiten: 12,
    woorden: 1400,
    interne_links: 8,
    hoogste_jaccard: 0.51,
    hoogste_dekking: 0.7,
  })),
});

const basis = {
  selectie: selectieMet({ 'bedrijventerreinen/testgem/een': 'INDEX' }),
  grenzen: null,
  panden: null,
  datum: '2026-12-11',
};

describe('de keten geeft niets vrij zonder beleid', () => {
  test('zonder _autovrijgave weigert zij', () => {
    const uit = synchroniseer({ ...basis, besluit: { vrijgegeven: {} }, keten: null, live: new Set() });
    assert.equal(uit.ok, false);
    assert.match(uit.waarom, /staat niet op aan/);
    assert.deepEqual(uit.bij, {});
  });

  test('met aan:false weigert zij', () => {
    const uit = synchroniseer({
      ...basis,
      besluit: { _autovrijgave: { ...BELEID_AAN, aan: false }, vrijgegeven: {} },
      keten: null,
      live: new Set(),
    });
    assert.equal(uit.ok, false);
    assert.deepEqual(uit.bij, {});
  });

  test('met aan:true maar zonder versie weigert zij', () => {
    const uit = synchroniseer({
      ...basis,
      besluit: { _autovrijgave: { aan: true, versie: '' }, vrijgegeven: {} },
      keten: null,
      live: new Set(),
    });
    assert.equal(uit.ok, false);
    assert.match(uit.waarom, /geen versie/);
  });
});

describe('vrijgeven', () => {
  test('een INDEX-route zonder verantwoording krijgt een regel met de beleidsversie', () => {
    const uit = synchroniseer({
      ...basis,
      besluit: { _autovrijgave: BELEID_AAN, vrijgegeven: {} },
      keten: null,
      live: new Set(),
    });
    assert.equal(uit.ok, true);
    const regel = uit.bij['bedrijventerreinen/testgem/een'];
    assert.ok(regel, 'de route hoort te worden vrijgegeven');
    assert.equal(regel.vrijgave_soort, 'beleid');
    assert.equal(regel.vrijgevend_beleid, 'autovrijgave-terreinen 1.0.0');
    assert.equal(regel.vrijgegeven_op, '2026-12-11');
    /* GEEN NAAM ERBIJ. De nieuwspoort weigert een record dat zowel 'beleid'
       als een naam draagt, want dan claimt het twee herkomsten en is één
       ervan onwaar. Dezelfde eis geldt hier. */
    assert.equal(regel.vrijgegeven_door, undefined);
    assert.match(regel.grond, /onderscheidende registervelden/);
  });

  test('een route die een MENS al heeft vrijgegeven krijgt geen tweede regel', () => {
    const uit = synchroniseer({
      ...basis,
      besluit: {
        _autovrijgave: BELEID_AAN,
        vrijgegeven: { 'bedrijventerreinen/testgem/een': 'met de hand verantwoord' },
      },
      keten: null,
      live: new Set(),
    });
    assert.deepEqual(uit.bij, {});
  });

  test('een route die de KETEN al heeft vrijgegeven krijgt geen tweede regel', () => {
    const uit = synchroniseer({
      ...basis,
      besluit: { _autovrijgave: BELEID_AAN, vrijgegeven: {} },
      keten: { vrijgegeven: { 'bedrijventerreinen/testgem/een': { grond: 'eerder' } } },
      live: new Set(),
    });
    assert.deepEqual(uit.bij, {});
  });

  test('een PENDING route wordt niet vrijgegeven', () => {
    const uit = synchroniseer({
      ...basis,
      selectie: selectieMet({ 'bedrijventerreinen/testgem/een': 'PENDING' }),
      besluit: { _autovrijgave: BELEID_AAN, vrijgegeven: {} },
      keten: null,
      live: new Set(),
    });
    assert.deepEqual(uit.bij, {});
  });
});

describe('terugnemen, en alleen waar dat mag', () => {
  const ketenMet = (route) => ({ vrijgegeven: { [route]: { grond: 'de oude grond' } } });

  test('een ketenregel zonder INDEX-route die NOOIT live was, wordt teruggenomen', () => {
    const uit = synchroniseer({
      ...basis,
      selectie: selectieMet({ 'bedrijventerreinen/testgem/een': 'PENDING' }),
      besluit: { _autovrijgave: BELEID_AAN, vrijgegeven: {} },
      keten: ketenMet('bedrijventerreinen/testgem/een'),
      live: new Set(),
    });
    const reden = uit.weg['bedrijventerreinen/testgem/een'];
    assert.ok(reden, 'hoort te worden teruggenomen');
    assert.match(reden, /nooit live geweest/);
    assert.match(reden, /de oude grond/);
  });

  test('een ketenregel van een LIVE route wordt NIET teruggenomen', () => {
    const uit = synchroniseer({
      ...basis,
      selectie: selectieMet({ 'bedrijventerreinen/testgem/een': 'PENDING' }),
      besluit: { _autovrijgave: BELEID_AAN, vrijgegeven: {} },
      keten: ketenMet('bedrijventerreinen/testgem/een'),
      live: new Set(['bedrijventerreinen/testgem/een']),
    });
    assert.deepEqual(uit.weg, {}, 'een gepubliceerde URL mag niet stil verdwijnen');
  });

  test('zonder live-meting wordt er niets teruggenomen', () => {
    /* `liveRoutes()` geeft null als de uitgerolde branch niet te lezen is.
       Opruimen op een onbekende live-stand zou een gepubliceerde URL kunnen
       raken, dus dan doet deze stap niets. */
    const uit = synchroniseer({
      ...basis,
      selectie: selectieMet({ 'bedrijventerreinen/testgem/een': 'PENDING' }),
      besluit: { _autovrijgave: BELEID_AAN, vrijgegeven: {} },
      keten: ketenMet('bedrijventerreinen/testgem/een'),
      live: null,
    });
    assert.deepEqual(uit.weg, {});
  });

  test('een regel van een MENS wordt nooit door de keten teruggenomen', () => {
    const uit = synchroniseer({
      ...basis,
      selectie: selectieMet({ 'bedrijventerreinen/testgem/een': 'PENDING' }),
      besluit: {
        _autovrijgave: BELEID_AAN,
        vrijgegeven: { 'bedrijventerreinen/testgem/een': 'met de hand verantwoord' },
      },
      keten: null,
      live: new Set(),
    });
    assert.deepEqual(uit.weg, {}, 'het mensenbestand blijft buiten machinebereik');
  });
});
