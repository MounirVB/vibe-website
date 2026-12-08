/*
  De toets op de §7-meting.

  De meting gaf 21 van 21 gekoppeld. Dat is dezelfde uitslag die deze sessie elf
  keer een poort bleek te zijn die niets kon vangen, dus staat hier eerst het
  bewijs dat zij WEL rood wordt. Elke geplante fout hieronder is een vorm die ik
  in het register werkelijk ben tegengekomen:

    · drie requirements wezen naar `matrix.test.mjs` — de toets van het register
      zelf, die hen nergens noemde (geval 1)
    · vijf `review`-velden droegen proza waar een pad hoorde (geval 2)
    · een pad dat alleen in commentaar staat (geval 5) is de terugkerende vorm:
      de poort leest dan zijn eigen uitleg in plaats van code

  Twee gevallen bewaken het instrument tegen te mild zijn:

    · geval 6 — de basisnaamroute mag niet werken op een naam die twee bestanden
      aanwijst, want dan bewijst de tekenreeks niet welke bedoeld is
    · geval 7 — een map-implementatie mag niet afgaan op een buurmap waarvan de
      naam met dezelfde letters begint

  En twee bewaken het tegen te streng zijn: een echte koppeling via een
  importketen van meer dan één stap (geval 8) en via een kindproces (geval 9)
  moeten gewoon groen zijn, anders verzin ik bevindingen.
*/

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import {
  meet,
  meetRequirement,
  importketen,
  raaktImplementatie,
  tekenreeksenVanKeten,
  uniekeBasisnamen,
  dubbeleStatusIds,
  WORTEL,
} from '../zevenmeting.mjs';
import { REQUIREMENTS } from '../requirements.mjs';

/* ------------------------------------------------------------------ */
/* De echte meting                                                     */
/* ------------------------------------------------------------------ */

describe('de eenentwintig uit §7', () => {
  const uitslag = meet(REQUIREMENTS);

  test('alle eenentwintig staan in het register', () => {
    assert.equal(uitslag.gevraagd, 21, 'de §7-lijst telt geen eenentwintig ids meer');
    assert.deepEqual(uitslag.niet_in_register, [],
      `requirements uit de §7-lijst ontbreken in het register: ${uitslag.niet_in_register.join(', ')}`);
    assert.equal(uitslag.gemeten, 21);
  });

  test('geen enkele toetsverwijzing is decoratief', () => {
    const slecht = uitslag.uitslagen.filter((u) => u.gekoppeld !== true);
    assert.deepEqual(slecht.map((u) => `${u.id}: ${u.reden}`), [],
      'een requirement wijst naar een toets die zijn implementatie niet raakt');
  });

  test('geen enkel genoemd toetspad ontbreekt op schijf', () => {
    const missend = uitslag.uitslagen
      .filter((u) => u.ontbrekende_toetsen.length)
      .map((u) => `${u.id}: ${u.ontbrekende_toetsen.join(', ')}`);
    assert.deepEqual(missend, [], 'een requirement noemt een toets die niet bestaat');
  });

  test('de drie eerder ongemeten requirements koppelen aan hun eigen meting', () => {
    // PROD-01, ACC-07 en OPL-04 wezen alle drie naar matrix.test.mjs. Als die
    // verwijzing terugkomt, moet deze toets het zien — vandaar dat hier niet
    // alleen op `gekoppeld` wordt gelet maar op het pad zelf.
    for (const id of ['PROD-01', 'ACC-07', 'OPL-04']) {
      const u = uitslag.uitslagen.find((x) => x.id === id);
      assert.ok(u, `${id} ontbreekt in de meting`);
      const paden = u.toetsen.map((t) => t.pad).join(' ');
      assert.ok(!/matrix\.test\.mjs/.test(paden),
        `${id} wijst weer naar matrix.test.mjs; dat is de toets van het register, niet van ${id}`);
      assert.equal(u.gekoppeld, true, `${id} is niet gekoppeld: ${u.reden}`);
    }
  });

  test('de §7-lijst komt uit het register en niet uit deze toets', () => {
    // §24: als de lijst hier zou staan, zou de toets zijn eigen omvang bepalen.
    const uitBestand = dubbeleStatusIds();
    assert.equal(uitBestand.length, 21);
    assert.ok(uitBestand.includes('OFF-01') && uitBestand.includes('OPL-04'));
  });
});

/* ------------------------------------------------------------------ */
/* Geplante fouten — het bewijs dat de meting rood wordt               */
/* ------------------------------------------------------------------ */

describe('de meting wordt rood op een decoratieve verwijzing', () => {
  test('geval 1 · een toets die de implementatie niet raakt', () => {
    const u = meetRequirement({
      id: 'VERZONNEN-01',
      status: 'LOKAAL_OPERATIONEEL',
      implementatie: 'scripts/sync/kostenmodel.mjs',
      test: 'docs/strategisch-dossier/test/matrix.test.mjs',
    });
    assert.equal(u.gekoppeld, false,
      'de kostenmodelmodule wordt door matrix.test.mjs niet geraakt, dus hoort dit rood');
    assert.match(u.reden, /decoratief/);
  });

  test('geval 2 · een toetsveld met proza in plaats van een pad', () => {
    const u = meetRequirement({
      id: 'VERZONNEN-02',
      implementatie: 'scripts/sync/kostenmodel.mjs',
      test: 'handmatig nagelopen door de reviewer',
    });
    assert.equal(u.gekoppeld, false);
    assert.match(u.reden, /bestaat niet/);
    assert.deepEqual(u.ontbrekende_toetsen, ['handmatig nagelopen door de reviewer']);
  });

  test('geval 3 · geen toets genoemd', () => {
    const u = meetRequirement({ id: 'V-03', implementatie: 'scripts/sync/kostenmodel.mjs', test: '' });
    assert.equal(u.gekoppeld, false);
    assert.match(u.reden, /noemt geen toets/);
  });

  test('geval 4 · geen implementatie genoemd geeft NIET GEMETEN, niet onwaar', () => {
    // Drietallig: null is "niet te meten", en dat is iets anders dan "fout".
    // Als dit false zou geven, zou een documentrequirement als defect gelden.
    const u = meetRequirement({
      id: 'V-04',
      implementatie: '',
      test: 'docs/strategisch-dossier/test/matrix.test.mjs',
    });
    assert.equal(u.gekoppeld, null, 'zonder implementatie is er niets om aan te koppelen');
    assert.match(u.reden, /geen implementatie/);
  });
});

describe('alleen code telt, geen commentaar', () => {
  let map;
  test.before(() => {
    map = mkdtempSync(join(tmpdir(), 'zevenmeting-'));
  });
  test.after(() => {
    if (map) rmSync(map, { recursive: true, force: true });
  });

  test('geval 5 · een pad dat alleen in commentaar staat is geen koppeling', () => {
    const doel = join(map, 'echte-module.mjs');
    writeFileSync(doel, 'export const x = 1;\n');
    const toets = join(map, 'alleen-comment.test.mjs');
    writeFileSync(toets,
      '// Deze toets hoort bij echte-module.mjs en zou die moeten dekken.\n'
      + "/* ook in een blokcomment: 'echte-module.mjs' */\n"
      + 'export const niets = 0;\n');

    const keten = importketen(toets);
    const code = tekenreeksenVanKeten(keten);
    const wijze = raaktImplementatie({
      keten,
      code,
      impl: relative(WORTEL, doel),
    });
    assert.equal(wijze, null,
      'een naam in commentaar werd als koppeling geteld; dan meet de poort haar eigen uitleg');
  });

  test('geval 5b · dezelfde naam in code IS een koppeling', () => {
    // De spiegel van 5: zonder dit bewijst geval 5 alleen dat de meting niets vindt.
    const doel = join(map, 'echte-module.mjs');
    const toets = join(map, 'wel-code.test.mjs');
    writeFileSync(toets, "import { x } from './echte-module.mjs';\nexport const y = x;\n");
    const keten = importketen(toets);
    const code = tekenreeksenVanKeten(keten);
    assert.equal(raaktImplementatie({ keten, code, impl: relative(WORTEL, doel) }), 'import');
  });

  test('geval 6 · de basisnaamroute weigert een naam die twee bestanden aanwijst', () => {
    // 'index.mjs' komt in deze repository vaker voor. Een toets die de
    // tekenreeks 'index.mjs' bevat bewijst dus niet WELKE index zij draait.
    const telling = uniekeBasisnamen();
    const dubbel = [...telling.entries()].filter(([, n]) => n > 1).map(([naam]) => naam);
    assert.ok(dubbel.length > 0,
      'geen enkele basisnaam komt dubbel voor; dan kan dit geval niets bewijzen');

    const naam = dubbel.includes('index.mjs') ? 'index.mjs' : dubbel[0];
    const toets = join(map, 'kindproces.test.mjs');
    writeFileSync(toets, `const uit = draai('${naam}');\nexport default uit;\n`);
    const keten = importketen(toets);
    const code = tekenreeksenVanKeten(keten);

    // Een willekeurig bestand met die dubbele basisnaam, als implementatie.
    const kandidaat = [...codePadenMet(naam)][0];
    assert.ok(kandidaat, `geen pad gevonden voor ${naam}`);
    assert.equal(raaktImplementatie({ keten, code, impl: kandidaat }), null,
      `de basisnaam ${naam} wijst ${telling.get(naam)} bestanden aan en mag dus niet als koppeling gelden`);
  });

  test('geval 7 · een buurmap met dezelfde beginletters telt niet', () => {
    mkdirSync(join(map, 'producten'), { recursive: true });
    mkdirSync(join(map, 'producten-extra'), { recursive: true });
    writeFileSync(join(map, 'producten-extra', 'getal.mjs'), 'export const g = 1;\n');
    const toets = join(map, 'buurmap.test.mjs');
    writeFileSync(toets, "import { g } from './producten-extra/getal.mjs';\nexport const h = g;\n");

    const keten = importketen(toets);
    const code = tekenreeksenVanKeten(keten);
    assert.equal(
      raaktImplementatie({ keten, code, impl: relative(WORTEL, join(map, 'producten')) }),
      null,
      'producten-extra/ werd als treffer op producten/ geteld; dan is de mapgrens er niet',
    );
    assert.equal(
      raaktImplementatie({ keten, code, impl: relative(WORTEL, join(map, 'producten-extra')) }),
      'map',
      'de eigen map werd niet geraakt; dan weigert de maproute alles',
    );
  });

  test('geval 8 · een importketen van drie stappen wordt gevolgd', () => {
    writeFileSync(join(map, 'diep-3.mjs'), 'export const d = 3;\n');
    writeFileSync(join(map, 'diep-2.mjs'), "export { d } from './diep-3.mjs';\n");
    writeFileSync(join(map, 'diep-1.mjs'), "export { d } from './diep-2.mjs';\n");
    const toets = join(map, 'diep.test.mjs');
    writeFileSync(toets, "import { d } from './diep-1.mjs';\nexport const e = d;\n");

    const keten = importketen(toets);
    const code = tekenreeksenVanKeten(keten);
    assert.equal(raaktImplementatie({ keten, code, impl: relative(WORTEL, join(map, 'diep-3.mjs')) }),
      'import', 'de keten stopte voor de derde stap');
  });

  test('geval 9 · een unieke basisnaam in een kindproces IS een koppeling', () => {
    // De echte vorm uit releasepoorten.test.mjs: draai('releasebranch.mjs').
    const naam = 'zevenmeting-unieke-naam-xyz.mjs';
    assert.equal(uniekeBasisnamen().get(naam), undefined,
      'deze naam bestaat al in de repository; kies een andere voor dit geval');
    const doel = join(map, naam);
    writeFileSync(doel, 'export const z = 1;\n');
    const toets = join(map, 'kind-unieke.test.mjs');
    writeFileSync(toets, `const uit = draai('${naam}');\nexport default uit;\n`);

    const keten = importketen(toets);
    const code = tekenreeksenVanKeten(keten);
    // De telling kent deze naam niet (het bestand staat buiten de repository),
    // dus wordt zij hier expliciet op 1 gezet: het gaat om de ROUTE, niet om
    // de vraag of een tijdelijk bestand in de boom staat.
    uniekeBasisnamen().set(naam, 1);
    try {
      assert.equal(raaktImplementatie({ keten, code, impl: relative(WORTEL, doel) }), 'basisnaam',
        'een kindproces met een unieke basisnaam gold niet als koppeling');
    } finally {
      uniekeBasisnamen().delete(naam);
    }
  });
});

/* hulp: alle repopaden met een gegeven basisnaam */
function codePadenMet(naam) {
  const uit = new Set();
  for (const [n, aantal] of uniekeBasisnamen()) {
    if (n === naam && aantal > 1) {
      // De telling bewaart geen paden; zoek ze op via de requirements, die
      // genoeg paden noemen om er één met deze naam tussen te hebben.
      for (const r of REQUIREMENTS) {
        for (const p of String(r.implementatie || '').split(',').map((s) => s.trim())) {
          if (p && p.endsWith('/' + naam)) uit.add(p);
        }
      }
    }
  }
  return uit;
}
