/*
  TWEE SCHRIJVERS OP ÉÉN BESTAND — de toets die dat voorkomt.

  `sitemap.mjs` schreef een volledige robots.txt van achttien regels. robots.txt
  was ondertussen met de hand uitgebreid tot 111: drie crawlergroepen, de
  antwoordmachines bij naam, een `Content-Signal`-regel, en zeven interne mappen
  op Disallow in plaats van vijf. Eén ketenrun langs `bouw.mjs` zette het bestand
  terug op achttien regels en maakte zes toetsen rood.

  De eerste versie van DEZE toets draaide het hele script in een kopie van de
  repository. Dat script brak daar af op een ontbrekend HTML-bestand, schreef dus
  niets, en de toets "elke regel staat er nog" werd groen omdat er niets was
  gebeurd. Een toets die groen wordt doordat de gemeten handeling niet heeft
  plaatsgevonden, meet niets — en dat is deze sessie een eigen categorie
  bevinding geweest.

  Daarom meet deze toets drie dingen die elk niet vacuüm groen kunnen staan:

    1. de FUNCTIE `robotsMetSitemap`, op echte invoer, zonder bestand of proces
    2. de ECHTE robots.txt van de repository, door hem door de functie te halen
       en te eisen dat er niets uit verdwijnt
    3. de CODE van sitemap.mjs, die geen volledige robots.txt meer als
       onvoorwaardelijke literal mag dragen
*/

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { robotsMetSitemap, TERUGVAL_ROBOTS } from '../lib/robots.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const REGEL = 'Sitemap: https://www.vibeenergy.nl/sitemap.xml';

describe('de functie werkt alleen de sitemapregel bij', () => {
  test('elke andere regel blijft letterlijk staan', () => {
    const voor = [
      '# GROEP 1',
      'User-agent: *',
      'Allow: /',
      '',
      'Disallow: /data/',
      'Content-Signal: search=yes, ai-input=yes',
      '',
      'Sitemap: https://verkeerd.example/sitemap.xml',
      '',
      '# GROEP 2',
      'User-agent: GPTBot',
      'Allow: /',
    ].join('\n');

    const { inhoud, hoe } = robotsMetSitemap(voor, REGEL);
    assert.equal(hoe, 'sitemapregel bijgewerkt');
    for (const regel of voor.split('\n')) {
      if (/^\s*Sitemap\s*:/i.test(regel)) continue;
      assert.ok(inhoud.split('\n').includes(regel), `de regel '${regel}' is verdwenen`);
    }
    assert.ok(!inhoud.includes('verkeerd.example'), 'het oude sitemapadres staat er nog');
    assert.match(inhoud, new RegExp(`^${REGEL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm'));
  });

  test('de ORDE blijft gelijk, niet alleen de verzameling', () => {
    /* Een functie die alle regels bewaart maar herschikt, zou de vorige toets
       passeren. robots.txt is ordeafhankelijk: een `Disallow` geldt voor de
       `User-agent` waaronder hij staat, dus een verplaatste regel verandert de
       betekenis. */
    const voor = 'User-agent: *\nDisallow: /a/\n\nUser-agent: GPTBot\nDisallow: /b/\n\nSitemap: https://x.example/s.xml\n';
    const { inhoud } = robotsMetSitemap(voor, REGEL);
    const verwacht = voor.replace('Sitemap: https://x.example/s.xml', REGEL).replace(/\n*$/, '\n');
    assert.equal(inhoud, verwacht);
  });

  test('zonder sitemapregel komt hij erbij, aan het eind', () => {
    const voor = 'User-agent: *\nAllow: /\n';
    const { inhoud, hoe } = robotsMetSitemap(voor, REGEL);
    assert.equal(hoe, 'sitemapregel toegevoegd');
    assert.match(inhoud, /^User-agent: \*$/m);
    assert.ok(inhoud.trimEnd().endsWith(REGEL), 'de sitemapregel staat niet aan het eind');
  });

  test('een tweede sitemapregel naar een andere host verdwijnt', () => {
    /* Twee verwijzingen naar verschillende hosts is erger dan geen: dan is
       onbekend welke Search Console leest. */
    const voor = `User-agent: *\n\n${REGEL}\nSitemap: https://vibeenergy.nl/sitemap.xml\n`;
    const { inhoud, hoe } = robotsMetSitemap(voor, REGEL);
    const regels = inhoud.split('\n').filter((l) => /^\s*Sitemap\s*:/i.test(l));
    assert.deepEqual(regels, [REGEL]);
    assert.match(hoe, /1 dubbele verwijdering/);
  });

  test('zonder bestand komt de terugval, met ALLE ZEVEN interne mappen', () => {
    const { inhoud, hoe } = robotsMetSitemap(null, REGEL);
    assert.equal(hoe, 'nieuw aangelegd');
    /* Zeven en niet vijf: de oude terugval had er vijf, en toen robots.txt met
       de hand werd uitgebreid kwamen beheer/ en uitvoer/ erbij. Een terugval
       die de oude vijf teruggeeft, is een stille verslechtering. */
    for (const m of ['data', 'scripts', 'docs', 'api', 'intelligence', 'beheer', 'uitvoer']) {
      assert.match(inhoud, new RegExp(`^Disallow: /${m}/$`, 'm'),
        `de terugvalvariant zet /${m}/ niet op Disallow`);
    }
    assert.match(inhoud, new RegExp(`^${REGEL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm'));
    assert.ok(!TERUGVAL_ROBOTS.includes(REGEL),
      'de terugval draagt het sitemapadres hardgecodeerd; dan loopt hij achter op HOST');
  });

  test('tweemaal toepassen verandert niets extra', () => {
    const een = robotsMetSitemap(readFileSync(resolve(WORTEL, 'robots.txt'), 'utf8'), REGEL).inhoud;
    const twee = robotsMetSitemap(een, REGEL).inhoud;
    assert.equal(twee, een, 'de functie is niet idempotent; dan beweegt robots.txt bij elke ketenrun');
  });
});

describe('de ECHTE robots.txt van deze repository', () => {
  const echt = readFileSync(resolve(WORTEL, 'robots.txt'), 'utf8');

  test('er verdwijnt geen enkele regel uit', () => {
    /* Dit is de meting die de regressie zou hebben gevangen. Zij draait op het
       bestand zoals het er NU staat, dus zij gaat mee als robots.txt verder
       wordt uitgebreid — zonder dat hier een getal hoeft te worden bijgewerkt. */
    const { inhoud } = robotsMetSitemap(echt, REGEL);
    const kwijt = echt.split('\n')
      .filter((l) => l.trim() && !/^\s*Sitemap\s*:/i.test(l))
      .filter((l) => !inhoud.split('\n').includes(l));
    assert.deepEqual(kwijt.slice(0, 10), [],
      `${kwijt.length} regel(s) uit de echte robots.txt zouden worden weggeschreven`);
  });

  test('de onderdelen waar aparte toetsen op staan, zijn er alle vier', () => {
    /* Niet als getal maar als eigenschap: zes toetsen elders eisen deze vier
       dingen, en als robots.txt ze kwijtraakt horen die zes rood te worden. Deze
       toets zegt hier WAAROM ze er staan, zodat een volgende lezer niet denkt
       dat achttien regels genoeg zijn. */
    assert.match(echt, /^Content-Signal:/m, 'de Content-Signal-regel is weg');
    for (const m of ['data', 'scripts', 'docs', 'api', 'intelligence', 'beheer', 'uitvoer']) {
      assert.match(echt, new RegExp(`^Disallow: /${m}/$`, 'm'), `/${m}/ staat niet op Disallow`);
    }
    const groepen = (echt.match(/^User-agent:/gm) || []).length;
    assert.ok(groepen >= 3, `er staan ${groepen} User-agent-groepen, verwacht ten minste drie`);
    assert.match(echt, new RegExp(`^${REGEL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm'));
  });
});

describe('de code van sitemap.mjs', () => {
  test('er staat geen volledige robots.txt meer als onvoorwaardelijke literal in', () => {
    const bron = readFileSync(resolve(WORTEL, 'scripts/seo/sitemap.mjs'), 'utf8');
    const code = bron
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .split('\n').map((r) => r.replace(/(^|[^:])\/\/.*$/, '$1')).join('\n');

    assert.ok(!/const robots = `User-agent:/.test(code),
      'er staat weer een volledige robots.txt als literal in sitemap.mjs');
    assert.match(code, /robotsMetSitemap/,
      'sitemap.mjs gebruikt de functie niet; dan schrijft hij robots.txt weer zelf');
    /* En de schrijfactie moet door de functie heen: een `writeFileSync` naar
       robots.txt met iets anders dan `robotsUit.inhoud` zou de hele grens
       omzeilen. */
    for (const m of code.matchAll(/writeFileSync\(\s*robotsPad\s*,\s*([^)]+)\)/g)) {
      assert.match(m[1].trim(), /^robotsUit\.inhoud$/,
        `er wordt iets anders dan de functie-uitvoer naar robots.txt geschreven: ${m[1].trim()}`);
    }
  });

  test('robots.mjs is een eigen module zonder schrijfacties', () => {
    /* Zij is losgetrokken zodat deze toets de functie kan bereiken zonder de
       sitemapgeneratie uit te voeren. Komt er een schrijfactie in, dan voert
       een import hier weer bijwerkingen uit. */
    const bron = readFileSync(resolve(WORTEL, 'scripts/seo/lib/robots.mjs'), 'utf8');
    const code = bron
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .split('\n').map((r) => r.replace(/(^|[^:])\/\/.*$/, '$1')).join('\n');
    for (const verboden of ['writeFileSync', 'readFileSync', 'appendFileSync', 'rmSync']) {
      assert.ok(!code.includes(verboden), `robots.mjs gebruikt ${verboden}; een import hoort geen bijwerking te hebben`);
    }
  });
});
