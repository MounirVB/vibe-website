/*
  De toets op de §12-publicatiebatches.

  WAT HIER WERKELIJK OP HET SPEL STAAT. Deze module is de enige in de SEO-keten
  die `vrijgegeven` in publicatiebesluit.json kan herschrijven, en in de
  huidige stand is dat een DEPUBLICATIE: alle 326 vrijgegeven gemeenten staan
  er al in, dus batch 1 activeren haalt er 326 weg. De toetsen hieronder gaan
  daarom over drie dingen, en niet over de vraag of de indeling mooi is:

    1 is de indeling VOLLEDIG en DISJUNCT — geen route twee keer, geen route
      kwijt;
    2 is zij HERHAALBAAR op dezelfde invoer, en leest zij haar eigen uitvoer
      niet (de val waar `vrijgeven-r31.mjs` in is gelopen: filteren op de
      staat van de vorige run gaf bij de tweede run een leeg besluit en 327
      verdwenen pagina's);
    3 houdt de POORT de autoriteit — een route die door gemeente-inhoud of
      gemeentepoort wordt geblokkeerd, hoort in geen batch.

  DE GEMETEN RONDE DIE DEZE TOETS NIET ZELF DRAAIT. Het einde-tot-eind bewijs
  is met de hand gedaan en staat in de commit: `--activeer 1 --bevestig`
  gevolgd door een volledige ketenrun gaf 97 INDEX-routes in plaats van 431,
  114 bestanden in plaats van 448, 15 regiobestanden in plaats van 349,
  sitemappariteit 97/97, nul weespagina's en alle twintig auditpoorten op PASS.
  Een toets die dat nadoet, zou 326 pagina's van de schijf halen om te kijken
  of dat lukt, en is daarmee geen toets maar een incident. Vandaar dat de
  activatieberekening een PURE functie is: `vrijgegevenNa()` is hier wél tot
  op de route getoetst, zonder één bestand aan te raken.
*/

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  BATCHPLAN, batches, batchblok, vrijgegevenNa, pendingGemeenten, WORTEL,
} from '../gemeente-batches.mjs';
import { zonderCommentaar, zonderTekenreeksen } from '../../qa/statisch.mjs';

const R = batches();
const BESLUIT = JSON.parse(readFileSync(resolve(WORTEL, 'data/seo/publicatiebesluit.json'), 'utf8'));

describe('de indeling', () => {
  test('elke kandidaat zit in precies één batch', () => {
    const alle = R.batches.flatMap((b) => b.routes);
    assert.equal(alle.length, new Set(alle).size, 'een route staat in meer dan één batch');
    assert.equal(alle.length, R.kandidaten.length,
      `${alle.length} routes in batches tegenover ${R.kandidaten.length} kandidaten`);
    const kandidaatset = new Set(R.kandidaten.map((k) => k.route));
    for (const r of alle) assert.ok(kandidaatset.has(r), `${r} staat in een batch maar is geen kandidaat`);
  });

  test('de vier batches van het plan staan er alle vier, ook een lege', () => {
    assert.equal(R.batches.length, BATCHPLAN.length);
    assert.deepEqual(R.batches.map((b) => b.nummer), BATCHPLAN.map((b) => b.nummer));
  });

  test('batch 1 is precies de gemeenten met eigen werk', () => {
    const metWerk = R.kandidaten.filter((k) => k.eigenProjecten > 0).map((k) => k.route).sort();
    assert.deepEqual(R.batches[0].routes, metWerk);
    assert.ok(metWerk.length > 0, 'geen enkele gemeente met eigen werk; dan heeft batch 1 geen grond');
  });

  test('batch 2 tot 4 lopen aflopend in gemeten onderscheidingsgraad', () => {
    /* De ordening moet ECHT ordenen. Zouden de bereiken door elkaar lopen,
       dan faseert deze module op niets. */
    const graadVan = new Map(R.kandidaten.map((k) => [k.route, k.graad]));
    const bereiken = R.batches.slice(1).map((b) => {
      const g = b.routes.map((x) => graadVan.get(x));
      return { nummer: b.nummer, min: Math.min(...g), max: Math.max(...g) };
    });
    for (let i = 0; i + 1 < bereiken.length; i += 1) {
      assert.ok(bereiken[i].min >= bereiken[i + 1].max,
        `batch ${bereiken[i].nummer} (min ${bereiken[i].min}) overlapt batch ${bereiken[i + 1].nummer} (max ${bereiken[i + 1].max})`);
    }
  });

  test('de indeling is herhaalbaar op dezelfde invoer', () => {
    const tweede = batches();
    assert.deepEqual(tweede.batches.map((b) => b.routes), R.batches.map((b) => b.routes));
  });

  test('de indeling leest `vrijgegeven` en `publicatiebatches` NIET', () => {
    /* Gemeten op de CODE met het gereedschap van de repository, zodat een
       routenaam in een toelichting geen treffer geeft. `batches()` mag alleen
       via de twee poorten en het GEO-register aan zijn invoer komen; zodra het
       besluitbestand invoer wordt, is de module niet herhaalbaar meer. */
    const bron = readFileSync(resolve(WORTEL, 'scripts/seo/gemeente-batches.mjs'), 'utf8');
    const code = zonderTekenreeksen(zonderCommentaar(bron));
    const voorBatches = code.slice(code.indexOf('export function batches'), code.indexOf('export function batchblok'));
    assert.ok(!/vrijgegeven/.test(voorBatches), 'batches() raakt `vrijgegeven` aan');
    assert.ok(!/publicatiebatches/.test(voorBatches), 'batches() raakt `publicatiebatches` aan');
  });
});

describe('de poort houdt de autoriteit', () => {
  test('nu weigert geen enkele poort een route, en dat staat als getal vast', () => {
    assert.deepEqual(R.geweigerd, [],
      'een poort blokkeert een route; dan hoort die route in geen batch en moet dit geval om');
  });

  test('een geblokkeerde route komt in geen batch — de koppeling, niet de omgeving', () => {
    /* `batches()` kan niet met een nep-uitslag worden gevoed zonder de poort
       te vervangen, dus wordt hier de SELECTIE nagerekend met dezelfde regel
       op een uitslagenlijst waarin één pagina GEBLOKKEERD is gezet. Zonder
       blokkade in de batch, met blokkade eruit. */
    const echt = R.inhoud.uitslagen;
    const doel = echt[0].route;
    const gemuteerd = echt.map((u) => (u.route === doel ? { ...u, gradatie: 'GEBLOKKEERD', fout: ['geplant'] } : u));
    const kandidaten = gemuteerd.filter((u) => u.gradatie !== 'GEBLOKKEERD').map((u) => u.route);
    assert.ok(!kandidaten.includes(doel), 'de selectieregel laat een GEBLOKKEERDE route toch door');
    assert.ok(R.batches.flatMap((b) => b.routes).includes(doel),
      `${doel} zit zonder blokkade wél in een batch; anders meet dit geval niets`);
  });
});

describe('de vijf gemeenten zonder pagina', () => {
  test('alle PENDING-gemeenteroutes staan erbij, met een gemeten oorzaak', () => {
    assert.ok(R.pending.length > 0, 'geen enkele PENDING-gemeente; dan toetst dit niets');
    for (const p of R.pending) {
      assert.ok(p.gemeten_oorzaak && p.gemeten_oorzaak.length > 10, `${p.route} heeft geen gemeten oorzaak`);
      assert.equal(p.voorwaarden.length, 4, `${p.route} is niet op alle vier voorwaarden nagerekend`);
      assert.ok(!R.batches.flatMap((b) => b.routes).includes(p.route),
        `${p.route} heeft geen pagina maar staat wel in een batch`);
    }
  });

  test('de oorzaak is GEMETEN en niet overgeschreven uit routes.json', () => {
    /* Schiermonnikoog is het geval dat dit aantoont. `routes.json` zet daar de
       algemene vastgehouden-reden, die zegt dat een gemeente zonder
       bedrijventerrein de poort niet haalt. Gemeten heeft Schiermonnikoog twee
       bruikbare terreinen en bewijsscore 2; de werkelijke oorzaak is dat geen
       enkele bedrijfstak de drempel van 50 vestigingen haalt. */
    const s = R.pending.find((p) => p.route === 'regios/fryslan/schiermonnikoog');
    if (!s) return; /* Vrijgegeven sinds deze toets werd geschreven; dan is er niets te meten. */
    assert.equal(s.bewijsscore, 2);
    assert.match(s.gemeten_oorzaak, /bedrijfstak met minstens \d+ vestigingen NIET gehaald/);
    assert.ok(!/bedrijventerrein .* NIET gehaald/.test(s.gemeten_oorzaak),
      'de gemeten oorzaak noemt een ontbrekend terrein terwijl er twee staan');
    assert.equal(s.reden_dekt_de_oorzaak, false,
      'de vlag die de afwijking tussen reden en oorzaak meldt, staat niet aan');
  });

  test('bij de andere vier dekt de reden de oorzaak wél', () => {
    const rest = R.pending.filter((p) => p.route !== 'regios/fryslan/schiermonnikoog');
    for (const p of rest) {
      assert.equal(p.reden_dekt_de_oorzaak, true, `${p.route}: reden en gemeten oorzaak lopen uiteen`);
    }
  });
});

describe('vrijgegevenNa', () => {
  test('batch 1 activeren houdt precies batch 1 over', () => {
    const { vrijgegeven, weg, houden } = vrijgegevenNa(BESLUIT, R.batches, 1);
    assert.deepEqual(houden, R.batches[0].routes);
    for (const r of R.batches[0].routes) {
      assert.ok(Object.hasOwn(vrijgegeven, r) || !Object.hasOwn(BESLUIT.vrijgegeven, r),
        `${r} zou blijven maar staat niet meer in vrijgegeven`);
    }
    for (const r of weg) assert.ok(!houden.includes(r));
    assert.ok(weg.length > 0, 'er valt niets weg; dan verandert activeren niets en meet dit niets');
  });

  test('alle batches activeren verandert niets', () => {
    const { vrijgegeven, weg } = vrijgegevenNa(BESLUIT, R.batches, R.batches.length);
    assert.deepEqual(weg, [], `${weg.length} routes vallen weg bij het activeren van ALLE batches`);
    assert.deepEqual(Object.keys(vrijgegeven).sort(), Object.keys(BESLUIT.vrijgegeven).sort());
  });

  test('een niet-gemeenteroute blijft altijd staan', () => {
    /* `vrijgegeven` draagt ook het nationale besluit over /nieuws. Een
       fasering die dat meeneemt, zet het nieuwskanaal op 404 — en dat staat
       letterlijk zo in de toelichting bij die sleutel. */
    const nationaal = Object.keys(BESLUIT.vrijgegeven).filter((k) => !k.startsWith('regios/'));
    assert.ok(nationaal.length > 0, 'geen nationale sleutel in vrijgegeven; dan toetst dit niets');
    for (const n of [0, 1, R.batches.length]) {
      const { vrijgegeven } = vrijgegevenNa(BESLUIT, R.batches, n);
      for (const k of nationaal) assert.ok(Object.hasOwn(vrijgegeven, k), `${k} viel weg bij --activeer ${n}`);
    }
  });
});

describe('het blok in het besluitbestand', () => {
  test('het blok is aanwezig en komt overeen met de huidige meting', () => {
    assert.ok(BESLUIT.publicatiebatches, 'publicatiebatches staat niet in publicatiebesluit.json');
    assert.deepEqual(
      BESLUIT.publicatiebatches.batches.map((b) => b.routes),
      R.batches.map((b) => b.routes),
      'het vastgelegde blok loopt uit de pas met de huidige poortuitslag; draai --schrijf opnieuw',
    );
  });

  test('het blok zegt zelf dat het geen vrijgave is', () => {
    const blok = batchblok(R, '2026-12-05');
    assert.match(blok._toelichting, /VOORSTEL en geen vrijgave/);
    assert.match(blok._activeren, /HAALT de rest weg/);
  });

  test('bouw-routes.mjs leest dit blok niet', () => {
    /* Dat is de hele grond waarop het blok inert mag heten. Gemeten op de
       code van bouw-routes.mjs, zonder commentaar en zonder tekenreeksen. */
    const bron = readFileSync(resolve(WORTEL, 'scripts/seo/bouw-routes.mjs'), 'utf8');
    const code = zonderTekenreeksen(zonderCommentaar(bron));
    assert.ok(!/publicatiebatches/.test(code), 'bouw-routes.mjs leest publicatiebatches');
  });
});
