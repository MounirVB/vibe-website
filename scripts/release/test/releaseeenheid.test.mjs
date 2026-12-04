/*
  De toets op de CTA-grendel van §19.

  De grendel staat groen: elke bestemming die de pagina's aanwijzen, zit in de
  eenheid. Dat is precies de uitslag die een grendel geeft die niets kan vinden,
  dus staat hier eerst het bewijs dat hij rood wordt — en wel op de TOESTAND DIE
  V1 BESCHRIJFT.

  V1 is gemeten op 1 december 2026 read-only op productie: `/aanvraag` gaf 404,
  en `git ls-tree -r --name-only origin/main | grep -c '^aanvraag/'` gaf 0. De
  eerste geval hieronder bootst precies dat na: 395 knoppen naar een bestemming
  waarvan de eenheid geen enkel bestand draagt.

  En er is een tweede faalvorm die minder in het oog loopt en even erg is: de
  bestanden zitten WEL in de eenheid en de host filtert ze weg. Dan is de
  eenheid compleet en de route toch onbereikbaar. Daar staat geval 2 op.
*/

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  BESTEMMINGEN, aangewezenBestemmingen, inDeEenheid, uitgeslotenDoorDeHost,
  wordtUitgesloten, meet, WORTEL,
} from '../releaseeenheid.mjs';

describe('de huidige eenheid', () => {
  const r = meet();

  test('de pagina\'s wijzen naar bestemmingen, en het zijn er genoeg om iets te meten', () => {
    const aangewezen = aangewezenBestemmingen();
    assert.ok(aangewezen.length >= 4,
      `${aangewezen.length} bestemming(en) gevonden in paginaclassificatie.json. Te weinig — leest `
      + 'de grendel `cta_actueel` nog? Zonder bestemmingen meet hij niets en staat hij altijd groen.');
    const aanvraag = aangewezen.find((a) => a.route === 'aanvraag');
    assert.ok(aanvraag, 'geen enkele knop wijst naar /aanvraag; dat is de bestemming waar V1 over gaat');
    assert.ok(aanvraag.knoppen >= 300,
      `${aanvraag.knoppen} knop(pen) naar /aanvraag. V1 noemt 395; is dit getal sterk gedaald, dan is `
      + 'de conversie-integratie niet gedraaid — zie poort 19 van audit.mjs.');
  });

  test('geen enkele bestemming zou na uitrol 404 geven', () => {
    const slecht = r.regels
      .filter((g) => g.stand === 'ONTBREEKT_IN_DE_EENHEID' || g.stand === 'WEGGEFILTERD_DOOR_DE_HOST')
      .map((g) => `${g.route}: ${g.waarom}`);
    assert.deepEqual(slecht, [], 'een bestemming die de pagina\'s aanwijzen, zit niet in deze eenheid');
  });

  test('de uitsluitlijst van de host is GEVONDEN en niet stil leeg', () => {
    /* Een lege lijst zou elke wegfiltercontrole groen maken. Het verschil
       tussen "er wordt niets uitgesloten" en "ik heb de lijst niet gevonden" is
       hier het verschil tussen een meting en niets. */
    assert.equal(r.host_uitsluitlijst_gevonden, true,
      'railpack.json is niet gevonden; dan is de controle op wegfilteren NIET GEDRAAID');
    assert.ok(r.host_patronen.length >= 5,
      `de host sluit ${r.host_patronen.length} pad(en) uit. PRODUCTIE.md beschrijft zeven mappen; `
      + 'vindt de lezer er bijna niets, dan leest hij de verkeerde sleutel.');
  });

  test('aanvraag/ wordt NIET door de host uitgesloten', () => {
    /* Het concrete geval achter geval 2 hieronder. */
    assert.equal(wordtUitgesloten('aanvraag', r.host_patronen), null,
      'de host sluit aanvraag/ uit van de webroot. Dan zijn de bestanden gecommit en de route '
      + 'toch 404 — precies de uitkomst die V1 beschrijft, langs een andere weg.');
  });
});

describe('de grendel wordt rood op de toestand die V1 beschrijft', () => {
  test('geval 1 · 395 knoppen naar een bestemming die de eenheid niet draagt', () => {
    /* De V1-toestand, nagebootst door de bestemming naar een pad te laten
       wijzen dat git niet volgt. Dat is wat `origin/main` op 1 december was. */
    const bestanden = inDeEenheid('aanvraag-bestaat-niet-in-deze-eenheid');
    assert.deepEqual(bestanden, [],
      'git volgt een pad dat niet hoort te bestaan; dan meet dit geval iets anders');

    /* En de echte map wordt wél gevolgd — zonder die spiegel bewijst het geval
       hierboven alleen dat een verzonnen pad niet bestaat. */
    const echt = inDeEenheid('aanvraag');
    assert.ok(echt.length >= 1,
      'git volgt geen enkel bestand onder aanvraag/. Dan is V1 nog niet opgelost en hoort de '
      + 'grendel rood te staan — werk dan deze toets bij met de gemeten stand.');
  });

  test('geval 2 · de bestanden zitten erin en de host filtert ze weg', () => {
    /* De minder opvallende faalvorm. Hij wordt hier op de FUNCTIE gemeten en
       niet door railpack.json te veranderen: deze toets hoort de
       hostconfiguratie niet aan te raken. */
    assert.equal(wordtUitgesloten('aanvraag', ['aanvraag']), 'aanvraag',
      'een exacte uitsluiting van aanvraag/ wordt niet gezien');
    assert.equal(wordtUitgesloten('aanvraag', ['aanvraag/**']), 'aanvraag/**',
      'een uitsluiting met /** wordt niet gezien');
    assert.equal(wordtUitgesloten('aanvraag', ['/aanvraag/']), '/aanvraag/',
      'een uitsluiting met leidende en volgende streep wordt niet gezien');
    assert.equal(wordtUitgesloten('energieadvies.html', ['energieadvies.html']), 'energieadvies.html');
  });

  test('geval 2b · een buurpad met dezelfde beginletters wordt NIET uitgesloten', () => {
    /* De spiegel van geval 2: zou de vergelijking op prefix werken, dan zou
       `aanvraag-archief/` de route `aanvraag` laten blokkeren en meldt de
       grendel een gat dat er niet is. */
    assert.equal(wordtUitgesloten('aanvraag', ['aanvraagarchief']), null);
    assert.equal(wordtUitgesloten('aanvraag', ['docs', 'scripts', 'uitvoer']), null);
  });

  test('geval 3 · een bestemming die niet beschreven is, geldt niet stil als goed', () => {
    const r = meet();
    const onbekend = r.regels.filter((g) => g.soort === 'ONBEKENDE_BESTEMMING');
    for (const g of onbekend) {
      assert.ok(['AANWEZIG', 'NIET_GEMETEN'].includes(g.stand),
        `${g.route} draagt stand ${g.stand}; een niet-beschreven bestemming hoort AANWEZIG of `
        + 'NIET_GEMETEN te zijn en nooit stil als gecontroleerd te lezen');
      assert.ok(g.waarom.includes('niet in BESTEMMINGEN beschreven'),
        `${g.route} zegt niet dat zij niet beschreven is`);
    }
    assert.ok(onbekend.length >= 1,
      'er is geen enkele niet-beschreven bestemming. Dat kan — zijn ze alle vijf beschreven, werk '
      + 'dan BESTEMMINGEN en deze toets in dezelfde beweging bij.');
  });
});

describe('de grendel deployt niet', () => {
  test('er staat geen schrijfactie en geen netwerkverzoek in', () => {
    /* §5 staat productiedeployment en push niet toe zonder bevoegdheid. Dat
       staat in de kop van de grendel, en een kop is geen bewijs: dit meet de
       CODE. */
    const bron = readFileSync(resolve(WORTEL, 'scripts/release/releaseeenheid.mjs'), 'utf8');
    const code = bron
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .split('\n').map((r) => r.replace(/(^|[^:])\/\/.*$/, '$1')).join('\n');

    for (const verboden of ['writeFileSync', 'appendFileSync', 'rmSync', 'unlinkSync', 'mkdirSync', 'fetch(', 'request(']) {
      assert.ok(!code.includes(verboden),
        `de grendel gebruikt ${verboden}; hij hoort alleen te lezen en te weigeren`);
    }
    /* En de git-aanroepen moeten alle LEZEND zijn. `ls-files` en `rev-parse`
       veranderen niets; `push`, `commit`, `checkout` en `branch` wel. */
    for (const m of code.matchAll(/execFileSync\(\s*'git'\s*,\s*\[\s*'([a-z-]+)'/g)) {
      assert.ok(['ls-files', 'ls-tree', 'rev-parse', 'status', 'log', 'show'].includes(m[1]),
        `de grendel draait 'git ${m[1]}'; dat is geen leesopdracht`);
    }
  });

  test('BESTEMMINGEN beschrijft per bestemming wat zij is', () => {
    assert.ok(BESTEMMINGEN.length >= 4);
    for (const b of BESTEMMINGEN) {
      assert.ok(b.route, 'een bestemming zonder route');
      assert.ok(b.wat && b.wat.length > 15, `${b.route} zegt niet wat zij is`);
      assert.ok(b.extern === true || b.pad, `${b.route} is niet extern en noemt geen pad`);
    }
  });
});

describe('de uitsluitlijst wordt gelezen en niet geraden', () => {
  test('zij komt uit railpack.json en vindt de echte patronen', () => {
    const h = uitgeslotenDoorDeHost();
    assert.equal(h.gevonden, true);
    /* De zeven mappen die PRODUCTIE.md noemt. Zij staan hier als eigenschap en
       niet als getal: vindt de lezer er geen van, dan leest hij de verkeerde
       sleutel en is elke wegfiltercontrole leeg. */
    const genormaliseerd = h.patronen.map((p) => p.replace(/^\.?\//, '').replace(/\/?\*+$/, '').replace(/\/$/, ''));
    for (const map of ['api', 'docs', 'scripts', 'uitvoer']) {
      assert.ok(genormaliseerd.includes(map),
        `'${map}' staat niet in de gelezen uitsluitlijst: ${h.patronen.join(', ')}`);
    }
  });
});
