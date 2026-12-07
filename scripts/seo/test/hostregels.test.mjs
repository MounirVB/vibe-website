/* ============================================================================
   POORT — ELKE UITGEGEVEN BESTEMMING MOET DOOR DEZE HOST GESERVEERD WORDEN
   ----------------------------------------------------------------------------
   De conversie-integratie wijst 395 knoppen naar `/aanvraag`. Of die URL werkt,
   hangt van de HOST af, en er staat geen hostingconfiguratie in deze
   repository. Zie scripts/seo/lib/hostregels.mjs voor de metingen waaruit de
   regels zijn afgeleid, en voor de twee Caddy-varianten die alle bekende
   productiefeiten reproduceren.

   DEZE POORT LEGT ELKE ctaUrl TEGEN DE WERKELIJKE BESTANDSBOOM, onder BEIDE
   varianten. Een bestemming die 404 zou geven, valt hier om — en niet bij een
   bezoeker die op een knop heeft geklikt.

   WAT DEZE POORT NIET KAN. Hij meet de boom in deze werkmap en niet wat er op
   `main` staat. Gemeten op 1 december 2026: `/aanvraag` geeft op
   www.vibeenergy.nl 404, en `git ls-tree -r origin/main` geeft nul bestanden
   onder `aanvraag/`. Dat is een UITROLVOORWAARDE en geen hostingrisico; zij
   staat in docs/RELEASE-VOORWAARDEN.md met de procedure en de terugval.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { WORTEL, conversieOverzicht, BESTEMMING } from '../conversie.mjs';
import { serveert, komtAan, HOSTVARIANT, UITKOMST } from '../lib/hostregels.mjs';

/* De webroot is de REPOWORTEL — gemeten en vastgelegd in
   intelligence/docs/PRODUCTIE.md: "de repowortel is de webroot, en de
   gegenereerde HTML staat gecommit". */
const bestaat = (p) => existsSync(join(WORTEL, p));
const isMap = (p) => { try { return statSync(join(WORTEL, p)).isDirectory(); } catch { return false; } };
const OPTIES = (variant) => ({ bestaat, isMap, variant });

describe('de regels reproduceren de gemeten productiefeiten', () => {
  test('/contact geeft een bestand en /contact/ geeft 404', () => {
    /* Gemeten op productie op 9 november 2026 (zie de kop van 404.html) en
       gereproduceerd met Caddy 2.11.7 op deze machine. De slash-vorm zoekt
       `contact/.html` en dat bestaat niet. */
    for (const variant of Object.values(HOSTVARIANT)) {
      assert.equal(serveert('/contact', OPTIES(variant)).uitkomst, UITKOMST.BESTAND);
      assert.equal(serveert('/contact/', OPTIES(variant)).uitkomst, UITKOMST.VIERNULVIER,
        `onder ${variant} hoort /contact/ 404 te geven; dat is op productie gemeten`);
    }
  });

  test('een onbekend pad geeft 404 en geen bestand', () => {
    for (const variant of Object.values(HOSTVARIANT)) {
      assert.equal(serveert('/dit-pad-bestaat-niet', OPTIES(variant)).uitkomst, UITKOMST.VIERNULVIER);
    }
  });

  test('de wortel geeft index.html', () => {
    const u = serveert('/', OPTIES(HOSTVARIANT.MET_DIRECTORY_INDEX));
    assert.equal(u.uitkomst, UITKOMST.BESTAND);
    assert.equal(u.bestand, 'index.html');
  });

  test('de querystring en het anker doen niet mee', () => {
    /* Een statische host kijkt alleen naar het pad. Gemeten: dezelfde 200 met
       en zonder parameters. Dat is ook de reden dat de attributie een
       doorverwijzing overleeft. */
    const kaal = serveert('/netcongestie', OPTIES(HOSTVARIANT.MET_DIRECTORY_INDEX));
    const metAlles = serveert('/netcongestie?a=1&b=2#ergens', OPTIES(HOSTVARIANT.MET_DIRECTORY_INDEX));
    assert.deepEqual(metAlles, kaal);
  });
});

describe('de bestemming van de conversieketen', () => {
  test('/aanvraag komt onder BEIDE varianten aan', () => {
    /* Onder A direct met een bestand, onder B via een 308 naar de slash-vorm.
       Gemeten met Caddy: de 308 behoudt de volledige querystring, inclusief
       `van` en `rapportagetype`. */
    const a = serveert(`/${BESTEMMING.route}`, OPTIES(HOSTVARIANT.MET_DIRECTORY_INDEX));
    assert.equal(a.uitkomst, UITKOMST.BESTAND);
    assert.equal(a.bestand, 'aanvraag/index.html');

    const b = serveert(`/${BESTEMMING.route}`, OPTIES(HOSTVARIANT.ZONDER_DIRECTORY_INDEX));
    assert.equal(b.uitkomst, UITKOMST.DOORVERWIJZING);
    assert.equal(b.naar, `/${BESTEMMING.route}/`);
    assert.equal(b.bestand, 'aanvraag/index.html');

    assert.ok(komtAan(`/${BESTEMMING.route}`, OPTIES(HOSTVARIANT.MET_DIRECTORY_INDEX)));
    assert.ok(komtAan(`/${BESTEMMING.route}`, OPTIES(HOSTVARIANT.ZONDER_DIRECTORY_INDEX)));
  });

  test('en de slash-vorm ook — anders zou de 308 van variant B op een 404 landen', () => {
    for (const variant of Object.values(HOSTVARIANT)) {
      const u = serveert(`/${BESTEMMING.route}/`, OPTIES(variant));
      assert.equal(u.uitkomst, UITKOMST.BESTAND,
        `onder ${variant} landt de doorverwijzing op ${u.uitkomst}`);
    }
  });

  test('ELKE uitgegeven ctaUrl komt aan, onder beide varianten', () => {
    const alle = conversieOverzicht();
    assert.ok(alle.length > 400, `er zijn maar ${alle.length} routes; dan meet deze poort te weinig`);

    const stuk = [];
    for (const r of alle) {
      for (const variant of Object.values(HOSTVARIANT)) {
        if (!komtAan(r.ctaUrl, OPTIES(variant))) {
          const u = serveert(r.ctaUrl, OPTIES(variant));
          stuk.push(`${r.url} -> ${r.ctaUrl.split('?')[0]} (${variant}: ${u.waarom || u.uitkomst})`);
        }
      }
    }
    assert.deepEqual(stuk.slice(0, 10), [],
      `${stuk.length} knoppen wijzen naar een pad dat deze host niet serveert. Dat wordt een 404 `
      + `voor een bezoeker die geklikt heeft. Eerste: ${stuk.slice(0, 10).join(' | ')}`);
  });

  test('en de secundaire knop ook, waar die er is', () => {
    const stuk = [];
    for (const r of conversieOverzicht()) {
      const href = r.secundair?.href;
      if (!href || /^https?:/.test(href)) continue;
      if (!komtAan(href, OPTIES(HOSTVARIANT.ZONDER_DIRECTORY_INDEX))) {
        stuk.push(`${r.url} -> ${href}`);
      }
    }
    assert.deepEqual(stuk.slice(0, 10), [],
      `${stuk.length} secundaire knoppen wijzen naar een pad dat de host niet serveert: `
      + stuk.slice(0, 10).join(' | '));
  });
});

describe('de uitrolvoorwaarde staat opgeschreven', () => {
  test('docs/RELEASE-VOORWAARDEN.md bestaat en noemt /aanvraag', () => {
    /* Gemeten: /aanvraag geeft op productie 404 omdat `aanvraag/` niet op
       origin/main staat. Dat is niet met code te repareren en hoort dus als
       voorwaarde met procedure en terugval te zijn vastgelegd — §7 van de
       vervolgopdracht vraagt dat met zoveel woorden. */
    const pad = join(WORTEL, 'docs', 'RELEASE-VOORWAARDEN.md');
    assert.ok(existsSync(pad), 'docs/RELEASE-VOORWAARDEN.md ontbreekt');
    const txt = readFileSync(pad, 'utf8');
    assert.match(txt, /\/aanvraag/, 'de voorwaarde over /aanvraag hoort erin te staan');
    assert.match(txt, /terugval|rollback/i, 'een voorwaarde zonder terugval is geen procedure');
    assert.match(txt, /404/, 'de gemeten uitkomst hoort erbij');
  });
});
