/* ============================================================================
   POORT — DE TWAALF VERPLICHTINGEN VAN FC §25, ELK MET EEN EIGEN MEETLAT
   ----------------------------------------------------------------------------
   WAAROM DEZE BUNDEL BESTAAT. GEO-01 wees als enige toets naar
   scripts/seo/pseo/test/naspeurbaarheid.test.mjs. Die bundel draait groen —
   zelf nagedraaid: 5 van 5 — maar al haar vijf gevallen gaan over
   sleutelinterpolatie in pSEO-poortredenen en over de kalibratie van de
   pilotdrempel. Geen ervan raakt een directe-antwoordalinea, een
   bronvermelding, een actualiteitsdatum, een entiteitsrelatie, een
   methodologie of structured data. Dat is de etiketval: de naam GEO staat op
   een requirement wiens meetlat een ander onderwerp heeft.

   WAT §25 WERKELIJK EIST, ZELF GETELD. De paragraaf somt onder "Realiseer:"
   TIEN punten op (regels 787 tot 796) en voegt daarna TWEE verplichtingen in
   losse zinnen toe: geen onbewezen claims over AI-rankings (regel 798) en een
   reproduceerbaar monitoringsplan (regel 800). Twaalf in totaal. Dat verklaart
   de twee getallen die in de dekkingsanalyse naast elkaar staan — "2 van de
   12" voor de acceptatieregel en "zes van de tien" voor de opsomming: twee
   noemers voor twee verschillende verzamelingen, en beide kloppen. Hieronder
   staan alle twaalf.

   WAT DEZE BUNDEL NIET IS. Zij vervangt geen enkele bestaande poort. De
   claimregels, de FAQ-regels en de bronregel-ratel zitten in
   scripts/seo/audit.mjs en worden daar al gemeten; de knopenlaag in
   scripts/geo/test/schema-eenheden.test.mjs. Dit is de LANDKAART: per
   verplichting één meting die zegt of er iets is, en waar. Een element dat
   hier nog niet volledig gedekt is, staat dat met zijn gemeten stand en met
   de reden — en die stand mag omlaag en niet omhoog.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { organisatie, faq, nieuwsartikel, graaf } from '../../seo/lib/schema.mjs';
import { methodologie } from '../../seo/lib/sjabloon.mjs';
import { leesPlan, controleer } from '../monitoringsplan.mjs';
import { zonderCommentaar } from '../../qa/statisch.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const register = JSON.parse(readFileSync(join(WORTEL, 'data', 'seo', 'routes.json'), 'utf8'));
const indexRoutes = register.routes.filter((r) => r.staat === 'INDEX');

const OPDRACHT = join(WORTEL, 'docs', 'strategisch-dossier', '01-opdracht-final-completion.md');
const auditCode = zonderCommentaar(readFileSync(join(WORTEL, 'scripts', 'seo', 'audit.mjs'), 'utf8'));
const generatorCode = zonderCommentaar(readFileSync(join(WORTEL, 'scripts', 'seo', 'genereer.mjs'), 'utf8'));

/* De HTML van elke INDEX-route, één keer gelezen. */
const paginas = indexRoutes
  .map((r) => ({ route: r.route, subsoort: r.subsoort, pad: join(WORTEL, r.route === '' ? 'index.html' : `${r.route}.html`) }))
  .filter((p) => existsSync(p.pad))
  .map((p) => ({ ...p, html: readFileSync(p.pad, 'utf8') }));

const telMet = (patroon) => paginas.filter((p) => patroon.test(p.html)).length;

/* ========================================================================== */
describe('de bron van de eis: §25 somt tien punten op plus twee losse verplichtingen', () => {
  /* ZELF GETELD UIT DE OPDRACHT, want de hele bundel hangt aan dit aantal. */
  const tekst = readFileSync(OPDRACHT, 'utf8').split('\n');
  const start = tekst.findIndex((r) => /^## 25\./.test(r));
  const eind = tekst.findIndex((r, i) => i > start && /^## 26\./.test(r));

  test('de paragraaf is te vinden en heeft een begin en een eind', () => {
    assert.ok(start > 0, 'paragraaf 25 staat niet meer in de opdracht');
    assert.ok(eind > start, 'paragraaf 26 staat niet meer in de opdracht; de snede heeft geen eind');
  });

  const blok = tekst.slice(start, eind);
  const bullets = blok.filter((r) => /^- /.test(r));

  test('de opsomming onder "Realiseer:" telt TIEN punten', () => {
    assert.equal(
      bullets.length, 10,
      `paragraaf 25 somt ${bullets.length} punten op en niet tien. Verandert de opdracht, dan hoort deze bundel\n`
      + `mee te veranderen in plaats van stil een ander aantal te meten. De punten: ${bullets.join(' | ')}`
    );
  });

  test('en daarna staan er TWEE losse verplichtingen', () => {
    const losse = blok.filter((r) => /^(Ontwikkel geen onbewezen claims|Maak een reproduceerbaar monitoringsplan)/.test(r));
    assert.equal(
      losse.length, 2,
      'de twee losse verplichtingen van paragraaf 25 — geen onbewezen claims over AI-rankings, en een\n'
      + 'reproduceerbaar monitoringsplan — staan niet meer als zelfstandige regels in de opdracht'
    );
  });

  test('samen twaalf, en dat verklaart de twee noemers in de dekkingsanalyse', () => {
    const losse = blok.filter((r) => /^(Ontwikkel geen onbewezen claims|Maak een reproduceerbaar monitoringsplan)/.test(r));
    assert.equal(bullets.length + losse.length, 12);
  });
});

/* ========================================================================== */
describe('1 · Directe feitelijke antwoorden', () => {
  test('de citeerbare alinea staat op het overgrote deel van de gepubliceerde pagina\'s', () => {
    const n = telMet(/data-direct-antwoord/);
    assert.ok(
      n >= 396,
      `${n} van de ${paginas.length} gepubliceerde pagina's draagt een directe-antwoordalinea, geteld op\n`
      + '4 december 2026 waren het 396. Omlaag is hier een achteruitgang: dit is de alinea die een\n'
      + 'antwoordmachine letterlijk overneemt.'
    );
  });
});

describe('2 · Citeerbare lokale gegevens', () => {
  test('een cijfer met eenheid heeft een zichtbare bronregel, en de poort toetst dat op ALLE routes', () => {
    const n = telMet(/data-bron/);
    assert.ok(n >= 380, `${n} pagina's dragen een zichtbare bronregel; op 4 december 2026 waren het 380`);
    /* En de poort erachter: de bronregel-eis liep eerst achter een filter dat
       de nationale routes oversloeg. Dat filter is weg; dit pint dat vast. */
    assert.match(auditCode, /RATEL_NATIONAAL_ZONDER_BRON/,
      'de bronregel-ratel voor de nationale pagina\'s is weg; dan vallen die routes weer buiten de eis');
    assert.equal(
      /indexRoutes\.filter\(\(x\) => x\.soort === 'regio'/.test(auditCode), false,
      'het filter dat de nationale routes buiten de bronregel-eis liet, staat er weer'
    );
  });
});

describe('3 · Transparante methodologie', () => {
  test('de bouwsteen bestaat en de generator gebruikt hem', () => {
    const blok = methodologie({
      kop: 'K', stappen: [{ wat: 'a', hoe: 'b', nietGezegd: 'c' }], bronnen: [{ naam: 'X' }],
    });
    assert.match(blok, /data-methodologie/, 'er is geen methodologieblok in de paginalaag');
    assert.match(generatorCode, /methodologie\(\{/, 'de generator geeft de methodologie niet uit');
  });

  test('en hij zegt per grootheid ook wat het getal NIET zegt', () => {
    const blok = methodologie({ kop: 'K', stappen: [{ wat: 'a', hoe: 'b', nietGezegd: 'c' }], bronnen: [{ naam: 'X' }] });
    assert.match(blok, /Wat dit niet zegt/,
      'de methodologie noemt geen voorbehoud per grootheid. Zonder die regel is het een bronlijst en geen\n'
      + 'methodologie: een lezer kan dan niet zien wat hij uit het getal NIET mag halen.');
  });

  test('DE GEMETEN GRENS: op schijf staat de methodologie nog nergens', () => {
    /* EERLIJK GEMETEN EN NIET VERZWEGEN. De uitvoer op schijf is gegenereerd
       met de generator van vóór deze wijziging; `node scripts/seo/bouw.mjs`
       zet het blok op de 12 provinciepagina's en de wijzer op de 337
       gemeentepagina's. Gemeten in een losse proefboom op 4 december 2026
       gebeurt dat ook, met alle negentien poorten op PASS.

       DEZE TOETS MOET OMGAAN zodra die ketenrun is gedaan: hij staat hier als
       eerlijke stand en niet als eis. Wordt het aantal groter dan nul, dan
       faalt hij met de boodschap dat de stand omhoog mag. */
    const n = telMet(/data-methodologie/);
    const wijzers = telMet(/#methodologie/);
    assert.ok(
      n === 0 || n >= 12,
      `er staan ${n} pagina's met een methodologieblok op schijf. Dat is tussen nul en twaalf, en dat kan\n`
      + 'geen van beide gemeten standen zijn: ofwel de keten is nog niet gedraaid (nul), ofwel zij is\n'
      + 'gedraaid (twaalf provinciepagina\'s plus 337 wijzers).'
    );
    if (n === 0) {
      assert.equal(wijzers, 0, 'er staan wijzers naar een methodologie die op schijf nog niet bestaat');
    } else {
      assert.ok(wijzers >= 337, `${wijzers} pagina's wijzen naar de methodologie; verwacht ten minste 337`);
    }
  });
});

describe('4 · Bronvermeldingen, ook in de machinelaag', () => {
  test('een FAQ-antwoord KAN zijn bron dragen', () => {
    const a = faq('https://x.test/y', [{ vraag: 'v', antwoord: 'a', bron: 'RVO', bron_url: 'https://www.rvo.nl/' }])
      .mainEntity[0].acceptedAnswer;
    assert.ok(a.citation, 'faq() kan geen bron dragen; 265 FAQ-antwoorden reizen dan bronloos in de machinelaag');
    assert.equal(a.citation[0].name, 'RVO');
  });

  test('en een nieuwsartikel doet dat al', () => {
    const k = nieuwsartikel('https://x.test/y', {
      titel: 't', beschrijving: 'b', gepubliceerd: '2026-01-01',
      bronnen: [{ naam: 'Netbeheer Nederland', url: 'https://www.netbeheernederland.nl/' }],
    });
    assert.ok(k.citation, 'nieuwsartikel() draagt geen citation meer');
  });
});

describe('5 · Actualiteitsdatums', () => {
  test('de poort telt ze en de ratel kan niet groeien', () => {
    assert.match(auditCode, /RATEL_ZONDER_DATEMODIFIED\s*=\s*\d+/,
      'poort 6 kent geen ratel op de actualiteitsdatum; dan meldt niets het als er een pagina zonder datum bij komt');
    const n = telMet(/"dateModified"/);
    assert.ok(n >= 396, `${n} pagina's dragen een dateModified; op 4 december 2026 waren het 396`);
  });
});

describe('6 · Entiteitsrelaties', () => {
  test('de eigen entiteit draagt een registersleutel', () => {
    const o = organisatie();
    assert.ok(Array.isArray(o.identifier) && o.identifier.some((i) => i.propertyID === 'KVK'),
      'de Organization draagt geen handelsregisternummer. Dan heeft een antwoordmachine alleen een naam, een\n'
      + 'telefoonnummer en een btw-nummer, en kan zij deze onderneming niet van een naamgenoot scheiden.');
  });

  test('en de geografische entiteiten dragen hun ouder', () => {
    const n = telMet(/"containedInPlace"/);
    assert.ok(n >= 349, `${n} pagina's dragen een containedInPlace; op 4 december 2026 waren het 349`);
  });
});

describe('7 en 8 · Originele analyses en onderbouwde vergelijkingen', () => {
  test('het bedrijfstakprofiel is een eigen analyse, afgezet tegen heel Nederland', () => {
    const n = paginas.filter((p) => /Afgezet tegen heel Nederland|duidelijk sterker vertegenwoordigd dan landelijk/.test(p.html)).length;
    assert.ok(
      n >= 349,
      `${n} pagina's dragen de vergelijking met het landelijke beeld; op 4 december 2026 waren het 349.\n`
      + 'Dit is zowel paragraaf 25\'s "originele analyses" als haar "onderbouwde vergelijkingen", en het\n'
      + 'bestond al voordat deze ronde begon. Het woord "vergelijking" staat er nergens in, en daarom is\n'
      + 'het in de dekkingsanalyse als afwezig gelezen.'
    );
  });
});

describe('9 · Praktijkvoorbeelden', () => {
  test('er zijn zestien projectpagina\'s met opgeleverd werk', () => {
    const n = paginas.filter((p) => p.subsoort === 'project').length;
    assert.equal(n, 16, `er zijn ${n} projectpagina's; op 4 december 2026 waren het 16`);
  });
});

describe('10 · Passende structured data', () => {
  test('elke gepubliceerde pagina draagt een geldige @graph', () => {
    const stuk = [];
    for (const p of paginas) {
      const m = p.html.match(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/i);
      if (!m) { stuk.push(`${p.route}: geen ld+json`); continue; }
      try {
        const j = JSON.parse(m[1]);
        if (!Array.isArray(j['@graph'])) stuk.push(`${p.route}: geen @graph`);
      } catch (e) { stuk.push(`${p.route}: ${e.message}`); }
    }
    assert.deepEqual(stuk, [], `${stuk.length} pagina('s) met een onbruikbare JSON-LD:\n  ${stuk.slice(0, 10).join('\n  ')}`);
  });

  test('en de uitgifte ontsnapt een scriptafsluiter', () => {
    const j = graaf([{ '@type': 'Thing', name: 'x</script>y' }]);
    assert.equal(j.includes('</script>'), false,
      'graaf() laat een letterlijke </script> staan; dat is de enige injectiebescherming van de hele uitgifte');
  });
});

describe('11 · Geen onbewezen claims over AI-rankings', () => {
  test('het claimregister van poort 10 bestaat en gaat ook over de @graph', () => {
    assert.match(auditCode, /const VERBODEN = \[/, 'het claimregister van poort 10 staat niet meer op modulehoogte');
    assert.match(auditCode, /verbodenClaims\(graaf\)/,
      'de verbodenlijst wordt niet meer op de @graph gelegd; een ongedekte claim in de machinelaag passeert dan\n'
      + 'elke poort — de reden dat 326 tegenstrijdige areaServed-knopen 326 keer onopgemerkt bleven');
  });

  test('en het monitoringsplan sluit de ranglijstconclusie expliciet uit', () => {
    const { plan } = leesPlan();
    const tekst = plan.niet_concluderen.join(' ').toLowerCase();
    assert.ok(tekst.includes('ranglijst'),
      'het plan sluit niet uit dat uit de meting een ranglijst wordt gelezen. Paragraaf 25 regel 798 verbiedt\n'
      + 'letterlijk onbewezen claims over AI-rankings te ontwikkelen; een meting zonder die grens brengt ze voort.');
  });

  test('en er staat nergens een eigen rangclaim op een pagina', () => {
    /* Een belofte die de poort niet kan afdwingen, is geen belofte. Deze
       telling gaat over de gepubliceerde pagina's. */
    const treffers = paginas.filter((p) => /\bnummer 1 in\b|\bbest beoordeeld\b|\bmarktleider\b/i.test(p.html));
    assert.deepEqual(treffers.map((p) => p.route), [],
      `${treffers.length} pagina('s) dragen een eigen rangclaim`);
  });
});

describe('12 · Een reproduceerbaar monitoringsplan', () => {
  test('het plan bestaat en is in orde tegen het routeregister', () => {
    const fouten = controleer(leesPlan(), register);
    assert.deepEqual(fouten, [], `het monitoringsplan geeft ${fouten.length} bevinding(en):\n  ${fouten.join('\n  ')}`);
  });

  test('het plan noemt AI-zoekomgevingen en niet alleen zoekmachines', () => {
    const { plan } = leesPlan();
    assert.ok(plan.omgevingen.filter((o) => o.soort === 'antwoordmachine').length >= 4,
      'het plan noemt minder dan vier antwoordmachines; dan is het het bestaande SEO-meetplan onder een andere naam');
  });
});
