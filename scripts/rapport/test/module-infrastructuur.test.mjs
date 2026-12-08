/* ============================================================================
   MODULE INFRASTRUCTUUR — TESTS
   ----------------------------------------------------------------------------
   DEZE MODULE HAD NUL TOETSEN. Gemeten: 140 toetsbestanden, nul die
   `infrastructuurModule()` aanroepen, en één bestand dat hem aanriep — de
   module zelf. Twaalf van de veertien uitgeleverde rapportages dragen hem met
   een gevulde tabel.

   WAT ER STUK WAS. `m.bronnen` werd gebouwd uit
   `v.bron?.naam || v.netbeheerder_naam`, en GEEN van de 39 posten in
   `data/netbeheerders/transportvormen.json` draagt een van die velden — `bron`
   is daar `{url, opgehaald, http_status, bytes, datum_bron}`. `.filter(Boolean)`
   maakte daar stil een lege lijst van. `m.bronnen` was dus altijd `[]`, de
   licentiepoort zag nul bronnen en gaf PASS, en het klantdocument droeg twee
   productnamen met een beschikbaarheidsuitspraak zonder enige bronopgave.

   WELK RECHT ER WEL IS VASTGELEGD. Geen post in `RECHTEN` (gemeten: 15
   sleutels, geen transportvormenregister). Het enige vastgelegde recht staat
   als `BUITEN_RECHTEN.transportvormenregister` in
   `scripts/authority/producten/licentiepoort.mjs` met `uitkomst: ONBEVESTIGD`,
   `publiek: false`, `credit: null` en één voorwaarde: elke voorwaarde in het
   product is een LETTERLIJK citaat van de gemeten pagina met de URL en de
   ophaaldatum eronder, en nooit een samenvatting die als uitspraak van de
   netbeheerder kan lezen.

   DAAROM DE TWEEDE KEUZE VAN DE BRON- EN BEWIJSREGEL: een expliciete
   ONZEKERHEID. De bron is gemeten (39 van 39 posten dragen `bron.url` en
   `bron.opgehaald`), dus een alternatieve bron is niet nodig; de module
   leeghalen zou twaalf rapportages leeghalen; er wordt niets berekend, dus er
   is geen berekening om te weigeren.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  infrastructuurModule, _gemetenPaginasVoorTests as gemetenPaginas,
} from '../module-infrastructuur.mjs';
import { toetsLicenties, sleutelVoor } from '../licentiepoort.mjs';
import { RECHTEN } from '../bronnen.mjs';
import { MODULESTATUS } from '../modules.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const REGISTER = join(HIER, '..', '..', '..', 'data', 'netbeheerders', 'transportvormen.json');

/* Drie gemeenten met een vastgestelde netbeheerder, elk een andere: Rotterdam
   (Stedin), Arnhem (Liander) en Nijmegen (Liander). De vierde is er een
   zonder lokale vormen, en die hoort ook een bron te dragen. */
const ROTTERDAM = { gemeente: { gemeentecode: '0599', naam: 'Rotterdam' } };
const ARNHEM = { gemeente: { gemeentecode: '0202', naam: 'Arnhem' } };
const NIJMEGEN = { gemeente: { gemeentecode: '0268', naam: 'Nijmegen' } };

const ALLE_CREDITS = Object.values(RECHTEN)
  .map((r) => r.credit_print || r.credit).filter(Boolean).join(' · ');

const kernTabel = (m) => (m.blokken || []).find((b) => b.soort === 'tabel');

describe('de module draagt de bron die het register WEL heeft', () => {
  for (const [naam, feiten] of [['Rotterdam', ROTTERDAM], ['Arnhem', ARNHEM], ['Nijmegen', NIJMEGEN]]) {
    test(`${naam}: m.bronnen is niet leeg bij een gevulde module`, () => {
      const m = infrastructuurModule(feiten);
      assert.equal(m.status, MODULESTATUS.GEREED);
      assert.ok(m.bronnen.length > 0, `m.bronnen = ${JSON.stringify(m.bronnen)}`);
    });

    test(`${naam}: elke bronnaam draagt een URL en een ophaaldatum`, () => {
      const m = infrastructuurModule(feiten);
      assert.ok(m.bronnen.length > 0, 'zonder bronnen toetst deze lus niets');
      for (const b of m.bronnen) {
        assert.match(b, /https?:\/\/\S+/, `bron zonder URL: ${b}`);
        assert.match(b, /\b20\d\d-\d\d-\d\d\b/, `bron zonder ophaaldatum: ${b}`);
      }
    });

    test(`${naam}: geen bronnaam draagt het woord 'netbeheerder'`, () => {
      /* Zou hij dat doen, dan valt hij via `/netbeheerder/i` op
         `netbeheerder_register` en stond de licentie van de GEBIEDENafleiding
         onder de voorwaarden van een netbeheerderpagina. Dat is de
         mis-toeschrijving waar de Authority-kant bij naam voor waarschuwt. */
      const m = infrastructuurModule(feiten);
      assert.ok(m.bronnen.length > 0, 'zonder bronnen toetst deze lus niets');
      for (const b of m.bronnen) {
        assert.ok(!/netbeheerder/i.test(b), `bronnaam noemt 'netbeheerder': ${b}`);
        assert.notEqual(sleutelVoor(b), 'netbeheerder_register', b);
      }
    });

    test(`${naam}: de licentiepoort kent elke bronnaam`, () => {
      const m = infrastructuurModule(feiten);
      assert.ok(m.bronnen.length > 0, 'zonder bronnen toetst deze lus niets');
      for (const b of m.bronnen) {
        assert.equal(sleutelVoor(b), '_gemeten_pagina', `onbekende bronnaam: ${b}`);
      }
    });
  }
});

describe('de URL en de meetdatum staan NAAST de bewering, in de kern', () => {
  test('de kerntabel draagt in haar voet elke gemeten pagina met de datum', () => {
    /* render.mjs stelt zelf de regel: "WAT ER NOOIT NAAR DE BIJLAGE MAG: een
       bronvermelding, een voorbehoud of een beperking." Gemeten vóór deze
       reparatie: kern 0 treffers op de bron-URL, bijlage 2 tot 4. */
    const m = infrastructuurModule(ROTTERDAM);
    const t = kernTabel(m);
    assert.ok(t, 'de module heeft geen kerntabel');
    assert.ok(t.voet, 'de kerntabel heeft geen voet');
    assert.match(t.voet, /https?:\/\/\S+/, t.voet);
    assert.match(t.voet, /\b20\d\d-\d\d-\d\d\b/, t.voet);
  });

  test('de voet zegt dat dit ONZE lezing is en geen uitspraak van de netbeheerder', () => {
    const m = infrastructuurModule(ROTTERDAM);
    const t = kernTabel(m);
    assert.match(t.voet, /onze lezing/i, t.voet);
  });

  test('de voet zegt dat er geen licentieverklaring is gemeten', () => {
    /* `credit: null` in de enige vastgelegde post. Een credit die er niet is,
       mag niet worden afgedrukt; dát er geen is, hoort de lezer te weten. */
    const m = infrastructuurModule(ROTTERDAM);
    assert.match(kernTabel(m).voet, /licentieverklaring/i);
  });

  test('de statuskolom heet niet langer een uitspraak van de netbeheerder', () => {
    const m = infrastructuurModule(ROTTERDAM);
    const t = kernTabel(m);
    assert.ok(t.kolommen.some((k) => /onze/i.test(k)),
      `geen kolom die de herkomst benoemt: ${JSON.stringify(t.kolommen)}`);
  });
});

describe('één pagina voor meer netbeheerders wordt niet aan één toegeschreven', () => {
  test('de ATO-rij van een Stedin-gebied noemt dat haar pagina er één van vijf dekt', () => {
    /* GEMETEN: `ato_regulier` dekt liander, enexis, stedin, westland_infra en
       coteq en draagt één bron — een liander.nl-pagina. De bijlage van een
       Stedin-rapport schreef die rij daarmee aan Liander toe. */
    const d = JSON.parse(readFileSync(REGISTER, 'utf8'));
    const ato = d.transportvormen.find((v) => v.sleutel === 'ato_regulier');
    assert.ok(Array.isArray(ato.netbeheerders) && ato.netbeheerders.length > 1,
      'deze toets heeft alleen zin zolang ato_regulier meer netbeheerders dekt');

    const m = infrastructuurModule(ROTTERDAM);
    const bijlage = m.bijlage.blokken.find((b) => /Alle vastgelegde transportvormen/.test(b.kop || ''));
    const rij = bijlage.rijen.find((r) => String(r[0]).includes('Aansluit- en transportovereenkomst'));
    assert.ok(rij, 'de ATO-rij staat niet in de bijlage');
    const cel = rij.join(' ');
    assert.match(cel, new RegExp(`${ato.netbeheerders.length}`),
      `de rij noemt niet dat deze ene pagina ${ato.netbeheerders.length} netbeheerders dekt: ${cel}`);
  });
});

describe('een vorm zonder URL of zonder datum werpt in plaats van stil te verdwijnen', () => {
  /* DEZE VIER TOETSEN ZIJN ER OMDAT HET REGISTER VANDAAG GEEN ENKELE ZO'N VORM
     HEEFT. 39 van de 39 posten dragen beide velden, dus geen enkel echt
     gegeven raakt deze weigering — en in een gerichte mutatieproef overleefde
     `if (!url || !opgehaald)` → `if (false)` daarom ALLE toetsen. Dan was de
     stille filtering die hier is gerepareerd, gewoon terug. */
  const goed = { sleutel: 'proef', naam: 'Proefvorm', bron: { url: 'https://voorbeeld.nl/a', opgehaald: '2026-11-30' } };

  test('zonder bron.url wordt er geen bewering gebouwd', () => {
    assert.throws(
      () => gemetenPaginas([{ ...goed, bron: { opgehaald: '2026-11-30' } }]),
      /bron\.url/,
    );
  });

  test('zonder bron.opgehaald wordt er geen bewering gebouwd', () => {
    assert.throws(
      () => gemetenPaginas([{ ...goed, bron: { url: 'https://voorbeeld.nl/a' } }]),
      /bron\.opgehaald/,
    );
  });

  test('een LEGE url of datum is geen url of datum', () => {
    assert.throws(() => gemetenPaginas([{ ...goed, bron: { url: '', opgehaald: '2026-11-30' } }]), /bron\.url/);
    assert.throws(() => gemetenPaginas([{ ...goed, bron: { url: 'https://voorbeeld.nl/a', opgehaald: '' } }]), /bron\.opgehaald/);
    assert.throws(() => gemetenPaginas([{ ...goed, bron: undefined }]), /bron\.url/);
  });

  test('twee vormen op dezelfde pagina leveren één bron op', () => {
    const p = gemetenPaginas([goed, { ...goed, sleutel: 'tweede' }]);
    assert.equal(p.length, 1);
    assert.deepEqual(p[0], { url: 'https://voorbeeld.nl/a', opgehaald: '2026-11-30' });
  });

  test('de voet van de bijlagetabel belooft dat elke regel die twee draagt', () => {
    const m = infrastructuurModule(ROTTERDAM);
    const bijlage = m.bijlage.blokken.find((b) => /Alle vastgelegde transportvormen/.test(b.kop || ''));
    assert.match(bijlage.voet, /URL/);
    for (const r of bijlage.rijen) {
      assert.match(r.join(' '), /https?:\/\//, `rij zonder URL: ${JSON.stringify(r)}`);
      assert.match(r.join(' '), /\b20\d\d-\d\d-\d\d\b/, `rij zonder datum: ${JSON.stringify(r)}`);
    }
  });

  test('elke post in het register draagt werkelijk een URL en een ophaaldatum', () => {
    /* De belofte van die voet, op de bron zelf gemeten. Zou hij ooit niet
       meer kloppen, dan hoort deze toets rood te worden en niet de module
       stil een bron weg te filteren. */
    const d = JSON.parse(readFileSync(REGISTER, 'utf8'));
    for (const v of d.transportvormen) {
      assert.ok(v.bron?.url, `${v.sleutel} heeft geen bron.url`);
      assert.ok(v.bron?.opgehaald, `${v.sleutel} heeft geen bron.opgehaald`);
    }
  });
});

describe('de module komt door de licentiepoort, met bron en al', () => {
  test('L4 vuurt niet meer, en de poort ziet de eigen meting', () => {
    /* HET DOCUMENT WORDT HIER NAGEBOUWD UIT DE TWEE PLEKKEN DIE `render.mjs`
       ERVOOR GEBRUIKT: de voet van de kerntabel, en de tabel "Gebruikte
       bronnen", die hij vult uit `m.bronnen`. De voet dekt de pagina's achter
       de KERNtabel; de bijlagepagina's komen via `m.bronnen` in het
       kerndocument terecht. De volledige keten op het echte document staat in
       de CLI-uitslag; deze toets legt de poort op de module. */
    const m = infrastructuurModule(ROTTERDAM);
    const t = kernTabel(m);
    const html = `${ALLE_CREDITS} <p>${t.voet}</p><p>${m.bronnen.join('; ')}</p>`;
    const u = toetsLicenties({ status: 'GEREED', modules: [m] }, html);
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen, null, 1));
    assert.ok(u.getoetst > 0, 'de poort toetste nul bronnen — dan bewijst de PASS niets');
    assert.equal(u.gemeten.eigen_metingen, m.bronnen.length);
    assert.equal(u.gemeten.zonder_bron, 0);
  });

  test('zonder de voet in het document faalt de poort op de navolgbaarheid', () => {
    /* De bron mag niet alleen in het rapportOBJECT staan: zonder de URL en de
       datum in de tekst die de klant leest, is de bewering niet na te gaan. */
    const m = infrastructuurModule(ROTTERDAM);
    const u = toetsLicenties({ status: 'GEREED', modules: [m] }, ALLE_CREDITS);
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((b) => b.code === 'L5'), JSON.stringify(u.bevindingen));
  });
});

describe('een lege module blijft leeg, met een reden en zonder bron', () => {
  test('zonder gemeente is de module LEEG', () => {
    const m = infrastructuurModule({ gemeente: {} });
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.deepEqual(m.bronnen, []);
    assert.ok(m.waarom);
  });

  test('een onbekende gemeentecode levert geen verzonnen bron op', () => {
    const m = infrastructuurModule({ gemeente: { gemeentecode: '9999', naam: 'Nergens' } });
    for (const b of m.bronnen) assert.match(b, /https?:\/\//, b);
  });
});

describe('de kernreden is onze lezing en nooit een afgekapt citaat', () => {
  test('geen enkele kerncel kapt een aangehaald fragment af', () => {
    /* `voorwaarden` draagt volgens het register zelf "alleen voorwaarden die
       LETTERLIJK op de gemeten pagina staan". Een afgekapte letterlijke
       voorwaarde is precies de samenvatting die de enige vastgelegde
       voorwaarde verbiedt. */
    for (const feiten of [ROTTERDAM, ARNHEM, NIJMEGEN]) {
      const m = infrastructuurModule(feiten);
      for (const b of m.blokken) {
        for (const r of b.rijen || []) {
          for (const cel of r) {
            const s = String(cel);
            if (!s.endsWith('…')) continue;
            for (const teken of ["'", '"', '‘', '“']) {
              const open = (s.match(new RegExp(teken, 'g')) || []).length;
              assert.equal(open % 2, 0, `afgekapt binnen een aanhaling: ${s}`);
            }
          }
        }
      }
    }
  });
});
