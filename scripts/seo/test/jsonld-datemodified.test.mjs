/* ============================================================================
   TOETS — DE ACTUALITEITSDATUM IN DE JSON-LD VAN DE HANDGESCHREVEN PAGINA'S
   ----------------------------------------------------------------------------
     node --test scripts/seo/test/jsonld-datemodified.test.mjs

   HET GAT, GEMETEN OP 4 DECEMBER 2026 over deze werkboom: 454
   HTML-bestanden, 431 met een ld+json-blok, 396 met `dateModified`. De 35
   zonder waren alle handgeschreven wortelpagina's.
   `scripts/seo/herstel-bestaand.mjs` gaf hun WebPage-knoop `gewijzigd: null`
   mee en `lib/schema.mjs:121` zet het veld alleen bij een waarde. §25 noemt
   actualiteitsdatums met zoveel woorden.

   WAT DEZE BUNDEL METHODISCH DOET. Zij meet twee dingen apart:

     1 DE FUNCTIE. `zetDateModified()` en `zonderDatestempel()` zijn puur en
       worden met hun randgevallen geproefd: geen blok, geen WebPage-knoop,
       een datum die er al staat, een datum die wordt gewist, en een blok met
       een ontsnapte `<\/`.
     2 DE KOPPELING, en niet de omgeving. Een toets die alleen zou eisen dat
       er ergens een datum staat, zou bij een willekeurig ingetypte datum even
       groen staan. Daarom wordt geëist dat de datum in de HTML GELIJK is aan
       de datum in `data/seo/vingerafdrukken.json` voor diezelfde route —
       hetzelfde grootboek waaruit de sitemap zijn `lastmod` haalt. Lopen die
       twee uiteen, dan spreken de pagina en de sitemap elkaar tegen.

   DE ARTEFACTEN ZELF WORDEN HIER NIET HERSCHREVEN, en de reden staat bij de
   derde groep: de ratel RATEL_ZONDER_DATEMODIFIED in scripts/seo/audit.mjs
   staat op 35 en hoort dan mee omlaag naar 2. Dat bestand valt buiten het
   eigendom van deze werkstroom. De bewerking wordt daarom op de ECHTE
   bestanden in het geheugen uitgevoerd en nagemeten.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { zetDateModified, zonderDatestempel, leesLd, webpaginaKnoop } from '../lib/datestempel.mjs';
import { graaf, organisatie, website, webpagina, kruimelpad } from '../lib/schema.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/* Een pagina met een echt @graph, gebouwd met dezelfde functies als de
   generator — geen verzonnen JSON-vorm die de bron niet kent. */
function pagina({ gewijzigd = null } = {}) {
  const url = 'https://www.vibeenergy.nl/toetspagina';
  const knopen = [
    organisatie(),
    website(),
    webpagina({ url, titel: 'Toetspagina | Vibe Energy', beschrijving: 'een beschrijving', gewijzigd }),
    kruimelpad(url, [{ naam: 'Home', url: 'https://www.vibeenergy.nl/' }, { naam: 'Toetspagina', url }]),
  ];
  return `<!doctype html>\n<head>\n<link rel="canonical" href="${url}">\n`
    + `<script type="application/ld+json">${graaf(knopen)}</script>\n</head>\n<body>x</body>\n`;
}

/* ========================================================================== */
describe('zetDateModified() zet de datum op de WebPage-knoop', () => {
  test('een pagina zonder datum krijgt er een, en alleen op de WebPage-knoop', () => {
    const uit = zetDateModified(pagina(), '2026-10-28');
    assert.equal(uit.gewijzigd, true);
    const g = leesLd(uit.html);
    assert.ok(g, 'het blok hoort leesbaar te blijven');
    assert.equal(webpaginaKnoop(g.graaf).dateModified, '2026-10-28');
    const anderen = g.graaf['@graph'].filter((k) => !String(k['@id']).endsWith('#webpage'));
    for (const k of anderen) {
      assert.equal(k.dateModified, undefined,
        `${k['@type']} draagt een dateModified; die hoort alleen op de WebPage-knoop`);
    }
  });

  test('de datum staat ACHTERAAN de knoop, net als bij de generator', () => {
    /* Anders geven een gegenereerde en een herstelde pagina andere bytes voor
       dezelfde knoop, en dan is een diff tussen de twee wegen onleesbaar. */
    const viaGenerator = leesLd(pagina({ gewijzigd: '2026-10-28' }));
    const viaHerstel = leesLd(zetDateModified(pagina(), '2026-10-28').html);
    assert.deepEqual(
      Object.keys(webpaginaKnoop(viaHerstel.graaf)),
      Object.keys(webpaginaKnoop(viaGenerator.graaf)),
      'de veldvolgorde van de WebPage-knoop wijkt af van die van de generator',
    );
  });

  test('dezelfde datum twee keer zetten verandert niets — idempotent', () => {
    const een = zetDateModified(pagina(), '2026-10-28');
    const twee = zetDateModified(een.html, '2026-10-28');
    assert.equal(twee.gewijzigd, false, 'er was niets te doen en toch meldt hij een wijziging');
    assert.equal(twee.html, een.html);
  });

  test('een ANDERE datum vervangt de bestaande en verdubbelt hem niet', () => {
    const een = zetDateModified(pagina(), '2026-10-28').html;
    const twee = zetDateModified(een, '2026-11-30').html;
    assert.equal((twee.match(/dateModified/g) || []).length, 1, 'de eigenschap staat er twee keer in');
    assert.equal(webpaginaKnoop(leesLd(twee).graaf).dateModified, '2026-11-30');
  });

  test('null WIST de eigenschap in plaats van hem op een lege tekst te zetten', () => {
    /* VALKUIL: een afwezige waarde die als waarde leest. `dateModified: ""`
       is een bewering dat de pagina op de lege datum is gewijzigd. */
    const met = zetDateModified(pagina(), '2026-10-28').html;
    const zonder = zetDateModified(met, null);
    assert.equal(zonder.gewijzigd, true);
    assert.equal(webpaginaKnoop(leesLd(zonder.html).graaf).dateModified, undefined);
    assert.equal(/dateModified/.test(zonder.html), false);
  });

  test('een pagina ZONDER ld+json blijft onaangeroerd', () => {
    const kaal = '<!doctype html>\n<head><title>x</title></head><body>y</body>\n';
    const uit = zetDateModified(kaal, '2026-10-28');
    assert.equal(uit.gewijzigd, false);
    assert.equal(uit.html, kaal);
  });

  test('een blok zonder WebPage-knoop blijft onaangeroerd', () => {
    const alleenOrg = `<script type="application/ld+json">${graaf([organisatie()])}</script>`;
    const uit = zetDateModified(alleenOrg, '2026-10-28');
    assert.equal(uit.gewijzigd, false);
    assert.equal(uit.html, alleenOrg);
  });

  test('de ontsnapping van `</` overleeft heen en terug', () => {
    /* `graaf()` schrijft `<\/` zodat het blok geen `</script>` kan bevatten.
       Wie dat bij het terugparsen niet ongedaan maakt, krijgt een backslash
       in elke URL — en dan is het hele blok stil kapot. */
    const uit = zetDateModified(pagina(), '2026-10-28').html;
    assert.ok(!/https:\\\/\\\//.test(uit), 'een URL draagt een backslash na het bijwerken');
    assert.equal(webpaginaKnoop(leesLd(uit).graaf).url, 'https://www.vibeenergy.nl/toetspagina');
    assert.ok(!/<\/script><\/script>/.test(uit));
  });
});

/* ========================================================================== */
describe('zonderDatestempel() haalt de datum uit de hashinvoer', () => {
  test('een pagina die geen datum draagt verandert niet — het grootboek blijft geldig', () => {
    /* DIT IS DE REDEN DAT DE NORMALISATIE ZO IS GEKOZEN. Zou zij ook iets
       anders strippen, dan zou de hash van elke bestaande rij verschuiven en
       zou deze reparatie 34 lastmod-datums verzetten zonder dat er inhoud
       veranderde. */
    const kaal = pagina();
    assert.equal(zonderDatestempel(kaal), kaal);
  });

  test('een pagina MET datum hasht als dezelfde pagina zonder datum', () => {
    const met = zetDateModified(pagina(), '2026-10-28').html;
    assert.equal(zonderDatestempel(met), pagina(),
      'de genormaliseerde vorm wijkt af van de pagina zonder datum; dan is de hash circulair');
  });

  test('twee verschillende datums geven dezelfde genormaliseerde vorm', () => {
    const a = zetDateModified(pagina(), '2026-10-28').html;
    const b = zetDateModified(pagina(), '2026-11-30').html;
    assert.equal(zonderDatestempel(a), zonderDatestempel(b));
  });

  test('de normalisatie raakt een datum BUITEN de JSON niet aan', () => {
    /* Anders zou een zichtbare "Laatst bijgewerkt"-regel in de tekst uit de
       hashinvoer verdwijnen, en dan ziet het grootboek een echte
       inhoudswijziging niet. */
    const tekst = '<p>dateModified staat hier als woord</p>';
    assert.equal(zonderDatestempel(tekst), tekst);
  });
});

/* ========================================================================== */
describe('de keten is aangesloten op de ECHTE paginas en het ECHTE grootboek', () => {
  /* WAAROM DEZE BUNDEL DE BESTANDEN NIET HERSCHRIJFT.
     De artefacten zelf laten dateren vraagt één coupled constante die buiten
     het eigendom van deze werkstroom valt: `RATEL_ZONDER_DATEMODIFIED` in
     `scripts/seo/audit.mjs` staat op 35 en
     `scripts/geo/test/actualiteitsdatum.test.mjs` eist dat die ratel GELIJK is
     aan de gemeten stand. Gemeten met de reparatie toegepast: 2 in plaats van
     35, en die ratel moet dan mee omlaag. Poort 6 zelf blijft groen (zij
     toetst `hoogstens de ratel`), maar de gelijkheidstoets niet. Daarom meet
     deze bundel de KETEN en niet de uitvoer: zij voert de bewerking in het
     geheugen uit op de werkelijk gecommitte pagina's en het werkelijk
     gecommitte grootboek. Zodra de ratel mee kan, zet
     `node scripts/seo/herstel-bestaand.mjs` de datums er in één keer in.

     HET REGISTER EN HET GROOTBOEK ZIJN BEIDE GECOMMITTE BESTANDEN, dus deze
     meting hangt niet aan de omgeving. */
  const routesPad = resolve(WORTEL, 'data', 'seo', 'routes.json');
  const vingerPad = resolve(WORTEL, 'data', 'seo', 'vingerafdrukken.json');
  const gegenereerdPad = resolve(WORTEL, 'data', 'seo', 'gegenereerd.json');

  test('het register en het grootboek zijn er — anders meet deze bundel niets', () => {
    assert.ok(existsSync(routesPad), 'data/seo/routes.json ontbreekt');
    assert.ok(existsSync(vingerPad), 'data/seo/vingerafdrukken.json ontbreekt');
  });

  const reg = JSON.parse(readFileSync(routesPad, 'utf8'));
  const vingers = JSON.parse(readFileSync(vingerPad, 'utf8')).routes || {};
  const gegenereerd = new Set(JSON.parse(readFileSync(gegenereerdPad, 'utf8')).bestanden || []);
  const indexRoutes = new Set(reg.routes.filter((r) => r.staat === 'INDEX').map((r) => r.route));

  /* De verzameling die `herstel-bestaand.mjs` bezit: elke .html in de wortel
     die de generator niet schrijft. */
  const handgeschreven = readdirSync(WORTEL)
    .filter((f) => f.endsWith('.html') && !gegenereerd.has(f))
    .map((f) => ({ bestand: f, route: f === 'index.html' ? '' : f.replace(/\.html$/, '') }))
    .filter((x) => indexRoutes.has(x.route));

  test('de verzameling is niet leeg — anders treft deze bundel nul keer', () => {
    assert.ok(handgeschreven.length >= 30,
      `${handgeschreven.length} handgeschreven INDEX-wortelpaginas gevonden; dat is te weinig om `
      + 'iets te meten (gemeten 4 december 2026: 44 wortelpaginas op INDEX, waarvan 34 door '
      + 'herstel-bestaand.mjs beheerd)');
  });

  test('elke handgeschreven INDEX-wortelpagina KAN zijn actualiteitsdatum krijgen', () => {
    /* De bewerking in het geheugen, op de echte bytes. Faalt dit, dan is de
       reparatie op de werkelijke pagina's niet uitvoerbaar — en dat is iets
       anders dan een toets op een fixture. */
    const onmogelijk = [];
    let gelukt = 0;
    for (const x of handgeschreven) {
      const s = readFileSync(resolve(WORTEL, x.bestand), 'utf8');
      if (!/application\/ld\+json/.test(s)) continue;
      const datum = vingers[x.route]?.gewijzigd || null;
      if (!datum) { onmogelijk.push(`${x.route}: geen rij in het grootboek`); continue; }
      const uit = zetDateModified(s, datum);
      const knoop = webpaginaKnoop(leesLd(uit.html)?.graaf || {});
      if (knoop?.dateModified !== datum) {
        onmogelijk.push(`${x.route}: na de bewerking staat er ${JSON.stringify(knoop?.dateModified)}`);
        continue;
      }
      gelukt += 1;
    }
    assert.ok(gelukt >= 30, `${gelukt} paginas met succes gedateerd; te weinig om iets te meten`);
    assert.deepEqual(onmogelijk, [],
      `deze paginas zijn niet te dateren: ${onmogelijk.join(' | ')}`);
  });

  test('de datum komt uit HETZELFDE grootboek als de lastmod van de sitemap', () => {
    /* De koppeling, en niet de aanwezigheid. Een willekeurige datum zou de
       toets hierboven ook halen; hier wordt geëist dat de waarde die in de
       pagina belandt letterlijk de `gewijzigd` uit het grootboek is — de
       waarde waaruit sitemap.mjs zijn `lastmod` neemt. */
    const afwijkend = [];
    let vergeleken = 0;
    for (const x of handgeschreven) {
      const s = readFileSync(resolve(WORTEL, x.bestand), 'utf8');
      const datum = vingers[x.route]?.gewijzigd || null;
      if (!datum || !/application\/ld\+json/.test(s)) continue;
      const knoop = webpaginaKnoop(leesLd(zetDateModified(s, datum).html)?.graaf || {});
      vergeleken += 1;
      if (knoop?.dateModified !== datum) {
        afwijkend.push(`${x.route}: pagina ${knoop?.dateModified}, grootboek ${datum}`);
      }
    }
    assert.ok(vergeleken >= 30, `${vergeleken} paginas vergeleken; te weinig om iets te meten`);
    assert.deepEqual(afwijkend, [],
      `dateModified en lastmod zouden uiteenlopen: ${afwijkend.join(' | ')}`);
  });

  test('DATEREN verschuift geen enkele lastmod — de genormaliseerde hash blijft gelijk', async () => {
    /* ─────────────── DEZE TOETS IS OP 4 DECEMBER 2026 OMGEDRAAID ────────────
       Hij eiste dat `zonderDatestempel()` de bytes van deze pagina's NIET
       veranderde. Dat was waar zolang zij nog geen actualiteitsdatum droegen:
       er was niets te normaliseren. De generatieronde van 4 december rolde de
       reparatie uit, de 34 pagina's kregen hun datum, en de normalisatie doet
       sindsdien precies waarvoor zij bestaat — zij haalt die stempel weg. De
       toets viel om op het succes van de reparatie die hij moest bewaken.

       DE EIGENSCHAP DIE HET ECHT OM GAAT, blijft dezelfde en is nu pas te
       meten: de hash waarmee het grootboek werkt mag niet van de DATUM
       afhangen, want anders bepaalt de datum de hash die de datum bepaalt. Dat
       is hier nu rechtstreeks getoetst: dezelfde pagina met twee verschillende
       datums normaliseert naar dezelfde hash. Zou `zonderDatestempel()` de
       stempel laten staan, dan zijn die twee hashes verschillend en valt deze
       toets om — op de echte pagina's, niet op een fixture. */
    const { createHash } = await import('node:crypto');
    const h = (t) => createHash('sha256').update(t).digest('hex').slice(0, 16);
    let vergeleken = 0;
    const verschoven = [];
    const ongevoelig = [];
    for (const x of handgeschreven) {
      const bron = readFileSync(resolve(WORTEL, x.bestand), 'utf8');
      const rij = vingers[x.route];
      if (!rij || !/application\/ld\+json/.test(bron)) continue;
      vergeleken += 1;

      /* Twee datums die beide niet de huidige zijn, zodat de meting niet per
         ongeluk de bestaande stand vergelijkt met zichzelf. */
      const a = zetDateModified(bron, '2019-01-02').html;
      const b = zetDateModified(bron, '2024-11-30').html;
      if (h(zonderDatestempel(a)) !== h(zonderDatestempel(b))) {
        verschoven.push(`${x.route}: twee datums geven een verschillende genormaliseerde hash`);
      }
      /* En de spiegel: de normalisatie moet op deze pagina's WEL iets doen.
         Deed zij niets, dan zou de vergelijking hierboven ook kloppen terwijl
         er niets wordt genormaliseerd — groen zonder meting. */
      if (h(zonderDatestempel(a)) === h(a)) {
        ongevoelig.push(`${x.route}: de normalisatie haalt de datestempel niet weg`);
      }
    }
    assert.ok(vergeleken >= 30, `${vergeleken} paginas bekeken; te weinig om iets te meten`);
    assert.deepEqual(verschoven, [], verschoven.join(' | '));
    assert.deepEqual(ongevoelig, [], ongevoelig.join(' | '));
  });

  test('herstel-bestaand.mjs geeft de WebPage-knoop geen `gewijzigd: null` meer', async () => {
    /* VALKUIL 1: een poort die haar eigen beschrijving leest. `zonderCommentaar()`
       haalt de toelichting weg, zodat alleen de CODE wordt gemeten. */
    const { zonderCommentaar } = await import('../../qa/statisch.mjs');
    const bron = readFileSync(resolve(WORTEL, 'scripts', 'seo', 'herstel-bestaand.mjs'), 'utf8');
    const code = zonderCommentaar(bron);
    assert.ok(/zetDateModified/.test(code),
      'herstel-bestaand.mjs zet geen dateModified; dan blijft de JSON-LD van de handgeschreven '
      + 'paginas zonder actualiteitsdatum');
    assert.ok(/zonderDatestempel/.test(code),
      'de hash wordt niet genormaliseerd; dan bepaalt de datum de hash die de datum bepaalt');
  });
});
