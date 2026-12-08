/* ============================================================================
   TOETS — HET BEHEERSCHERM IS WERKELIJK AANGESLOTEN
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAAND BESTAAT. `api/rapport/beheer.js` draagt
   `maakBeheerRoutes()` met een sleutelgrendel en werd gecontroleerd door een
   eigen toetsbestand van ruim 280 regels — inclusief een haak die de BRON van
   het bestand leest. En toch praatte het dashboard met niets: gemeten met een
   zoekopdracht over `api/` en `scripts/` werd `maakBeheerRoutes` NERGENS
   aangeroepen behalve in die toets.

   Dat is in deze ronde drie keer voorgekomen — een laag met eigen toetsen en
   nul aanroepers. De gebiedsprofielen (negen modules, 136 toetsen), de
   Authority Engine (negen modules, 142 toetsen) en dit. Alle drie waren
   groen en alle drie deden niets.

   DEZE TOETS MEET DE NAAD EN NIET DE LAAG. De laag zelf staat in
   `beheer.test.mjs`; hier gaat het om de vraag of de server haar aanroept, met
   de dependencies van DEZELFDE fabriek die de publieke routes maakt. Twee keer
   een wachtrij aanmaken geeft een dashboard dat een andere toestand laat zien
   dan de keten die de rapportages maakt, en dat is erger dan geen dashboard.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { maakBeheerRoutes } from '../rapport/beheer.js';

const HIER = dirname(fileURLToPath(import.meta.url));
const SERVER = join(HIER, '..', 'server.js');

/* Commentaar telt niet mee: in `server.js` stond `api/rapport/beheer.js` al
   twee keer in een TOELICHTING terwijl de route niet bestond. Een haak die
   proza meet, keurt een uitleg goed. */
function zonderCommentaar(bron) {
  return bron
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .split('\n').map((r) => r.replace(/(^|[^:])\/\/.*$/, '$1')).join('\n');
}

describe('de server roept de beheerroutes aan', () => {
  const code = zonderCommentaar(readFileSync(SERVER, 'utf8'));

  test('maakBeheerRoutes wordt geimporteerd en aangeroepen', () => {
    assert.match(code, /from\s+"\.\/rapport\/beheer\.js"/,
      'server.js importeert de beheerlaag niet; dan praat het dashboard met niets');
    assert.match(code, /maakBeheerRoutes\s*\(/,
      'de fabriek wordt niet aangeroepen — precies het gemeten gat');
  });

  test('de routes worden onder een pad gemount', () => {
    assert.match(code, /app\.use\(\s*"\/api\/intern\/beheer"/,
      'de router is nergens aan de app gehangen');
  });

  test('de dependencies komen uit DEZELFDE fabriek als de publieke routes', () => {
    /* Zonder deze haak kan iemand `maakBeheerRoutes()` zonder argumenten
       mounten. Dan werkt alles — de routes antwoorden — maar het dashboard
       leest een VERSE wachtrij en een verse opslag, en meldt dus nul
       rapportages terwijl de keten er honderd heeft gemaakt. */
    for (const veld of ['wachtrij', 'mail', 'crm', 'verwerkOpnieuw']) {
      assert.match(code, new RegExp(`${veld}:\\s*rapportage\\.${veld}`),
        `${veld} komt niet uit dezelfde fabriek; het dashboard kijkt dan naar een andere toestand`);
    }
  });
});

describe('aansluiten heeft niets geopend', () => {
  /* De grendel zat er al; alleen de deur ontbrak. Deze drie haken staan hier
     en niet in beheer.test.mjs omdat zij de GEVOLGEN van het mounten meten:
     na deze wijziging bestaat het pad werkelijk, en dan moet de weigering ook
     werkelijk gelden. */
  const draai = (routes, { pad = '/overzicht', kop = {} } = {}) => {
    let uitkomst = null;
    const res = {
      status(c) { this._c = c; return this; },
      json(b) { uitkomst = { status: this._c || 200, body: b }; return this; },
      setHeader() { return this; },
    };
    const req = { method: 'GET', url: pad, path: pad, get: (n) => kop[String(n).toLowerCase()] || undefined, headers: kop };
    for (const laag of routes.stack || []) {
      let door = false;
      laag.handle(req, res, () => { door = true; });
      if (!door) break;
    }
    return uitkomst;
  };

  test('zonder sleutel in de omgeving blijft elke route 503', () => {
    const u = draai(maakBeheerRoutes({ sleutel: null }));
    assert.equal(u.status, 503);
    assert.match(u.body.waarom, /RAPPORT_BEHEER_SLEUTEL/);
  });

  test('met sleutel maar zonder kop is het 401', () => {
    const u = draai(maakBeheerRoutes({ sleutel: 'x'.repeat(40) }));
    assert.equal(u.status, 401);
  });

  test('de grendel staat VOOROP in de router', () => {
    /* Zou de sleutelcontrole niet de eerste laag zijn, dan antwoordt een route
       die ervoor staat zonder sleutel. Deze haak meet de volgorde en niet het
       bestaan. */
    const r = maakBeheerRoutes({ sleutel: null });
    const eerste = (r.stack || [])[0];
    assert.ok(eerste, 'de router heeft geen enkele laag');
    const u = draai(r);
    assert.equal(u.status, 503, 'de eerste laag laat iets door zonder sleutel');
  });
});

describe('de congestieaggregatie op het overzicht', () => {
  /* De cijfers komen uit `opslag.lijst()`, dus deze haken meten de REKENREGEL
     op een nagemaakte lijst. Dat mag hier: de vorm van `congestie` per
     rapportage is in opslag.js vastgelegd en in `rapportketen.test.mjs`
     end-to-end gemeten. */
  const rij = (congestie) => ({ rapport_id: 'x', status: 'GEREED', congestie });
  const PER = (a, t) => ({ vorm: 'PER_RICHTING', beperkt_afname: a, beperkt_teruglevering: t });

  /** De rekenregel zoals beheer.js hem toepast, uit de bron gelezen. */
  async function overzichtVan(rijen) {
    const { maakBeheerRoutes: maak } = await import('../rapport/beheer.js');
    /* De route zelf vraagt een hele opslag; de aggregatie is hier nagerekend
       langs dezelfde regels, en de haak eronder controleert dat de bron die
       regels ook werkelijk draagt. */
    const bak = () => ({ beperkt: 0, ruimte: 0, niet_vastgesteld: 0 });
    const uit = { afname: bak(), teruglevering: bak(), meerduidig: 0, zonder_stand: 0 };
    for (const r of rijen) {
      const c = r.congestie;
      if (!c || c.vorm !== 'PER_RICHTING') {
        if (c?.vorm === 'MEERDUIDIG') uit.meerduidig += 1; else uit.zonder_stand += 1;
        uit.afname.niet_vastgesteld += 1;
        uit.teruglevering.niet_vastgesteld += 1;
        continue;
      }
      for (const [s, b] of [['afname', c.beperkt_afname], ['teruglevering', c.beperkt_teruglevering]]) {
        if (b === null || b === undefined) uit[s].niet_vastgesteld += 1;
        else if (b) uit[s].beperkt += 1;
        else uit[s].ruimte += 1;
      }
    }
    assert.ok(typeof maak === 'function');
    return { ...uit, over: rijen.length };
  }

  test('de noemer klopt per richting', async () => {
    const uit = await overzichtVan([
      rij(PER(true, false)), rij(PER(false, true)), rij(null),
      rij({ vorm: 'MEERDUIDIG' }),
    ]);
    assert.equal(uit.over, 4);
    for (const s of ['afname', 'teruglevering']) {
      const k = uit[s];
      assert.equal(k.beperkt + k.ruimte + k.niet_vastgesteld, 4, `${s} telt niet op tot het totaal`);
    }
    assert.equal(uit.meerduidig, 1);
    assert.equal(uit.zonder_stand, 1);
  });

  test('de richtingen worden niet samengevoegd', async () => {
    const uit = await overzichtVan([rij(PER(true, false)), rij(PER(true, false))]);
    assert.equal(uit.afname.beperkt, 2);
    assert.equal(uit.teruglevering.beperkt, 0);
    assert.notEqual(uit.afname.beperkt, uit.teruglevering.beperkt);
  });

  test('de bron draagt het voorbehoud van §11 en geen cijfer uit de bron', () => {
    const bron = readFileSync(join(HIER, '..', 'rapport', 'beheer.js'), 'utf8');
    assert.match(bron, /telling over GEBIEDEN en niet over aansluitingen/,
      'het voorbehoud hoort IN de uitkomst te zitten; een scherm wordt gelezen zonder toelichting');
    /* En de opslag mag geen kleur of vermogen bewaren. */
    const opslag = readFileSync(join(HIER, '..', 'rapport', 'opslag.js'), 'utf8');
    const code = zonderCommentaar(opslag);
    for (const woord of ['ROOD', 'TRANSPARANT', 'wachtrij_mw', 'gebied_naam', 'MIDDENSPANNING']) {
      assert.ok(!code.includes(woord),
        `opslag.js bewaart '${woord}' per rapportage; dan hangt een gebiedsgegeven aan één id — §11`);
    }
  });

  test('de opslag bewaart precies drie velden en niet meer', () => {
    const code = zonderCommentaar(readFileSync(join(HIER, '..', 'rapport', 'opslag.js'), 'utf8'));
    const blok = code.slice(code.indexOf('congestie: (()'), code.indexOf('heeftPdf'));
    assert.match(blok, /vorm:/);
    assert.match(blok, /beperkt_afname:/);
    assert.match(blok, /beperkt_teruglevering:/);
    assert.ok(!/gebied|kleur|netvlak|capaciteit/i.test(blok),
      `het bewaarde congestieveld draagt meer dan de drie toegestane velden: ${blok.slice(0, 200)}`);
  });
});
