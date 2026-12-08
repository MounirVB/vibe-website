/* ============================================================================
   POORT — DE TOEGANGSKANT VAN §25: DE HOST DOET EEN UITSPRAAK, EN DIE KLOPT
   ----------------------------------------------------------------------------
   FC §25 heet "GEO volledig integreren". De tien elementen die zij opsomt gaan
   over inhoud en markup, en daar ging al werk naartoe. De TOEGANGSKANT van
   diezelfde integratie stond leeg: gemeten op 3 december 2026 droeg robots.txt
   één user-agentgroep (`*`), nul regels met de naam van een antwoordmachine,
   nul Content-Signal, en bestond er nergens in de boom een llms.txt. Het
   project meet voor ELKE EXTERNE bron wel welke AI-crawlers zijn uitgesloten
   en welk Content-Signal daar staat; over de eigen host stond niets vast.

   WAAROM DIT EEN POORT IS EN NIET ALLEEN EEN BESTAND. Twee dingen kunnen hier
   stil kapot gaan, en beide zijn in deze repository al een keer het patroon
   geweest:

   1 · EEN EIGEN GROEP ERFT NIETS. Een robots.txt-groep met een eigen
       user-agentnaam vervangt de `*`-groep volledig voor die crawler. Wie de
       namen toevoegt met alleen `Allow: /` haalt bij diezelfde crawlers de
       Disallows WEG. Dat is de robots-variant van `app.use(pad, router)` dat
       geen middleware erft — hier drie keer langsgekomen. Deze poort
       vergelijkt de twee groepen regel voor regel.

   2 · EEN SAMENVATTING VEROUDERT STIL. llms.txt noemt pagina's, aantallen en
       knooptypen. Een pagina die van INDEX af gaat, een gemeente die
       verdwijnt of een knoop die uit schema.mjs wordt gehaald, maakt de
       samenvatting onwaar zonder dat er iets rood wordt. Elke bewering in
       llms.txt wordt hier daarom tegen de bron gelegd: het routeregister, de
       bestanden op schijf, de sitemaps, de verbodenlijst van poort 10 en de
       uitvoer van scripts/seo/lib/schema.mjs.

   DE COMMENTAARREGELS GAAN ERUIT VOORDAT ER IETS WORDT GETOETST. robots.txt
   legt zijn eigen regels in prosa uit en noemt daar de woorden Allow,
   Disallow en Content-Signal. Een poort die op de ruwe tekst zou meten, meet
   zijn eigen toelichting — negen keer de valkuil van deze ronde.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { organisatie, faq, webpagina, website, kruimelpad, dienst, gebied, artikel, nieuwsartikel } from '../../seo/lib/schema.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const robotsPad = join(WORTEL, 'robots.txt');
const llmsPad = join(WORTEL, 'llms.txt');

const registerPad = join(WORTEL, 'data', 'seo', 'routes.json');
const register = JSON.parse(readFileSync(registerPad, 'utf8'));
const indexRoutes = register.routes.filter((r) => r.staat === 'INDEX');
const indexSet = new Set(indexRoutes.map((r) => r.route));

/* ============================================================================
   EEN ROBOTS.TXT-LEZER DIE DOET WAT EEN CRAWLER DOET
   ----------------------------------------------------------------------------
   Groepen worden gescheiden door een regel die GEEN user-agent is na een
   regel die dat wel was. Meerdere opeenvolgende `User-agent:`-regels horen bij
   DEZELFDE groep — dat is precies de vorm die robots.txt hier gebruikt, en een
   lezer die dat niet kent zou zestien groepen van één regel zien in plaats van
   één groep van zestien namen.
   ========================================================================== */
function leesRobots(ruw) {
  const regels = ruw
    .split('\n')
    .map((r) => r.replace(/#.*$/, '').trim())
    .filter(Boolean);

  const groepen = [];
  const los = [];
  let huidig = null;
  let vorigeWasAgent = false;

  for (const regel of regels) {
    const scheiding = regel.indexOf(':');
    if (scheiding < 0) continue;
    const sleutel = regel.slice(0, scheiding).trim().toLowerCase();
    const waarde = regel.slice(scheiding + 1).trim();

    if (sleutel === 'user-agent') {
      if (!vorigeWasAgent) { huidig = { agents: [], regels: [] }; groepen.push(huidig); }
      huidig.agents.push(waarde);
      vorigeWasAgent = true;
      continue;
    }
    vorigeWasAgent = false;
    /* Sitemap is groepsloos: hij geldt voor de hele host. */
    if (sleutel === 'sitemap') { los.push({ sleutel, waarde }); continue; }
    if (huidig) huidig.regels.push({ sleutel, waarde });
    else los.push({ sleutel, waarde });
  }
  return { groepen, los };
}

const robotsRuw = readFileSync(robotsPad, 'utf8');
const robots = leesRobots(robotsRuw);

describe('robots.txt noemt de antwoordmachines bij naam', () => {
  test('er is een sterretjesgroep en die laat de publieke pagina\'s binnen', () => {
    const ster = robots.groepen.find((g) => g.agents.includes('*'));
    assert.ok(ster, 'robots.txt heeft geen groep voor `*`; dan heeft geen enkele crawler een regel');
    assert.ok(
      ster.regels.some((r) => r.sleutel === 'allow' && r.waarde === '/'),
      'de sterretjesgroep laat de wortel niet meer toe'
    );
  });

  test('ten minste acht antwoordmachines staan met hun eigen naam in een groep', () => {
    /* De lijst hieronder is de MEETLAT en niet de verwachting: het zijn de
       namen die een crawler van een antwoordmachine in het veld gebruikt. De
       poort eist er acht en niet alle zestien, zodat een naam die verdwijnt of
       verandert geen vals rood geeft — maar wel dat de uitspraak bestaat. */
    const machines = [
      'GPTBot', 'OAI-SearchBot', 'ChatGPT-User',
      'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'anthropic-ai',
      'PerplexityBot', 'Perplexity-User',
      'Google-Extended', 'Applebot-Extended',
      'Amazonbot', 'meta-externalagent', 'MistralAI-User', 'DuckAssistBot', 'CCBot',
    ];
    const genoemd = new Set(robots.groepen.flatMap((g) => g.agents));
    const treffers = machines.filter((m) => genoemd.has(m));
    assert.ok(
      treffers.length >= 8,
      `robots.txt noemt ${treffers.length} antwoordmachine(s) bij naam, verwacht ten minste 8.\n`
      + 'Zonder een eigen groep verklaart de host niets: een partij die voor commerciele inhoud een\n'
      + 'expliciete toestemming eist, laat de host dan weg uit de antwoordset zonder dat er ergens\n'
      + 'een fout te zien is.'
    );
  });

  test('ELKE eigen groep herhaalt alle regels van de sterretjesgroep', () => {
    const ster = robots.groepen.find((g) => g.agents.includes('*'));
    const sleutelVan = (g) => g.regels
      .filter((r) => r.sleutel === 'allow' || r.sleutel === 'disallow')
      .map((r) => `${r.sleutel} ${r.waarde}`)
      .sort();
    const verwacht = sleutelVan(ster);
    assert.ok(verwacht.length >= 2, 'de sterretjesgroep heeft minder dan twee regels; dan meet deze toets niets');

    for (const g of robots.groepen) {
      if (g === ster) continue;
      const mist = verwacht.filter((v) => !sleutelVan(g).includes(v));
      assert.deepEqual(
        mist, [],
        `de groep voor ${g.agents.join(', ')} mist ${mist.length} regel(s) van de sterretjesgroep: ${mist.join(' | ')}.\n`
        + 'EEN EIGEN GROEP ERFT NIETS. Een crawler volgt de meest specifieke groep die zijn naam noemt\n'
        + 'en negeert `*` daarna volledig. Alleen "Allow: /" in een eigen groep zetten haalt bij juist\n'
        + 'die crawlers de Disallows WEG, en dan doet de uitspraak het tegendeel van wat zij belooft.'
      );
    }
  });

  test('de interne mappen staan alle zeven op Disallow, ook beheer en uitvoer', () => {
    const ster = robots.groepen.find((g) => g.agents.includes('*'));
    const verboden = new Set(ster.regels.filter((r) => r.sleutel === 'disallow').map((r) => r.waarde));
    for (const map of ['/data/', '/scripts/', '/docs/', '/api/', '/intelligence/', '/beheer/', '/uitvoer/']) {
      assert.ok(
        verboden.has(map),
        `robots.txt sluit ${map} niet uit. beheer/ en uitvoer/ ontbraken; uitvoer/ draagt de interne\n`
        + 'reviewdocumenten en 1.473 gegenereerde HTML-bestanden. De bescherming hing aan de\n'
        + 'uitsluitlijst van railpack.json en aan niets anders.'
      );
    }
  });

  test('geen enkele sitemap-URL valt onder een Disallow', () => {
    /* De regel die dit alles onbruikbaar zou maken: een Disallow die een
       pagina raakt die juist gevonden moet worden. Gemeten op 3 december 2026:
       433 URL's in de drie sitemaps, nul treffers. */
    const ster = robots.groepen.find((g) => g.agents.includes('*'));
    const verboden = ster.regels.filter((r) => r.sleutel === 'disallow').map((r) => r.waarde);
    let geteld = 0;
    const geraakt = [];
    for (const naam of ['sitemap.xml', 'sitemap-nationaal.xml', 'sitemap-regios.xml']) {
      const xml = readFileSync(join(WORTEL, naam), 'utf8');
      for (const m of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
        geteld += 1;
        const pad = m[1].replace(/^https?:\/\/[^/]+/, '') || '/';
        if (verboden.some((v) => pad.startsWith(v))) geraakt.push(m[1]);
      }
    }
    assert.ok(geteld > 400, `er zijn maar ${geteld} sitemap-URL's gelezen; de sitemaps zijn kleiner dan verwacht`);
    assert.deepEqual(geraakt, [], `${geraakt.length} sitemap-URL('s) vallen onder een Disallow: ${geraakt.slice(0, 5).join(', ')}`);
  });

  test('Content-Signal staat er, zegt search en ai-input, en LAAT ai-train weg', () => {
    const signalen = robots.groepen.flatMap((g) => g.regels.filter((r) => r.sleutel === 'content-signal'));
    assert.ok(signalen.length >= 2, `Content-Signal staat ${signalen.length}x in robots.txt, verwacht in beide groepen`);
    for (const s of signalen) {
      const paren = new Map(s.waarde.split(',').map((p) => p.trim().split('=').map((x) => x.trim())));
      assert.equal(paren.get('search'), 'yes', 'search hoort op yes te staan; dat herhaalt alleen wat Allow: / al zegt');
      assert.equal(paren.get('ai-input'), 'yes',
        'ai-input hoort op yes: de directe antwoorden, de bronregels en de structured data op deze site\n'
        + 'zijn juist gemaakt om een vraag te kunnen beantwoorden.');
      /* HET VERSCHIL TUSSEN AFWEZIG EN false. Over trainingsgebruik is geen
         besluit genomen. Een sleutel die ontbreekt betekent in dit formaat
         "geen vastgelegde voorkeur"; `ai-train=no` of `=yes` zou een besluit
         verzinnen dat niemand heeft genomen. Daarom moet hij ONTBREKEN, en is
         dat hier een eis en geen bijvangst. */
      assert.equal(
        paren.has('ai-train'), false,
        'ai-train staat in Content-Signal. Over hergebruik als trainingsmateriaal is in deze\n'
        + 'repository geen besluit vastgelegd; een waarde invullen is dan een verzinsel. Hoort er een\n'
        + 'standpunt te komen, dan is dat een directiebesluit en hoort deze toets mee te veranderen.'
      );
    }
  });

  test('de sitemapverwijzing staat er nog, op de www-host', () => {
    /* scripts/seo/qa-live.mjs controleert op de LIVE host precies deze regel.
       Hem hier vastpinnen voorkomt dat een herschrijving van robots.txt die
       controle pas in productie laat omvallen. */
    const sm = robots.los.filter((r) => r.sleutel === 'sitemap');
    assert.equal(sm.length, 1, `robots.txt heeft ${sm.length} Sitemap-regels, verwacht 1`);
    assert.equal(sm[0].waarde, 'https://www.vibeenergy.nl/sitemap.xml');
  });
});

describe('llms.txt bestaat en elke bewering erin is tegen de bron gelegd', () => {
  test('het bestand bestaat in de wortel', () => {
    assert.ok(
      existsSync(llmsPad),
      'llms.txt bestaat niet. Een lezer die het beleid en de opbouw van deze host wil kennen zonder\n'
      + 'de 433 sitemap-URL\'s te doorlopen, vindt niets.'
    );
  });

  const llms = existsSync(llmsPad) ? readFileSync(llmsPad, 'utf8') : '';
  /* De tekst met ÉÉN spatie tussen de woorden. Een bewering als "337
     gemeenten" valt in de opgemaakte tekst over een regeleinde; een
     vergelijking op de ruwe tekst zou daar op de opmaak falen en niet op de
     inhoud. */
  const vlak = llms.replace(/\s+/g, ' ');

  test('elke genoemde eigen URL is een INDEX-route met een bestand op schijf', () => {
    /* Een `@id` als `https://www.vibeenergy.nl/#org` is een KNOOPNAAM en geen
       pagina; die hoort hier niet als dode wijzer te gelden. Vandaar dat een
       pad met een hekje erbuiten valt. */
    const urls = [...llms.matchAll(/https:\/\/www\.vibeenergy\.nl(\/[^\s)#`]*)?/g)].map((m) => m[1] || '/');
    assert.ok(urls.length >= 15, `llms.txt noemt ${urls.length} eigen URL's; dat is te weinig om iets te wijzen`);

    const stuk = [];
    for (const pad of new Set(urls)) {
      /* De sitemaps zijn bestanden en geen routes; die gaan apart. */
      if (/\.xml$/.test(pad)) {
        if (!existsSync(join(WORTEL, pad.slice(1)))) stuk.push(`${pad} (sitemap bestaat niet)`);
        continue;
      }
      if (pad === '/robots.txt' || pad === '/llms.txt') {
        if (!existsSync(join(WORTEL, pad.slice(1)))) stuk.push(`${pad} (bestand bestaat niet)`);
        continue;
      }
      const route = pad === '/' ? '' : pad.replace(/^\//, '');
      if (!indexSet.has(route)) { stuk.push(`${pad} (staat niet op INDEX in het routeregister)`); continue; }
      const bestand = route === '' ? 'index.html' : `${route}.html`;
      if (!existsSync(join(WORTEL, bestand))) stuk.push(`${pad} (geen bestand ${bestand})`);
    }
    assert.deepEqual(
      stuk, [],
      `llms.txt wijst ${stuk.length} keer naar iets dat niet bestaat of niet op INDEX staat:\n  ${stuk.join('\n  ')}\n`
      + 'Een samenvatting die naar een verdwenen pagina wijst, is erger dan geen samenvatting: zij\n'
      + 'belooft een antwoord op een plek waar er geen is.'
    );
  });

  test('ELKE oplossingspagina uit het register staat erin, en geen die niet bestaat', () => {
    /* HIER STOND `oplossingen.length === 10`, EN DAT WAS EEN GEPIND AANTAL.
       Op 5 december 2026 kwamen er drie oplossingsroutes bij — §13 van de
       Final Activation-opdracht vroeg de ontbrekende commerciële ingangen voor
       Klimaat, Solar carports en Vastgoedportefeuilles werkelijk te maken — en
       dit getal hield precies die uitbreiding tegen. Het voegde ook niets toe:
       de twee assertions hieronder meten de EIGENSCHAP waar deze toets over
       gaat, namelijk dat de samenvatting en het register dezelfde lijst
       dragen, in beide richtingen. Het aantal staat in de melding. */
    const oplossingen = indexRoutes.filter((r) => r.subsoort === 'oplossing').map((r) => r.route);
    assert.ok(oplossingen.length > 0, 'het routeregister kent geen enkele oplossingsroute');
    const mist = oplossingen.filter((r) => !llms.includes(`https://www.vibeenergy.nl/${r}`));
    assert.deepEqual(mist, [],
      `llms.txt noemt ${mist.length} van de ${oplossingen.length} oplossingspagina's niet: ${mist.join(', ')}`);

    /* EN DE ANDERE KANT OP, want een samenvatting die een pagina noemt die
       niet bestaat, belooft een antwoord op een plek waar er geen is. De
       sectiekop staat in llms.txt zelf; de lijst eronder wordt vergeleken. */
    const sectie = (llms.split('## De oplossingen, elk op een eigen pagina')[1] || '').split('\n##')[0];
    const genoemd = [...sectie.matchAll(/https:\/\/www\.vibeenergy\.nl\/([^)\s]+)/g)].map((m) => m[1]);
    assert.ok(genoemd.length > 0, 'de oplossingssectie van llms.txt is leeg of de kop is veranderd');
    const verdwaald = genoemd.filter((r) => !oplossingen.includes(r));
    assert.deepEqual(verdwaald, [],
      `llms.txt noemt ${verdwaald.length} oplossingspagina('s) die niet als oplossingsroute in het `
      + `routeregister staan: ${verdwaald.join(', ')}`);
  });

  test('de aantallen in llms.txt komen uit het register en niet uit het hoofd', () => {
    const tel = (s) => indexRoutes.filter((r) => r.subsoort === s).length;
    const beweringen = [
      [`${tel('gemeente')} gemeenten`, 'gemeenten'],
      [`${tel('toepassing')} knelpunten`, 'knelpunten'],
    ];
    /* ══ HIER STOND EEN TABEL MET WOORDVORMEN, EN DIE WAS ZELF HET PROBLEEM ══
       `const WOORD = { 10: 'tien', 12: 'twaalf', 17: 'zeventien', 19:
       'negentien', 337: '337' }` — en elke keer dat de site groeide, faalde
       deze toets niet op een VEROUDERD AANTAL in llms.txt maar op een
       ONTBREKENDE RIJ in zijn eigen tabel. Gemeten op 8 december 2026: er kwam
       één kennispagina bij, het register telde 20, en de melding was "het
       aantal technische artikelen is 20; dat getal heeft in deze toets geen
       woordvorm. Werk de tabel bij." Dat is een meetinstrument dat de groei
       tegenhoudt die het hoort te volgen — dezelfde vorm als de 431 in
       qa-lastmod en de 822 in INTERNE_LINKS.

       WAT DE EIGENSCHAP WERKELIJK IS: het AANTAL in llms.txt klopt met het
       register. Of dat aantal als woord of als cijfer in de tekst staat, is
       stijl en geen eigenschap — de oude tabel bewees dat zelf door 337 als
       '337' op te voeren naast 'zeventien'. Beide vormen worden daarom
       geaccepteerd, en de woordenlijst dekt alleen wat een Nederlandse tekst
       hier redelijkerwijs uitschrijft (tot twintig). Daarboven telt het cijfer,
       en bij een getal zonder woordvorm blijft het cijfer afdoende — dus kan
       deze toets niet meer op zijn eigen tabel stuklopen. */
    const WOORDEN = [
      'nul', 'een', 'twee', 'drie', 'vier', 'vijf', 'zes', 'zeven', 'acht', 'negen', 'tien',
      'elf', 'twaalf', 'dertien', 'veertien', 'vijftien', 'zestien', 'zeventien', 'achttien',
      'negentien', 'twintig',
    ];
    const inWoorden = [
      [tel('provincie'), 'provincies'],
      [tel('kennis'), 'technische artikelen'],
      [tel('toepassing'), 'knelpunten'],
      [tel('gemeente'), 'gemeenten'],
    ];
    for (const [n, wat] of inWoorden) {
      const woord = WOORDEN[n] ?? null;
      const vormen = [String(n), ...(woord ? [woord] : [])];
      assert.ok(
        vormen.some((v) => vlak.includes(`${v} ${wat}`)),
        `llms.txt noemt ${n} ${wat} niet — gezocht op ${vormen.map((v) => `"${v} ${wat}"`).join(' en ')}.\n`
        + 'Het register telt dit aantal. Een samenvatting met een verouderd aantal is een\n'
        + 'onbewezen claim over de eigen site.'
      );
    }
    assert.ok(beweringen.length > 0);
  });

  test('het aantal sitemap-URL\'s dat robots.txt noemt, klopt met de sitemaps', () => {
    let geteld = 0;
    for (const naam of ['sitemap.xml', 'sitemap-nationaal.xml', 'sitemap-regios.xml']) {
      geteld += [...readFileSync(join(WORTEL, naam), 'utf8').matchAll(/<loc>/g)].length;
    }
    assert.ok(
      llms.includes(`${geteld} sitemap-URL`) || robotsRuw.includes(`${geteld} URL's`),
      `de sitemaps dragen samen ${geteld} URL's; noch llms.txt noch robots.txt noemt dat aantal`
    );
  });

  test('wat llms.txt uitsluit, staat ook werkelijk op de verbodenlijst van poort 10', () => {
    /* llms.txt zegt: geen uptimepercentages, geen portfoliototalen, geen
       certificeringsclaims. Dat mag alleen staan als de poort het ook weigert
       — anders is het een belofte zonder handhaving. */
    const audit = readFileSync(join(WORTEL, 'scripts', 'seo', 'audit.mjs'), 'utf8');
    assert.match(audit, /uptime \(verboden categorie\)/, 'de verbodenlijst van poort 10 weigert "uptime" niet meer');
    assert.match(audit, /'Tier-?1'/, 'de verbodenlijst van poort 10 weigert "Tier-1" niet meer');
    assert.match(audit, /ISO-certificering/, 'de verbodenlijst van poort 10 weigert ISO-certificering niet meer');
    for (const woord of ['uptime', 'certificeringsclaims']) {
      assert.ok(llms.includes(woord), `llms.txt noemt "${woord}" niet meer in de rubriek over wat er niet staat`);
    }
  });

  test('de knooptypen die llms.txt belooft, komen echt uit schema.mjs', () => {
    /* NIET op de brontekst van schema.mjs maar op de UITVOER van haar
       functies: een toets op de tekst zou al groen worden van een naam in een
       toelichting. */
    const u = 'https://www.vibeenergy.nl/proef';
    const typen = new Set([
      organisatie()['@type'],
      website()['@type'],
      webpagina({ url: u, titel: 't', beschrijving: 'b' })['@type'],
      kruimelpad(u, [{ naam: 'Home', url: u }])['@type'],
      faq(u, [{ vraag: 'v', antwoord: 'a' }])['@type'],
      dienst(u, { naam: 'n', beschrijving: 'b' })['@type'],
      gebied(u, { naam: 'Arnhem', soort: 'gemeente', code: '0202' })['@type'],
      artikel(u, { titel: 't', beschrijving: 'b', gepubliceerd: '2026-01-01' })['@type'],
      nieuwsartikel(u, { titel: 't', beschrijving: 'b', gepubliceerd: '2026-01-01' })['@type'],
    ]);
    for (const t of typen) {
      assert.ok(llms.includes(`\`${t}\``), `llms.txt noemt het knooptype ${t} niet, terwijl schema.mjs hem uitgeeft`);
    }
    /* En de andere kant op: wat llms.txt belooft moet bestaan. `identifier` op
       de Organization is de sleutel waarmee een lezer Vibe van een naamgenoot
       scheidt; dat is geen sierwoord. */
    assert.ok(
      Array.isArray(organisatie().identifier) && organisatie().identifier.length > 0,
      'llms.txt belooft een handelsregisternummer als `identifier` op de Organization; organisatie() geeft er geen'
    );
    const antwoord = faq(u, [{ vraag: 'v', antwoord: 'a', bron: 'RVO', gewijzigd: '2026-12-01' }]).mainEntity[0].acceptedAnswer;
    assert.ok(antwoord.citation, 'llms.txt belooft acceptedAnswer.citation; faq() kan die niet dragen');
    assert.ok(antwoord.dateModified, 'llms.txt belooft acceptedAnswer.dateModified; faq() kan die niet dragen');
  });

  test('llms.txt en robots.txt zeggen HETZELFDE over hergebruik', () => {
    /* Twee documenten die elk een standpunt verkondigen, is een plek waar er
       twee standpunten kunnen ontstaan. Deze toets houdt ze aan elkaar. */
    const signaal = robots.groepen
      .flatMap((g) => g.regels.filter((r) => r.sleutel === 'content-signal'))
      .map((r) => r.waarde.replace(/\s+/g, ' ').trim());
    assert.ok(signaal.length, 'robots.txt draagt geen Content-Signal; dan kan llms.txt er niet naar verwijzen');
    assert.ok(
      llms.includes(signaal[0]),
      `llms.txt citeert het Content-Signal niet letterlijk. robots.txt zegt "${signaal[0]}".`
    );
    assert.ok(
      /geen besluit genomen|geen vastgelegde voorkeur/.test(llms),
      'llms.txt legt niet uit dat er over trainingsgebruik geen besluit is; dan leest de afwezigheid van\n'
      + 'ai-train als toestemming, en dat is precies de verkeerde lezing'
    );
  });
});
