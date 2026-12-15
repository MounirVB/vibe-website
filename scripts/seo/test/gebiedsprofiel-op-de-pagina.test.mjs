/* ============================================================================
   TOETS — DE GENERATOR LEEST DE GEBIEDSPROFIELEN (SEO-03 / FC §23)
   ----------------------------------------------------------------------------
   HET BEWIJSVELD VAN SEO-03 NOEMDE ÉÉN OPENSTAAND PUNT: "de 341
   gebiedsprofielen worden er nog niet in gelezen, dus de lokale gegevens per
   pagina komen nog niet uit de geografische database".

   GEMETEN OP 5 DECEMBER 2026 met `zonderCommentaar()` en
   `zonderTekenreeksen()` over de CODE van de vier generatorbestanden:

     scripts/seo/genereer.mjs            'gebiedsprofielen' in code: false
     scripts/seo/bouw-routes.mjs         false
     scripts/seo/lib/regio-inhoud.mjs    false
     scripts/seo/genereer-nationaal.mjs  false

   en over de UITVOER: 0 van de 448 HTML-bestanden droeg een sectie met de
   pandtelling, de bouwjaarverdeling of het opgestelde zonvermogen uit een
   profiel. Na de aansluiting: 349 pagina's met een pandvoorraadsectie (337
   gemeenten en 12 provincies) en 337 met de volledige bouwjaarverdeling.

   WAAROM DEZE TOETS OP DE CODE MEET ÉN OP DE UITVOER. Een toets die alleen de
   HTML leest, blijft groen nadat de aansluiting uit de generator is gehaald —
   tot iemand opnieuw genereert. Een toets die alleen de code leest, bewijst
   dat er een import staat en niet dat er een getal op een pagina komt. Dus
   beide, en de CODEmeting gaat door `zonderCommentaar()` en
   `zonderTekenreeksen()`: een naam in een comment is geen afnemer. Dat is
   twaalf keer de oorzaak geweest in deze repository.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { zonderCommentaar, zonderTekenreeksen } from '../../qa/statisch.mjs';
import * as GP from '../lib/gebiedsprofiel.mjs';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const lees = (...p) => readFileSync(join(WORTEL, ...p), 'utf8');
const json = (...p) => JSON.parse(lees(...p));
const html = (...p) => lees(...p);

const codeVan = (rel) => zonderTekenreeksen(zonderCommentaar(lees(...rel.split('/'))));

/* ========================================================================== */
describe('de generator is werkelijk een afnemer van de profielenlaag', () => {
  test('de code van de generator leest de gebiedsprofielen', () => {
    /* OP DE CODE EN NIET OP HET WOORD. Zonder `zonderCommentaar()` zou de
       grote toelichting in genereer.mjs deze toets al groen maken, en dan
       meet zij een alinea in plaats van een import. */
    const code = codeVan('scripts/seo/genereer.mjs');
    assert.match(code, /gebiedsprofiel/,
      'genereer.mjs leest de gebiedsprofielenlaag niet in CODE');
    assert.match(code, /profielVoor/, 'genereer.mjs roept profielVoor() niet aan');
  });

  test('de leeslaag leest de profielmap en maakt GEEN eigen projectie', () => {
    const code = codeVan('scripts/seo/lib/gebiedsprofiel.mjs');
    /* `voorSeo()` draagt twee poorten die een eigen projectie zou missen:
       `publiek: true` in het veldenboek EN in RECHTEN. Deze laag moet die
       functie dus aanroepen en niet zelf in `profiel.velden` kijken. */
    assert.match(code, /voorSeo/, 'de leeslaag gebruikt de SEO-projectie van de profielenlaag niet');
    /* DE IMPORTPADEN ZELF ZIJN NIET TE METEN NA `zonderTekenreeksen()` — een
       pad IS een tekenreeks. Daarom op de GEBONDEN NAMEN: `leesProfiel` en
       `STANDAARDMAP` komen uit opslag.mjs en staan in de code en niet in een
       string. Dat is dezelfde reden waarom deze meting niet op het woord
       'gebiedsprofielen' gaat. */
    assert.match(code, /leesProfiel/, 'de leeslaag leest de profielmap niet');
    assert.match(code, /STANDAARDMAP/, 'de leeslaag gebruikt de standaardprofielmap niet');
    /* DE SCHERPE VORM, en de eerste was te grof. Hij verbood `profiel.velden`
       in het algemeen — maar dat is óók de naam van de velden-ARRAY van de
       PROJECTIE, en die mág deze laag lezen; dat is haar hele werk. Wat niet
       mag, is de velden van het RUWE profielbestand lezen, want dan zijn de
       twee rechtenpoorten van `voorSeo()` overgeslagen. Dat is `.profiel.velden`
       — het resultaat van `leesProfiel()` — en daarop meet deze toets. */
    assert.ok(!/\.profiel\.velden/.test(code),
      'de leeslaag kijkt in de velden van het RUWE profiel en gaat daarmee om de twee '
      + 'rechtenpoorten van voorSeo() heen');
  });

  test('de profielenmap van de leeslaag is de map waarin de profielen staan', () => {
    /* ANDERS LEEST DE GENERATOR EEN ANDERE VOORRAAD DAN DE PRODUCTIEROUTE, en
       dan is "geen profiel" een correcte zin over een verkeerde map. Dat is in
       deze repository één keer gebeurd (zie de kop van opslag.mjs). */
    assert.equal(GP.PROFIELENMAP, join(WORTEL, 'data', 'gebiedsprofielen'));
    assert.ok(existsSync(join(GP.PROFIELENMAP, 'gemeente')));
  });
});

/* ========================================================================== */
describe('de lokale gegevens komen uit het profiel en staan op de pagina', () => {
  test('Arnhem draagt zijn eigen pandtelling, bouwjaren en zonvermogen', () => {
    const p = json('data', 'gebiedsprofielen', 'gemeente', 'GM0202@2026.json');
    const pagina = html('regios', 'gelderland', 'arnhem.html');
    const nl = new Intl.NumberFormat('nl-NL');

    assert.match(pagina, /id="pandvoorraad"/, 'de pandvoorraadsectie staat niet op de pagina');
    /* DE GETALLEN KOMEN UIT HET PROFIEL EN ZIJN NIET OPGESCHREVEN. Deze toets
       leest ze uit het bestand en zoekt ze in de HTML; wie het getal in de
       generator hardcodeert, valt hierop om. */
    assert.ok(pagina.includes(nl.format(p.velden.panden_totaal.waarde)),
      `de pandtelling ${p.velden.panden_totaal.waarde} staat niet op de pagina`);
    assert.ok(pagina.includes(nl.format(p.velden.zon_geinstalleerd_kwp.waarde)),
      'het opgestelde zonvermogen staat niet op de pagina');
    assert.ok(pagina.includes(nl.format(p.velden.zon_installaties.waarde)),
      'het aantal installaties staat niet op de pagina');

    /* DE VOLLEDIGE BOUWJAARVERDELING, en dat is het rijkste unieke gegeven dat
       een gebiedsprofiel draagt. */
    const klassen = p.velden.bouwjaar_klassen.posten
      .filter((x) => !/^bouwjaar (na|niet)/.test(x.label) && x.aantal > 0);
    assert.ok(klassen.length >= 5, `gemeten ${klassen.length} klassen`);
    for (const k of klassen) {
      assert.ok(pagina.includes(k.label), `de klasse '${k.label}' staat niet op de pagina`);
      assert.ok(pagina.includes(nl.format(k.aantal)),
        `het aantal van klasse '${k.label}' (${k.aantal}) staat niet op de pagina`);
    }
  });

  test('elke gemeentepagina met een profiel draagt die sectie, en geen enkele zonder', () => {
    /* DE KOPPELING EN NIET DE OMGEVING. Deze toets pint niet 337 vast; zij
       meet dat pagina en profiel SAMEN opgaan. Verdwijnt er een profiel, dan
       hoort de sectie van die pagina te verdwijnen en niet leeg te blijven. */
    const idx = json('data', 'gebiedsprofielen', 'index.json');
    const metProfiel = new Set(idx.profielen
      .filter((r) => r.soort === 'gemeente' && r.velden_gevuld > 0)
      .map((r) => r.identificatie.replace(/^GM/, '')));
    const gemeenten = json('data', 'geo', 'gemeenten.json').gemeenten;
    const reg = json('data', 'seo', 'routes.json');
    const index = new Set(reg.routes.filter((r) => r.staat === 'INDEX').map((r) => r.route));

    let metSectie = 0;
    let zonderSectie = 0;
    for (const g of gemeenten) {
      const route = `regios/${g.provincie_slug}/${g.slug}`;
      if (!index.has(route)) continue;
      const pad = join(WORTEL, 'regios', g.provincie_slug, `${g.slug}.html`);
      if (!existsSync(pad)) continue;
      const t = readFileSync(pad, 'utf8');
      const heeft = /id="pandvoorraad"/.test(t);
      if (metProfiel.has(g.gemeentecode)) {
        assert.ok(heeft, `${route} heeft een profiel maar geen pandvoorraadsectie`);
        metSectie += 1;
      } else {
        assert.ok(!heeft, `${route} heeft GEEN profiel maar wel een pandvoorraadsectie`);
        zonderSectie += 1;
      }
    }
    assert.ok(metSectie > 300, `slechts ${metSectie} pagina's met de sectie`);
    assert.equal(zonderSectie, 0, 'er zijn gemeentepagina\'s zonder profiel; dat mag, maar dan is '
      + 'deze telling een aanwijzing dat de profielmap incompleet is geraakt');
  });

  test('de twaalf provinciepagina\'s dragen hun samengestelde profiel', () => {
    const provincies = json('data', 'geo', 'provincies.json').provincies;
    let n = 0;
    for (const p of provincies) {
      const pad = join(WORTEL, 'regios', `${p.slug}.html`);
      if (!existsSync(pad)) continue;
      const t = readFileSync(pad, 'utf8');
      assert.match(t, /id="pandvoorraad"/, `${p.slug} draagt geen pandvoorraadsectie`);
      const prof = json('data', 'gebiedsprofielen', 'provincie', `${p.provinciecode}@2026.json`);
      assert.ok(t.includes(new Intl.NumberFormat('nl-NL').format(prof.velden.panden_totaal.waarde)),
        `${p.slug}: de pandtelling van het provincieprofiel staat niet op de pagina`);
      n += 1;
    }
    assert.equal(n, 12);
  });

  test('een provinciepagina draagt GEEN bouwjaarverdeling', () => {
    /* EEN VERDELING WORDT NIET OPGETELD — zodra één gemeente een restpost
       mist, schuift het verschil stil in de som (zie voegProfielenSamen in
       scripts/rapport/gebiedsprofielen/profiel.mjs). Het provincieprofiel
       draagt die verdeling dus niet, en de pagina mag haar dan ook niet
       tonen. Deze toets houdt tegen dat iemand haar later uit de gemeenten
       bij elkaar harkt zonder die weging te maken. */
    const t = html('regios', 'gelderland.html');
    assert.ok(!/per bouwjaarklasse/.test(t),
      'de provinciepagina toont een bouwjaarverdeling die het profiel niet draagt');
    const prof = json('data', 'gebiedsprofielen', 'provincie', 'PV25@2026.json');
    assert.equal(prof.velden.bouwjaar_klassen.vervallen, true);
  });
});

/* ========================================================================== */
describe('wat er NIET op een openbare pagina komt', () => {
  test('geen enkele regiopagina draagt een congestiestand of een netvlak', () => {
    /* `PER_GEBRUIKSVORM.SEO_PAGINA` staat op GEWEIGERD en
       `RECHTEN.capaciteitskaart.publiek` op false. De aansluiting op de
       profielenlaag mag daar geen gat in maken, en dat is het risico van ELKE
       nieuwe lezer van die laag. */
    /* DE LIJST MEET GEGEVENS EN GEEN WOORDEN, en dat onderscheid is door deze
       toets zelf afgedwongen. De eerste versie verbood ook 'voedingsgebied' —
       en dat woord staat al op 349 regiopagina's in de UITLEG waarom er geen
       gemeentelijke congestiestatus bestaat ("92% van de gemeenten wordt door
       meer dan één voedingsgebied geraakt"). Dat is precies de goede tekst, en
       een toets die hem verbiedt, verbiedt het voorbehoud in plaats van de
       claim. Wat hier verboden is, zijn de VELDNAMEN en de LEGENDAWAARDEN uit
       de capaciteitskaart: die kunnen alleen op de pagina staan als er een
       congestiestand is doorgelekt. */
    const verboden = ['kleurcodes_afname', 'kleurcodes_teruglevering', 'postcodes_in_gemeente',
      'MIDDENSPANNING_RNB', 'HOOGSPANNING_TENNET', 'GEMETEN_NUL', 'ONDERDRUKT',
      'voedingsgebied_id', 'tennet_id', 'Station Goor 110 kV'];
    const provincies = json('data', 'geo', 'provincies.json').provincies;
    const gemeenten = json('data', 'geo', 'gemeenten.json').gemeenten;
    const paden = [
      ...provincies.map((p) => join(WORTEL, 'regios', `${p.slug}.html`)),
      ...gemeenten.map((g) => join(WORTEL, 'regios', g.provincie_slug, `${g.slug}.html`)),
    ].filter((p) => existsSync(p));
    assert.ok(paden.length > 300, `slechts ${paden.length} regiopagina's gevonden`);
    for (const pad of paden) {
      const t = readFileSync(pad, 'utf8');
      for (const w of verboden) {
        assert.ok(!t.includes(w), `${pad} draagt '${w}'`);
      }
    }
  });

  test('geen enkele regiopagina draagt een energielabelverdeling', () => {
    /* EP-Online staat op `publiek: false` en er is geen sleutel. */
    const t = html('regios', 'gelderland', 'arnhem.html');
    assert.ok(!/energielabelverdeling/.test(t));
    assert.ok(!/EP-Online/i.test(t));
  });
});

/* ========================================================================== */
describe('de eerlijkheid per getal', () => {
  test('het zonvermogen zegt per pagina welke van de twee methoden geldt', () => {
    /* GEMETEN over de 342 profielen: 102 dragen "minus A050178" (het
       veldvermogen is eraf) en 240 niet. Een pagina die in beide gevallen "op
       daken" schrijft, liegt 240 keer. */
    const alle = json('data', 'gebiedsprofielen', 'index.json').profielen
      .filter((r) => r.soort === 'gemeente');
    const gemeenten = new Map(json('data', 'geo', 'gemeenten.json').gemeenten
      .map((g) => [g.gemeentecode, g]));

    let metAftrek = 0;
    let zonderAftrek = 0;
    for (const r of alle) {
      const code = r.identificatie.replace(/^GM/, '');
      const g = gemeenten.get(code);
      if (!g) continue;
      const pad = join(WORTEL, 'regios', g.provincie_slug, `${g.slug}.html`);
      if (!existsSync(pad)) continue;
      const prof = json('data', 'gebiedsprofielen', 'gemeente', r.pad.split('/')[1]);
      const z = prof.velden.zon_geinstalleerd_kwp;
      if (z.vervallen !== false) continue;
      const t = readFileSync(pad, 'utf8');
      const veldAf = /minus A050178/.test(z.methode);
      if (veldAf) {
        metAftrek += 1;
        assert.match(t, /kWp<\/strong> aan zonvermogen op daken in/,
          `${g.slug}: het veldvermogen is afgetrokken maar de pagina zegt niet "op daken"`);
        assert.ok(!/op een VELD staat en niet op een dak/.test(t),
          `${g.slug}: het veldvermogen is eraf en de pagina zegt dat het erin zit`);
      } else {
        zonderAftrek += 1;
        assert.match(t, /op een VELD staat en niet op een dak/,
          `${g.slug}: het veldvermogen zit er nog in en de pagina zegt dat niet`);
      }
    }
    /* BEIDE TAKKEN MOETEN GERAAKT WORDEN. Een toets die één van de twee nooit
       ziet, meet niets over het onderscheid. */
    assert.ok(metAftrek > 0, 'geen enkele pagina met een afgetrokken veldvermogen geraakt');
    assert.ok(zonderAftrek > 0, 'geen enkele pagina met een niet-afgetrokken veldvermogen geraakt');
  });

  test('de bouwjaarverdeling meldt de panden ZONDER bouwjaar', () => {
    /* ZONDER DIE MELDING SLUIT DE VERDELING NIET OP HET TOTAAL EN IS DAT NIET
       TE ZIEN. Gemeten op Arnhem: 93.277 panden, 93.196 met een bouwjaar. */
    const p = json('data', 'gebiedsprofielen', 'gemeente', 'GM0202@2026.json');
    const zonder = p.velden.bouwjaar_klassen.posten
      .find((x) => /^bouwjaar niet/.test(x.label)).aantal;
    assert.ok(zonder > 0, 'Arnhem heeft geen panden zonder bouwjaar; kies een ander geval');
    const t = html('regios', 'gelderland', 'arnhem.html');
    assert.ok(t.includes(`Bij ${new Intl.NumberFormat('nl-NL').format(zonder)} panden staat in de bron geen bouwjaar`),
      'de panden zonder bouwjaar worden niet gemeld');
    assert.ok(t.includes(p.velden.bouwjaar_klassen.dekking),
      'de dekkingsregel van de verdeling staat niet op de pagina');
  });

  test('elke nieuwe sectie draagt een zichtbare bronregel met een ISO-peildatum', () => {
    /* POORT 10 EIST DIT PER SECTIE, en poort 16 eist de peildatum. Deze toets
       meet het op de twee secties die deze ronde heeft toegevoegd, zodat een
       regressie niet pas in de volledige ketenrun opvalt. */
    const t = html('regios', 'gelderland', 'arnhem.html');
    const secties = [...t.matchAll(/<section\b[^>]*>([\s\S]*?)<\/section>/gi)].map((m) => m[0]);
    const pand = secties.find((s) => /id="pandvoorraad"/.test(s));
    const bouw = secties.find((s) => /per bouwjaarklasse/.test(s));
    for (const [naam, s] of [['pandvoorraad', pand], ['bouwjaarklassen', bouw]]) {
      assert.ok(s, `de sectie ${naam} staat niet op de pagina`);
      assert.match(s, /data-bron/, `de sectie ${naam} draagt geen zichtbare bronregel`);
      assert.match(s, /\(\d{4}-\d{2}-\d{2}\)/, `de sectie ${naam} draagt geen ISO-peildatum`);
    }
  });

  test('de bronregel van de specsectie is INLINE en nest geen alinea in een alinea', () => {
    /* `specs()` wikkelt zijn noot zelf in `<p class="ve-small">`. Een
       `bronregel()` daarin levert een `<p>` BINNEN een `<p>`: ongeldige HTML
       die een browser stil repareert. Op 337 pagina's. */
    /* Zonder de inhoudsopgave: die herhaalt de kop "… per bouwjaarklasse" als
       link, vóór de sectie zelf (paginanavigatie in lib/sjabloon.mjs). */
    const t = html('regios', 'gelderland', 'arnhem.html')
      .replace(/<!-- paginanavigatie:begin -->[\s\S]*?<!-- paginanavigatie:eind -->/, '');
    const i = t.indexOf('per bouwjaarklasse');
    const sectie = t.slice(i, t.indexOf('</section>', i));
    assert.match(sectie, /<span data-bron>/, 'de bronregel van de specsectie is niet inline');
    assert.ok(!/<p[^>]*>[^<]*<p\b/.test(sectie), 'er staat een alinea binnen een alinea');
  });
});

/* ========================================================================== */
describe('geen profiel is geen lege sectie', () => {
  test('profielVoor geeft een REDEN en geen nullen', () => {
    const uit = GP.profielVoor({ soort: 'gemeente', identificatie: 'GM9999', jaargang: 2026 });
    assert.equal(uit.ok, false);
    assert.match(uit.waarom, /geen profiel/);
    assert.deepEqual(uit.velden, []);
    /* EN DE BOUWSTENEN LEVEREN DAN EEN LEGE STRING, zodat de sectie vervalt in
       plaats van met nullen te vullen. */
    assert.equal(GP.profielProse('Nergens', uit), '');
    assert.deepEqual(GP.bouwjaarRijen(uit), []);
    assert.equal(GP.profielLead(uit), null);
  });

  test('een onbekende soort of een ontbrekende identificatie wordt geweigerd', () => {
    assert.equal(GP.profielVoor({}).ok, false);
    assert.equal(GP.profielVoor({ soort: 'gemeente' }).ok, false);
    assert.equal(GP.profielVoor({ identificatie: 'GM0202' }).ok, false);
  });
});
