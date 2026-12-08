/* ============================================================================
   POORT — PAGINACLASSIFICATIE
   ----------------------------------------------------------------------------
   Wat deze toetsen afdwingen: het classificatiebestand mag nooit iets beweren
   wat niet in een gemeten laag van deze repository terug te vinden is. Een
   paginatype dat niet in de vaste lijst staat, een product dat geen sleutel
   is, een gemeentenaam die niet in data/geo/gemeenten.json voorkomt, een
   module die de engine niet kent — dat zijn allemaal fouten, ook wanneer het
   plausibel klinkt.

   Zij toetsen BEIDE kanten:
     - het bestand op schijf (data/seo/paginaclassificatie.json), want dat is
       wat de rest van de keten leest;
     - een verse run van de generator, want een bestand dat niet meer te
       reproduceren is, is een handgeschreven bestand geworden.

   Draaien:  npm run test:seo
             node --test scripts/seo/test/classificatie.test.mjs
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

import {
  WORTEL, UITVOERPAD, PAGINATYPEN, PRODUCTSLEUTELS, GEOGRAFIENIVEAUS,
  RAPPORTAGETYPEN, zoekPaginas, classificeerAlles, maakSamenvatting,
  urlVoor, keurTabellen,
} from '../classificeer.mjs';
import { MODULES } from '../../rapport/modules.mjs';
import { VASTGOEDTYPEN, AANVRAAGVELDEN } from '../../rapport/contracten.mjs';

const bestand = JSON.parse(readFileSync(UITVOERPAD, 'utf8'));
const paginas = bestand.paginas;

const leesGeo = (pad) => JSON.parse(readFileSync(join(WORTEL, 'data', 'geo', pad), 'utf8'));
const GEMEENTENAMEN = new Set(leesGeo('gemeenten.json').gemeenten.flatMap((g) => [g.naam, g.naam_officieel]).filter(Boolean));
const PROVINCIENAMEN = new Set(leesGeo('provincies.json').provincies.flatMap((p) => [p.naam, ...p.aliassen]));
const MODULESLEUTELS = new Set(MODULES.map((m) => m.sleutel));
const PUBLICATIESTATUSSEN = new Set(['bestaand', 'bestaand-te-verbeteren', 'bestaand-zonder-conversieweg']);

/* ------------------------------------------------- dekking: niets ontbreekt */

test('elke publieke pagina in de repository heeft een classificatie', () => {
  const opSchijf = zoekPaginas();
  const geklasseerd = new Set(paginas.map((p) => p.bestand));
  const ontbreekt = opSchijf.filter((b) => !geklasseerd.has(b));
  assert.deepEqual(ontbreekt, [], `niet geclassificeerd: ${ontbreekt.join(', ')}`);
  /* En omgekeerd: geen spookregels voor bestanden die er niet meer zijn. */
  const bestaat = new Set(opSchijf);
  const spoken = paginas.filter((p) => !bestaat.has(p.bestand)).map((p) => p.bestand);
  assert.deepEqual(spoken, [], `geclassificeerd maar niet op schijf: ${spoken.join(', ')}`);
  assert.equal(paginas.length, opSchijf.length);
  assert.equal(bestand.samenvatting.aantal_paginas, opSchijf.length);
});

test('elke pagina heeft een url, een bestand en een paginatype', () => {
  for (const p of paginas) {
    assert.ok(p.url && p.url.startsWith('/'), `${p.bestand}: geen bruikbare url`);
    assert.ok(p.bestand && p.bestand.endsWith('.html'), `${p.url}: geen bestandspad`);
    assert.ok(p.paginatype, `${p.url}: geen paginatype`);
  }
});

test('elke url is uniek en volgt de url-regel van het pad', () => {
  const gezien = new Map();
  for (const p of paginas) {
    assert.equal(gezien.has(p.url), false, `dubbele url ${p.url} (${p.bestand} en ${gezien.get(p.url)})`);
    gezien.set(p.url, p.bestand);
    assert.equal(p.url, urlVoor(p.bestand), `${p.bestand}: url wijkt af van de url-regel`);
  }
});

/* ------------------------------------------------------ de vaste woordenlijsten */

test('geen onbekend paginatype', () => {
  const toegestaan = new Set(PAGINATYPEN);
  for (const p of paginas) {
    assert.ok(toegestaan.has(p.paginatype), `${p.url}: paginatype "${p.paginatype}" staat niet in de vaste lijst`);
  }
  /* De lijst in het bestand moet dezelfde zijn als die in de code, anders
     leest een volgende lezer een verouderde legenda. */
  assert.deepEqual(bestand._legenda.paginatypen, PAGINATYPEN);
});

test('elk product is een geldige sleutel, met een herkomst erbij', () => {
  const toegestaan = new Set(PRODUCTSLEUTELS);
  for (const p of paginas) {
    assert.ok(Array.isArray(p.product), `${p.url}: product is geen lijst`);
    for (const sleutel of p.product) {
      assert.ok(toegestaan.has(sleutel), `${p.url}: product "${sleutel}" is geen geldige sleutel`);
      assert.ok(p.product_herkomst?.[sleutel], `${p.url}: product "${sleutel}" noemt geen paginaveld als herkomst`);
    }
    assert.equal(new Set(p.product).size, p.product.length, `${p.url}: dubbel product`);
    if (p.product.length === 0) assert.ok(p.product_grond, `${p.url}: leeg product zonder reden`);
  }
  assert.deepEqual(bestand._legenda.productsleutels, PRODUCTSLEUTELS);
});

test('elk rapportagetype is een geldige sleutel of null, met een reden bij null', () => {
  for (const p of paginas) {
    if (p.rapportagetype === null) {
      assert.ok(p.cta_gewenst_grond, `${p.url}: geen rapportagetype en geen reden`);
      assert.deepEqual(p.modules, [], `${p.url}: geen rapportagetype maar wel modules`);
      assert.deepEqual(p.datavereisten, [], `${p.url}: geen rapportagetype maar wel datavereisten`);
      continue;
    }
    assert.ok(RAPPORTAGETYPEN[p.rapportagetype], `${p.url}: rapportagetype "${p.rapportagetype}" bestaat niet`);
    assert.equal(p.rapportagetype_entiteit, RAPPORTAGETYPEN[p.rapportagetype].entiteit);
  }
});

test('elke vastgoedcontext is een van de dertien typen uit contracten.mjs, of null', () => {
  for (const p of paginas) {
    if (p.vastgoedcontext === null) {
      assert.equal(p.vastgoedcontext_label, null, `${p.url}: label zonder vastgoedcontext`);
      continue;
    }
    const def = VASTGOEDTYPEN[p.vastgoedcontext];
    assert.ok(def, `${p.url}: vastgoedcontext "${p.vastgoedcontext}" staat niet in VASTGOEDTYPEN`);
    assert.equal(p.vastgoedcontext_label, def.label, `${p.url}: label hoort "${def.label}" te zijn`);
    assert.equal(p.vastgoedcontext_entiteit, def.entiteit);
  }
});

test('elke publicatiestatus is een van de drie, met een grond erbij', () => {
  for (const p of paginas) {
    assert.ok(PUBLICATIESTATUSSEN.has(p.publicatiestatus), `${p.url}: publicatiestatus "${p.publicatiestatus}" bestaat niet`);
    assert.ok(p.publicatiestatus_grond, `${p.url}: publicatiestatus zonder grond`);
  }
});

/* ---------------------------------------------------------------- geografie */

test('elke geografieverwijzing noemt een naam uit de geo-laag, of is "geen"', () => {
  for (const p of paginas) {
    const g = p.geografie;
    assert.ok(GEOGRAFIENIVEAUS.includes(g.niveau), `${p.url}: geografieniveau "${g.niveau}" bestaat niet`);

    if (g.niveau === 'geen') {
      assert.equal(g.naam, null, `${p.url}: niveau "geen" met een naam erbij`);
      assert.ok(g.grond, `${p.url}: niveau "geen" zonder reden`);
      continue;
    }
    assert.ok(g.naam, `${p.url}: niveau "${g.niveau}" zonder naam`);
    assert.ok(g.bron, `${p.url}: geografie zonder bron`);

    if (g.niveau === 'provincie') {
      assert.ok(PROVINCIENAMEN.has(g.naam), `${p.url}: provincie "${g.naam}" staat niet in data/geo/provincies.json`);
    } else if (g.niveau === 'gemeente' || g.niveau === 'plaats') {
      assert.ok(GEMEENTENAMEN.has(g.naam), `${p.url}: "${g.naam}" staat niet in data/geo/gemeenten.json`);
    } else if (g.niveau === 'land') {
      /* De enige toegestane landnaam is die de pagina zelf in schema.org
         areaServed noemt. Geen eigen aanname. */
      assert.equal(g.bron, 'schema.org areaServed op de pagina zelf', `${p.url}: niveau "land" zonder schemabron`);
      assert.ok(g.naam.length > 0);
    } else {
      assert.fail(`${p.url}: niveau "${g.niveau}" komt voor maar heeft geen controleregel`);
    }
  }
});

test('niveau "plaats" noemt zowel de plaats als de gemeente waarin hij ligt', () => {
  const plaatsen = paginas.filter((p) => p.geografie.niveau === 'plaats');
  for (const p of plaatsen) {
    assert.ok(p.geografie.plaats, `${p.url}: niveau "plaats" zonder plaatsnaam`);
    assert.notEqual(p.geografie.plaats, p.geografie.naam, `${p.url}: plaats en gemeente zijn gelijk, dan hoort het niveau "gemeente" te zijn`);
    assert.ok(GEMEENTENAMEN.has(p.geografie.naam));
  }
});

/* ----------------------------------------------------- modules en datavraag */

test('elke module bestaat in scripts/rapport/modules.mjs en mag bij deze entiteit', () => {
  const perSleutel = new Map(MODULES.map((m) => [m.sleutel, m]));
  for (const p of paginas) {
    for (const mod of p.modules) {
      assert.ok(MODULESLEUTELS.has(mod), `${p.url}: module "${mod}" bestaat niet in modules.mjs`);
      const m = perSleutel.get(mod);
      const entiteit = p.rapportagetype_entiteit;
      assert.equal(m.nietBijEntiteit?.includes(entiteit) ?? false, false,
        `${p.url}: module "${mod}" is verboden bij entiteit ${entiteit}`);
      if (m.alleenBijEntiteit) {
        assert.ok(m.alleenBijEntiteit.includes(entiteit),
          `${p.url}: module "${mod}" bestaat alleen bij ${m.alleenBijEntiteit.join('/')}`);
      }
    }
    assert.equal(new Set(p.modules).size, p.modules.length, `${p.url}: dubbele module`);
  }
});

test('elke datavereiste staat in AANVRAAGVELDEN of is als gat gemarkeerd', () => {
  for (const p of paginas) {
    for (const veld of p.datavereisten) {
      const kaal = veld.replace(/\s*\(niet in AANVRAAGVELDEN\)$/, '');
      const gemarkeerd = veld !== kaal;
      const aanwezig = AANVRAAGVELDEN.includes(kaal);
      assert.notEqual(aanwezig, gemarkeerd,
        `${p.url}: datavereiste "${veld}" is verkeerd gemarkeerd tegen AANVRAAGVELDEN`);
    }
  }
});

test('de tabellen in de generator passen op de engine', () => {
  /* keurTabellen gooit zodra een modulenaam, een entiteitsregel, een
     datavereiste of een vastgoedtype niet meer klopt. */
  const opgelost = keurTabellen();
  assert.equal(opgelost.size, Object.keys(RAPPORTAGETYPEN).length);
  for (const lijst of opgelost.values()) {
    for (const mod of lijst) assert.ok(MODULESLEUTELS.has(mod));
  }
});

/* ------------------------------------------------- de gemeten paginavelden */

test('titel, h1 en beschrijving komen letterlijk van de pagina', () => {
  for (const p of paginas) {
    /* Dezelfde entiteiten terugdraaien als de generator doet, anders mislukt
       de vergelijking op "&amp;" terwijl de tekst wél op de pagina staat. */
    const html = readFileSync(join(WORTEL, p.bestand), 'utf8')
      .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');
    /* Niet de volledige string vergelijken — de uitvoer is van entiteiten en
       tags ontdaan. Een herkenbaar fragment is genoeg om te zien dat het veld
       niet verzonnen is. */
    for (const [naam, waarde] of [['titel', p.titel], ['h1', p.h1], ['beschrijving', p.beschrijving]]) {
      assert.ok(waarde, `${p.url}: ${naam} is leeg`);
      const kern = waarde.split(/[—|·]/)[0].trim().split(' ').slice(0, 4).join(' ');
      assert.ok(html.includes(kern), `${p.url}: ${naam} "${kern}" staat niet in het HTML-bestand`);
    }
  }
});

test('indexeerbaar volgt de meta robots van de pagina', () => {
  for (const p of paginas) {
    assert.ok(p.robots, `${p.url}: geen meta robots gemeten`);
    assert.equal(p.indexeerbaar, !/noindex/i.test(p.robots), `${p.url}: indexeerbaar klopt niet met robots "${p.robots}"`);
  }
});

test('elke conversieknop die als gewenst wordt voorgesteld, landt op een pagina met een formulier', () => {
  /* DEZE TOETS LEEST HET BESTAND EN NIET DE CLASSIFICATIE, en dat is een
     correctie.

     Hij zocht de bestemming op in de classificatie zelf:
     `paginas.filter((p) => p.cta_huidig_formulier)`. Dat werkte zolang de
     bestemming /energieadvies was — een gewone sitepagina. De bestemming is
     nu /aanvraag, en `aanvraag/index.html` staat MET OPZET niet in de
     classificatie: het is een applicatiepagina en geen SEO-pagina, en
     `zoekPaginas()` slaat hem over. De toets kon de bestemming dus niet meer
     vinden en viel om op zijn eigen aanname.

     Het bestand lezen is bovendien de sterkere toets: de vraag is of er
     WERKELIJK een formulier staat, niet of de classificatie dat beweert. */
  let gecontroleerd = 0;
  const gezien = new Map();
  for (const p of paginas) {
    if (!p.cta_gewenst) continue;
    const route = p.cta_gewenst.href.replace(/^\//, '').split(/[?#]/)[0];
    if (!gezien.has(route)) {
      const kandidaten = [
        join(WORTEL, `${route}.html`),
        join(WORTEL, route, 'index.html'),
      ];
      const pad = kandidaten.find((k) => existsSync(k));
      gezien.set(route, pad ? /<form\b/i.test(readFileSync(pad, 'utf8')) : null);
    }
    assert.notEqual(gezien.get(route), null,
      `${p.url}: gewenste CTA wijst naar /${route}, en daar staat geen bestand`);
    assert.equal(gezien.get(route), true,
      `${p.url}: gewenste CTA wijst naar /${route}, maar daar staat geen <form>`);
    assert.ok(p.cta_gewenst.reden, `${p.url}: gewenste CTA zonder reden`);
    gecontroleerd += 1;
  }
  assert.ok(gecontroleerd > 400, `er zijn maar ${gecontroleerd} gewenste CTA's gecontroleerd`);
});

test('een pagina zonder conversieweg heeft die status, en omgekeerd', () => {
  /* DEZE TOETS MEET NU `conversiestatus_actueel` EN NIET `publicatiestatus`,
     en dat is een correctie en geen versoepeling.

     `publicatiestatus` leidde zijn waarde af uit de knoppen die op DAT MOMENT
     op schijf stonden. Daarmee verdween na de conversie-integratie de vraag
     die het veld stelt — "moet hier voor publicatie nog iets gebeuren?" —
     want de pagina was al verbeterd. Het veld hangt sinds 30 november 2026
     aan de NULMETING in data/seo/cta-nulmeting.json.

     De eigenschap die deze toets wil bewaken, is er nog en hoort bij de
     ACTUELE stand: heeft de bezoeker vandaag een weg, ja of nee. Dat is
     precies `conversiestatus_actueel`. */
  for (const p of paginas) {
    if (p.doorverwijzing_naar) continue; /* een stub hoort niet te converteren */
    if (!p.conversieweg) {
      assert.equal(p.conversiestatus_actueel, 'GEEN_WEG',
        `${p.url}: conversieweg=false maar conversiestatus_actueel is "${p.conversiestatus_actueel}"`);
    } else {
      assert.notEqual(p.conversiestatus_actueel, 'GEEN_WEG',
        `${p.url}: wel een conversieweg maar conversiestatus_actueel zegt GEEN_WEG`);
    }
  }
});

test('publicatiestatus hangt aan de NULMETING en niet aan de actuele knoppen', () => {
  /* De tegenproef op de correctie hierboven. Zou `publicatiestatus` ooit weer
     uit de actuele stand worden afgeleid, dan zou elke aangesloten pagina
     'bestaand' worden en dit veld zinloos. Gemeten over de nulmeting 1fcc9b1:
     422 pagina's hadden verbetering nodig en 25 niet.

     De assertie is niet het GETAL maar de VERHOUDING: na de integratie staat
     395 pagina's op implementatiestatus AANGESLOTEN, en als publicatiestatus
     daaraan hing, zou 'bestaand-te-verbeteren' bijna leeg zijn. */
  /* DE NOEMER IS DE POPULATIE DIE BIJ DE NULMETING BESTOND, en dat is een
     correctie van 7 december 2026. De verhouding hierboven gold toen ELKE
     pagina ouder was dan de integratie. Sinds er pagina's BIJKOMEN — 3
     subsidiepagina's en 463 bedrijventerreinpagina's — is dat niet meer waar:
     een pagina die ná de nulmeting is geboren kan per definitie niet
     'bestaand-te-verbeteren' zijn, want er was niets om te verbeteren. Hun
     nulmetingsherkomst is NA_DE_NULMETING.

     Zij meetellen in de noemer maakte de toets rood zonder dat er iets kapot
     was: 427 te verbeteren tegen 870 aangesloten. De EIGENSCHAP die deze toets
     bewaakt is onveranderd en wordt nu gemeten op de pagina's waarover zij iets
     zegt. Zou `publicatiestatus` weer uit de actuele knoppen worden afgeleid,
     dan zakt deze verhouding nog net zo hard in. */
  const vanVoorDeNulmeting = paginas.filter((p) => p.cta_oorspronkelijk_herkomst !== 'NA_DE_NULMETING');
  const teVerbeteren = vanVoorDeNulmeting.filter((p) => p.publicatiestatus === 'bestaand-te-verbeteren').length;
  const aangesloten = vanVoorDeNulmeting.filter((p) => p.implementatiestatus === 'AANGESLOTEN').length;
  assert.ok(vanVoorDeNulmeting.length > 400,
    `maar ${vanVoorDeNulmeting.length} pagina's bestonden bij de nulmeting; dan meet deze toets niets`);
  assert.ok(aangesloten > 300, `er zijn maar ${aangesloten} aangesloten pagina's; dan meet deze toets niets`);
  assert.ok(teVerbeteren > aangesloten * 0.8,
    `${teVerbeteren} van de ${vanVoorDeNulmeting.length} pagina's van vóór de nulmeting staan op `
    + `'bestaand-te-verbeteren' terwijl er ${aangesloten} zijn aangesloten. Dat wijst erop dat `
    + 'publicatiestatus weer uit de ACTUELE knoppen wordt afgeleid in plaats van uit de nulmeting.');

  /* En elke grond noemt de nulmeting of het ontbreken van een propositie. */
  for (const p of paginas) {
    if (p.publicatiestatus !== 'bestaand-te-verbeteren') continue;
    assert.match(p.publicatiestatus_grond, /bij de nulmeting/,
      `${p.url}: de grond noemt de nulmeting niet — "${p.publicatiestatus_grond}"`);
  }
});

/* ---------------------------------------------- reproduceerbaar en kloppend */

test('het bestand op schijf is gelijk aan een verse run van de generator', () => {
  const vers = classificeerAlles();
  assert.equal(vers.length, paginas.length);
  for (let i = 0; i < vers.length; i += 1) {
    assert.deepEqual(vers[i], paginas[i], `pagina ${vers[i].url} wijkt af van het bestand — draai scripts/seo/classificeer.mjs opnieuw`);
  }
});

test('de samenvatting telt wat er in de lijst staat', () => {
  const opnieuw = maakSamenvatting(paginas);
  assert.deepEqual(bestand.samenvatting, opnieuw);
  const somTypen = Object.values(opnieuw.per_paginatype).reduce((a, b) => a + b, 0);
  assert.equal(somTypen, paginas.length, 'de telling per paginatype telt niet op tot het aantal pagina\'s');
  assert.equal(opnieuw.zonder_conversieweg, opnieuw.zonder_conversieweg_urls.length);
  assert.equal(opnieuw.niet_indexeerbaar, opnieuw.niet_indexeerbaar_urls.length);
  assert.equal(
    opnieuw.zonder_rapportagetype + Object.values(opnieuw.per_rapportagetype).reduce((a, b) => a + b, 0),
    paginas.length,
  );
});

test('de canonical van een pagina is zijn eigen url, behalve bij een doorverwijsstub', () => {
  for (const p of paginas) {
    if (p.doorverwijzing_naar) {
      assert.equal(p.canonical_klopt, null, `${p.url}: een stub hoort geen canonical-oordeel te krijgen`);
      continue;
    }
    if (p.canonical === null) {
      /* Eén pagina mag dit zijn: de foutpagina, die geen eigen URL heeft. */
      assert.equal(p.paginatype, 'overig', `${p.url}: geen canonical en geen foutpagina`);
      continue;
    }
    assert.equal(p.canonical_klopt, true, `${p.url}: canonical ${p.canonical} wijst niet naar de eigen url`);
  }
});
