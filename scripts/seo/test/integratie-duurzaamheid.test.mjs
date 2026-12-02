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
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

import { WORTEL, conversieOverzicht } from '../conversie.mjs';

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
