/* ============================================================================
   POORT — DE CONVERSIE-INTEGRATIE MOET EEN GENERATORRUN OVERLEVEN
   ----------------------------------------------------------------------------
   DE METING DIE DEZE POORT HEEFT AFGEDWONGEN, en zij is in een wegwerpkopie
   gedaan en niet beredeneerd:

     git archive HEAD | tar -x -C <kopie>
     grep -rl 'data-conversie' <kopie> --include='*.html' | wc -l   ->  395
     cd <kopie> && node scripts/seo/genereer.mjs                    ->  EXIT 0
     grep -rl 'data-conversie' <kopie> --include='*.html' | wc -l   ->    2

   Eén generatorrun haalde 393 van de 395 aangesloten knoppen weg, gaf exit 0
   en meldde er niets over. De twee die overbleven zijn de enige twee
   met-de-hand-geschreven pagina's; alle andere 393 staan in
   data/seo/gegenereerd.json en worden door `schrijf()` onvoorwaardelijk
   overschreven.

   DAT IS GEEN FOUT IN DE GENERATOR. Hij hoort zijn pagina's te schrijven. De
   fout was dat de integratie als LOSSE pas naast de keten stond: wie
   `genereer` draait zonder daarna te integreren, levert 393 pagina's op met
   een knop naar een brochureformulier, en de hele P0 van deze ronde is weg
   zonder dat iets rood wordt.

   DEZE POORT MAAKT DAT LUID. Hij toetst de enige eigenschap die telt: elke
   GEGENEREERDE pagina waarvan de classificatie zegt dat zij een conversieweg
   met een rapportagetype heeft, DRAAGT op schijf `data-conversie`. Draait
   iemand de generator en vergeet hij de integratiestap, dan valt deze toets
   om met het commando erbij.

   De keten zelf staat in scripts/seo/bouw.mjs; daar is `integreer-conversie`
   nu een stap met een eigen plaats in de orde.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  readFileSync, existsSync, readdirSync, mkdtempSync, rmSync,
} from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

import { WORTEL, conversieOverzicht } from '../conversie.mjs';
/* DE VRAAG "MAG DEZE KNOP WORDEN AANGESLOTEN" KOMT UIT DE TABEL VAN DE PAS, en
   niet uit een tweede lijst in deze bundel. Zij staat sinds 7 december 2026 in
   een eigen module, juist omdat `integreer-conversie.mjs` zijn pas op
   moduleniveau draait en dus niet te importeren is. */
import { magAansluiten } from '../lib/aansluitbaar.mjs';

const MANIFESTPAD = join(WORTEL, 'data', 'seo', 'gegenereerd.json');
const MATRIXPAD = join(WORTEL, 'data', 'seo', 'conversie-integratie.json');

/** De bestandsnamen die de vorige generatorrun heeft geschreven. */
function gegenereerd() {
  if (!existsSync(MANIFESTPAD)) return null;
  const g = JSON.parse(readFileSync(MANIFESTPAD, 'utf8'));
  return Array.isArray(g.bestanden) ? g.bestanden : null;
}

/**
 * De uitslag van de integratiepas, per url.
 *
 * WAAROM UIT EEN BESTAND EN NIET OPNIEUW BEREKEND. Het beleid "welke knop mag
 * worden aangesloten" staat in integreer-conversie.mjs, en dat bestand draait
 * zijn pas op moduleniveau — importeren zou de pas uitvoeren. Het beleid hier
 * naast zetten zou een tweede kopie zijn die stil kan gaan afwijken; precies
 * de fout die deze ronde al drie keer heeft gekost.
 *
 * De pas schrijft zijn uitslag daarom weg met `--json`, als ketenstap, en deze
 * poort leest die. Dat heeft een tweede nut: die uitslag IS het
 * uitzonderingenrapport, met per pagina de reden waarom zij niet is
 * aangesloten.
 */
function matrix() {
  if (!existsSync(MATRIXPAD)) return null;
  const m = JSON.parse(readFileSync(MATRIXPAD, 'utf8'));
  return Array.isArray(m.paginas) ? m : null;
}

/* De uitkomsten waarbij de pagina op schijf een aangesloten knop MOET dragen. */
const AANGESLOTEN_UITKOMSTEN = new Set(['AANGESLOTEN', 'BIJGEWERKT', 'ONGEWIJZIGD']);

function padVoorUrl(url) {
  return join(WORTEL, url === '/' ? 'index.html' : `${url.replace(/^\//, '')}.html`);
}

test('het generatormanifest bestaat en noemt bestanden', () => {
  const lijst = gegenereerd();
  assert.ok(lijst, `${MANIFESTPAD} ontbreekt of draagt geen lijst 'bestanden'`);
  assert.ok(lijst.length > 300,
    `het manifest noemt maar ${lijst.length} bestanden; dat is te weinig voor deze site `
    + 'en dan meet de toets hieronder bijna niets');
});

test('de integratiematrix staat op schijf en dekt elke pagina', () => {
  const m = matrix();
  assert.ok(m, `${MATRIXPAD} ontbreekt. Draai: node scripts/seo/integreer-conversie.mjs `
    + '--json data/seo/conversie-integratie.json');

  /* Elke pagina precies één keer, en alle pagina's van de classificatie. */
  const urls = m.paginas.map((p) => p.url);
  assert.equal(new Set(urls).size, urls.length, 'de matrix noemt een url meer dan één keer');

  const inClassificatie = new Set(
    JSON.parse(readFileSync(join(WORTEL, 'data', 'seo', 'paginaclassificatie.json'), 'utf8'))
      .paginas.map((p) => p.url),
  );
  const gemist = [...inClassificatie].filter((u) => !urls.includes(u));
  assert.deepEqual(gemist.slice(0, 10), [],
    `de matrix verantwoordt ${gemist.length} geclassificeerde pagina's niet: ${gemist.slice(0, 10).join(', ')}`);

  /* En de som van de uitkomsten is het geheel — geen pagina valt tussenuit. */
  const som = Object.values(m.telling || {}).reduce((a, b) => a + b, 0);
  assert.equal(som, m.paginas.length,
    `de telling in de matrix (${som}) dekt niet alle ${m.paginas.length} rijen`);
});

test('elke pagina die de matrix AANGESLOTEN noemt, draagt data-conversie op schijf', () => {
  const m = matrix();
  assert.ok(m, 'zonder matrix meet deze poort niets');

  const ontbreekt = [];
  let gecontroleerd = 0;
  for (const rij of m.paginas) {
    if (!AANGESLOTEN_UITKOMSTEN.has(rij.uitkomst)) continue;
    const pad = padVoorUrl(rij.url);
    if (!existsSync(pad)) { ontbreekt.push(`${rij.url} (bestand weg)`); continue; }
    gecontroleerd += 1;
    if (!readFileSync(pad, 'utf8').includes('data-conversie=')) ontbreekt.push(rij.url);
  }

  assert.ok(gecontroleerd > 300,
    `er zijn maar ${gecontroleerd} aangesloten pagina's gecontroleerd; dat is te weinig — `
    + 'controleer de matrix');

  assert.deepEqual(ontbreekt.slice(0, 15), [],
    `${ontbreekt.length} van de ${gecontroleerd} pagina's die de matrix als aangesloten `
    + 'noemt, dragen GEEN data-conversie op schijf. Dat gebeurt wanneer `genereer.mjs` is '
    + 'gedraaid zonder de integratiestap erna — gemeten: dat haalt 393 van de 395 knoppen '
    + 'weg met exit 0. Herstel met:\n'
    + '    node scripts/seo/classificeer.mjs --stil\n'
    + '    node scripts/seo/integreer-conversie.mjs --schrijf --json data/seo/conversie-integratie.json\n'
    + '    node scripts/seo/classificeer.mjs --stil\n'
    + `Eerste ontbrekende: ${ontbreekt.slice(0, 15).join(', ')}`);
});

test('en omgekeerd: geen UITGEZONDERDE pagina draagt stil wél een knop', () => {
  /* Zonder deze kant kan de matrix verouderen in de andere richting: een
     pagina die inmiddels is aangesloten maar in de matrix nog als
     uitzondering staat, zou de poort hierboven niet eens controleren. */
  const m = matrix();
  assert.ok(m, 'zonder matrix meet deze poort niets');
  const onverwacht = [];
  for (const rij of m.paginas) {
    if (AANGESLOTEN_UITKOMSTEN.has(rij.uitkomst)) continue;
    const pad = padVoorUrl(rij.url);
    if (!existsSync(pad)) continue;
    if (readFileSync(pad, 'utf8').includes('data-conversie=')) onverwacht.push(`${rij.url} (${rij.uitkomst})`);
  }
  assert.deepEqual(onverwacht, [],
    'deze pagina\'s dragen een aangesloten knop terwijl de matrix ze uitzondert; '
    + 'de matrix is verouderd — draai de integratiepas met --json opnieuw');
});

test('elke uitzondering in de matrix draagt een reden', () => {
  /* §2 van de vervolgopdracht vraagt directie om de uitzonderingen te kunnen
     wegen. Een uitzondering zonder reden is niet te wegen. */
  const m = matrix();
  assert.ok(m, 'zonder matrix meet deze poort niets');
  const zonder = m.paginas
    .filter((p) => !AANGESLOTEN_UITKOMSTEN.has(p.uitkomst))
    .filter((p) => !p.waarom || String(p.waarom).trim().length < 20)
    .map((p) => `${p.url} (${p.uitkomst})`);
  assert.deepEqual(zonder, [],
    `deze uitzonderingen dragen geen bruikbare reden: ${zonder.join(', ')}`);
});

test('de keten in bouw.mjs noemt de integratiestap NA genereer', () => {
  /* Een poort die alleen de UITKOMST meet, laat de oorzaak bestaan: wie de
     keten draait, hoort de integratie automatisch mee te krijgen. Deze toets
     meet de orde in bouw.mjs, want een stap die ná `sitemap` staat werkt
     niet — de sitemap en de audit lezen de HTML. */
  const bouw = readFileSync(join(WORTEL, 'scripts', 'seo', 'bouw.mjs'), 'utf8');
  const stap = (naam) => bouw.indexOf(`naam: '${naam}'`);

  const iGenereer = stap('genereer');
  const iIntegreer = stap('integreer-conversie');
  const iSitemap = stap('sitemap');
  const iAudit = stap('audit');

  assert.ok(iGenereer > -1, 'de stap genereer hoort in de keten te staan');
  assert.ok(iIntegreer > -1,
    'de stap integreer-conversie staat NIET in scripts/seo/bouw.mjs. Zonder die stap levert '
    + 'een ketenrun 393 pagina\'s met een knop naar het brochureformulier.');
  assert.ok(iIntegreer > iGenereer,
    'integreer-conversie moet NA genereer staan; de generator overschrijft de bestanden');
  assert.ok(iIntegreer < iSitemap && iIntegreer < iAudit,
    'integreer-conversie moet VOOR sitemap en audit staan; die lezen de HTML');
});

test('de classificatie wordt in de keten OPNIEUW gedraaid na de integratie', () => {
  /* De integratie verandert de knoppen op schijf, en `cta_actueel` in de
     classificatie beschrijft precies die knoppen. Eén classificatierun vóór
     de integratie laat dat veld dus achterlopen, en de poort die eist dat het
     bestand gelijk is aan een verse run wordt rood.

     De nulmeting loopt GEEN risico: die staat in een eigen bestand dat de
     classificatiegenerator niet schrijft. Zie scripts/seo/cta-nulmeting.mjs. */
  const bouw = readFileSync(join(WORTEL, 'scripts', 'seo', 'bouw.mjs'), 'utf8');
  const voorkomens = [...bouw.matchAll(/naam: 'classificeer'/g)].length;
  assert.ok(voorkomens >= 2,
    `de keten noemt 'classificeer' ${voorkomens}x. Hij hoort er TWEE keer in te staan: één keer `
    + 'vóór de integratie (die leest de classificatie) en één keer erna (die legt de nieuwe '
    + 'knoppen in cta_actueel vast).');
});

test('conversieOverzicht en de schijf zijn het eens over hoeveel pagina\'s zijn aangesloten', () => {
  /* De tegenproef op de toets hierboven. Daar wordt per pagina gemeten; hier
     de TELLING, want een uitsluiting die te ruim wordt, maakt die toets stil
     leeg zonder dat er iets ontbreekt. */
  const routes = conversieOverzicht().length;
  const lijst = gegenereerd() || [];
  let aangesloten = 0;
  for (const bestand of lijst) {
    const pad = join(WORTEL, bestand);
    if (existsSync(pad) && readFileSync(pad, 'utf8').includes('data-conversie=')) aangesloten += 1;
  }
  assert.ok(aangesloten > 300,
    `maar ${aangesloten} van de ${lijst.length} gegenereerde bestanden dragen data-conversie, `
    + `terwijl de conversielaag ${routes} routes bepaalt`);
  assert.ok(aangesloten <= routes,
    `er zijn ${aangesloten} aangesloten gegenereerde pagina's maar slechts ${routes} routes; `
    + 'dan draagt een pagina een knop die de conversielaag niet kent');
});

/* ============================================================================
   DE DROOGLOOP MOET ZEGGEN DAT HIJ EEN DROOGLOOP IS
   ----------------------------------------------------------------------------
   GEVONDEN MET EEN MUTATIETOETS, en onafhankelijk nagerekend als een echt gat.

   De mutatie was één teken: `if (!SCHRIJF)` terug naar `if (!SCHRIJF && !TERUG)`
   op regel 406 van integreer-conversie.mjs. Dat is precies de regressie die dat
   bestand in zijn eigen commentaar als historisch defect vastlegt — en geen
   enkele toets ving hem.

   WAT DIE ENE REGEL DOET. `--terug` schrijft niets zonder `--schrijf`. Met de
   mutatie drukt hij wél een volledige uitslag af, meldt "TERUGGEDRAAID = 395
   van 448", en raakt geen bestand aan. Ik heb in deze ronde zelf een
   omkeerbaarheidsproef op die melding gebaseerd en de verkeerde conclusie
   getrokken.

   DE DROOGLOOP IS VEILIG TE STARTEN: hij schrijft per definitie niets. Dezelfde
   aanpak als in cta-nulmeting.test.mjs, die een zusterscript met execFileSync
   start en zijn uitvoer leest.
   ========================================================================== */
test('--terug zonder --schrijf meldt DROOGLOOP en schrijft niets', () => {
  const pas = join(WORTEL, 'scripts', 'seo', 'integreer-conversie.mjs');
  const uit = execFileSync('node', [pas, '--terug'], {
    cwd: WORTEL, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });

  assert.match(uit, /DROOGLOOP/,
    'een terugdraai zonder --schrijf raakt geen enkel bestand aan en moet dat ZEGGEN. '
    + 'Zonder die regel leest de uitslag als een geslaagde terugdraai.');
  assert.match(uit, /NIETS geschreven/i, 'de melding hoort expliciet te zijn');
  assert.match(uit, /--terug --schrijf/,
    'en hij hoort het commando te noemen dat het wél doet');

  /* EN DE TEGENPROEF: de uitslag telt wél wat hij ZOU terugdraaien. Een
     droogloop die niets meldt, is niet te onderscheiden van een lege run. */
  assert.match(uit, /TERUGGEDRAAID = \d+/,
    'de droogloop hoort te melden hoeveel hij zou terugdraaien');
});

test('en de aansluitrichting meldt dat ook', () => {
  const pas = join(WORTEL, 'scripts', 'seo', 'integreer-conversie.mjs');
  const uit = execFileSync('node', [pas], {
    cwd: WORTEL, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
  assert.match(uit, /DROOGLOOP/);
  assert.match(uit, /--schrijf/);
  assert.match(uit, /AANGESLOTEN = \d+ van \d+/);
});

/* ============================================================================
   DE HERO-CTA — DE PAS WERKTE OP ÉÉN KNOP PER PAGINA (G-daef74dd)
   ----------------------------------------------------------------------------
   `laatsteKnop()` gaf `alle[alle.length - 1]` terug, dus sloot deze pas per
   definitie precies één primaire knop aan, hoeveel er ook stonden. Gemeten op
   6 december 2026 over de uitgeleverde pagina's: 394 dragen meer dan één
   primaire knop, en op 383 droeg de LAATSTE de conversieweg terwijl een EERDERE
   die niet droeg — 349 keer naar /energieadvies, 20 keer naar /contact, 14 keer
   naar een anker op de eigen pagina. De bezoeker die bovenaan klikte, kwam dus
   op een brochureformulier terecht zonder herkomst, intentie, paginatype,
   product of rapportagetype; de hele attributie van die lead was weg.

   DE EIGENSCHAP DIE HIER WORDT GETOETST, EN NIET DE VINDPLAATS. Er staat geen
   pagina bij naam en geen aantal: de meting loopt elke uitgeleverde .html af en
   eist dat op een pagina die de conversieweg draagt, GEEN primaire knop vóór de
   dragende knop naar een ANDERE pagina wijst zonder die weg. Dat is dezelfde
   regel die `scripts/browsertest/conversiekeuze.mjs` voor de browserreis
   hanteert: de gevolgde knop is de EERSTE in documentorde.

   DE UITZONDERING IS EEN BESTEMMING DIE DE PAS ZELF AFWIJST, en zij is een
   meting en geen vrijstelling.

   ÉÉN: EEN ANKER OP DE EIGEN PAGINA. 14 pagina's laten hun eerste primaire knop
   naar `#aanvragen` of `#aanvraag` wijzen, en die houdt de bezoeker op de
   pagina en voert hem naar het aanvraagblok eronder. Negen van die pagina's
   zijn de commerciële ingangen.

   TWEE: NAVIGATIE BINNEN DE SITE, en deze tweede is op 7 december 2026
   toegevoegd nadat de poort een gebrek meldde dat niet bestond. GEMETEN op
   commit dce8c86d, na de samenvoeging met origin/main:

     index.html  knop 0  /aanvraag?van=index&…   data-conversie   (hero)
     index.html  knop 1  project-ratio-16        geen             (projectkaart)
     index.html  knop 2  /aanvraag?van=index&…   data-conversie   (afsluiting)

   De poort meldde knop 1. Onwaar: de hero bovenaan DRAAGT de volledige
   conversieweg, dus verliest niemand zijn herkomst, en knop 1 is navigatie naar
   een projectpagina die zelf een conversieweg draagt. `magAansluiten()` keurt
   zo'n bestemming met opzet af en de pas laat de knop staan — zie de kop van
   scripts/seo/lib/aansluitbaar.mjs. Een poort die dat een gebrek noemt, houdt
   de reparatie tegen die zij moet bewaken.

   DE EIS ZAKT HIERDOOR NIET. Wat nog steeds een gebrek is: een EERDERE
   primaire knop naar een bestemming die de pas WEL zou aansluiten
   (/energieadvies, /aanvraag, /contact) zonder dat hij de weg draagt. Dat is
   precies het defect G-daef74dd waarvoor deze poort is gebouwd — 349 keer naar
   /energieadvies en 20 keer naar /contact. De vraag komt uit dezelfde tabel
   als die van de pas, dus er is geen tweede kopie die kan gaan afwijken.
   ========================================================================== */

const PRIMAIRE_KNOP = /<a\s+class="ve-btn ve-btn--primair[^"]*"([^>]*)>/g;

/** Elke uitgeleverde .html in de boom, als pad. */
function uitgeleverdeHtml() {
  const over = new Set(['node_modules', '.git', 'uitvoer', 'intelligence', 'coverage', 'docs', 'api', 'scripts']);
  const uit = [];
  const zoek = (map) => {
    for (const item of readdirSync(map, { withFileTypes: true })) {
      if (item.name.startsWith('.') || over.has(item.name)) continue;
      const pad = join(map, item.name);
      if (item.isDirectory()) { zoek(pad); continue; }
      if (item.name.endsWith('.html')) uit.push(pad);
    }
  };
  zoek(WORTEL);
  return uit;
}

test('geen pagina laat een EERDERE primaire knop zonder conversieweg achter', () => {
  const bestanden = uitgeleverdeHtml();
  assert.ok(bestanden.length > 300,
    `er zijn maar ${bestanden.length} uitgeleverde pagina's gevonden; dan meet deze poort niets`);

  const gebreken = [];
  let metMeerdereDragende = 0;
  for (const pad of bestanden) {
    const html = readFileSync(pad, 'utf8');
    const knoppen = [...html.matchAll(PRIMAIRE_KNOP)].map((m) => ({
      draagt: /\bdata-conversie="/.test(m[1]),
      href: (m[1].match(/\bhref="([^"]*)"/) || [])[1] || '',
    }));
    const laatsteDragende = knoppen.reduce((n, k, i) => (k.draagt ? i : n), -1);
    if (laatsteDragende < 0) continue;
    if (knoppen.filter((k) => k.draagt).length > 1) metMeerdereDragende += 1;
    const url = `/${pad.slice(WORTEL.length + 1).replace(/\.html$/, '').replace(/^index$/, '')}`;
    for (const k of knoppen.slice(0, laatsteDragende)) {
      if (k.draagt) continue;
      /* Een anker op de eigen pagina is geen weggelopen conversie. */
      if (k.href.startsWith('#')) continue;
      /* EN EEN BESTEMMING DIE DE PAS ZELF AFWIJST OOK NIET. De vraag komt uit
         de tabel van de pas en niet uit een tweede lijst hier; zie de kop. */
      if (!magAansluiten(k.href, url)) continue;
      gebreken.push(`${pad.slice(WORTEL.length + 1)} → ${k.href}`);
    }
  }

  /* DE TEGENPROEF OP DE METING ZELF. Zou de verzameling leeg zijn, dan stond de
     lijst hieronder ook leeg en bewees zij niets; deze eis maakt dat verschil
     zichtbaar. */
  assert.ok(metMeerdereDragende > 0,
    'geen enkele pagina draagt de conversieweg op meer dan één primaire knop; dan is de hero-CTA '
    + 'niet aangesloten en meet de lijst hieronder niets');

  assert.deepEqual(gebreken.slice(0, 15), [],
    `${gebreken.length} pagina('s) dragen de conversieweg op een LATERE primaire knop terwijl een `
    + 'EERDERE naar een andere pagina wijst zonder die weg. Dat is de hero-CTA die niet is '
    + 'aangesloten: wie bovenaan klikt, verliest herkomst, intentie, paginatype, product en '
    + 'rapportagetype. Herstel met:\n'
    + '    node scripts/seo/integreer-conversie.mjs --schrijf --json data/seo/conversie-integratie.json\n'
    + `Eerste gebreken: ${gebreken.slice(0, 15).join(', ')}`);
});

test('de terugdraai weegt ELKE aangesloten knop en niet alleen de laatste', () => {
  /* DE ANDERE HELFT VAN DEZELFDE EIGENSCHAP, en zonder haar laat een terugdraai
     resten staan. Gemeten op 6 december 2026 met de terugdraai van vóór deze
     ronde: hij meldde 400 teruggedraaide pagina's en liet op 369 van hen de
     hero aangesloten achter, waardoor de boom na een heen-en-terugronde niet
     byte-identiek was.

     DE DROOGLOOP IS VEILIG: `--terug` zonder `--schrijf` raakt geen bestand aan
     (zie de twee toetsen hierboven). De matrix gaat naar een tijdelijke map en
     niet naar data/seo, zodat deze toets de ketenuitslag niet overschrijft. */
  const map = mkdtempSync(join(tmpdir(), 'vibe-terugdraai-'));
  try {
    const uitpad = join(map, 'terug.json');
    execFileSync('node', [join(WORTEL, 'scripts', 'seo', 'integreer-conversie.mjs'),
      '--terug', '--json', uitpad], { cwd: WORTEL, stdio: ['ignore', 'ignore', 'pipe'] });
    const m = JSON.parse(readFileSync(uitpad, 'utf8'));
    const terug = (m.paginas || []).filter((p) => p.uitkomst === 'TERUGGEDRAAID');
    assert.ok(terug.length > 0, 'de terugdraai zou geen enkele pagina terugdraaien');

    /* Elke rij noemt hoeveel knoppen zij zou terugdraaien, en op schijf staan er
       precies zoveel met het merk van deze pas. Zonder deze gelijkheid kan de
       terugdraai een knop overslaan zonder dat iets opvalt. */
    const afwijkend = [];
    for (const rij of terug) {
      const pad = padVoorUrl(rij.url);
      if (!existsSync(pad)) continue;
      const opSchijf = [...readFileSync(pad, 'utf8').matchAll(PRIMAIRE_KNOP)]
        .filter((x) => /\bdata-conversie="/.test(x[1])).length;
      if (rij.teruggedraaide_knoppen !== opSchijf) {
        afwijkend.push(`${rij.url}: de terugdraai weegt ${rij.teruggedraaide_knoppen} knop(pen), `
          + `op schijf staan er ${opSchijf} aangesloten`);
      }
    }
    assert.deepEqual(afwijkend.slice(0, 15), [],
      `${afwijkend.length} pagina('s) laten knoppen staan bij een terugdraai; dan is de pas niet `
      + `omkeerbaar. ${afwijkend.slice(0, 15).join(' · ')}`);

    const meerdere = terug.filter((p) => (p.teruggedraaide_knoppen || 0) > 1).length;
    assert.ok(meerdere > 0,
      'geen enkele pagina zou meer dan één knop terugdraaien; dan draait deze toets over een boom '
      + 'waarin de hero-CTA niet is aangesloten en bewijst zij niets');
  } finally {
    rmSync(map, { recursive: true, force: true });
  }
});
