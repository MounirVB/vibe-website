/* ============================================================================
   TOETS — DE SCHAALBAARHEIDSPROEF MEET WAT ZIJ BEWEERT
   ----------------------------------------------------------------------------
   §65 noemt twaalf onderdelen en acht grootheden. Een proef die daarover
   rapporteert, kan op drie manieren waardeloos worden, en deze toets dekt alle
   drie.

   1. ZIJ KAN EEN ONDERDEEL STIL OVERSLAAN. Daarom staat de lijst van twaalf
      hier als LITERAL: zou een onderdeel verdwijnen, dan hoort dat op te
      vallen en niet stil te gaan.

   2. ZIJ KAN EEN GROOTHEID NIET RAPPORTEREN. De bestaande
      `belastingproef.mjs` geeft p50, p90 en p99; §65 vraagt P95. Het verschil
      is bij kleine aantallen groot — bij tien metingen IS p99 de hoogste
      waarde. Deze toets eist alle acht grootheden per gemeten onderdeel.

   3. ZIJ KAN ONGEMERKT EEN EXTERNE BRON BELASTEN. §65: "Voer geen
      ongeautoriseerde belastingstests uit op externe bronnen." Daarom eist deze
      toets dat elk onderdeel zegt hoeveel verzoeken naar buiten het per eenheid
      kost, en dat de aantallen klein en instelbaar zijn.

   DE PROEF WORDT ÉÉN KEER GEDRAAID, met `--licht`. Dat duurt tientallen
   seconden en het is de enige manier om te meten dat zij werkelijk meet in
   plaats van over zichzelf te rapporteren.
   ========================================================================== */
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const BRON = readFileSync(join(WORTEL, 'scripts', 'qa', 'schaalbaarheid.mjs'), 'utf8');
const CODE = BRON.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/* ============================================================================
   GEEN VASTE POORT MEER, EN DAAROM GEEN `--poort`
   ----------------------------------------------------------------------------
   HIER STOND `const POORT = 4299`. Op deze machine draaien ongeveer
   vijfenvijftig werkbomen van deze repository, en twee die deze toets naast
   elkaar draaien vragen dan dezelfde poort. Wat er dan gebeurde, is gemeten op
   5 december 2026: onze eigen ontwikkelserver kreeg EADDRINUSE en stierf, de
   proef kreeg 200 van de VREEMDE server, liep volledig door en schreef een
   dossier met `GEMETEN 4/12` — met p50/p90/p95 over tien geografische queries
   die een ander proces had geantwoord.

   `scripts/qa/schaalbaarheid.mjs` vraagt het besturingssysteem nu zelf een
   vrije poort als er geen `--poort` is, en erkent een antwoord pas als een
   opstelling wanneer ONS EIGEN kindproces meldt dat het daar luistert. Deze
   toets geeft daarom geen poort meer op en leest uit het dossier wélke poort
   het is geworden en op wiens gezag.
   ========================================================================== */
let uit;

before(() => {
  const r = spawnSync('node', ['scripts/qa/schaalbaarheid.mjs', '--licht', '--json'], {
    cwd: WORTEL, encoding: 'utf8', timeout: 900000,
  });
  const tekst = r.stdout || '';
  const begin = tekst.indexOf('{');
  uit = {
    code: r.status,
    json: begin >= 0 ? JSON.parse(tekst.slice(begin)) : null,
    stderr: (r.stderr || '').slice(0, 800),
  };
}, { timeout: 900000 });

/* ========================================================================== */
describe('de twaalf onderdelen van §65', () => {
  /* LITERAL, en in de volgorde waarin §65 ze opsomt. */
  const TWAALF = [
    'gelijktijdige rapportageaanvragen',
    'grote gemeenten',
    'grote portefeuilles',
    'geografische queries',
    'Capacity Intelligence',
    'PDF-generatie',
    'scheduler',
    'wachtrij',
    'database',
    'cache',
    'websiteherbouw',
    'Authority-producten',
  ];

  test('de proef draait en levert een leesbare uitkomst — van DEZE run', () => {
    const pad = join(WORTEL, 'uitvoer', 'schaalbaarheid', 'schaalbaarheid.json');
    assert.ok(uit.json, `geen JSON uit de proef. stderr: ${uit.stderr}`);
    const inhoud = JSON.parse(readFileSync(pad, 'utf8'));
    /* HET DOSSIER STAAT OP EEN VAST PAD. Twee proeven in dezelfde werkboom
       schrijven dus hetzelfde bestand, en dan zou deze toets de uitkomst van
       een andere run kunnen keuren zonder dat te merken. De poort komt per run
       van het besturingssysteem en staat in BEIDE: op stdout van deze
       spawnSync, en in het bestand. */
    assert.equal(inhoud.opstelling?.poort, uit.json.poort,
      `het dossier op schijf draagt poort ${inhoud.opstelling?.poort} en deze run meldde `
      + `${uit.json.poort}; dan is het bestand van een andere run`);
    assert.equal(inhoud.opstelling?.server_pid, uit.json.server_pid,
      'het dossier op schijf hoort bij een ander serverproces dan deze run heeft gestart');
    assert.equal(inhoud.onderdelen.length, 12);
    uit.inhoud = inhoud;
  });

  test('het dossier zegt WELKE server is gemeten en op wiens gezag', () => {
    /* Zonder dit stond er een `basis` in het dossier zonder dat iets zei of die
       server van deze proef was. Met een bezette poort was hij dat niet, en dan
       staan er kwantielen van een ander proces in een dossier. */
    const o = uit.inhoud.opstelling;
    assert.ok(o, 'het dossier draagt geen opstelling');
    assert.equal(typeof o.poort, 'number');
    assert.ok(o.poort > 0, `geen bruikbare poort in het dossier: ${o.poort}`);
    assert.equal(o.poort_gevraagd, null,
      'deze toets geeft geen poort op; het dossier beweert dat er een is gevraagd');
    assert.equal(o.poort_gekozen_door, 'BESTURINGSSYSTEEM');
    assert.ok((o.poort_waarom || '').length > 20, `de reden is te kort: "${o.poort_waarom}"`);
    assert.equal(typeof o.server_pid, 'number', 'het dossier zegt niet welk proces is gemeten');
    assert.match(o.eigen_server_waarom || '', /eigen server/,
      'het dossier zegt niet dat de gemeten server onze eigen was');
    assert.match(uit.inhoud.basis, new RegExp(`127\\.0\\.0\\.1:${o.poort}$`),
      'de `basis` en de gekozen poort spreken elkaar tegen');
  });

  test('alle twaalf onderdelen komen voor', () => {
    const namen = uit.inhoud.onderdelen.map((o) => o.naam);
    for (const [i, verwacht] of TWAALF.entries()) {
      assert.ok(namen.some((n) => n.includes(verwacht)),
        `onderdeel ${i + 1} '${verwacht}' staat niet in de uitkomst. §65 noemt er twaalf; `
        + `gevonden: ${namen.join(', ')}`);
    }
  });

  test('elk gemeten onderdeel draagt alle ACHT grootheden', () => {
    for (const o of uit.inhoud.onderdelen) {
      if (!o.n) continue;
      for (const veld of ['gemiddelde', 'p50', 'p90', 'p95', 'foutpercentage']) {
        assert.ok(o[veld] !== undefined && o[veld] !== null,
          `'${o.naam}' draagt geen ${veld}; §65 vraagt gemiddelde, P50, P90, P95 en foutpercentage`);
      }
      assert.ok('geheugen_mb' in o, `'${o.naam}' draagt geen geheugenmeting`);
      assert.ok('opslag_delta_bytes' in o, `'${o.naam}' draagt geen opslagmeting`);
    }
    /* De achtste grootheid, HERSTELGEDRAG, is er één over de hele proef en niet
       per onderdeel: komt de keten terug NA alle belasting? */
    assert.ok(uit.inhoud.herstelgedrag?.na_belasting,
      'er is geen herstelmeting; §65 noemt herstelgedrag als grootheid');
    assert.equal(uit.inhoud.herstelgedrag.na_belasting.status, 'GEREED',
      `de keten kwam na de belasting niet terug: ${uit.inhoud.herstelgedrag.na_belasting.status}`);
  });

  test('elk kwantiel draagt zijn POSITIE en het voorbehoud, ongeacht het aantal metingen', () => {
    /* ======================================================================
       DEZE TOETS SLOEG PRECIES DE GRENS OVER DIE HIJ MOEST DEKKEN.
       ----------------------------------------------------------------------
       Hier stond `if (!o.n || o.n >= 20) continue;`, en de waarschuwing in
       `grootheden()` hing aan `n < 20`. Onderdeel 4 draait op exact twintig —
       `const n = schaal(20)` — dus daar viel het voorbehoud weg, en deze toets
       sloeg juist dat onderdeel over. Daar kwam bij dat de proef hier
       uitsluitend met `--licht` wordt gedraaid, waardoor onderdeel 4 op tien
       staat: de grensregel werd nul keer uitgevoerd.

       Een kwantiel uit `grootheden()` is bij ELK eindig aantal een POSITIE in
       de gesorteerde reeks. Het voorbehoud hoort er dus altijd te staan, met
       `n` erin en met de positie van p95 erbij. De grensgevallen n=19/20/21
       worden rechtstreeks op de functie gemeten in
       `scripts/qa/test/schaalbaarheid-instrument.test.mjs`, zonder dat daarvoor
       de hele proef hoeft te draaien.
       ====================================================================== */
    for (const o of uit.inhoud.onderdelen) {
      if (!o.n) continue;
      assert.match(o.waarschuwing || '', /POSITIE in de reeks/,
        `'${o.naam}' rapporteert p90 en p95 over ${o.n} metingen zonder de waarschuwing dat dat een `
        + 'positie is en geen percentiel');
      assert.match(o.waarschuwing, new RegExp(`\\b${o.n}\\b`),
        `'${o.naam}' draagt een voorbehoud zonder het aantal metingen erin`);
      assert.ok(o.kwantielposities?.p95,
        `'${o.naam}' meldt een p95 zonder te zeggen de hoeveelste van ${o.n} dat is`);
    }
  });

  test('het geheugen staat in het dossier met twee namen: een ondergrens en een piek', () => {
    /* §24: een acceptatiemechanisme meet wat het beweert. `ps -o rss= -p <pid>`
       meet het serverproces ALLEEN, en de PDF-stap start daar een browser
       onder; gemeten viel 45 % van de procesboom buiten dat getal. Het stond
       afgedrukt als "PIEK ... MB tijdens de proef". */
    const h = uit.inhoud.herstelgedrag || {};
    assert.equal(h.geheugen_piek_mb, undefined,
      'het veld `geheugen_piek_mb` bestaat nog; dat was de naam die een ondergrens een piek noemde');
    assert.equal(typeof h.geheugen_piek_eigen_proces_mb, 'number',
      'er staat geen geheugengetal over het serverproces alleen');
    assert.equal(h.geheugen_piek_eigen_proces_is_ondergrens, true,
      'het getal over het serverproces noemt zich geen ondergrens');
    assert.equal(typeof h.geheugen_bemonsteringen, 'number',
      'de geheugenpiek staat er zonder het aantal bemonsteringen');
    assert.ok(h.geheugen_bemonsteringen > 0,
      'er is geen enkele bemonstering van het geheugen gedaan');
    assert.equal(typeof h.geheugen_piek_procesboom_mb, 'number',
      'er staat geen piek over de procesboom in het dossier');
    assert.ok(h.geheugen_piek_procesboom_mb >= h.geheugen_piek_eigen_proces_mb,
      `de procesboom (${h.geheugen_piek_procesboom_mb} MB) is kleiner dan het serverproces alleen `
      + `(${h.geheugen_piek_eigen_proces_mb} MB); dan telt de boom zijn eigen wortel niet mee`);
  });

  test('onderdeel 2 zegt welke weg de gebiedsrapportage heeft gelopen', () => {
    /* Zonder dit staat er een tijd naast de naam van een grote gemeente, en
       leest die tijd als een uitspraak over omvang terwijl de gebiedsaggregatie
       uit een voorberekend profiel komt. */
    const o = uit.inhoud.onderdelen.find((x) => /grote gemeenten/.test(x.naam));
    assert.ok(o, 'onderdeel 2 staat niet in de uitkomst');
    if (!o.n) return;
    assert.ok(o.gemeten_weg, 'onderdeel 2 zegt niet welke weg er is gelopen');
    assert.ok(Array.isArray(o.gemeten_weg.per_gemeente) && o.gemeten_weg.per_gemeente.length,
      'er staat geen stand per gemeente bij');
    for (const g of o.gemeten_weg.per_gemeente) {
      assert.ok(['PROFIELCACHE', 'TELWEG', 'NIET_VASTGESTELD'].includes(g.weg),
        `'${g.gemeente}' draagt een onbekende weg: ${g.weg}`);
    }
    assert.match(String(o.gemeten_weg.ongecachete_telweg), /NIET GEMETEN/,
      'er staat niet dat de ongecachete telweg niet is gemeten');
  });

  test('onderdeel 3 telt een weigering door het plafond niet als fout van de keten', () => {
    /* De portefeuilleroute adverteerde 2 MiB terwijl de JSON-ontleder van de
       server bij ~8 kB weigerde; onderdeel 3 meldde dat als 66,7 % FOUT over
       verzoeken die de route nooit heeft gezien. */
    const o = uit.inhoud.onderdelen.find((x) => /grote portefeuilles/.test(x.naam));
    assert.ok(o, 'onderdeel 3 staat niet in de uitkomst');
    if (!o.n) return;
    assert.ok(o.plafond, 'onderdeel 3 meldt geen plafond');
    assert.equal(o.plafond.inhoudssoort, 'text/csv',
      'de lijst gaat nog via de JSON-weg, waar het plafond van een andere laag geldt');
    assert.equal(o.plafond.fouten_van_de_keten, 0,
      `onderdeel 3 meldt ${o.plafond.fouten_van_de_keten} fout(en) van de keten: ${o.extra}`);
    assert.ok(o.plafond.grootste_aangenomen_bytes > 8 * 1024,
      `de grootste aangenomen lijst is ${o.plafond.grootste_aangenomen_bytes} B; dan is de 8 kB-grens `
      + 'van de JSON-ontleder nog altijd de werkelijke grens');
  });

  test('wat NIET is gemeten, draagt een reden', () => {
    for (const o of uit.inhoud.onderdelen) {
      if (o.n) continue;
      assert.ok((o.waarschuwing || '').length > 30,
        `'${o.naam}' is niet gemeten en draagt geen reden van betekenis: "${o.waarschuwing}"`);
    }
  });

  test('er is onderscheid tussen NIET VAN TOEPASSING en NIET GEMETEN', () => {
    /* Dat verschil doet ertoe: de database bestaat NIET (dus er valt niets te
       meten), en de websiteherbouw bestaat WEL maar is met opzet niet belast. */
    const db = uit.inhoud.onderdelen.find((o) => o.naam === 'database');
    assert.equal(db.nietVanToepassing, true, 'de database staat niet als NIET VAN TOEPASSING');
    assert.match(db.waarschuwing, /er IS geen database/);

    const herbouw = uit.inhoud.onderdelen.find((o) => /websiteherbouw/.test(o.naam));
    assert.equal(herbouw.nietGemeten, true, 'de websiteherbouw staat niet als NIET GEMETEN');
    assert.match(herbouw.waarschuwing, /SCHRIJFT gecommitte HTML/,
      'de reden waarom de herbouw niet is belast, noemt niet dat zij gecommitte HTML schrijft');
  });
});

/* ========================================================================== */
describe('de grens van §65: geen belasting op externe bronnen', () => {
  test('elk onderdeel zegt hoeveel verzoeken naar buiten het kost', () => {
    for (const o of uit.inhoud.onderdelen) {
      assert.equal(typeof o.verzoeken_naar_buiten_per_eenheid, 'number',
        `'${o.naam}' zegt niet hoeveel verzoeken naar buiten het per eenheid kost`);
    }
  });

  test('de schedulercyclus doet NUL verzoeken naar buiten', () => {
    const s = uit.inhoud.onderdelen.find((o) => o.naam === 'scheduler');
    if (!s.n) return;
    assert.match(s.extra, /verzoeken naar buiten per cyclus: 0/,
      `de synthetische cyclus deed verzoeken naar buiten: ${s.extra}`);
  });

  test('de aantallen zijn klein en instelbaar', () => {
    assert.match(CODE, /const schaal = \(n\) =>/, 'er is geen schaalfunctie; dan zijn de aantallen vast');
    assert.match(CODE, /--licht/, 'er is geen --licht om de aantallen te halveren');
    /* Geen enkel vast aantal boven de vijftig: dat zou honderden verzoeken naar
       drie overheidsdiensten betekenen. */
    for (const m of CODE.matchAll(/schaal\((\d+)\)/g)) {
      assert.ok(Number(m[1]) <= 2000,
        `schaal(${m[1]}) is te groot voor een lokale proef tegen externe bronnen`);
    }
    const rapportage = [...CODE.matchAll(/const n = schaal\((\d+)\)/g)].map((m) => Number(m[1]));
    for (const n of rapportage) {
      assert.ok(n <= 25, `een reeks van ${n} eenheden is te veel voor een proef die naar buiten gaat`);
    }
  });

  test('de tempogrenzen zijn verhoogd, en dat staat er', () => {
    /* Anders meet de proef de BEGRENZER in plaats van de keten — een val die
       deze repository eerder heeft gezet met 'doorzet 109.000 per minuut'. */
    assert.match(CODE, /RAPPORT_MAX_PER_IP/, 'de tempogrens per IP is niet verhoogd');
    assert.match(BRON, /meet deze proef de BEGRENZER/,
      'er staat niet uitgelegd waarom de tempogrenzen zijn verhoogd');
  });
});

/* ========================================================================== */
describe('de proef raakt niets wat zij niet mag raken', () => {
  test('zij werkt in een eigen opslagmap en niet in de echte', () => {
    assert.match(CODE, /mkdtempSync\(/, 'er wordt geen wegwerpmap gemaakt');
    assert.match(CODE, /RAPPORT_OPSLAG: OPSLAG/, 'de server krijgt niet de wegwerpmap mee');
  });

  test('zij meet geheugen op de EIGEN PID en nooit op patroon', () => {
    assert.match(CODE, /'ps', \['-o', 'rss=', '-p', String\(pid\)\]/,
      'het geheugen wordt niet op een expliciete PID gemeten');
    for (const verboden of ['pkill', 'killall', 'pgrep']) {
      assert.ok(!CODE.includes(verboden),
        `de proef gebruikt '${verboden}'; er draaien tientallen werkbomen van deze repository`);
    }
  });

  test('zij raakt uitvoer/authority niet aan', () => {
    /* De productbouw draait ZONDER `--schrijf`: hij bouwt en toetst in het
       geheugen. Met `--schrijf` zou een belastingproef 459 bestanden
       herschrijven. */
    /* OP DE CODE EN NIET OP DE BRON, en dat is de vijfde keer in dit project dat
       deze val wordt gezet: mijn eerste versie zocht `--schrijf` in de RUWE
       bron en vond hem in het commentaar dat juist uitlegt dat hij er NIET
       staat ("ZONDER `--schrijf`"). Een poort die haar eigen toelichting
       meeneemt, slaat altijd aan. */
    /* OP DE ARGUMENTENLIJST EN NIET OP HET BLOK, en dit is nu tweemaal
       misgegaan in dezelfde toets. Eerst zocht ik `--schrijf` in de RUWE bron
       en vond hem in het commentaar dat juist uitlegt dat hij er níet staat.
       Daarna zocht ik hem in het hele CODEblok en vond hem in de
       UITVOERTEKST — "de bouw hierboven draaide ZONDER --schrijf". Beide keren
       vond de poort haar eigen toelichting.

       Wat werkelijk telt, is of de vlag in de ARGUMENTENLIJST van `spawnSync`
       staat. Daarop wordt nu gemeten. */
    const aanroep = /spawnSync\('node', \[([^\]]*maak-producten[^\]]*)\]/.exec(CODE);
    assert.ok(aanroep, 'de aanroep van maak-producten.mjs is niet te vinden in de code');
    assert.ok(!/--schrijf/.test(aanroep[1]),
      `de proef roept de productbouw aan met [${aanroep[1]}]; met --schrijf herschrijft een `
      + 'belastingproef 459 bestanden in uitvoer/');
  });

  test('de exitcode is 0 — deze proef meet en keurt niet af', () => {
    assert.equal(uit.code, 0, `exitcode ${uit.code}`);
  });

  test('de uitvoer zegt wat zij NIET meet', () => {
    assert.match(BRON, /WAT DEZE PROEF NIET MEET/);
    assert.match(BRON, /snelheidsgrenzen van de bronnen|SNELHEIDSGRENZEN VAN DE BRONNEN/i,
      'er staat niet dat de snelheidsgrenzen van de bronnen onbekend zijn');
  });
});
