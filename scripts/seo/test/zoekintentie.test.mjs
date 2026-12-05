/* ============================================================================
   BUNDEL — DE ZOEKINTENTIE (§63-klasse ZOEKINTENTIE)
   ----------------------------------------------------------------------------
   WAT HIER WORDT GEMETEN, EN WAAROM DE BESTAANDE BUNDEL DAT NIET DEED.

   De zoekintentie van een pagina staat in `data/seo/paginaclassificatie.json`
   als `intentie_primair`, `intentie_secundair` en `intentie_bron`. Die drie
   velden worden door `scripts/seo/classificeer.mjs::intentieVoor()` afgeleid,
   en de regel daar is een KOPPELING: staat de route in
   `data/seo/nationaal-doel.json` met een veld `bezit`, dan is dát de
   zoekintentie die de route in deze repository bezit; staat hij er niet, dan
   valt de afleiding terug op de titel van de pagina en zegt dat ook in
   `intentie_bron`.

   GEMETEN OP 5 DECEMBER 2026, met de mutatie `const bezit = null`:
   `scripts/seo/test/classificatie.test.mjs` werd rood, maar uitsluitend op de
   toets 'het bestand op schijf is gelijk aan een verse run van de generator'
   (20 van 21 groen). Dat is een REPRODUCEERBAARHEIDStoets: hij vangt elke
   wijziging in de generator en zegt niets over de zoekintentie. Wie na zo'n
   wijziging het JSON-bestand opnieuw genereert, krijgt een groene suite met
   een verbroken koppeling. `commerciele-intentie.test.mjs` (40/40) en
   `conversie.test.mjs` (47/47) bleven groen: zij lezen het GECOMMITTE bestand.

   Deze bundel meet daarom de koppeling zelf, aan BEIDE kanten — zonder
   registerpost de titel, met registerpost het register — en op een VERSE run,
   niet op het bestand op schijf.

   Draaien:  node --test scripts/seo/test/zoekintentie.test.mjs
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { WORTEL, classificeerAlles } from '../classificeer.mjs';

const BRON_REGISTER = 'data/seo/nationaal-doel.json, veld bezit';
const BRON_TITEL = 'de titel van de pagina; deze route staat niet in nationaal-doel.json';

const doel = JSON.parse(readFileSync(join(WORTEL, 'data', 'seo', 'nationaal-doel.json'), 'utf8'));
const bezitPerRoute = new Map(
  [...doel.bestaand, ...doel.nieuw].filter((r) => r.bezit).map((r) => [r.route, r.bezit]),
);

/* EEN VERSE RUN, want het bestand op schijf is uitvoer en geen bron. */
const paginas = classificeerAlles();
const route = (p) => (p.url === '/' ? '' : p.url.replace(/^\//, ''));
const perRoute = new Map(paginas.map((p) => [route(p), p]));

test('elke route die het register BEZIT, draagt die zoekintentie uit dat register', () => {
  let gemeten = 0;
  for (const [r, bezit] of bezitPerRoute) {
    const p = perRoute.get(r);
    /* Het register noemt ook routes met status NIEUW die nog geen pagina zijn.
       Die zijn hier niets te meten — dat is iets anders dan een afwijking. */
    if (!p) continue;
    gemeten += 1;
    const delen = bezit.split('/').map((s) => s.trim()).filter(Boolean);
    assert.equal(p.intentie_primair, delen[0],
      `${p.url}: intentie_primair is "${p.intentie_primair}" en het register bezit "${bezit}"`);
    assert.deepEqual(p.intentie_secundair, delen.slice(1),
      `${p.url}: de secundaire intenties volgen het register niet`);
    assert.equal(p.intentie_bron, BRON_REGISTER,
      `${p.url}: de bron noemt het register niet maar "${p.intentie_bron}"`);
  }
  assert.ok(gemeten > 40,
    `er zijn maar ${gemeten} routes met een registerbezit gemeten; dan meet deze toets niets`);
});

test('een route die het register NIET bezit, valt terug op de titel en zegt dat', () => {
  /* DE ANDERE KANT VAN DE KOPPELING. Zonder deze toets zou een afleiding die
     ALTIJD het register zou willen lezen — of er niets staat of niet — hier
     onopgemerkt blijven, en dan verzint de classificatie een intentie voor een
     route die niemand heeft vastgelegd.

     De vier terugvallen staan in de code en worden alle vier nagelopen: een
     gemeente- of regiopagina, een projectpagina, een doorverwijsstub en de kale
     titel. Elk daarvan noemt zijn eigen bron, en geen van hen mag de bron van
     het register dragen. */
  const gezien = new Map();
  for (const p of paginas) {
    if (bezitPerRoute.has(route(p))) continue;
    assert.notEqual(p.intentie_bron, BRON_REGISTER,
      `${p.url}: staat niet in het register en noemt het register toch als bron`);
    assert.ok(p.intentie_bron && p.intentie_bron.length > 20,
      `${p.url}: de zoekintentie komt uit het niets — intentie_bron is "${p.intentie_bron}"`);
    gezien.set(p.intentie_bron, (gezien.get(p.intentie_bron) || 0) + 1);
  }
  /* De kale titelterugval moet werkelijk voorkomen, anders meet de regel
     hierboven alleen de drie andere takken. */
  assert.ok((gezien.get(BRON_TITEL) || 0) > 0,
    `geen enkele pagina valt terug op de kale titel; bekende bronnen: ${[...gezien.keys()].join(' | ')}`);
  assert.ok(gezien.size >= 3,
    `slechts ${gezien.size} soort(en) terugval gemeten; verwacht de gebieds-, project- en titelvorm`);
});

test('geen pagina mist een zoekintentie, en geen intentie staat los van zijn bron', () => {
  for (const p of paginas) {
    assert.ok(p.intentie_primair, `${p.url}: geen primaire zoekintentie`);
    assert.ok(Array.isArray(p.intentie_secundair), `${p.url}: intentie_secundair is geen lijst`);
    assert.ok(p.intentie_bron, `${p.url}: een zoekintentie zonder bron is een schatting`);
    for (const s of p.intentie_secundair) {
      assert.notEqual(s, p.intentie_primair, `${p.url}: de primaire intentie staat ook in de secundaire`);
    }
  }
});
