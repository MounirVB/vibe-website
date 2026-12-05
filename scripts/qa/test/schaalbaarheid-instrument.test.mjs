/* ============================================================================
   TOETS — HET SCHAALBAARHEIDSINSTRUMENT MEET WAT HET RAPPORTEERT (§24)
   ----------------------------------------------------------------------------
   node --test scripts/qa/test/schaalbaarheid-instrument.test.mjs

   WAAROM DEZE TOETS NAAST `schaalbaarheid.test.mjs` STAAT EN NIET ERIN.
   Dat bestand DRAAIT de hele proef: twaalf onderdelen, met `--licht`, en elke
   rapportage doet ongeveer vijf verzoeken naar PDOK, de 3DBAG en PVGIS. Dat
   duurt tientallen minuten en belast registers van derden, dus het is geen
   plek om een grensgeval van een rekenfunctie te toetsen. En precies daar zat
   de blinde vlek: onderdeel 4 draait op n=20, de proef werd daar alleen met
   `--licht` gedraaid (n=10), en de grens bij twintig werd dus nooit geraakt.

   Deze toets draait de gewraakte functies RECHTSTREEKS, uit de ECHTE bron,
   zonder één verzoek naar buiten en zonder de opstelling te starten. Drie
   bevindingen van de schaalbaarheidsreview van 3 december 2026:

     B2  de geheugenmeting was een ONDERGRENS die zichzelf een piek noemde
     B3  'grote gemeenten' meet de profielcache en niet de telweg
     B9  het kwantielvoorbehoud viel weg op precies de grens van twintig

   DE FUNCTIES KOMEN UIT DE BRON EN NIET UIT EEN KOPIE. `schaalbaarheid.mjs` is
   een script: bij importeren start het een server. Daarom wordt de tekst van de
   functie uit het bestand geknipt en uitgevoerd. Staat de functie er niet meer
   of heet zij anders, dan faalt deze toets met die reden — een toets die zijn
   eigen aanknopingspunt kwijt is, mag niet groen worden.
   ========================================================================== */
import {
  test, describe, before, after,
} from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const BRONPAD = join(WORTEL, 'scripts', 'qa', 'schaalbaarheid.mjs');
const BRON = readFileSync(BRONPAD, 'utf8');

/* OP DE CODE EN NIET OP DE BRON. Deze repository heeft negen keer een poort
   gehad die haar eigen toelichting las; het commentaar gaat er daarom eerst
   uit, en wat overblijft is wat het script werkelijk doet. */
const CODE = BRON.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/**
 * De tekst van één functie op het hoogste niveau.
 *
 * EERST DE PARAMETERLIJST UIT, en dat is geen detail: `function grootheden(
 * waarden, { fouten = 0 } = {})` opent een accolade in zijn PARAMETERS. Mijn
 * eerste versie zocht de eerste `{` na de naam, vond die accolade, en knipte de
 * functie af op 58 tekens — de toets viel om met een syntaxfout in plaats van
 * met een bevinding. De haakjes worden daarom eerst gebalanceerd, en pas daarna
 * begint het LICHAAM.
 *
 * `async` HOORT ERBIJ. Zonder `(?:async )?` vond deze regexp alleen de
 * synchrone functies, en dan is een `async function` niet te toetsen zonder
 * haar na te typen — precies wat de kop van dit bestand verbiedt.
 */
function functietekst(naam) {
  const m = new RegExp(`(?:^|\\n)(?:async )?function ${naam}\\s*\\(`).exec(CODE);
  if (!m) return null;
  const begin = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let haakjes = 0;
  let na = -1;
  for (let i = CODE.indexOf('(', begin); i < CODE.length; i += 1) {
    if (CODE[i] === '(') haakjes += 1;
    else if (CODE[i] === ')') {
      haakjes -= 1;
      if (haakjes === 0) { na = i + 1; break; }
    }
  }
  if (na === -1) return null;
  const open = CODE.indexOf('{', na);
  if (open === -1) return null;
  let diepte = 0;
  for (let i = open; i < CODE.length; i += 1) {
    if (CODE[i] === '{') diepte += 1;
    else if (CODE[i] === '}') {
      diepte -= 1;
      if (diepte === 0) return CODE.slice(begin, i + 1);
    }
  }
  return null;
}

/**
 * Eén functie uit de bron, uitvoerbaar.
 *
 * `vrij` zijn de namen die de functie van buiten nodig heeft; zij worden als
 * parameter meegegeven in plaats van als globale waarde, zodat een functie die
 * stil een nieuwe afhankelijkheid krijgt, hier omvalt en niet stil iets anders
 * meet.
 */
function uitDeBron(naam, vrij = {}) {
  const tekst = functietekst(naam);
  assert.ok(tekst, `de functie \`${naam}\` staat niet in ${BRONPAD}; deze toets heeft geen aanknopingspunt`);
  const namen = Object.keys(vrij);
  // eslint-disable-next-line no-new-func
  const fabriek = new Function(...namen, `${tekst}\nreturn ${naam};`);
  return fabriek(...namen.map((k) => vrij[k]));
}

/* ========================================================================== */
describe('B9 · een kwantiel draagt altijd zijn POSITIE en zijn n', () => {
  let grootheden;
  before(() => { grootheden = uitDeBron('grootheden'); });

  /* Een reeks van n oplopende waarden: dan is de waarde op positie k gelijk aan
     1000 + (k-1) × 10, en is een positie dus narekenbaar. */
  const reeks = (n) => Array.from({ length: n }, (_, i) => 1000 + i * 10);

  test('bij 19, 20 en 21 metingen staat het voorbehoud er — ook op de grens', () => {
    /* DIT IS DE BEVINDING. Het voorbehoud hing aan `n < 20`, en onderdeel 4 van
       de proef draait op exact twintig. Bij n=20 was p95 de negentiende van
       twintig waarden en stond er geen voorbehoud bij. */
    for (const n of [19, 20, 21]) {
      const g = grootheden(reeks(n), { totaal: n });
      assert.match(g.waarschuwing || '', /POSITIE in de reeks/,
        `bij ${n} metingen staat er geen voorbehoud dat p90 en p95 een POSITIE zijn`);
      assert.match(g.waarschuwing, new RegExp(`\\b${n}\\b`),
        `het voorbehoud bij ${n} metingen noemt het aantal metingen niet`);
    }
  });

  test('elk kwantiel noemt de hoeveelste van n het is, en dat klopt met de waarde', () => {
    for (const n of [1, 5, 19, 20, 21, 40]) {
      const waarden = reeks(n);
      const g = grootheden(waarden, { totaal: n });
      assert.ok(g.kwantielposities, `bij ${n} metingen staat er geen positie bij de kwantielen`);
      for (const sleutel of ['p50', 'p90', 'p95']) {
        const m = /^de (\d+)e van (\d+)$/.exec(g.kwantielposities[sleutel] || '');
        assert.ok(m, `de positie van ${sleutel} bij ${n} metingen is onleesbaar: `
          + `"${g.kwantielposities[sleutel]}"`);
        assert.equal(Number(m[2]), n, `de noemer van ${sleutel} is niet het aantal metingen`);
        assert.equal(waarden[Number(m[1]) - 1], g[sleutel],
          `${sleutel} zegt '${g.kwantielposities[sleutel]}' maar die positie draagt een andere waarde`);
      }
    }
  });

  test('bij twintig metingen is p95 de negentiende — en dat staat er', () => {
    const g = grootheden(reeks(20), { totaal: 20 });
    assert.equal(g.kwantielposities.p95, 'de 19e van 20');
    assert.match(g.waarschuwing, /de 19e van 20/,
      'het voorbehoud noemt niet welke positie p95 bij twintig metingen is');
  });

  test('zonder enkele geslaagde meting staat er een reden van betekenis', () => {
    /* `schaalbaarheid.test.mjs` eist voor een onderdeel zonder meting een reden
       van meer dan dertig tekens. Een reden van 28 tekens zou die poort rood
       maken zodra een onderdeel volledig faalt. */
    const g = grootheden([], { fouten: 3, totaal: 3 });
    assert.equal(g.n, 0);
    assert.equal(g.kwantielposities, null, 'er staat een kwantielpositie bij nul metingen');
    assert.ok((g.waarschuwing || '').length > 30,
      `de reden bij nul metingen is te kort om iets te betekenen: "${g.waarschuwing}"`);
  });
});

/* ========================================================================== */
describe('B2 · de geheugenmeting kent de procesboom en noemt de PID-waarde een ondergrens', () => {
  let ontleedPs; let boomOnder; let rssKb;
  before(() => {
    /* DE ECHTE `basename` uit node:path, niet een nabootsing: een eigen
       nabootsing zou een gedrag toetsen dat de bron niet heeft. */
    ontleedPs = uitDeBron('ontleedPs', { basename });
    boomOnder = uitDeBron('boomOnder');
    rssKb = uitDeBron('rssKb', { spawnSync });
  });

  const psNu = () => spawnSync('ps', ['-eo', 'pid=,ppid=,rss=,ucomm='], { encoding: 'utf8' }).stdout || '';

  test('de procestabel komt uit een ECHTE ps-uitvoer en kent dit proces', () => {
    /* GEEN VERZONNEN FIXTURE. De vorm van `ps` is precies wat hier kan
       afwijken; een zelfgeschreven regel zou een vorm toetsen die het
       besturingssysteem misschien niet geeft. */
    const tabel = ontleedPs(psNu());
    assert.ok(tabel.size > 5, `de procestabel is leeg of te klein: ${tabel.size} regels`);
    const eigen = tabel.get(process.pid);
    assert.ok(eigen, 'dit proces staat niet in de eigen procestabel');
    assert.equal(eigen.ppid, process.ppid, 'de ouder-PID uit ps klopt niet met process.ppid');
    assert.ok(eigen.rssKb > 0, 'het RSS van dit proces is geen positief getal');
    assert.ok(!eigen.naam.includes('/'), `de procesnaam draagt een pad: ${eigen.naam}`);
  });

  test('een dode PID levert geen boom en geen nul kilobyte', () => {
    /* `0` en `niet gevonden` zijn twee dingen. Een boom van nul bytes zou als
       een meting lezen. */
    const tabel = ontleedPs(psNu());
    assert.deepEqual(boomOnder(2 ** 30, tabel), []);
    assert.deepEqual(boomOnder(null, tabel), []);
    assert.deepEqual(boomOnder(process.pid, null), []);
  });

  test('NAAD · de boom telt kind EN kleinkind mee, en is groter dan de PID alleen', async () => {
    /* ====================================================================
       DIT IS DE BEVINDING, in zijn kleinste vorm. De PDF-stap start een
       browser als kindproces van de server; die browser start op zijn beurt
       helperprocessen. `ps -o rss= -p <pid>` ziet daar niets van, en toch
       stond dat getal in de uitvoer als "PIEK ... MB tijdens de proef".

       Hier wordt dezelfde vorm nagebouwd met processen die deze toets ZELF
       start: één kind dat één kleinkind start. Geen zoekopdracht op een naam,
       geen vreemde PID.

       ════ HET KLEINKIND WORDT BIJ NAAM GENOEMD ═══════════════════════════
       GEMETEN DEFECT IN DEZE TOETS ZELF, op 5 december 2026 op basis 009d9864.
       De voorwaarde was `boom.length >= 3` met als toelichting "verwacht werden
       dit proces, het kind en het kleinkind". Die drempel wordt ook zonder
       kleinkind gehaald, want `spawnSync('ps', …)` is op het moment van meten
       ZELF een kindproces van dit proces en staat in zijn eigen uitvoer.
       Nagemeten, tien milliseconden na het starten van het kind — dus voordat
       het kleinkind kon bestaan:

           zonder eigen kind   boom.length = 2   [node, ps]
           met kind, 10 ms     boom.length = 3   [node, ps, node]

       De toets ging dus groen op de eerste momentopname (21 ms) en heeft het
       kleinkind nooit gezien. Een toets die zijn eigen naam niet waarmaakt,
       bewaakt niets.

       HET KLEINKIND MELDT NU ZIJN EIGEN PID op de stdout van het kind, en er
       wordt gewacht tot precies DIE PID in de boom staat. En de twee processen
       leven lang genoeg dat de wachtlus geen stopwatch is: het meetbare feit is
       dat de PID in de boom staat, niet dat hij er binnen een bepaalde tijd is.
       ==================================================================== */
    const { spawn } = await import('node:child_process');
    /* VIJFTIG SECONDEN, ruim langer dan de wachtlus hieronder. Met vier
       seconden hing het van machinelast af of de boom er nog stond op het
       moment van meten, en dat is een stopwatch als eis. Beide processen
       worden hieronder op hun EIGEN PID weer opgeruimd. */
    const kind = spawn(process.execPath, ['-e',
      'const {spawn}=require("node:child_process");'
      + 'const k=spawn(process.execPath,["-e","setTimeout(()=>{},50000)"],{stdio:"ignore"});'
      + 'process.stdout.write("KLEINKIND "+k.pid+"\\n");'
      + 'setTimeout(()=>{},50000);'], { stdio: ['ignore', 'pipe', 'ignore'] });
    let kleinkindPid = null;
    kind.stdout.on('data', (d) => {
      const m = /KLEINKIND (\d+)/.exec(String(d));
      if (m) kleinkindPid = Number(m[1]);
    });
    try {
      /* WACHTEN TOT DE BOOM ER IS en niet één momentopname nemen: een toets die
         meet voordat het kleinkind bestaat, is intermitterend en leert de lezer
         opnieuw draaien in plaats van kijken. */
      let boom = [];
      /* ════ BEIDE GETALLEN UIT ÉÉN MOMENTOPNAME ════════════════════════════
         GEMETEN DEFECT IN DEZE TOETS ZELF, op basis 8256005 — dus voor deze
         ronde al aanwezig, en hier nagemeten:

             AssertionError: de boom (57.200 kB) is niet groter dan de PID
             alleen (59.616 kB)

         Dat is onmogelijk — de boom BEVAT de eigen PID — en toch klopte het:
         de boomwaarde kwam uit een `ps`-lijst van een moment eerder en
         `rssKb(process.pid)` deed een NIEUWE `ps`-aanroep daarna. Tussen die
         twee momenten groeide het RSS van dit testproces met 2,4 MB, en de
         toets vergeleek dus twee tijdstippen in plaats van twee grootheden.

         `schaalbaarheid.mjs` schrijft die regel zelf voor, bij het
         herstelgedrag: *"BEIDE GETALLEN KOMEN UIT DEZELFDE BEMONSTERINGEN, en
         dat is een voorwaarde en geen gemak: zou de ene uit de bemonstering
         komen en de andere uit de synchrone meting, dan kon de ondergrens
         HOGER uitkomen dan de piek waar hij in zit."* Precies dat gebeurde —
         in de toets die die eigenschap moet bewaken.

         De tabel wordt daarom BEWAARD en beide getallen komen eruit. */
      let tabel = null;
      const tot = Date.now() + 20000;
      while (Date.now() < tot) {
        tabel = ontleedPs(psNu());
        boom = boomOnder(process.pid, tabel);
        /* DE DRIE DIE ERTOE DOEN, bij PID en niet op aantal: dit proces, het
           kind en het kleinkind. `ps` zelf mag erbij staan — maar hij mag de
           voorwaarde niet vullen. */
        if (kleinkindPid
          && boom.some((p) => p.pid === kind.pid)
          && boom.some((p) => p.pid === kleinkindPid)) break;
        await new Promise((k) => { setTimeout(k, 150); });
      }
      assert.ok(kleinkindPid, 'het kindproces heeft de PID van zijn kleinkind niet gemeld');
      assert.ok(boom.some((p) => p.pid === kind.pid),
        `het eigen kindproces (${kind.pid}) zit niet in de boom: `
        + `${boom.map((p) => `${p.pid}/${p.naam}`).join(' ')}`);
      assert.ok(boom.some((p) => p.pid === kleinkindPid),
        `het KLEINKIND (${kleinkindPid}) zit niet in de boom; dan telt de boommeting alleen de `
        + `eerste laag kinderen: ${boom.map((p) => `${p.pid}/${p.naam}`).join(' ')}`);
      assert.ok(boom.some((p) => p.pid === process.pid), 'de boom telt zijn eigen wortel niet mee');

      const boomKb = boom.reduce((a, p) => a + p.rss_kb, 0);
      /* EN HET KLEINKIND ZIT OOK IN HET GETAL, niet alleen in de lijst. De
         eerste versie van deze toets telde de kilobytes van een boom waarin het
         kleinkind nooit was gevonden; dan is de som een som van iets anders. */
      const eigenDrie = [process.pid, kind.pid, kleinkindPid]
        .map((pid) => tabel.get(pid)?.rssKb ?? 0);
      assert.ok(eigenDrie.every((kb) => kb > 0),
        `niet alle drie de eigen processen dragen een RSS in dezelfde momentopname: ${eigenDrie}`);
      assert.ok(boomKb >= eigenDrie.reduce((a, b) => a + b, 0),
        `de boom telt ${boomKb} kB terwijl dit proces, het kind en het kleinkind er samen al `
        + `${eigenDrie.reduce((a, b) => a + b, 0)} kB dragen`);
      const alleenDezePid = tabel.get(process.pid)?.rssKb ?? 0;
      assert.ok(alleenDezePid > 0, 'het RSS van de eigen PID staat niet in dezelfde momentopname');
      assert.ok(boomKb > alleenDezePid,
        `de boom (${boomKb} kB) is niet groter dan de PID alleen (${alleenDezePid} kB); dan meet de `
        + 'boomwaarde niet wat zij belooft');

      /* EN `rssKb()` BLIJFT GETOETST, want dat is de functie die de proef voor
         de ondergrens gebruikt. Alleen niet meer als tegenhanger van een getal
         uit een ander moment: hier wordt gemeten dat zij een POSITIEF getal
         voor deze PID geeft, en dat is tijdonafhankelijk. */
      assert.ok(rssKb(process.pid) > 0, 'rssKb() geeft geen positief getal voor de eigen PID');
    } finally {
      /* ALLEEN DE PID'S DIE DEZE TOETS ZELF HEEFT GESTART, en nooit een
         patroon: er draaien tientallen werkbomen van deze repository op deze
         machine. Het kleinkind leeft vijftig seconden en moet dus apart op zijn
         EIGEN, gemelde PID worden opgeruimd — een kleinkind dat blijft hangen
         zou de volgende meting vervuilen. */
      try { kind.kill('SIGTERM'); } catch { /* al weg */ }
      if (kleinkindPid) { try { process.kill(kleinkindPid, 'SIGTERM'); } catch { /* al weg */ } }
    }
  });

  test('de uitvoer noemt de PID-waarde een ONDERGRENS en de boomwaarde de piek', () => {
    assert.match(CODE, /geheugen_piek_eigen_proces_mb/,
      'het dossier draagt geen apart veld voor het geheugen van het serverproces alleen');
    assert.match(CODE, /geheugen_piek_procesboom_mb/,
      'het dossier draagt geen piek over de procesboom');
    assert.match(CODE, /geheugen_bemonsteringen/,
      'de geheugenpiek staat in het dossier zonder het aantal bemonsteringen erbij');
    assert.match(CODE, /ONDERGRENS/,
      'nergens in de uitvoer of het dossier staat dat de PID-meting een ondergrens is');
    assert.ok(!/geheugen_piek_mb/.test(CODE),
      'het veld `geheugen_piek_mb` bestaat nog; dat was de naam die een ondergrens een piek noemde');
  });

  test('zij meet nooit op een procesnaam', () => {
    /* Dezelfde grens als in `schaalbaarheid.test.mjs`, en zij geldt ook voor de
       nieuwe boommeting: er draaien tientallen werkbomen van deze repository op
       deze machine, en een naam treft ze allemaal. */
    for (const verboden of ['pkill', 'killall', 'pgrep']) {
      assert.ok(!CODE.includes(verboden), `de proef gebruikt '${verboden}'`);
    }
    assert.match(CODE, /'ps', \['-eo', 'pid=,ppid=,rss=,ucomm='\]/,
      'de boommeting vraagt geen expliciete pid/ppid/rss-lijst');
    assert.match(CODE, /'ps', \['-o', 'rss=', '-p', String\(pid\)\]/,
      'de meting op de eigen PID is niet meer de expliciete vorm');
  });
});

/* ========================================================================== */
describe('B3 · onderdeel 2 zegt dat het de PROFIELCACHE meet en niet de telweg', () => {
  let profielstand; let hulp;
  before(async () => {
    profielstand = uitDeBron('profielstand');
    /* DE ECHTE LEZERS EN DE ECHTE INDEX. Een verzonnen profiel zou een
       voorwaarde toetsen die de engine niet hanteert; dit is dezelfde
       verzameling functies die `scripts/rapport/engine.mjs` gebruikt. */
    const { lees } = await import('../../rapport/gebiedsprofielen/opslag.mjs');
    const { voorRapportage } = await import('../../rapport/gebiedsprofielen/profiel.mjs');
    const { maakGebied } = await import('../../rapport/gebieden/entiteiten.mjs');
    const { STATUS } = await import('../../rapport/bronnen.mjs');
    const index = JSON.parse(readFileSync(join(WORTEL, 'data', 'gebiedsprofielen', 'index.json'), 'utf8'));
    hulp = {
      profielen: index.profielen,
      maakGebied,
      leesProfiel: lees,
      voorRapportage,
      gemetenStatus: STATUS.GEMETEN,
    };
  });

  test('een gemeente MET profiel wordt als PROFIELCACHE gemeld, met statcode en pandtelling', () => {
    const s = profielstand('Amsterdam', hulp);
    assert.equal(s.vastgesteld, true);
    assert.equal(s.profiel_aanwezig, true, 'er ligt geen profiel voor Amsterdam in deze werkboom');
    assert.equal(s.levert_gemeten_feit, true,
      `het Amsterdamprofiel levert geen GEMETEN feit: ${s.waarom}`);
    assert.equal(s.weg, 'PROFIELCACHE',
      'de gemeten weg heet niet PROFIELCACHE; dan leest de tijd als een uitspraak over omvang');
    assert.match(String(s.statcode), /^GM\d{4}$/, `statcode onbruikbaar: ${s.statcode}`);
    assert.ok(Number(s.noemer_panden) > 0,
      'het aantal panden staat niet bij de uitkomst; dan is er geen noemer bij het getal');
  });

  test('een gemeente ZONDER profiel krijgt TELWEG en niet stil hetzelfde antwoord', () => {
    /* `false` en `null` zijn hier twee dingen: geen profiel is iets anders dan
       een profiel dat niet is te lezen. */
    const s = profielstand('Dit Is Geen Gemeente', hulp);
    assert.equal(s.vastgesteld, true);
    assert.equal(s.profiel_aanwezig, false);
    assert.equal(s.levert_gemeten_feit, false);
    assert.equal(s.weg, 'TELWEG');
    assert.equal(s.statcode, null);
    assert.ok((s.waarom || '').length > 10, 'er staat geen reden bij');
  });

  test('zonder profiellaag is de stand NIET VASTGESTELD en niet stil TELWEG', () => {
    const s = profielstand('Amsterdam', {});
    assert.equal(s.vastgesteld, false);
    assert.equal(s.weg, 'NIET_VASTGESTELD',
      'een ontbrekende profiellaag leest als een gemeente zonder profiel; dat is een ander feit');
    assert.equal(s.profiel_aanwezig, null, 'een onbekende stand wordt als `false` gemeld');
  });

  test('de onware belofte over SCHAAL staat niet meer in de bron', () => {
    /* Hier stond: drie gemeenten van verschillende omvang, "zodat de uitkomst
       iets zegt over de SCHAAL". Dat kon niet waar zijn: alle drie halen hun
       gebiedsaggregatie uit een voorberekend bestand. */
    assert.ok(!/zodat de uitkomst iets zegt over\s+de SCHAAL/.test(BRON),
      'onderdeel 2 belooft nog steeds dat zijn uitkomst iets over de schaal zegt');
  });

  test('het dossier draagt per onderdeel welke weg er is gelopen', () => {
    assert.match(CODE, /gemeten_weg/,
      'het dossier zegt niet welke weg de gebiedsrapportage heeft gelopen');
    assert.match(CODE, /PROFIELCACHE/, 'de uitkomst noemt de profielcache niet');
    assert.match(CODE, /ongecachete_telweg/,
      'er staat niet in het dossier dat de ongecachete telweg NIET is gemeten');
  });
});

/* ==========================================================================
   B10 · EEN GEMOTIVEERDE WEIGERING IS GEEN FOUT VAN DE KETEN
   --------------------------------------------------------------------------
   GEMETEN OP 5 DECEMBER 2026, over een volle ronde van `schaalbaarheid.mjs`:

     onderdeel 2  n=2 totaal=3  foutpercentage 33,3 %
     Cuijk (geen profiel, TELWEG): ONVOLDOENDE_DATA in 1.620 ms

   Nul ketens hadden gefaald. Land van Cuijk heeft geen gebiedsprofiel, de
   engine liep de telweg en de keten gaf ONVOLDOENDE_DATA — een eindstand die
   `api/rapport/opslag.js` als een van zijn vier statussen kent, die een
   `waarom` draagt en die de aanvrager met een reden te zien krijgt. Dat is de
   keten die zijn grens kent, niet de keten die stuk is.

   HET IS DEZELFDE VORM DIE ONDERDEEL 3 AL HAD OPGELOST: daar wordt een 413 van
   het plafond apart geteld met de toelichting "GEEN FOUT VAN DE KETEN". De
   rapportage-onderdelen telden hun weigeringen nog wel als fout, en dan staat
   er in het dossier een foutpercentage dat over iets anders gaat.
   ======================================================================== */
describe('B10 · een gemotiveerde weigering telt niet als fout', () => {
  let grootheden;
  before(() => { grootheden = uitDeBron('grootheden'); });

  test('drie pogingen, één gemotiveerde weigering: foutpercentage 0 en niet 33,3', () => {
    const g = grootheden([1639, 2433], { fouten: 0, geweigerd: 1, totaal: 3 });
    assert.equal(g.n, 2);
    assert.equal(g.totaal, 3);
    assert.equal(g.foutpercentage, 0,
      'een ONVOLDOENDE_DATA wordt nog als fout van de keten geteld');
    assert.equal(g.weigeringspercentage, 33.3,
      'de weigering is weggevallen in plaats van apart geteld');
    assert.equal(g.geweigerd, 1);
    assert.equal(g.fouten, 0);
  });

  test('een ECHTE fout blijft een fout, en de twee lopen niet door elkaar', () => {
    const g = grootheden([1000], { fouten: 2, geweigerd: 1, totaal: 4 });
    assert.equal(g.foutpercentage, 50, 'twee van vier pogingen faalden; dat is 50 procent');
    assert.equal(g.weigeringspercentage, 25);
    /* De som van de drie groepen is het totaal. Zonder deze regel kan een
       poging in geen enkele groep vallen en stil verdwijnen. */
    assert.equal(g.n + g.fouten + g.geweigerd, g.totaal);
  });

  test('zonder `geweigerd` verandert niets — de oude aanroepvorm blijft werken', () => {
    const g = grootheden([1000, 2000], { fouten: 1, totaal: 3 });
    assert.equal(g.foutpercentage, 33.3);
    assert.equal(g.geweigerd, 0);
    assert.equal(g.weigeringspercentage, 0);
  });

  test('nul geslaagde metingen: de reden noemt fouten EN weigeringen apart', () => {
    const g = grootheden([], { fouten: 1, geweigerd: 2, totaal: 3 });
    assert.equal(g.n, 0);
    assert.equal(g.foutpercentage, 33.3);
    assert.equal(g.weigeringspercentage, 66.7);
    assert.match(g.waarschuwing, /1 fout/);
    assert.match(g.waarschuwing, /2 gemotiveerd geweigerd/);
  });

  test('uitkomstVan · de drie eindstanden van de keten, en TIJD_OP is een fout', () => {
    const uitkomstVan = uitDeBron('uitkomstVan', {
      UITKOMST: { GESLAAGD: 'GESLAAGD', GEMOTIVEERD_GEWEIGERD: 'GEMOTIVEERD_GEWEIGERD', FOUT: 'FOUT' },
    });
    assert.equal(uitkomstVan('GEREED'), 'GESLAAGD');
    assert.equal(uitkomstVan('ONVOLDOENDE_DATA'), 'GEMOTIVEERD_GEWEIGERD');
    assert.equal(uitkomstVan('MISLUKT'), 'FOUT');
    /* TIJD_OP is van de PROEF en niet van de keten: wij weten dan niet wat er
       is gebeurd. Dat telt als fout, want een onbekende uitkomst mag nooit als
       gemotiveerde weigering lezen. */
    assert.equal(uitkomstVan('TIJD_OP'), 'FOUT');
    assert.equal(uitkomstVan('IN_BEHANDELING'), 'FOUT');
    assert.equal(uitkomstVan(undefined), 'FOUT');
  });

  test('verdeel · de drie groepen sluiten elkaar uit en dekken alles', () => {
    const verdeel = uitDeBron('verdeel', {
      UITKOMST: { GESLAAGD: 'GESLAAGD', GEMOTIVEERD_GEWEIGERD: 'GEMOTIVEERD_GEWEIGERD', FOUT: 'FOUT' },
    });
    const v = verdeel([
      { uitkomst: 'GESLAAGD' }, { uitkomst: 'GESLAAGD' },
      { uitkomst: 'GEMOTIVEERD_GEWEIGERD' },
      { uitkomst: 'FOUT' },
    ]);
    assert.equal(v.geslaagd.length, 2);
    assert.equal(v.geweigerd.length, 1);
    assert.equal(v.fout.length, 1);
    assert.equal(v.totaal, 4);
    assert.equal(v.geslaagd.length + v.geweigerd.length + v.fout.length, v.totaal);
  });

  test('geen enkel onderdeel telt een rapportagepoging nog met `x.ok`', () => {
    /* ====================================================================
       DIT IS DE BEVINDING ALS CODETOETS, en zij is MET OPZET smal.

       `const goed = r.filter((x) => x.ok)` gevolgd door
       `fouten: r.length - goed.length` was de vorm die drie eindstanden tot
       twee maakte. Die aftrekking staat elders in dit script nog vijf keer en
       daar is zij JUIST: onderdeel 4, 5, 7, 10 en 12 kennen geen
       ONVOLDOENDE_DATA — daar is alles-behalve-200 of alles-behalve-exit-0
       werkelijk een fout. Een toets die de aftrekking repobreed verbiedt, zou
       vijf correcte plekken afkeuren en daarmee de verkeerde les vastpinnen.

       Wat hier wél geldt: een poging die door `eenRapportage()` is gedaan,
       draagt drie standen, en dan mag `ok` niet de teller zijn.
       ==================================================================== */
    assert.ok(!/filter\(\(x\) => x\.ok\)/.test(CODE),
      'een rapportagepoging wordt nog op `x.ok` geteld; dan is ONVOLDOENDE_DATA weer een fout');
    const metGeweigerd = (CODE.match(/geweigerd: v\.geweigerd\.length/g) || []).length;
    assert.ok(metGeweigerd >= 2,
      `${metGeweigerd} onderdeel(en) geven hun weigeringen apart door; onderdeel 1 en 2 doen `
      + 'beide rapportagepogingen en moeten dat beide doen');
    /* En de verdeling komt uit ÉÉN functie. Twee plekken die zelf verdelen,
       lopen uiteen zodra er een vierde status bij komt. */
    assert.ok((CODE.match(/verdeel\(/g) || []).length >= 3,
      'de drieslag wordt niet via de gedeelde `verdeel()` gedaan');
  });

  test('het dossier draagt de weigeringen MET hun reden', () => {
    assert.match(CODE, /weigeringen:/,
      'het dossier noemt geen weigeringen, dus een weigeringspercentage is niet na te rekenen');
    assert.match(CODE, /weigeringspercentage/,
      'er is geen apart percentage voor gemotiveerde weigeringen');
  });
});

/* ==========================================================================
   B11 · EEN ONDERDEEL DAT DE GEBEURTENISLUS STILZET, HEEFT TOCH EEN GETAL
   --------------------------------------------------------------------------
   GEMETEN OP 5 DECEMBER 2026, over een volle ronde: ZEVEN van de twaalf
   onderdelen kregen `geheugen_boom_piek_mb: null` met
   `geheugen_boom_bemonsteringen: 0`. Bij onderdeel 7 (scheduler, 3 x 1.812 ms)
   en 12 (Authority-producten, 2 x circa 795 ms) komt dat doordat die
   onderdelen met `spawnSync` werken: dan draait de async-bemonsteraar geen
   enkele ronde. `null` las in het dossier als "hier is geen geheugen" terwijl
   het "hier is niet gemeten" betekent — en §65 vraagt geheugengebruik PER
   onderdeel.
   ======================================================================== */
describe('B11 · de momentopname op de onderdeelgrens', () => {
  test('er is een APARTE grootheid voor de momentopname, met een eigen naam', () => {
    assert.match(CODE, /geheugen_boom_grens_mb/,
      'er is geen apart veld voor de synchrone momentopname op de onderdeelgrens');
    assert.match(CODE, /geheugen_boom_grootheid/,
      'het dossier zegt per onderdeel niet WELKE grootheid het geheugengetal is');
    /* DE MOMENTOPNAME MAG DE BEMONSTERDE PIEK NIET STIL OPTILLEN. Twee bronnen
       in één getal is geen uitspraak meer — dezelfde regel als ONDERGRENS
       tegenover PIEK bij het herstelgedrag. */
    assert.match(CODE, /piekBoomGrensKb/,
      'de hoogste momentopname wordt niet apart bijgehouden');
    assert.ok(!/piekBoomKb\s*=\s*Math\.max\(geheugen\.piekBoomKb,\s*boomGrensKb/.test(CODE),
      'de synchrone momentopname wordt in de bemonsterde piek gerekend');
  });

  test('de synchrone boommeting vraagt dezelfde expliciete ps-vorm', () => {
    /* Nooit op een procesnaam, ook niet in de nieuwe synchrone weg. */
    const treffers = CODE.match(/'ps', \['-eo', 'pid=,ppid=,rss=,ucomm='\]/g) || [];
    assert.ok(treffers.length >= 2,
      `de synchrone boommeting gebruikt een andere ps-vorm dan de bemonsterde (${treffers.length} treffer(s))`);
  });

  test('het dossier noemt de onderdelen die NIET zijn bemonsterd', () => {
    assert.match(CODE, /geheugen_onderdelen_zonder_bemonstering/,
      'het dossier zegt niet welke onderdelen zonder bemonstering zijn gebleven');
    assert.match(CODE, /geheugen_piek_procesboom_op_grenzen_mb/,
      'de hoogste momentopname komt niet in het herstelgedrag terecht');
  });

  /* ========================================================================
     B12 · DE BEHEERSLEUTEL WORDT AFGEWACHT EN NIET ÉÉN KEER BEKEKEN
     ------------------------------------------------------------------------
     GEMETEN OP 5 DECEMBER 2026, in één ronde van `schaalbaarheid.test.mjs`
     terwijl er vijf volledige suites naast elkaar liepen: vier onderdelen
     (3, 5, 6 en 8) meldden `GEEN METING — geen beheersleutel`, en de poort
     "wat NIET is gemeten, draagt een reden" werd rood omdat die reden
     zeventien tekens is en er dertig worden geëist.

     `wachtTotLuistert()` meet dat de server LUISTERT; de sleutel schrijft hij
     daar los van. Eén `existsSync` direct daarna is dus een race, en die
     verliest vier van de twaalf onderdelen op een drukke machine.
     ==================================================================== */
  test('B12 · de sleutel wordt afgewacht, en een uitblijvende sleutel draagt een echte reden', () => {
    /* Een wachtlus op het sleutelbestand, en niet één blik. */
    assert.match(CODE, /while \(Date\.now\(\) < tot && !existsSync\(sleutelbestand\)\)/,
      'de beheersleutel wordt niet afgewacht; op een drukke machine verliest dat vier onderdelen');

    /* En de reden moet de poort van schaalbaarheid.test.mjs halen: meer dan
       dertig tekens. Die eis staat daar en wordt hier NAGEMETEN op de tekst
       zelf, zodat een ingekorte reden hier omvalt en niet pas in een volle
       ronde van tientallen minuten. */
    const m = /const GEEN_SLEUTEL = ([\s\S]*?);\n/.exec(CODE);
    assert.ok(m, 'er is geen gedeelde reden voor een ontbrekende beheersleutel');
    const tekst = m[1].split('\n').map((r) => r.trim().replace(/^\+\s*/, ''))
      .join(' ').replace(/'/g, '').replace(/\$\{[^}]*\}/g, 'X');
    assert.ok(tekst.length > 30,
      `de reden bij een ontbrekende beheersleutel is ${tekst.length} tekens; de poort eist meer dan 30`);
    assert.match(tekst, /NIET GEMETEN/,
      'de reden zegt niet dat het onderdeel NIET GEMETEN is; "nul" en "niet gemeten" zijn twee dingen');

    /* En hij staat op ÉÉN plek. Vier onderdelen gebruiken hem; vier eigen
       teksten lopen uiteen zodra er één wordt bijgewerkt. */
    assert.equal((CODE.match(/waarschuwing: GEEN_SLEUTEL/g) || []).length, 4,
      'niet alle vier de onderdelen achter de beheersleutel gebruiken dezelfde reden');
    assert.ok(!/waarschuwing: 'geen beheersleutel/.test(CODE),
      "er staat nog een korte 'geen beheersleutel'-reden in de bron");
  });

  test('de uitvoer noemt een momentopname geen piek', () => {
    /* Dezelfde regel die `geheugen_piek_mb` heeft laten verdwijnen: een
       ondergrens of een momentopname die zich een piek noemt, leest als een
       plafond. */
    assert.match(BRON, /momentopname op de grens/,
      'de uitvoer legt niet uit dat het grensgetal een momentopname is');
    assert.match(BRON, /is geen piek: het zware/,
      'er staat niet bij dat een momentopname op de grens geen piek is');
  });
});

/* ==========================================================================
   B13 · DE PROEF MEET HAAR EIGEN SERVER, OP EEN POORT DIE ZIJ HEEFT GEKREGEN
   --------------------------------------------------------------------------
   GEMETEN OP 5 DECEMBER 2026 met een vreemde server op de gevraagde poort —
   twee werkbomen die deze proef naast elkaar draaien is genoeg, en er staan er
   ongeveer vijfenvijftig op deze machine:

     onze eigen ontwikkelserver      EADDRINUSE, proces weg
     `wachtTotLuistert()` vroeg `/`  200 — van de VREEMDE server
     de proef                        liep volledig door, exitcode 0
     het dossier                     `GEMETEN 4/12`, basis op de bezette poort
     onderdeel 4                     n=10, p50/p90/p95 van een ANDER proces
     onderdeel 3, 5, 6 en 8          `geen beheersleutel` — de vreemde server
                                     schreef die in ZIJN eigen opslagmap
     geheugen bij de start           null; onze PID bestond niet meer

   TWEE LAGEN, en zij dekken elk een andere helft. `kiesPoort()` zorgt dat de
   poort wordt GEKREGEN in plaats van aangenomen; `wachtTotLuistert()` zorgt dat
   een antwoord op die poort pas een opstelling is als ONS EIGEN kindproces
   meldt dat het daar luistert. De eerste voorkomt de botsing, de tweede maakt
   dat een botsing nooit stil een meting wordt.
   ======================================================================== */
describe('B13 · de poort wordt gekregen, niet aangenomen', () => {
  let bindProef; let kiesPoort;
  before(async () => {
    const { createServer } = await import('node:net');
    bindProef = uitDeBron('bindProef', { createServer });
    kiesPoort = uitDeBron('kiesPoort', { bindProef });
  });

  /** Een poort die ECHT bezet is, met de luisteraar erbij om weer op te ruimen. */
  const bezetEenPoort = async () => {
    const { createServer } = await import('node:net');
    const s = createServer();
    await new Promise((k) => { s.listen(0, '127.0.0.1', k); });
    return { poort: s.address().port, sluit: () => new Promise((k) => s.close(k)) };
  };

  test('een bezette poort is niet vrij, en een gekregen poort wel', async () => {
    /* GEEN VAST POORTNUMMER IN DEZE TOETS. Een toets die 4299 bezet maakt om
       te bewijzen dat 4299 bezet kan zijn, botst zelf met de werkboom ernaast.
       Het besturingssysteem wijst er een aan en die wordt bezet gemaakt. */
    const bezet = await bezetEenPoort();
    try {
      assert.equal((await bindProef(bezet.poort)).vrij, false,
        `poort ${bezet.poort} is bezet door deze toets en wordt toch vrij gemeld`);
      const gekregen = await bindProef(0);
      assert.equal(gekregen.vrij, true, `het besturingssysteem gaf geen vrije poort: ${gekregen.code}`);
      assert.ok(gekregen.poort > 0, 'een gekregen poort is geen positief getal');
    } finally { await bezet.sluit(); }
  });

  test('DE BEVINDING · een bezette poort levert een ANDERE poort, met de reden erbij', async () => {
    const bezet = await bezetEenPoort();
    try {
      const k = await kiesPoort(bezet.poort);
      assert.notEqual(k.poort, bezet.poort,
        `de proef zou haar server op de bezette poort ${bezet.poort} zetten; daar luistert een `
        + 'ander proces, en dat proces werd gemeten');
      assert.equal(k.gevraagd, bezet.poort, 'het dossier verliest welke poort was gevraagd');
      assert.equal(k.gekozen_door, 'BESTURINGSSYSTEEM');
      assert.match(k.waarom, new RegExp(`\\b${bezet.poort}\\b`),
        'de reden noemt de bezette poort niet, dus is niet na te gaan wat er is gebeurd');
      /* En de vervanger is werkelijk te binden. Een getal dat niemand heeft
         gebonden, is een aanname. */
      assert.equal((await bindProef(k.poort)).vrij, true,
        `de gekozen vervanger ${k.poort} is zelf niet te binden`);
    } finally { await bezet.sluit(); }
  });

  test('zonder verzoek vraagt zij het besturingssysteem er een', async () => {
    const k = await kiesPoort(null);
    assert.equal(k.gevraagd, null);
    assert.equal(k.gekozen_door, 'BESTURINGSSYSTEEM');
    assert.ok(k.poort > 0, `geen bruikbare poort: ${JSON.stringify(k)}`);
    assert.ok((k.waarom || '').length > 20, `de reden is te kort om iets te betekenen: "${k.waarom}"`);
  });

  test('een VRIJE gevraagde poort wordt ingewilligd — `--poort` blijft werken', async () => {
    /* `scripts/oplevering.mjs` vraagt 4289 en `oplevering-consistentie.test.mjs`
       eist dat elke meting een EIGEN poort vraagt. Dat verzoek moet dus worden
       ingewilligd zolang de poort vrij is; anders is de reparatie een
       versoepeling van een andere eis. */
    const vrij = await bindProef(0);
    const k = await kiesPoort(vrij.poort);
    assert.equal(k.poort, vrij.poort, 'een vrije gevraagde poort wordt niet ingewilligd');
    assert.equal(k.gekozen_door, 'VERZOEK');
  });

  test('het dossier zegt op welke poort is gemeten en op wiens gezag', () => {
    for (const veld of ['poort_gevraagd', 'poort_gekozen_door', 'poort_waarom', 'eigen_server_waarom']) {
      assert.match(CODE, new RegExp(veld),
        `het dossier draagt geen \`${veld}\`; dan staat er een \`basis\` zonder dat iets zegt of `
        + 'die server van deze proef was');
    }
  });
});

describe('B13 · een antwoord op een poort is geen identiteit', () => {
  let wachtTotLuistert;
  /** De stand die de toets aan de gewraakte functie voorschotelt. */
  let stand;
  let stub; let BASIS;

  before(async () => {
    const { createServer } = await import('node:http');
    /* EEN ECHTE VREEMDE SERVER, en geen nabootsing van `fetch`. De bevinding
       gaat erover dat een ANDER proces 200 geeft; dat moet hier ook een ander
       proces zijn — of in elk geval een echte HTTP-server die deze proef niet
       heeft gestart. */
    stub = createServer((_, res) => { res.writeHead(200); res.end('vreemde server'); });
    await new Promise((k) => { stub.listen(0, '127.0.0.1', k); });
    BASIS = `http://127.0.0.1:${stub.address().port}`;
    wachtTotLuistert = uitDeBron('wachtTotLuistert', {
      /* `eigenOpstelling` is met opzet een FUNCTIE en geen waarde: de stand
         verandert terwijl er wordt gewacht. */
      eigenOpstelling: () => stand,
      POORT: stub.address().port,
      BASIS,
      wacht: (ms) => new Promise((k) => { setTimeout(k, ms); }),
    });
  });

  after(() => { stub.close(); });

  test('de vreemde server antwoordt werkelijk met 200 — anders meet deze toets niets', async () => {
    const a = await fetch(`${BASIS}/`);
    assert.equal(a.status, 200, 'de opgezette vreemde server antwoordt niet; dan bewijst het '
      + 'vervolg van deze suite niets');
  });

  test('DE BEVINDING · ons serverproces is weg, de poort antwoordt 200: GEEN opstelling', async () => {
    /* Dit is de vorm waarin het gebeurde: EADDRINUSE, ons proces weg, en een
       ander proces dat 200 geeft. Vóór de reparatie gaf `wachtTotLuistert()`
       hier `true` terug en liep de hele proef op de keten van dat andere
       proces. */
    stand = { gestopt: { code: 1, signaal: null }, meldtOnzePoort: false };
    const r = await wachtTotLuistert(5000);
    assert.equal(r.ok, false,
      'een 200 van een proces dat deze proef niet heeft gestart, geldt nog als opstelling');
    assert.match(r.waarom, /EIGEN SERVERPROCES IS GESTOPT/,
      `de reden zegt niet dat ons eigen proces weg was: "${r.waarom}"`);
  });

  test('ons proces leeft, maar meldde nooit deze poort: ook geen opstelling', async () => {
    /* De tweede helft van dezelfde race: het exitbericht kan NA het eerste
       antwoord komen. Dan is de enige vraag die telt of ONS kindproces zelf
       heeft gemeld dat het hier luistert. */
    stand = { gestopt: null, meldtOnzePoort: false };
    const r = await wachtTotLuistert(600);
    assert.equal(r.ok, false, 'een 200 zonder dat onze eigen server deze poort meldde, geldt als opstelling');
    assert.match(r.waarom, new RegExp(`\\b${stub.address().port}\\b`),
      `de reden noemt de poort niet: "${r.waarom}"`);
  });

  test('en als onze eigen server de poort WEL meldt, komt de opstelling er', async () => {
    /* Zonder deze toets zou een functie die altijd `ok: false` teruggeeft de
       twee hierboven halen, en dan meet de proef nooit meer iets. */
    stand = { gestopt: null, meldtOnzePoort: true };
    const r = await wachtTotLuistert(5000);
    assert.equal(r.ok, true, `de eigen opstelling wordt niet erkend: ${r.waarom}`);
    assert.match(r.waarom, /HTTP 200/, 'de reden draagt de statuscode van het antwoord niet');
  });
});

/* ==========================================================================
   B14 · EEN FOUT ZONDER CODE IS GEEN METING
   --------------------------------------------------------------------------
   GEMETEN OP 5 DECEMBER 2026 in een volle ronde: onderdeel 4 meldde
   `n=0 totaal=10 fouten=10 foutpercentage 100` met als enige toelichting
   `uitkomsten {}`. Die verdeling werd uitsluitend over de GESLAAGDE antwoorden
   gemaakt en was dus leeg precies wanneer zij nodig was. Dezelfde tien
   verzoeken los op een verse server gaven tien keer 200 in 145–510 ms.
   ======================================================================== */
describe('B14 · een mislukking draagt haar statuscode', () => {
  let statusverdeling;
  before(() => { statusverdeling = uitDeBron('statusverdeling'); });

  test('de verdeling gaat over ALLE pogingen, niet alleen de geslaagde', () => {
    const v = statusverdeling([
      { status: 200 }, { status: 200 }, { status: 429 }, { status: 503 }, { status: 429 },
    ]);
    assert.deepEqual(v, { 200: 2, 429: 2, 503: 1 });
  });

  test('tien mislukkingen geven een verdeling die NIET leeg is', () => {
    /* Dit is de bevinding in haar kleinste vorm: nul geslaagde pogingen hoort
       de meest gevulde verdeling te geven, niet de leegste. */
    const v = statusverdeling(Array.from({ length: 10 }, () => ({ status: 429 })));
    assert.deepEqual(v, { 429: 10 });
    assert.notDeepEqual(v, {}, 'bij tien mislukkingen blijft de verdeling leeg');
  });

  test('geen antwoord draagt een eigen code en leest niet als een status', () => {
    /* `haal()` geeft `status: 0` als er geen antwoord kwam. `0` en `200` zijn
       twee verschillende uitkomsten en mogen niet samenvallen. */
    assert.deepEqual(statusverdeling([{ status: 0 }, {}, { status: undefined }]), { 0: 3 });
  });

  test('onderdeel 4 geeft die verdeling door aan het dossier', () => {
    assert.match(CODE, /statusverdeling: statussen/,
      'onderdeel 4 draagt zijn statusverdeling niet in het dossier');
    assert.match(CODE, /statusverdeling\(r\)/,
      'de verdeling wordt niet over ALLE pogingen van onderdeel 4 gemaakt');
  });
});
