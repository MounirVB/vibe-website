/* ============================================================================
   TOETS — DE BROWSERREIS VOLGT DE HERO-CTA EN NIET DE VOETKNOP
   ----------------------------------------------------------------------------
     node --test scripts/browsertest/test/conversiekeuze.test.mjs

   HET GEMETEN DEFECT. `scripts/browsertest-paginareis.mjs` koos zijn knop met
   `[...document.querySelectorAll('a[data-conversie]')].pop()` — op twee
   plekken: om hem te LEZEN en om hem te KLIKKEN. `.pop()` is de LAATSTE in
   documentorde, dus de knop onderaan de pagina. De hero-CTA die 349 pagina's
   bovenaan dragen, werd in geen enkele reis aangeklikt. §64 eist de volledige
   keten en geen geïsoleerde frontendtest; de reis bewees dus de werking van
   de aangesloten knop en niet van de knop die de meeste bezoekers als eerste
   zien.

   WAAROM DE KEUZE IN EEN EIGEN MODULE STAAT. `browsertest-paginareis.mjs`
   start bij het laden een browser en eindigt met `process.exit`; hij is niet
   te importeren en dus niet te toetsen. De DOM-kant blijft daar, de KEUZE
   staat in `browsertest/conversiekeuze.mjs` en wordt hier gemeten — zonder
   browser, zonder server, zonder chromium.

   EN DE TWEE PLEKKEN IN HET SCRIPT WORDEN OOK GEMETEN, want een pure functie
   die niemand aanroept repareert niets. Dat is een regel op CODE, dus
   `zonderCommentaar()` haalt eerst de toelichting weg — anders leest de poort
   het woord `.pop()` in zijn eigen uitleg.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { kiesConversieknop, contextGebreken, VERPLICHTE_PARAMETERS } from '../conversiekeuze.mjs';
import { zonderCommentaar } from '../../qa/statisch.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const REISPAD = resolve(HIER, '..', '..', 'browsertest-paginareis.mjs');
const BASIS = 'http://127.0.0.1:4000';

/* Drie knoppen zoals een echte pagina ze draagt: de hero bovenaan, een knop
   in de tekst en een in de voet. De hrefs hebben de vorm die
   `conversie.mjs` uitgeeft — met `van` en `rapportagetype`. */
const knop = (index, plek, extra = {}) => ({
  index,
  href: `/aanvraag/?van=netcongestie&rapportagetype=netcongestie&plek=${plek}`,
  tekst: `Vraag uw analyse aan (${plek})`,
  type: 'netcongestie',
  origineel: `cta-${plek}`,
  ...extra,
});

const DRIE = [knop(0, 'hero'), knop(1, 'tekst'), knop(2, 'voet')];

/* ========================================================================== */
describe('kiesConversieknop() neemt de EERSTE in documentorde', () => {
  test('van drie knoppen wordt de hero gekozen en niet de voetknop', () => {
    const k = kiesConversieknop(DRIE);
    assert.equal(k.ok, true);
    assert.equal(k.knop.index, 0,
      `gekozen index ${k.knop.index}; de hero staat op 0 en de voetknop op ${DRIE.length - 1}`);
    assert.equal(k.knop.origineel, 'cta-hero');
    assert.equal(k.aantal, 3, 'het aantal knoppen hoort in de uitkomst te staan');
    assert.match(k.waarom, /EERSTE/, 'de uitkomst zegt niet op welke grond deze knop is gekozen');
  });

  test('de keuze is NIET de laatste — dat was het defect', () => {
    /* De oude vorm was `[...].pop()`. Deze toets pint het verschil vast in
       plaats van alleen de nieuwe uitkomst. */
    const oud = [...DRIE].pop();
    const nieuw = kiesConversieknop(DRIE).knop;
    assert.notEqual(nieuw.index, oud.index,
      'de keuze valt samen met de laatste knop; dan is er niets veranderd');
    assert.equal(oud.origineel, 'cta-voet');
  });

  test('één knop wordt gevolgd, met een eigen reden', () => {
    const k = kiesConversieknop([knop(0, 'hero')]);
    assert.equal(k.ok, true);
    assert.equal(k.aantal, 1);
    assert.match(k.waarom, /één conversieknop/);
  });

  test('geen knop is geen keuze, met de reden erbij', () => {
    for (const leeg of [[], null, undefined]) {
      const k = kiesConversieknop(leeg);
      assert.equal(k.ok, false, `${JSON.stringify(leeg)} levert toch een keuze op`);
      assert.equal(k.knop, null);
      assert.equal(k.aantal, 0);
      assert.ok(k.waarom.length > 30, 'een weigering zonder reden');
    }
  });

  test('een lijst met lege plekken valt eruit en verschuift de keuze niet', () => {
    /* VALKUIL: een afwezige waarde die als waarde leest. `querySelectorAll`
       geeft geen null terug, maar een afgeleide lijst kan dat wel. */
    const k = kiesConversieknop([null, knop(1, 'hero'), undefined]);
    assert.equal(k.ok, true);
    assert.equal(k.knop.origineel, 'cta-hero');
    assert.equal(k.aantal, 1);
  });
});

/* ========================================================================== */
describe('contextGebreken() keurt ELKE knop en niet alleen de gevolgde', () => {
  test('drie goede knoppen geven geen gebrek, en alle drie zijn gekeurd', () => {
    const c = contextGebreken(DRIE, BASIS);
    assert.equal(c.ok, true, JSON.stringify(c.gebreken));
    assert.equal(c.gekeurd, 3, 'niet elke knop is gekeurd; dan meet deze poort er maar één');
  });

  test('een knop zonder rapportagetype wordt gemeld, ook als hij niet wordt geklikt', () => {
    /* HET GAT IN ÉÉN TOETS: de voetknop werd geklikt en dus gekeurd, de hero
       niet. Nu is het omgekeerd EN worden beide gekeurd. */
    const met = [
      { ...knop(0, 'hero'), href: '/aanvraag/?van=netcongestie' },
      knop(1, 'voet'),
    ];
    const c = contextGebreken(met, BASIS);
    assert.equal(c.ok, false);
    assert.deepEqual(c.gebreken.map((g) => g.index), [0]);
    assert.deepEqual(c.gebreken[0].mist, ['rapportagetype']);
  });

  test('een LEGE parameter is geen parameter', () => {
    /* `?van=&rapportagetype=x` draagt de herkomst niet, en `params.get('van')`
       geeft daar de lege tekst terug — die zou als aanwezig lezen. */
    const c = contextGebreken([{ index: 0, href: '/aanvraag/?van=&rapportagetype=netcongestie' }], BASIS);
    assert.equal(c.ok, false);
    assert.deepEqual(c.gebreken[0].mist, ['van']);
  });

  test('een onleesbare href is een gebrek en geen stilte', () => {
    const c = contextGebreken([{ index: 0, href: null }], 'geen-geldige-basis');
    assert.equal(c.ok, false);
    assert.ok(c.gebreken[0].mist.length >= 1);
  });

  test('de verplichte parameters staan vast en zijn er twee', () => {
    assert.deepEqual([...VERPLICHTE_PARAMETERS], ['van', 'rapportagetype']);
  });
});

/* ========================================================================== */
describe('de reis gebruikt de keuze werkelijk', () => {
  const code = zonderCommentaar(readFileSync(REISPAD, 'utf8'));

  test('browsertest-paginareis.mjs kiest niet meer met .pop()', () => {
    assert.ok(!/querySelectorAll\(["'`]a\[data-conversie\]["'`]\)\]\s*\.pop\(\)/.test(code)
      && !/data-conversie[^\n]*\]\.pop\(\)/.test(code),
      'de reis kiest nog met .pop() en volgt dus de voetknop');
    /* EN HET PATROON KAN TREFFEN: op de oude vorm doet het dat wél. */
    assert.ok(/data-conversie[^\n]*\]\.pop\(\)/.test(
      'const a = [...document.querySelectorAll(\'a[data-conversie]\')].pop();',
    ), 'het patroon treft de oude vorm niet; dan meet de regel hierboven niets');
  });

  test('de reis roept kiesConversieknop() en contextGebreken() aan', () => {
    assert.ok(/kiesConversieknop\s*\(/.test(code),
      'de pure keuzefunctie heeft geen aanroeper; dan repareert zij niets');
    assert.ok(/contextGebreken\s*\(/.test(code),
      'de reis keurt niet alle knoppen; dan blijft het bij de gevolgde knop');
  });

  test('de klik gebruikt de index van de gekozen knop', () => {
    assert.ok(/querySelectorAll\("a\[data-conversie\]"\)\[\$\{knop\.index\}\]\.click\(\)/.test(code),
      'de klik hangt niet aan de gekozen index; dan kunnen lezen en klikken uiteenlopen');
  });
});
