/* ============================================================================
   POORT — DE ACTUALITEITSDATUM VAN §25 WORDT GETELD EN KAN NIET GROEIEN
   ----------------------------------------------------------------------------
   FC §25 noemt "Actualiteitsdatums" bij naam. Gemeten op 3 december 2026 had
   geen enkele poort een regel over `dateModified`: 431 INDEX-routes met een
   ld+json-blok, 396 met een actualiteitsdatum op de paginaknoop en 35 zonder,
   en niets dat dat getal ooit zou melden of zou tegenhouden als het groeide.
   Onder die 35 vielen de homepage en alle 16 projectpagina's — juist de
   pagina's die §25's "praktijkvoorbeelden" zijn en het harde bewijs dat deze
   onderneming echt bouwt. Een antwoordmachine weegt recentheid; een
   referentiecase zonder datum is niet te dateren.

   OP 4 DECEMBER 2026 IS DAT VAN 35 NAAR 1 GEGAAN. De reparatie zat al in
   `herstel-bestaand.mjs` — dat leest de inhoudsdatum uit
   `data/seo/vingerafdrukken.json` — maar stond alleen in de GENERATOR; de
   keten was sindsdien niet gedraaid. De generatieronde rolde haar uit. Van de
   431 pagina's met JSON-LD dragen er nu 430 een actualiteitsdatum.

   Wat overblijft is `/nieuws`, de nieuwshub. Die draagt geen datum omdat zij
   nog geen artikel draagt: een gemeten lege staat, geen gebrek. De toets die
   hieronder vastpinde WELKE pagina's het gebrek droegen, pint nu die ene — en
   eist van de zeventien die het eerder niet hadden dat zij hun datum HOUDEN.
   Dat is dezelfde toets in de andere richting, en even scherp.

   WAT DEZE TOETS DOET DAT DE RATEL ZELF NIET KAN. Een ratel met een
   handgezet getal is een belofte: zij bewijst niet dat het getal nog de
   werkelijkheid is. Deze toets TELT ZELF, uit de bestanden op schijf en langs
   een eigen weg, en vergelijkt daarna met de constante in audit.mjs. Loopt de
   stand op, dan valt deze toets om vóór de poort — en loopt hij terug, dan
   zegt zij dat de ratel omlaag mag.

   EN ZIJ HOUDT HET ONDERSCHEID VAST tussen een ontbrekende datum en een lege.
   `'dateModified' in knoop` zou een `dateModified: null` als aanwezig lezen.
   Dat is in deze repository drie keer de oorzaak van een stille fout geweest,
   dus het staat hier als eis op de code en niet als hoop.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

import { zonderCommentaar } from '../../qa/statisch.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const AUDIT = join(WORTEL, 'scripts', 'seo', 'audit.mjs');
const bron = readFileSync(AUDIT, 'utf8');
/* De bron ZONDER commentaar, want de toelichting bij deze ratel beschrijft de
   oude stand en noemt de woorden die hieronder op CODE worden gezocht. Een
   poort die zijn eigen uitleg leest, is in deze ronde negen keer de valkuil
   geweest. */
const code = zonderCommentaar(bron);

const register = JSON.parse(readFileSync(join(WORTEL, 'data', 'seo', 'routes.json'), 'utf8'));
const indexRoutes = register.routes.filter((r) => r.staat === 'INDEX');

/* ============================================================================
   ÉÉN EIGEN TELLING, LANGS EEN ANDERE WEG DAN DE POORT
   ----------------------------------------------------------------------------
   De poort loopt over het routeregister en leest de graaf met de gedeelde
   lezer van audit.mjs. Deze telling loopt over DE BESTANDEN en gebruikt een
   eigen parser. Twee wegen naar hetzelfde getal: wijken ze af, dan is er iets
   te zien in plaats van twee keer dezelfde fout.
   ========================================================================== */
const PAGINATYPEN = new Set(['WebPage', 'CollectionPage', 'ItemPage', 'AboutPage', 'ContactPage', 'ProfilePage']);

function paginaDatums() {
  const zonder = [];
  const met = [];
  for (const r of indexRoutes) {
    const bestand = r.route === '' ? 'index.html' : `${r.route}.html`;
    const pad = join(WORTEL, bestand);
    if (!existsSync(pad)) continue;
    const html = readFileSync(pad, 'utf8');
    const blokken = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
    if (!blokken.length) continue;
    let heeft = false;
    for (const b of blokken) {
      let j;
      try { j = JSON.parse(b); } catch { continue; }
      const knopen = Array.isArray(j['@graph']) ? j['@graph'] : [j];
      for (const n of knopen) {
        const t = Array.isArray(n['@type']) ? n['@type'] : [n['@type']];
        if (!t.some((x) => PAGINATYPEN.has(x))) continue;
        if (typeof n.dateModified === 'string' && n.dateModified.trim() !== '') heeft = true;
      }
    }
    (heeft ? met : zonder).push(r.route === '' ? '(home)' : r.route);
  }
  return { met, zonder };
}

describe('de ratel op de actualiteitsdatum staat op de werkelijke stand', () => {
  const { met, zonder } = paginaDatums();

  test('de constante bestaat in poort 6 en is geen magisch getal in een melding', () => {
    assert.match(
      code, /RATEL_ZONDER_DATEMODIFIED\s*=\s*(\d+)/,
      'poort 6 kent geen ratel op de actualiteitsdatum meer. FC paragraaf 25 noemt actualiteitsdatums bij naam;\n'
      + 'zonder deze teller meldt niets het ooit als er een pagina zonder datum bij komt.'
    );
  });

  test('de ratel is exact de stand die hier zelf uit de bestanden is geteld', () => {
    const n = Number(code.match(/RATEL_ZONDER_DATEMODIFIED\s*=\s*(\d+)/)[1]);
    assert.ok(met.length + zonder.length > 400,
      `er zijn maar ${met.length + zonder.length} pagina's met JSON-LD gelezen; de telling meet te weinig om iets te zeggen`);
    assert.equal(
      zonder.length, n,
      `zelf geteld: ${zonder.length} pagina's zonder actualiteitsdatum op de paginaknoop, van de `
      + `${met.length + zonder.length} met JSON-LD. De ratel in audit.mjs staat op ${n}.\n`
      + (zonder.length > n
        ? `ER IS EEN PAGINA ZONDER ACTUALITEITSDATUM BIJ GEKOMEN. De eerste tien: ${zonder.slice(0, 10).join(', ')}.\n`
          + 'Geef die pagina een echte wijzigingsdatum; voor de handgeschreven set staat die al in\n'
          + 'data/seo/vingerafdrukken.json.'
        : 'DE RATEL KAN OMLAAG. Er zijn er minder dan de ratel toestaat; zet de constante op de nieuwe stand,\n'
          + 'anders staat hij stil op een gebrek dat al is opgelost.')
    );
  });

  test('de telling onderscheidt een ONTBREKENDE datum van een lege', () => {
    /* Dit is een eis op de CODE van de poort en niet op haar uitkomst: met
       `in` of met een waarheidstoets zou `dateModified: null` als "aanwezig"
       gelden en zou de ratel een gebrek verbergen in plaats van meten. */
    assert.match(
      code, /typeof\s+n\.dateModified\s*===\s*'string'/,
      'poort 6 leest de actualiteitsdatum niet meer als een string. Met `in` of met een waarheidstoets gaat\n'
      + 'een `dateModified: null` voor een datum door — precies het onderscheid dat deze ratel moet meten.'
    );
    assert.match(
      code, /dateModified\.trim\(\)\s*!==\s*''/,
      'de lege string wordt niet meer uitgesloten; `"dateModified": ""` zou dan voor een datum doorgaan'
    );
  });

  test('FAQPage telt NIET als paginaknoop', () => {
    /* Een FAQPage is in schema.org een soort WebPage, maar hier een TWEEDE
       knoop naast de WebPage. Zou hij meetellen, dan zou een datum op de FAQ
       de pagina voor gedateerd laten doorgaan. Gemeten op schijf: 25
       FAQPage-knopen en 73 WebPage-knopen in de wortelpagina's. */
    const lijst = code.match(/PAGINATYPEN\s*=\s*new Set\(\[([^\]]*)\]\)/);
    assert.ok(lijst, 'poort 6 kent geen expliciete lijst paginatypen meer');
    assert.equal(lijst[1].includes('FAQPage'), false,
      'FAQPage staat in de lijst paginatypen; dan dateert een FAQ-knoop de hele pagina');
    assert.ok(lijst[1].includes('WebPage'), 'WebPage staat niet meer in de lijst paginatypen');
  });

  test('de zeventien die hun datum kregen, HOUDEN hem', () => {
    /* Zonder deze regel zou de ratel op 1 kunnen staan terwijl zij een ANDERE
       pagina telt. Dit pint vast welke pagina's het gebrek NIET meer dragen,
       en dat is wat er is gerepareerd: de homepage en alle zestien
       projectpagina's. Raakt een van de zeventien zijn datum kwijt terwijl er
       elders een bij komt, dan blijft het getal 1 en verandert de
       werkelijkheid — precies wat een getal alleen niet kan zien. */
    const projecten = indexRoutes.filter((r) => r.subsoort === 'project').map((r) => r.route);
    assert.equal(projecten.length, 16, `het register telt ${projecten.length} projectroutes, verwacht 16`);
    const zonderSet = new Set(zonder);
    const weerZonder = projecten.filter((p) => zonderSet.has(p));
    assert.deepEqual(
      weerZonder, [],
      `${weerZonder.length} projectpagina('s) draagt GEEN actualiteitsdatum meer: ${weerZonder.join(', ')}.\n`
      + 'Deze pagina\'s hadden er een na de generatieronde van 4 december. Draai de SEO-keten\n'
      + '(node scripts/seo/bouw.mjs --offline); herstel-bestaand.mjs haalt de datum uit\n'
      + 'data/seo/vingerafdrukken.json.'
    );
    assert.ok(!zonderSet.has('(home)'),
      'de homepage draagt geen actualiteitsdatum meer; zij had er een na de generatieronde van 4 december');
  });

  test('de ENE pagina zonder datum is de nieuwshub, en dat is een lege staat', () => {
    /* De ratel staat op 1. Welke pagina dat is, hoort erbij te staan: een
       ratel van 1 die morgen een ANDERE pagina betreft, is een gebrek dat
       ongemerkt van plaats verwisselt. */
    assert.deepEqual(zonder, ['nieuws'],
      `de pagina's zonder actualiteitsdatum zijn: ${zonder.join(', ') || '(geen)'}. Verwacht was alleen 'nieuws',\n`
      + 'de nieuwshub zonder artikelen. Staat er een andere bij, dan is dat een pagina die haar datum kwijt is;\n'
      + 'staat er niets, dan mag de ratel naar 0 en hoort deze toets dat te zeggen in plaats van om te vallen.');
  });
});

describe('poort 6 meldt de stand bij elke run', () => {
  /* De poort echt uitvoeren, want een regel in de bron bewijst niet dat zij
     ook iets zegt. audit.mjs draait zijn negentien poorten bij het laden en
     sluit af met process.exit, dus hij gaat als kindproces. Gemeten looptijd
     op 4 december 2026: 2,4 seconden. */
  const uitvoer = execFileSync(process.execPath, [AUDIT], { cwd: WORTEL, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });

  /* DE SAMENVATTINGSTABEL EN NIET HET DETAILBLOK. Het blok `### 6 …` wordt
     alleen geschreven als er bevindingen OF adviesregels zijn; zodra de ratel
     op nul staat, verdwijnt dat blok. Een toets die daarop leest, gaat rood
     op het moment dat het gebrek is opgelost — dat is van vangnet naar anker,
     en dat is in deze repository al een keer gebeurd. De tabelrij wordt voor
     elke poort geschreven, altijd. */
  const tabelrij = uitvoer.split('\n').find((r) => /^6\s+Structured data\s/.test(r));

  test('de meting van poort 6 noemt het aantal met en zonder actualiteitsdatum', () => {
    assert.ok(
      tabelrij,
      'poort 6 komt niet meer in de samenvattingstabel van audit.mjs voor. Een ratel die niets meldt, staat\n'
      + 'stil zonder dat iemand het ziet.'
    );
    assert.match(tabelrij, /\d+ met een actualiteitsdatum, \d+ zonder/,
      `de meting van poort 6 noemt de actualiteitsdatum niet: ${tabelrij}`);
    assert.match(tabelrij, /ratel \d+/,
      'de meting noemt de ratelstand niet, dus niemand kan zien of hij omlaag kan');
  });

  test('poort 6 staat niet rood op de huidige stand', () => {
    /* OP de ratel blokkeert de poort niet; dat is de hele reden dat er een
       ratel staat in plaats van een harde eis. Een poort die vandaag rood
       begint, wordt uitgezet. */
    assert.ok(tabelrij, 'poort 6 komt niet meer in de samenvattingstabel voor');
    assert.equal(/\bFAIL\b/.test(tabelrij), false, `poort 6 staat rood: ${tabelrij}`);
  });

  test('het eindoordeel van de poortrij blijft PASS', () => {
    assert.match(uitvoer, /EINDOORDEEL POORT = PASS/,
      'de hele poortrij staat rood. Deze toets hoort de ratel te meten en geen bestaande rode poort te verbergen.');
  });
});

/* Een lege map-lezing voorkomt dat deze toets stil niets doet als de
   bestandsnamen ooit veranderen. */
test('de wortel van de werkboom is werkelijk gelezen', () => {
  assert.ok(readdirSync(WORTEL).includes('robots.txt'), 'de gelezen wortel is niet de wortel van deze repository');
});
